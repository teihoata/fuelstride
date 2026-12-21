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
    });
    expect(providers).toHaveLength(1);
    const oura = providers[0];
    expect(oura).toBeDefined();
    if (oura === undefined) return;
    expect(oura.id).toBe('oura');
    expect(oura.displayName).toBe('Oura');
    expect(oura.policy).toEqual(policyFor('oura'));
    expect(oura.envKeys).toEqual(['OURA_CLIENT_ID', 'OURA_CLIENT_SECRET']);
    expect(oura.envKeysSet).toBe(true);
    expect(oura.missingEnvKeys).toEqual([]);
  });

  it('reports missing and blank env keys without exposing values', () => {
    const providers = listProviders({ OURA_CLIENT_ID: '  ', OURA_CLIENT_SECRET: '' });
    expect(providers[0]?.envKeysSet).toBe(false);
    expect(providers[0]?.missingEnvKeys).toEqual(['OURA_CLIENT_ID', 'OURA_CLIENT_SECRET']);
    const partial = listProviders({ OURA_CLIENT_ID: 'client-id' });
    expect(partial[0]?.envKeysSet).toBe(false);
    expect(partial[0]?.missingEnvKeys).toEqual(['OURA_CLIENT_SECRET']);
    expect(listProviders()).toHaveLength(1);
  });

  it('checks whether a provider is configured', () => {
    expect(
      isProviderConfigured('oura', {
        OURA_CLIENT_ID: 'client-id',
        OURA_CLIENT_SECRET: 'client-secret',
      }),
    ).toBe(true);
    expect(isProviderConfigured('oura', {})).toBe(false);
    expect(isProviderConfigured('whoop', {})).toBe(false);
  });

  it('creates a registered adapter and rejects unknown or incomplete providers', () => {
    const adapter = createRegisteredAdapter('oura', baseConfig);
    expect(adapter.id).toBe('oura');
    expect(adapter.displayName).toBe('Oura');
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
  });
});
