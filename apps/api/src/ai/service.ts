import {
  createAiClient,
  createCoachAgent,
  createGeminiAiClient,
  createGeminiCoachAgent,
  verifyAiProviderKey,
  type AiClient,
  type AiKeyCheckResult,
  type CoachAgent,
} from '@fuelstride/ai';
import type { AiKeySource, AiProvider, AiSettingsResponse } from '@fuelstride/core';

import type { Config } from '../config.js';
import type { Database } from '../db/client.js';
import { ApiError } from '../errors.js';
import {
  decryptPersonalAiKey,
  deletePersonalAiKey,
  loadPersonalAiKey,
  savePersonalAiKey,
} from './keyStore.js';

export type AiKeyVerifier = (provider: AiProvider, apiKey: string) => Promise<AiKeyCheckResult>;

export interface AiProviderFactory {
  createClient(provider: AiProvider, apiKey: string): AiClient;
  createCoach(provider: AiProvider, apiKey: string): CoachAgent;
}

export interface AiServiceOverrides {
  aiClient: { provided: boolean; value: AiClient | null };
  coachAgent: { provided: boolean; value: CoachAgent | null };
}

export interface AiServiceOptions {
  db: Database;
  config: Config;
  overrides: AiServiceOverrides;
  keyVerifier?: AiKeyVerifier;
  factory?: AiProviderFactory;
}

export interface AiService {
  /** True when this person has a personal key or the operator has an AI client configured. */
  hasClientForUser(userId: string): Promise<boolean>;
  /** True when this person has a personal key or the operator has a coach configured. */
  hasCoachForUser(userId: string): Promise<boolean>;
  /** The client for one person: personal key first, then the operator's, otherwise null. */
  clientForUser(userId: string): Promise<AiClient | null>;
  /** The coach for one person: personal key first, then the operator's, otherwise null. */
  coachForUser(userId: string): Promise<CoachAgent | null>;
  statusForUser(userId: string): Promise<AiSettingsResponse>;
  updateKey(
    userId: string,
    provider: AiProvider,
    apiKey: string,
    now: Date,
  ): Promise<AiSettingsResponse>;
  removeKey(userId: string): Promise<void>;
}

function providerLabel(provider: AiProvider): string {
  return provider === 'anthropic' ? 'Anthropic' : 'Google Gemini';
}

/** Build the per-user AI client/coach factory from the operator's configuration. */
export function createDefaultAiProviderFactory(config: Config): AiProviderFactory {
  return {
    createClient(provider, apiKey) {
      if (provider === 'anthropic') {
        return createAiClient({
          apiKey,
          ...(config.aiModel === undefined ? {} : { model: config.aiModel }),
        });
      }
      return createGeminiAiClient({ apiKey, model: config.geminiModel });
    },
    createCoach(provider, apiKey) {
      if (provider === 'anthropic') {
        return createCoachAgent({
          apiKey,
          ...(config.aiModel === undefined ? {} : { model: config.aiModel }),
        });
      }
      return createGeminiCoachAgent({ apiKey, model: config.geminiModel });
    },
  };
}

/**
 * Resolves the AI client and coach for each person in one place. Personal keys always win over
 * the operator's key, and the operator's key is used only for the configured provider.
 */
export function createAiService(options: AiServiceOptions): AiService {
  const { db, config, overrides } = options;
  const factory = options.factory ?? createDefaultAiProviderFactory(config);
  const verifyKey: AiKeyVerifier =
    options.keyVerifier ?? ((provider, apiKey) => verifyAiProviderKey(provider, apiKey));

  function operatorKey(): { provider: AiProvider; apiKey: string } | null {
    if (config.aiProvider === 'anthropic') {
      return config.anthropicApiKey === undefined
        ? null
        : { provider: 'anthropic', apiKey: config.anthropicApiKey };
    }
    return config.geminiApiKey === undefined
      ? null
      : { provider: 'gemini', apiKey: config.geminiApiKey };
  }

  function operatorClient(): AiClient | null {
    if (overrides.aiClient.provided) return overrides.aiClient.value;
    const key = operatorKey();
    return key === null ? null : factory.createClient(key.provider, key.apiKey);
  }

  function operatorCoach(): CoachAgent | null {
    if (overrides.coachAgent.provided) return overrides.coachAgent.value;
    const key = operatorKey();
    return key === null ? null : factory.createCoach(key.provider, key.apiKey);
  }

  function hasOperatorClient(): boolean {
    return overrides.aiClient.provided ? overrides.aiClient.value !== null : operatorKey() !== null;
  }

  function hasOperatorCoach(): boolean {
    return overrides.coachAgent.provided
      ? overrides.coachAgent.value !== null
      : operatorKey() !== null;
  }

  async function statusForUser(userId: string): Promise<AiSettingsResponse> {
    const row = await loadPersonalAiKey(db, userId);
    const source: AiKeySource =
      row !== null ? 'personal' : hasOperatorClient() || hasOperatorCoach() ? 'operator' : 'none';
    return {
      provider: row?.provider ?? null,
      keySet: row !== null,
      keyHint: row?.keyHint ?? null,
      source,
      updatedAt: row?.updatedAt.toISOString() ?? null,
    };
  }

  return {
    async hasClientForUser(userId) {
      if (await loadPersonalAiKey(db, userId)) return true;
      return hasOperatorClient();
    },
    async hasCoachForUser(userId) {
      if (await loadPersonalAiKey(db, userId)) return true;
      return hasOperatorCoach();
    },
    async clientForUser(userId) {
      const row = await loadPersonalAiKey(db, userId);
      if (row !== null) {
        const apiKey = decryptPersonalAiKey(row, config.tokenEncryptionKey);
        return factory.createClient(row.provider, apiKey);
      }
      return operatorClient();
    },
    async coachForUser(userId) {
      const row = await loadPersonalAiKey(db, userId);
      if (row !== null) {
        const apiKey = decryptPersonalAiKey(row, config.tokenEncryptionKey);
        return factory.createCoach(row.provider, apiKey);
      }
      return operatorCoach();
    },
    statusForUser,
    async updateKey(userId, provider, apiKey, now) {
      const key = apiKey.trim();
      if (key.length === 0) {
        throw new ApiError('validation_error', 'Enter an API key.');
      }
      let checked: AiKeyCheckResult;
      try {
        checked = await verifyKey(provider, key);
      } catch {
        checked = { ok: false, reason: 'outage' };
      }
      if (!checked.ok) {
        if (checked.reason === 'invalid_key') {
          throw new ApiError(
            'validation_error',
            `${providerLabel(provider)} rejected this API key. Check that you copied the whole key and that it is active.`,
          );
        }
        throw new ApiError(
          'upstream_error',
          `Could not check the API key with ${providerLabel(provider)} right now. Try again shortly.`,
        );
      }
      await savePersonalAiKey(db, {
        userId,
        provider,
        apiKey: key,
        key: config.tokenEncryptionKey,
        now,
      });
      return statusForUser(userId);
    },
    async removeKey(userId) {
      await deletePersonalAiKey(db, userId);
    },
  };
}
