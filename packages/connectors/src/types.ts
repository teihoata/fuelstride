import type { MetricSample, SleepSession, Workout } from '@fuelstride/core';

/** Cloud providers Fuelstride can connect to (the non-store `SourceId` values). */
export const PROVIDER_IDS = [
  'oura',
  'whoop',
  'polar',
  'withings',
  'google_health',
  'garmin',
  'strava',
] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];

export interface OAuthTokens {
  accessToken: string;
  /** Oura and Withings rotate this on every refresh; always replace the stored value. */
  refreshToken?: string;
  /** Provider-side user identifier when the provider returns one (Withings `userid`, Polar `x_user_id`, Strava athlete id, Garmin API user id). */
  providerUserId?: string;
  tokenType: string;
  /** ISO 8601 UTC timestamp; absent when the provider does not say. */
  expiresAt?: string;
  scope?: string;
}

/**
 * Tokens for a connection, tagged with the Fuelstride user they belong to so
 * fetched records can be stamped with `userId`.
 */
export interface ProviderTokens extends OAuthTokens {
  userId: string;
}

export interface AuthorizeUrlParams {
  state: string;
  codeChallenge?: string;
  redirectUri?: string;
  scopes?: readonly string[];
}

export interface ExchangeCodeParams {
  code: string;
  codeVerifier?: string;
  redirectUri?: string;
}

export interface ProviderFetchResult {
  workouts: Workout[];
  samples: MetricSample[];
  sleepSessions: SleepSession[];
  /** Opaque cursor for the next `fetchSince` call; `null` when there is none. */
  nextCursor: string | null;
}

export type HeaderBag = Headers | Readonly<Record<string, string | undefined>>;

export interface WebhookRequest {
  method: string;
  headers: HeaderBag;
  /** The exact raw request body; never a re-serialised parsed object. */
  rawBody: string | Uint8Array;
  query?: Readonly<Record<string, string | undefined>>;
}

export type WebhookEventType = 'create' | 'update' | 'delete';

export type WebhookEvent =
  | {
      provider: ProviderId;
      kind: 'challenge';
      challenge: string;
    }
  | {
      provider: ProviderId;
      kind: 'data_change';
      eventType: WebhookEventType;
      dataType: string;
      objectId: string;
      eventTime: string;
      providerUserId?: string;
    };

/**
 * One cloud provider. `authorizeUrl`, `exchangeCode`, `refreshTokens`, `revoke`
 * and `fetchSince` are required; webhook helpers are present only on providers
 * that deliver webhooks.
 */
export interface ProviderAdapter {
  readonly id: ProviderId;
  readonly displayName: string;
  authorizeUrl(params: AuthorizeUrlParams): string;
  exchangeCode(params: ExchangeCodeParams): Promise<OAuthTokens>;
  refreshTokens(tokens: ProviderTokens): Promise<ProviderTokens>;
  revoke(tokens: ProviderTokens): Promise<void>;
  fetchSince(tokens: ProviderTokens, cursor: string | null): Promise<ProviderFetchResult>;
  verifyWebhook?(request: WebhookRequest): boolean;
  parseWebhook?(request: WebhookRequest): WebhookEvent;
}
