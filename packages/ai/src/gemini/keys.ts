import Anthropic from '@anthropic-ai/sdk';
import { ApiError as GeminiApiError, GoogleGenAI } from '@google/genai';

import type { AiProvider } from '@fuelstride/core';

export type AiKeyCheckFailureReason = 'invalid_key' | 'outage';

export type AiKeyCheckResult =
  { ok: true } | { ok: false; reason: AiKeyCheckFailureReason; status?: number };

export interface VerifyAiKeyOptions {
  /** Custom fetch, for proxies/tests; left at the global fetch when omitted. */
  fetch?: typeof globalThis.fetch;
}

const REJECTED_STATUSES = new Set([400, 401, 403, 422]);

function anthropicStatus(error: unknown): number | undefined {
  if (error instanceof Anthropic.APIError && typeof error.status === 'number') {
    return error.status;
  }
  return undefined;
}

function geminiStatus(error: unknown): number | undefined {
  if (error instanceof GeminiApiError) return error.status;
  return undefined;
}

function classifyError(status: number | undefined): AiKeyCheckResult {
  if (status !== undefined && REJECTED_STATUSES.has(status)) {
    return { ok: false, reason: 'invalid_key', status };
  }
  return {
    ok: false,
    reason: 'outage',
    ...(status === undefined ? {} : { status }),
  };
}

/**
 * Check an Anthropic key with one small request (`GET /v1/models?limit=1`). The SDK's own retries
 * are disabled so a provider outage fails fast and the route can ask the person to retry.
 */
export async function verifyAnthropicKey(
  apiKey: string,
  options: VerifyAiKeyOptions = {},
): Promise<AiKeyCheckResult> {
  try {
    const sdk = new Anthropic({
      apiKey,
      maxRetries: 0,
      ...(options.fetch === undefined ? {} : { fetch: options.fetch }),
    });
    await sdk.models.list({ limit: 1 });
    return { ok: true };
  } catch (error) {
    return classifyError(anthropicStatus(error));
  }
}

/**
 * Check a Gemini key with one small request (`GET /v1/models?pageSize=1`). Retries are disabled
 * for the same reason as the Anthropic check.
 */
export async function verifyGeminiKey(
  apiKey: string,
  options: VerifyAiKeyOptions = {},
): Promise<AiKeyCheckResult> {
  try {
    const sdk = new GoogleGenAI({
      apiKey,
      httpOptions: {
        retryOptions: { attempts: 1 },
        ...(options.fetch === undefined ? {} : { fetch: options.fetch }),
      },
    });
    await sdk.models.list({ config: { pageSize: 1 } });
    return { ok: true };
  } catch (error) {
    return classifyError(geminiStatus(error));
  }
}

/** Check a personal AI provider key with one small, cheap request to that provider. */
export async function verifyAiProviderKey(
  provider: AiProvider,
  apiKey: string,
  options: VerifyAiKeyOptions = {},
): Promise<AiKeyCheckResult> {
  return provider === 'anthropic'
    ? verifyAnthropicKey(apiKey, options)
    : verifyGeminiKey(apiKey, options);
}
