import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

import { ConnectorError } from './errors.js';

/** RFC 7636 code verifier: 32 random bytes base64url encoded (43 characters). */
export function generateCodeVerifier(byteLength = 32): string {
  if (!Number.isInteger(byteLength) || byteLength < 32 || byteLength > 96) {
    throw new RangeError('code verifier byteLength must be an integer between 32 and 96');
  }
  return randomBytes(byteLength).toString('base64url');
}

/** RFC 7636 S256 code challenge for a verifier. */
export function codeChallengeS256(codeVerifier: string): string {
  if (codeVerifier.length < 43 || codeVerifier.length > 128) {
    throw new RangeError('code verifier must be 43 to 128 characters long');
  }
  return createHash('sha256').update(codeVerifier).digest('base64url');
}

export interface PkcePair {
  codeVerifier: string;
  codeChallenge: string;
  codeChallengeMethod: 'S256';
}

export function createPkcePair(): PkcePair {
  const codeVerifier = generateCodeVerifier();
  return {
    codeVerifier,
    codeChallenge: codeChallengeS256(codeVerifier),
    codeChallengeMethod: 'S256',
  };
}

/** Opaque random value for OAuth `state` (24 bytes, 32 base64url characters). */
export function generateState(byteLength = 24): string {
  if (!Number.isInteger(byteLength) || byteLength < 16 || byteLength > 96) {
    throw new RangeError('state byteLength must be an integer between 16 and 96');
  }
  return randomBytes(byteLength).toString('base64url');
}

/** Constant-time comparison of the OAuth state returned by the provider. */
export function verifyState(expected: string, received: string | null | undefined): boolean {
  if (expected.length === 0 || received === null || received === undefined) return false;
  const expectedBytes = Buffer.from(expected, 'utf8');
  const receivedBytes = Buffer.from(received, 'utf8');
  if (expectedBytes.length !== receivedBytes.length) return false;
  return timingSafeEqual(expectedBytes, receivedBytes);
}

/** Throws `invalid_state` when the OAuth callback state does not match. */
export function assertValidState(expected: string, received: string | null | undefined): void {
  if (!verifyState(expected, received)) {
    throw new ConnectorError('invalid_state', 'OAuth state does not match the stored value');
  }
}

export interface AuthorizationUrlInput {
  authorizeEndpoint: string;
  clientId: string;
  redirectUri: string;
  scopes: readonly string[];
  state: string;
  codeChallenge?: string;
}

/** Builds an OAuth 2 authorization-code URL, with PKCE S256 when a challenge is given. */
export function buildAuthorizationUrl(input: AuthorizationUrlInput): string {
  const url = new URL(input.authorizeEndpoint);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', input.clientId);
  url.searchParams.set('redirect_uri', input.redirectUri);
  url.searchParams.set('scope', input.scopes.join(' '));
  url.searchParams.set('state', input.state);
  if (input.codeChallenge !== undefined && input.codeChallenge.length > 0) {
    url.searchParams.set('code_challenge', input.codeChallenge);
    url.searchParams.set('code_challenge_method', 'S256');
  }
  return url.toString();
}
