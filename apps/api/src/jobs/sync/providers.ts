import {
  createGarminPersonalAdapter,
  createRegisteredAdapter,
  GARMIN_METADATA,
  GARMIN_PERSONAL_POLICY_NOTE,
  PROVIDER_IDS,
  STRAVA_POLICY_NOTE,
  type ProviderAdapter,
  type ProviderId,
} from '@fuelstride/connectors';
import type { SourceId } from '@fuelstride/core';
import { policyFor } from '@fuelstride/core';

import type { Config } from '../../config.js';

export interface ProviderAdapterRegistry {
  get(provider: ProviderId): ProviderAdapter | null;
  has(provider: ProviderId): boolean;
}

const PROVIDER_ID_SET = new Set<string>(PROVIDER_IDS);

export function isProviderId(value: string): value is ProviderId {
  return PROVIDER_ID_SET.has(value);
}

export function providerIdFor(source: SourceId): ProviderId | null {
  return isProviderId(source) ? source : null;
}

/** The human policy note shown beside a source in Settings, when it has one. */
export function policyNoteFor(source: SourceId, adapter: ProviderAdapter | null): string | null {
  if (source === 'strava') return STRAVA_POLICY_NOTE;
  if (source === 'garmin') {
    return adapter?.connectWithKey === undefined
      ? GARMIN_METADATA.policyNote
      : GARMIN_PERSONAL_POLICY_NOTE;
  }
  if (policyFor(source).aiUse === 'forbidden') return 'Shown to you only, never used by AI.';
  if (policyFor(source).availability === 'operator_opt_in') {
    return 'Available once the operator turns it on. Not sent to AI unless you allow it.';
  }
  return 'Not sent to AI unless you allow it.';
}

export function createProviderAdapterRegistry(
  adapters: Partial<Record<ProviderId, ProviderAdapter>>,
): ProviderAdapterRegistry {
  const map = new Map<ProviderId, ProviderAdapter>();
  for (const provider of PROVIDER_IDS) {
    const adapter = adapters[provider];
    if (adapter !== undefined) map.set(provider, adapter);
  }
  return {
    get: (provider) => map.get(provider) ?? null,
    has: (provider) => map.has(provider),
  };
}

function nonEmpty(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/** The configured providers that connect with a person's own key, which the server syncs itself. */
export function keyProviders(registry: ProviderAdapterRegistry): ProviderId[] {
  return PROVIDER_IDS.filter((provider) => registry.get(provider)?.connectWithKey !== undefined);
}

/**
 * Builds one adapter for each provider whose client credentials are configured. The redirect URI
 * is a placeholder because the connect routes pass the request's callback URL on each call.
 */
export function createDefaultProviderAdapterRegistry(
  config: Config,
  env: NodeJS.ProcessEnv = process.env,
): ProviderAdapterRegistry {
  const adapters: Partial<Record<ProviderId, ProviderAdapter>> = {};
  for (const provider of PROVIDER_IDS) {
    const credentials = config.providers[provider];
    if (credentials === null) continue;
    const verificationToken = nonEmpty(env.OURA_WEBHOOK_VERIFICATION_TOKEN);
    const webhookSecret = nonEmpty(env.POLAR_WEBHOOK_SECRET);
    const webhookToken = nonEmpty(env.GARMIN_WEBHOOK_TOKEN);
    const verifyToken = nonEmpty(env.STRAVA_VERIFY_TOKEN);
    adapters[provider] = createRegisteredAdapter(provider, {
      clientId: credentials.clientId,
      clientSecret: credentials.clientSecret,
      redirectUri: `https://api.fuelstride.invalid/v1/connections/${provider}/callback`,
      ...(verificationToken === undefined ? {} : { verificationToken }),
      ...(webhookSecret === undefined ? {} : { webhookSecret }),
      ...(webhookToken === undefined ? {} : { webhookToken }),
      ...(verifyToken === undefined ? {} : { verifyToken }),
    });
  }
  // The personal key route replaces the business programme's when the owner switches it on.
  if (config.garminPersonalApi) adapters.garmin = createGarminPersonalAdapter();
  return createProviderAdapterRegistry(adapters);
}
