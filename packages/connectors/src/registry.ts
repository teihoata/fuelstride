import { policyFor, type SourcePolicy } from '@fuelstride/core';

import { ConnectorError } from './errors.js';
import { createOuraAdapter, OURA_ENV_KEYS, type OuraAdapterConfig } from './oura/index.js';
import type { ProviderAdapter, ProviderId } from './types.js';

export type EnvRecord = Readonly<Record<string, string | undefined>>;

/** Configuration common to provider adapter factories. */
export type ProviderAdapterConfig = OuraAdapterConfig;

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
