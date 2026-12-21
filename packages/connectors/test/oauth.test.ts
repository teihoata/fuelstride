import { describe, expect, it } from 'vitest';

import {
  assertValidState,
  buildAuthorizationUrl,
  codeChallengeS256,
  ConnectorError,
  createPkcePair,
  generateCodeVerifier,
  generateState,
  verifyState,
} from '../src/index.js';

describe('PKCE helpers', () => {
  it('matches the RFC 7636 S256 test vector', () => {
    const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
    expect(codeChallengeS256(verifier)).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  });

  it('creates verifier and challenge pairs with the expected shape', () => {
    const pair = createPkcePair();
    expect(pair.codeChallengeMethod).toBe('S256');
    expect(pair.codeVerifier).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(pair.codeChallenge).toBe(codeChallengeS256(pair.codeVerifier));
    expect(generateCodeVerifier(64)).toHaveLength(86);
    expect(generateCodeVerifier()).not.toBe(generateCodeVerifier());
  });

  it('rejects out-of-range verifier lengths', () => {
    expect(() => generateCodeVerifier(16)).toThrow(RangeError);
    expect(() => generateCodeVerifier(1.5)).toThrow(RangeError);
    expect(() => codeChallengeS256('too-short')).toThrow(RangeError);
  });
});

describe('OAuth state helpers', () => {
  it('generates random state and verifies it in constant time', () => {
    const state = generateState();
    expect(state).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(verifyState(state, state)).toBe(true);
    expect(verifyState(state, `${state}x`)).toBe(false);
    expect(verifyState(state, 'wrong')).toBe(false);
    expect(verifyState(state, undefined)).toBe(false);
    expect(verifyState('', '')).toBe(false);
    expect(generateState(16)).toHaveLength(22);
    expect(() => generateState(8)).toThrow(RangeError);
  });

  it('assertValidState throws invalid_state on mismatch', () => {
    expect(() => {
      assertValidState('expected', 'expected');
    }).not.toThrow();
    expect(() => {
      assertValidState('expected', 'other');
    }).toThrow(ConnectorError);
    try {
      assertValidState('expected', null);
    } catch (error) {
      expect(error).toBeInstanceOf(ConnectorError);
      expect((error as ConnectorError).code).toBe('invalid_state');
    }
  });
});

describe('buildAuthorizationUrl', () => {
  it('builds an authorization URL with PKCE parameters', () => {
    const url = new URL(
      buildAuthorizationUrl({
        authorizeEndpoint: 'https://provider.example/oauth/authorize',
        clientId: 'client-1',
        redirectUri: 'https://api.example/callback',
        scopes: ['daily', 'heartrate'],
        state: 'state-1',
        codeChallenge: 'challenge-1',
      }),
    );
    expect(url.origin + url.pathname).toBe('https://provider.example/oauth/authorize');
    expect(url.searchParams.get('response_type')).toBe('code');
    expect(url.searchParams.get('client_id')).toBe('client-1');
    expect(url.searchParams.get('redirect_uri')).toBe('https://api.example/callback');
    expect(url.searchParams.get('scope')).toBe('daily heartrate');
    expect(url.searchParams.get('state')).toBe('state-1');
    expect(url.searchParams.get('code_challenge')).toBe('challenge-1');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
  });

  it('omits PKCE parameters when no challenge is supplied', () => {
    const url = new URL(
      buildAuthorizationUrl({
        authorizeEndpoint: 'https://provider.example/oauth/authorize',
        clientId: 'client-1',
        redirectUri: 'https://api.example/callback',
        scopes: ['read'],
        state: 'state-1',
      }),
    );
    expect(url.searchParams.has('code_challenge')).toBe(false);
    expect(url.searchParams.has('code_challenge_method')).toBe(false);
  });
});
