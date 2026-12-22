/**
 * Google's OpenID Connect authorization code flow for web server apps, with PKCE.
 * https://developers.google.com/identity/openid-connect/openid-connect
 * Endpoints are those of https://accounts.google.com/.well-known/openid-configuration.
 */
import { createRemoteJWKSet, customFetch, errors, jwtVerify } from 'jose';
import { z } from 'zod';

export const GOOGLE_AUTHORIZATION_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
export const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
export const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];

const REQUEST_TIMEOUT_MS = 10_000;
const CLOCK_TOLERANCE_SECONDS = 30;

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

export interface GoogleClientSettings {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export interface GoogleIdentity {
  sub: string;
  email: string;
  emailVerified: boolean;
}

/** A failed sign-in. `reason` is a fixed word, safe to log. */
export class GoogleSignInError extends Error {
  constructor(readonly reason: string) {
    super(`Google sign-in failed: ${reason}`);
    this.name = 'GoogleSignInError';
  }
}

const TokenResponseSchema = z.object({ id_token: z.string().min(1) });

const ClaimsSchema = z.object({
  sub: z.string().min(1).max(255),
  email: z.string().min(3),
  // Google documents a boolean, and its own example shows the string "true".
  email_verified: z.union([z.boolean(), z.enum(['true', 'false'])]).optional(),
  nonce: z.string(),
  azp: z.string().optional(),
});

export function createGoogleClient(settings: GoogleClientSettings, fetchImpl: FetchLike) {
  const keys = createRemoteJWKSet(new URL(GOOGLE_JWKS_URL), {
    [customFetch]: fetchImpl,
    timeoutDuration: REQUEST_TIMEOUT_MS,
  });

  function authorizationUrl(input: {
    state: string;
    nonce: string;
    codeChallenge: string;
  }): string {
    const url = new URL(GOOGLE_AUTHORIZATION_URL);
    url.search = new URLSearchParams({
      client_id: settings.clientId,
      redirect_uri: settings.redirectUri,
      response_type: 'code',
      scope: 'openid email',
      state: input.state,
      nonce: input.nonce,
      code_challenge: input.codeChallenge,
      code_challenge_method: 'S256',
      prompt: 'select_account',
    }).toString();
    return url.toString();
  }

  async function requestIdToken(code: string, codeVerifier: string): Promise<string> {
    let response: Response;
    let body: unknown;
    try {
      response = await fetchImpl(GOOGLE_TOKEN_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code,
          code_verifier: codeVerifier,
          client_id: settings.clientId,
          client_secret: settings.clientSecret,
          redirect_uri: settings.redirectUri,
        }).toString(),
        redirect: 'error',
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      body = await response.json();
    } catch {
      throw new GoogleSignInError('token_endpoint_unreachable');
    }
    if (!response.ok) throw new GoogleSignInError('token_request_refused');
    const parsed = TokenResponseSchema.safeParse(body);
    if (!parsed.success) throw new GoogleSignInError('token_response_invalid');
    return parsed.data.id_token;
  }

  /** Trades the authorization code for a verified identity. No Google token is kept. */
  async function identify(input: {
    code: string;
    codeVerifier: string;
    nonce: string;
    now: Date;
  }): Promise<GoogleIdentity> {
    const idToken = await requestIdToken(input.code, input.codeVerifier);
    let payload: unknown;
    try {
      const verified = await jwtVerify(idToken, keys, {
        algorithms: ['RS256'],
        issuer: GOOGLE_ISSUERS,
        audience: settings.clientId,
        requiredClaims: ['exp', 'iat', 'sub'],
        clockTolerance: CLOCK_TOLERANCE_SECONDS,
        currentDate: input.now,
      });
      payload = verified.payload;
    } catch (error) {
      throw new GoogleSignInError(
        error instanceof errors.JOSEError ? error.code : 'keys_unavailable',
      );
    }
    const claims = ClaimsSchema.safeParse(payload);
    if (!claims.success) throw new GoogleSignInError('claims_invalid');
    const { sub, email, nonce, azp, email_verified: verified } = claims.data;
    if (nonce !== input.nonce) throw new GoogleSignInError('nonce_mismatch');
    if (azp !== undefined && azp !== settings.clientId) {
      throw new GoogleSignInError('authorized_party_mismatch');
    }
    return { sub, email, emailVerified: verified === true || verified === 'true' };
  }

  return { authorizationUrl, identify };
}
