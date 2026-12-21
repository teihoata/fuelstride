import { policyFor, type SourcePolicy } from '@fuelstride/core';

import { ConnectorError } from './errors.js';
import { createGarminAdapter, GARMIN_ENV_KEYS } from './garmin/index.js';
import { createGoogleHealthAdapter, GOOGLE_HEALTH_ENV_KEYS } from './googleHealth/index.js';
import type { HttpClient, HttpClientOptions } from './http.js';
import { createOuraAdapter, OURA_ENV_KEYS } from './oura/index.js';
import { createPolarAdapter, POLAR_ENV_KEYS } from './polar/index.js';
import { createStravaAdapter, STRAVA_ENV_KEYS } from './strava/index.js';
import type { ProviderAdapter, ProviderId } from './types.js';
import { createWhoopAdapter, WHOOP_ENV_KEYS } from './whoop/index.js';
import { createWithingsAdapter, WITHINGS_ENV_KEYS } from './withings/index.js';

export type EnvRecord = Readonly<Record<string, string | undefined>>;

/** Configuration common to provider adapter factories. */
export interface ProviderAdapterConfig extends HttpClientOptions {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  /** Reuse a configured client (for example one backed by the fixture harness). */
  http?: HttpClient;
  userAgent?: string;
  initialLookbackDays?: number;
  maxPages?: number;
  /** Verification token for webhook subscription handshakes (Oura). */
  verificationToken?: string;
  /** Signing key returned when the Polar webhook was created. */
  webhookSecret?: string;
  /** Secret callback token for Garmin push notifications. */
  webhookToken?: string;
  /** Strava `hub.verify_token` expected on the webhook handshake. */
  verifyToken?: string;
  /** Optional Strava push subscription id filter. */
  subscriptionId?: number | string;
  /** Page size for Strava activity list requests. */
  perPage?: number;
}

export interface ProviderRegistration {
  readonly id: ProviderId;
  readonly displayName: string;
  readonly envKeys: readonly string[];
  readonly createAdapter: (config: ProviderAdapterConfig) => ProviderAdapter;
}

/** Adapters available to the server, in the order they are shown. */
export const PROVIDER_REGISTRATIONS: readonly ProviderRegistration[] = [
  {
    id: 'oura',
    displayName: 'Oura',
    envKeys: OURA_ENV_KEYS,
    createAdapter: (config) => createOuraAdapter(config),
  },
  {
    id: 'whoop',
    displayName: 'WHOOP',
    envKeys: WHOOP_ENV_KEYS,
    createAdapter: (config) => createWhoopAdapter(config),
  },
  {
    id: 'polar',
    displayName: 'Polar',
    envKeys: POLAR_ENV_KEYS,
    createAdapter: (config) => createPolarAdapter(config),
  },
  {
    id: 'withings',
    displayName: 'Withings',
    envKeys: WITHINGS_ENV_KEYS,
    createAdapter: (config) => createWithingsAdapter(config),
  },
  {
    id: 'google_health',
    displayName: 'Google Health',
    envKeys: GOOGLE_HEALTH_ENV_KEYS,
    createAdapter: (config) => createGoogleHealthAdapter(config),
  },
  {
    id: 'garmin',
    displayName: 'Garmin',
    envKeys: GARMIN_ENV_KEYS,
    createAdapter: (config) => createGarminAdapter(config),
  },
  {
    id: 'strava',
    displayName: 'Strava',
    envKeys: STRAVA_ENV_KEYS,
    createAdapter: (config) => createStravaAdapter(config),
  },
];

export interface RegisteredProvider {
  id: ProviderId;
  displayName: string;
  policy: SourcePolicy;
  envKeys: readonly string[];
  /** True only when every required env key is present and non-empty. */
  envKeysSet: boolean;
  missingEnvKeys: readonly string[];
}

/**
 * Lists the registered adapters with their source policy and whether their
 * environment keys are set. Never exposes the values of those keys.
 */
export function listProviders(env: EnvRecord = process.env): RegisteredProvider[] {
  return PROVIDER_REGISTRATIONS.map((registration) => {
    const missingEnvKeys = registration.envKeys.filter((key) => {
      const value = env[key];
      return value === undefined || value.trim().length === 0;
    });
    return {
      id: registration.id,
      displayName: registration.displayName,
      policy: policyFor(registration.id),
      envKeys: registration.envKeys,
      envKeysSet: missingEnvKeys.length === 0,
      missingEnvKeys,
    };
  });
}

export function isProviderConfigured(id: ProviderId, env: EnvRecord = process.env): boolean {
  const provider = listProviders(env).find((entry) => entry.id === id);
  return provider?.envKeysSet ?? false;
}

export function createRegisteredAdapter(
  id: ProviderId,
  config: ProviderAdapterConfig,
): ProviderAdapter {
  const registration = PROVIDER_REGISTRATIONS.find((entry) => entry.id === id);
  if (registration === undefined) {
    throw new ConnectorError('missing_configuration', `Provider ${id} is not registered`, {
      provider: id,
    });
  }
  return registration.createAdapter(config);
}
