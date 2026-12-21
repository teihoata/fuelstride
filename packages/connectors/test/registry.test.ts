import { policyFor } from '@fuelstride/core';
import { describe, expect, it } from 'vitest';

import {
  ConnectorError,
  createRegisteredAdapter,
  isProviderConfigured,
  listProviders,
  type ProviderAdapterConfig,
} from '../src/index.js';

const baseConfig: ProviderAdapterConfig = {
  clientId: 'client-id',
  clientSecret: 'client-secret',
  redirectUri: 'https://api.example.test/callback',
};

describe('provider registry', () => {
  it('lists adapters with their source policy and env key status', () => {
    const providers = listProviders({
      OURA_CLIENT_ID: 'client-id',
      OURA_CLIENT_SECRET: 'client-secret',
      WITHINGS_CLIENT_ID: 'withings-id',
      WITHINGS_CLIENT_SECRET: 'withings-secret',
      GOOGLE_HEALTH_CLIENT_ID: 'google-id',
      GOOGLE_HEALTH_CLIENT_SECRET: 'google-secret',
    });
    expect(providers.map((provider) => provider.id)).toEqual(['oura', 'withings', 'google_health']);
    const oura = providers[0];
    expect(oura).toBeDefined();
    if (oura === undefined) return;
    expect(oura.id).toBe('oura');
    expect(oura.displayName).toBe('Oura');
    expect(oura.policy).toEqual(policyFor('oura'));
    expect(oura.envKeys).toEqual(['OURA_CLIENT_ID', 'OURA_CLIENT_SECRET']);
    expect(oura.envKeysSet).toBe(true);
    expect(oura.missingEnvKeys).toEqual([]);

    const withings = providers[1];
    expect(withings).toMatchObject({
      id: 'withings',
      displayName: 'Withings',
      policy: policyFor('withings'),
      envKeys: ['WITHINGS_CLIENT_ID', 'WITHINGS_CLIENT_SECRET'],
      envKeysSet: true,
      missingEnvKeys: [],
    });

    const googleHealth = providers[2];
    expect(googleHealth).toMatchObject({
      id: 'google_health',
      displayName: 'Google Health',
      policy: policyFor('google_health'),
      envKeys: ['GOOGLE_HEALTH_CLIENT_ID', 'GOOGLE_HEALTH_CLIENT_SECRET'],
      envKeysSet: true,
      missingEnvKeys: [],
    });
    expect(googleHealth?.policy.availability).toBe('operator_opt_in');
  });

  it('reports missing and blank env keys without exposing values', () => {
    const providers = listProviders({ OURA_CLIENT_ID: '  ', OURA_CLIENT_SECRET: '' });
    expect(providers[0]?.envKeysSet).toBe(false);
    expect(providers[0]?.missingEnvKeys).toEqual(['OURA_CLIENT_ID', 'OURA_CLIENT_SECRET']);
    expect(providers[1]?.envKeysSet).toBe(false);
    expect(providers[1]?.missingEnvKeys).toEqual(['WITHINGS_CLIENT_ID', 'WITHINGS_CLIENT_SECRET']);
    expect(providers[2]?.envKeysSet).toBe(false);
    expect(providers[2]?.missingEnvKeys).toEqual([
      'GOOGLE_HEALTH_CLIENT_ID',
      'GOOGLE_HEALTH_CLIENT_SECRET',
    ]);
    const partial = listProviders({ OURA_CLIENT_ID: 'client-id' });
    expect(partial[0]?.envKeysSet).toBe(false);
    expect(partial[0]?.missingEnvKeys).toEqual(['OURA_CLIENT_SECRET']);
    expect(listProviders()).toHaveLength(3);
  });

  it('checks whether a provider is configured', () => {
    expect(
      isProviderConfigured('oura', {
        OURA_CLIENT_ID: 'client-id',
        OURA_CLIENT_SECRET: 'client-secret',
      }),
    ).toBe(true);
    expect(
      isProviderConfigured('withings', {
        WITHINGS_CLIENT_ID: 'client-id',
        WITHINGS_CLIENT_SECRET: 'client-secret',
      }),
    ).toBe(true);
    expect(
      isProviderConfigured('google_health', {
        GOOGLE_HEALTH_CLIENT_ID: 'client-id',
        GOOGLE_HEALTH_CLIENT_SECRET: 'client-secret',
      }),
    ).toBe(true);
    expect(isProviderConfigured('oura', {})).toBe(false);
    expect(isProviderConfigured('withings', {})).toBe(false);
    expect(isProviderConfigured('google_health', {})).toBe(false);
    expect(isProviderConfigured('whoop', {})).toBe(false);
  });

  it('creates registered adapters and rejects unknown or incomplete providers', () => {
    const adapter = createRegisteredAdapter('oura', baseConfig);
    expect(adapter.id).toBe('oura');
    expect(adapter.displayName).toBe('Oura');
    const withings = createRegisteredAdapter('withings', baseConfig);
    expect(withings.id).toBe('withings');
    expect(withings.displayName).toBe('Withings');
    const googleHealth = createRegisteredAdapter('google_health', baseConfig);
    expect(googleHealth.id).toBe('google_health');
    expect(googleHealth.displayName).toBe('Google Health');
    expect(() => createRegisteredAdapter('whoop', baseConfig)).toThrow(ConnectorError);
    try {
      createRegisteredAdapter('whoop', baseConfig);
    } catch (error) {
      expect(error).toBeInstanceOf(ConnectorError);
      expect((error as ConnectorError).code).toBe('missing_configuration');
    }
    expect(() => createRegisteredAdapter('oura', { ...baseConfig, clientId: ' ' })).toThrow(
      ConnectorError,
    );
    expect(() => createRegisteredAdapter('withings', { ...baseConfig, clientId: ' ' })).toThrow(
      ConnectorError,
    );
    expect(() =>
      createRegisteredAdapter('google_health', { ...baseConfig, clientId: ' ' }),
    ).toThrow(ConnectorError);
  });
});
