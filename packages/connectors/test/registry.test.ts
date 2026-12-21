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
  it('lists every adapter with its source policy and env key status', () => {
    const providers = listProviders({
      OURA_CLIENT_ID: 'oura-id',
      OURA_CLIENT_SECRET: 'oura-secret',
      WHOOP_CLIENT_ID: 'whoop-id',
      WHOOP_CLIENT_SECRET: 'whoop-secret',
      POLAR_CLIENT_ID: 'polar-id',
      POLAR_CLIENT_SECRET: 'polar-secret',
      POLAR_WEBHOOK_SECRET: 'polar-webhook-secret',
      WITHINGS_CLIENT_ID: 'withings-id',
      WITHINGS_CLIENT_SECRET: 'withings-secret',
      GOOGLE_HEALTH_CLIENT_ID: 'google-id',
      GOOGLE_HEALTH_CLIENT_SECRET: 'google-secret',
    });
    expect(providers.map((provider) => provider.id)).toEqual([
      'oura',
      'whoop',
      'polar',
      'withings',
      'google_health',
    ]);
    for (const provider of providers) {
      expect(provider.policy).toEqual(policyFor(provider.id));
      expect(provider.envKeysSet).toBe(true);
      expect(provider.missingEnvKeys).toEqual([]);
    }
    const oura = providers.find((provider) => provider.id === 'oura');
    expect(oura?.displayName).toBe('Oura');
    expect(oura?.envKeys).toEqual(['OURA_CLIENT_ID', 'OURA_CLIENT_SECRET']);
    const whoop = providers.find((provider) => provider.id === 'whoop');
    expect(whoop?.displayName).toBe('WHOOP');
    expect(whoop?.envKeys).toEqual(['WHOOP_CLIENT_ID', 'WHOOP_CLIENT_SECRET']);
    const polar = providers.find((provider) => provider.id === 'polar');
    expect(polar?.displayName).toBe('Polar');
    expect(polar?.envKeys).toEqual([
      'POLAR_CLIENT_ID',
      'POLAR_CLIENT_SECRET',
      'POLAR_WEBHOOK_SECRET',
    ]);
    const withings = providers.find((provider) => provider.id === 'withings');
    expect(withings?.displayName).toBe('Withings');
    expect(withings?.envKeys).toEqual(['WITHINGS_CLIENT_ID', 'WITHINGS_CLIENT_SECRET']);
    const googleHealth = providers.find((provider) => provider.id === 'google_health');
    expect(googleHealth?.displayName).toBe('Google Health');
    expect(googleHealth?.envKeys).toEqual([
      'GOOGLE_HEALTH_CLIENT_ID',
      'GOOGLE_HEALTH_CLIENT_SECRET',
    ]);
    expect(googleHealth?.policy.availability).toBe('operator_opt_in');
  });

  it('reports missing and blank env keys without exposing values', () => {
    const providers = listProviders({ OURA_CLIENT_ID: '  ', OURA_CLIENT_SECRET: '' });
    const oura = providers.find((provider) => provider.id === 'oura');
    expect(oura?.envKeysSet).toBe(false);
    expect(oura?.missingEnvKeys).toEqual(['OURA_CLIENT_ID', 'OURA_CLIENT_SECRET']);
    const partial = listProviders({ OURA_CLIENT_ID: 'client-id' });
    const partialOura = partial.find((provider) => provider.id === 'oura');
    expect(partialOura?.envKeysSet).toBe(false);
    expect(partialOura?.missingEnvKeys).toEqual(['OURA_CLIENT_SECRET']);
    const partialPolar = listProviders({
      POLAR_CLIENT_ID: 'polar-id',
      POLAR_CLIENT_SECRET: 'polar-secret',
    }).find((provider) => provider.id === 'polar');
    expect(partialPolar?.envKeysSet).toBe(false);
    expect(partialPolar?.missingEnvKeys).toEqual(['POLAR_WEBHOOK_SECRET']);
    const withings = providers.find((provider) => provider.id === 'withings');
    expect(withings?.envKeysSet).toBe(false);
    expect(withings?.missingEnvKeys).toEqual(['WITHINGS_CLIENT_ID', 'WITHINGS_CLIENT_SECRET']);
    const googleHealth = providers.find((provider) => provider.id === 'google_health');
    expect(googleHealth?.envKeysSet).toBe(false);
    expect(googleHealth?.missingEnvKeys).toEqual([
      'GOOGLE_HEALTH_CLIENT_ID',
      'GOOGLE_HEALTH_CLIENT_SECRET',
    ]);
    expect(listProviders()).toHaveLength(5);
  });

  it('checks whether a provider is configured', () => {
    expect(
      isProviderConfigured('oura', {
        OURA_CLIENT_ID: 'client-id',
        OURA_CLIENT_SECRET: 'client-secret',
      }),
    ).toBe(true);
    expect(
      isProviderConfigured('whoop', {
        WHOOP_CLIENT_ID: 'client-id',
        WHOOP_CLIENT_SECRET: 'client-secret',
      }),
    ).toBe(true);
    expect(
      isProviderConfigured('polar', {
        POLAR_CLIENT_ID: 'client-id',
        POLAR_CLIENT_SECRET: 'client-secret',
        POLAR_WEBHOOK_SECRET: 'webhook-secret',
      }),
    ).toBe(true);
    expect(
      isProviderConfigured('polar', {
        POLAR_CLIENT_ID: 'client-id',
        POLAR_CLIENT_SECRET: 'client-secret',
      }),
    ).toBe(false);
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
    expect(isProviderConfigured('whoop', {})).toBe(false);
    expect(isProviderConfigured('polar', {})).toBe(false);
    expect(isProviderConfigured('withings', {})).toBe(false);
    expect(isProviderConfigured('google_health', {})).toBe(false);
  });

  it('creates registered adapters and rejects unknown or incomplete providers', () => {
    const oura = createRegisteredAdapter('oura', baseConfig);
    expect(oura.id).toBe('oura');
    expect(oura.displayName).toBe('Oura');
    const whoop = createRegisteredAdapter('whoop', baseConfig);
    expect(whoop.id).toBe('whoop');
    expect(whoop.displayName).toBe('WHOOP');
    const polar = createRegisteredAdapter('polar', {
      ...baseConfig,
      webhookSecret: 'polar-webhook-secret',
    });
    expect(polar.id).toBe('polar');
    expect(polar.displayName).toBe('Polar');
    const withings = createRegisteredAdapter('withings', baseConfig);
    expect(withings.id).toBe('withings');
    expect(withings.displayName).toBe('Withings');
    const googleHealth = createRegisteredAdapter('google_health', baseConfig);
    expect(googleHealth.id).toBe('google_health');
    expect(googleHealth.displayName).toBe('Google Health');
    expect(() => createRegisteredAdapter('strava', baseConfig)).toThrow(ConnectorError);
    try {
      createRegisteredAdapter('strava', baseConfig);
    } catch (error) {
      expect(error).toBeInstanceOf(ConnectorError);
      expect((error as ConnectorError).code).toBe('missing_configuration');
    }
    expect(() => createRegisteredAdapter('oura', { ...baseConfig, clientId: ' ' })).toThrow(
      ConnectorError,
    );
    expect(() => createRegisteredAdapter('whoop', { ...baseConfig, clientSecret: ' ' })).toThrow(
      ConnectorError,
    );
    expect(() => createRegisteredAdapter('polar', { ...baseConfig, redirectUri: ' ' })).toThrow(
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
