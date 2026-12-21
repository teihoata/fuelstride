import { timingSafeEqual } from 'node:crypto';

import { Uuid, type MetricSample, type SleepSession, type Workout } from '@fuelstride/core';
import { z } from 'zod';

import { ConnectorError } from '../errors.js';
import { verifyHmacSha256 } from '../hmac.js';
import { HttpClient, type HttpClientOptions } from '../http.js';
import { buildAuthorizationUrl } from '../oauth.js';
import { parseProviderPayload } from '../parse.js';
import type {
  AuthorizeUrlParams,
  ExchangeCodeParams,
  HeaderBag,
  OAuthTokens,
  ProviderAdapter,
  ProviderFetchResult,
  ProviderTokens,
  WebhookEvent,
  WebhookRequest,
} from '../types.js';
import {
  mapOuraActivity,
  mapOuraDailyActivity,
  mapOuraDailyReadiness,
  mapOuraDailySleep,
  mapOuraHeartRate,
  mapOuraSleep,
  mapOuraVo2Max,
  mapOuraWorkout,
} from './mapping.js';
import {
  collectionSchema,
  OuraDailyActivitySchema,
  OuraDailyReadinessSchema,
  OuraDailySleepSchema,
  OuraDate,
  OuraHeartRateSchema,
  OuraSleepSchema,
  OuraTokenResponseSchema,
  OuraVo2MaxSchema,
  OuraWebhookEventSchema,
  OuraWorkoutSchema,
  type OuraTokenResponse,
} from './schemas.js';

export const OURA_AUTHORIZE_ENDPOINT = 'https://cloud.ouraring.com/oauth/authorize';
export const OURA_TOKEN_ENDPOINT = 'https://api.ouraring.com/oauth/token';
export const OURA_REVOKE_ENDPOINT = 'https://api.ouraring.com/oauth/revoke';
export const OURA_API_BASE = 'https://api.ouraring.com/v2/usercollection';
export const OURA_SCOPES = ['daily', 'heartrate', 'workout'] as const;
export const OURA_ENV_KEYS = ['OURA_CLIENT_ID', 'OURA_CLIENT_SECRET'] as const;

const DEFAULT_USER_AGENT = 'Fuelstride/0.0';
const DEFAULT_INITIAL_LOOKBACK_DAYS = 30;
const DEFAULT_MAX_PAGES = 50;

export interface OuraAdapterConfig extends HttpClientOptions {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  /** Verification token sent on the Oura webhook subscription handshake. */
  verificationToken?: string;
  /** Reuse a configured client (for example one backed by the fixture harness). */
  http?: HttpClient;
  userAgent?: string;
  initialLookbackDays?: number;
  maxPages?: number;
}

function utcDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addDays(date: string, days: number): string {
  const parsed = new Date(`${date}T00:00:00.000Z`);
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return parsed.toISOString().slice(0, 10);
}

function parseCursor(cursor: string): string {
  const result = OuraDate.safeParse(cursor);
  if (!result.success) {
    throw new ConnectorError('invalid_request', 'Oura cursor must be a YYYY-MM-DD date', {
      provider: 'oura',
    });
  }
  return result.data;
}

function dedupeBySourceRecordId<T extends { sourceRecordId: string }>(records: readonly T[]): T[] {
  const byRecordId = new Map<string, T>();
  for (const record of records) byRecordId.set(record.sourceRecordId, record);
  return [...byRecordId.values()];
}

function getHeader(headers: HeaderBag, name: string): string | undefined {
  if (headers instanceof Headers) return headers.get(name) ?? undefined;
  const target = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target) return value;
  }
  return undefined;
}

function safeStringEqual(left: string | undefined, right: string | undefined): boolean {
  if (left === undefined || right === undefined || left.length === 0 || right.length === 0) {
    return false;
  }
  const leftBytes = Buffer.from(left, 'utf8');
  const rightBytes = Buffer.from(right, 'utf8');
  return leftBytes.length === rightBytes.length && timingSafeEqual(leftBytes, rightBytes);
}

async function fetchCollection<T>(
  http: HttpClient,
  headers: Record<string, string>,
  path: string,
  baseQuery: Record<string, string>,
  itemSchema: z.ZodType<T>,
  maxPages: number,
): Promise<T[]> {
  const items: T[] = [];
  let nextToken: string | undefined;
  let page = 0;
  for (;;) {
    if (page >= maxPages) {
      throw new ConnectorError(
        'invalid_response',
        `Oura ${path} exceeded ${String(maxPages)} pages`,
        {
          provider: 'oura',
        },
      );
    }
    const query: Record<string, string | undefined> = { ...baseQuery };
    if (nextToken !== undefined) query.next_token = nextToken;
    const response = await http.request({ url: `${OURA_API_BASE}${path}`, headers, query });
    const parsed = parseProviderPayload(
      collectionSchema(itemSchema),
      response.body,
      `Oura ${path} response`,
      'oura',
    );
    items.push(...parsed.data);
    nextToken = parsed.next_token ?? undefined;
    page += 1;
    if (nextToken === undefined) return items;
  }
}

/**
 * Oura API v2 adapter: OAuth 2 with PKCE, single-use rotating refresh tokens,
 * and incremental sync over sleep, daily sleep, daily readiness, daily
 * activity, heart rate, workouts and VO2 max.
 */
export function createOuraAdapter(config: OuraAdapterConfig): ProviderAdapter {
  if (
    config.clientId.trim().length === 0 ||
    config.clientSecret.trim().length === 0 ||
    config.redirectUri.trim().length === 0
  ) {
    throw new ConnectorError(
      'missing_configuration',
      'Oura adapter requires clientId, clientSecret and redirectUri',
      { provider: 'oura' },
    );
  }
  const now = config.now ?? (() => new Date());
  const http =
    config.http ??
    new HttpClient({
      fetch: config.fetch,
      sleep: config.sleep,
      timeoutMs: config.timeoutMs,
      maxRetries: config.maxRetries,
      retryBaseMs: config.retryBaseMs,
      retryMaxMs: config.retryMaxMs,
      now: config.now,
      random: config.random,
      provider: 'oura',
    });
  const userAgent = config.userAgent ?? DEFAULT_USER_AGENT;
  const initialLookbackDays = config.initialLookbackDays ?? DEFAULT_INITIAL_LOOKBACK_DAYS;
  const maxPages = config.maxPages ?? DEFAULT_MAX_PAGES;

  function tokensFromResponse(
    payload: OuraTokenResponse,
    requireRefreshToken: boolean,
  ): OAuthTokens {
    if (requireRefreshToken && payload.refresh_token === undefined) {
      throw new ConnectorError(
        'invalid_response',
        'Oura token refresh response did not include a new refresh token',
        { provider: 'oura' },
      );
    }
    const tokens: OAuthTokens = {
      accessToken: payload.access_token,
      tokenType: payload.token_type,
    };
    if (payload.refresh_token !== undefined) tokens.refreshToken = payload.refresh_token;
    if (payload.expires_in !== undefined) {
      tokens.expiresAt = new Date(now().getTime() + payload.expires_in * 1000).toISOString();
    }
    if (payload.scope !== undefined) tokens.scope = payload.scope;
    return tokens;
  }

  async function requestTokens(
    form: Record<string, string>,
    label: string,
    requireRefreshToken = false,
  ): Promise<OAuthTokens> {
    try {
      const response = await http.request({
        method: 'POST',
        url: OURA_TOKEN_ENDPOINT,
        headers: { 'User-Agent': userAgent, Accept: 'application/json' },
        form,
      });
      const payload = parseProviderPayload(OuraTokenResponseSchema, response.body, label, 'oura');
      return tokensFromResponse(payload, requireRefreshToken);
    } catch (error) {
      if (
        error instanceof ConnectorError &&
        error.code === 'provider_rejected' &&
        error.status !== undefined &&
        error.status >= 400 &&
        error.status < 500
      ) {
        throw new ConnectorError(
          'auth_expired',
          `Oura rejected the token request (${String(error.status)})`,
          { provider: 'oura', status: error.status, cause: error },
        );
      }
      throw error;
    }
  }

  function webhookHeaders(): Record<string, string> {
    return {
      'User-Agent': userAgent,
      Accept: 'application/json',
    };
  }

  type VerifiedWebhook =
    | { ok: true; kind: 'challenge'; challenge: string }
    | { ok: true; kind: 'event' }
    | { ok: false };

  function verifyOuraWebhook(request: WebhookRequest): VerifiedWebhook {
    const method = request.method.toUpperCase();
    if (method === 'GET') {
      const challenge = request.query?.challenge;
      const receivedToken = request.query?.verification_token;
      if (
        challenge === undefined ||
        challenge.length === 0 ||
        !safeStringEqual(config.verificationToken, receivedToken)
      ) {
        return { ok: false };
      }
      return { ok: true, kind: 'challenge', challenge };
    }
    if (method !== 'POST') return { ok: false };
    const signature = getHeader(request.headers, 'x-oura-signature');
    const timestamp = getHeader(request.headers, 'x-oura-timestamp');
    if (signature === undefined || timestamp === undefined) return { ok: false };
    const payload =
      typeof request.rawBody === 'string'
        ? `${timestamp}${request.rawBody}`
        : Buffer.concat([Buffer.from(timestamp, 'utf8'), Buffer.from(request.rawBody)]);
    const valid = verifyHmacSha256({
      secret: config.clientSecret,
      payload,
      signature,
      encoding: 'hex',
    });
    return valid ? { ok: true, kind: 'event' } : { ok: false };
  }

  function verifyWebhook(request: WebhookRequest): boolean {
    return verifyOuraWebhook(request).ok;
  }

  function parseWebhook(request: WebhookRequest): WebhookEvent {
    const verified = verifyOuraWebhook(request);
    if (!verified.ok) {
      throw new ConnectorError('invalid_webhook', 'Oura webhook verification failed', {
        provider: 'oura',
      });
    }
    if (verified.kind === 'challenge') {
      return { provider: 'oura', kind: 'challenge', challenge: verified.challenge };
    }
    const text =
      typeof request.rawBody === 'string'
        ? request.rawBody
        : new TextDecoder().decode(request.rawBody);
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch (error) {
      throw new ConnectorError('invalid_webhook', 'Oura webhook body is not valid JSON', {
        provider: 'oura',
        cause: error,
      });
    }
    const result = OuraWebhookEventSchema.safeParse(parsed);
    if (!result.success) {
      throw new ConnectorError('invalid_webhook', 'Oura webhook payload is invalid', {
        provider: 'oura',
      });
    }
    const payload = result.data;
    return {
      provider: 'oura',
      kind: 'data_change',
      eventType: payload.event_type,
      dataType: payload.data_type,
      objectId: payload.object_id,
      eventTime: new Date(payload.event_time).toISOString(),
      ...(payload.user_id === undefined ? {} : { providerUserId: payload.user_id }),
    };
  }

  return {
    id: 'oura',
    displayName: 'Oura',

    authorizeUrl(params: AuthorizeUrlParams): string {
      return buildAuthorizationUrl({
        authorizeEndpoint: OURA_AUTHORIZE_ENDPOINT,
        clientId: config.clientId,
        redirectUri: params.redirectUri ?? config.redirectUri,
        scopes: params.scopes ?? OURA_SCOPES,
        state: params.state,
        ...(params.codeChallenge === undefined ? {} : { codeChallenge: params.codeChallenge }),
      });
    },

    async exchangeCode(params: ExchangeCodeParams): Promise<OAuthTokens> {
      const form: Record<string, string> = {
        grant_type: 'authorization_code',
        code: params.code,
        redirect_uri: params.redirectUri ?? config.redirectUri,
        client_id: config.clientId,
        client_secret: config.clientSecret,
      };
      if (params.codeVerifier !== undefined) form.code_verifier = params.codeVerifier;
      return requestTokens(form, 'Oura token exchange');
    },

    async refreshTokens(tokens: ProviderTokens): Promise<ProviderTokens> {
      if (tokens.refreshToken === undefined || tokens.refreshToken.length === 0) {
        throw new ConnectorError('auth_expired', 'Oura connection has no refresh token', {
          provider: 'oura',
        });
      }
      const refreshed = await requestTokens(
        {
          grant_type: 'refresh_token',
          refresh_token: tokens.refreshToken,
          client_id: config.clientId,
          client_secret: config.clientSecret,
        },
        'Oura token refresh',
        true,
      );
      return { ...refreshed, userId: tokens.userId };
    },

    async revoke(tokens: ProviderTokens): Promise<void> {
      await http.request({
        url: OURA_REVOKE_ENDPOINT,
        headers: webhookHeaders(),
        query: { access_token: tokens.accessToken },
      });
    },

    async fetchSince(tokens: ProviderTokens, cursor: string | null): Promise<ProviderFetchResult> {
      const userId = parseProviderPayload(Uuid, tokens.userId, 'tokens.userId', 'oura');
      const today = utcDate(now());
      const since = cursor === null ? addDays(today, -initialLookbackDays) : parseCursor(cursor);
      const headers = {
        Authorization: `Bearer ${tokens.accessToken}`,
        'User-Agent': userAgent,
        Accept: 'application/json',
      };
      const dateQuery = { start_date: since, end_date: today };
      const dateTimeQuery = {
        start_datetime: `${since}T00:00:00Z`,
        end_datetime: `${today}T23:59:59Z`,
      };
      const sleepItems = await fetchCollection(
        http,
        headers,
        '/sleep',
        dateQuery,
        OuraSleepSchema,
        maxPages,
      );
      const dailySleepItems = await fetchCollection(
        http,
        headers,
        '/daily_sleep',
        dateQuery,
        OuraDailySleepSchema,
        maxPages,
      );
      const dailyReadinessItems = await fetchCollection(
        http,
        headers,
        '/daily_readiness',
        dateQuery,
        OuraDailyReadinessSchema,
        maxPages,
      );
      const dailyActivityItems = await fetchCollection(
        http,
        headers,
        '/daily_activity',
        dateQuery,
        OuraDailyActivitySchema,
        maxPages,
      );
      const heartRateItems = await fetchCollection(
        http,
        headers,
        '/heartrate',
        dateTimeQuery,
        OuraHeartRateSchema,
        maxPages,
      );
      const workoutItems = await fetchCollection(
        http,
        headers,
        '/workout',
        dateQuery,
        OuraWorkoutSchema,
        maxPages,
      );
      // Oura's v2 docs and OpenAPI schema spell this path `/vO2_max` (capital O2).
      const vo2MaxItems = await fetchCollection(
        http,
        headers,
        '/vO2_max',
        dateQuery,
        OuraVo2MaxSchema,
        maxPages,
      );

      const sleepSessions: SleepSession[] = [];
      const samples: MetricSample[] = [];
      for (const item of sleepItems) {
        const mapped = mapOuraSleep(item, userId);
        if (mapped.sleepSession !== undefined) sleepSessions.push(mapped.sleepSession);
        samples.push(...mapped.samples);
      }
      for (const item of dailySleepItems) samples.push(...mapOuraDailySleep(item, userId));
      for (const item of dailyReadinessItems) {
        samples.push(...mapOuraDailyReadiness(item, userId));
      }
      for (const item of dailyActivityItems) {
        samples.push(...mapOuraDailyActivity(item, userId));
      }
      for (const item of heartRateItems) samples.push(mapOuraHeartRate(item, userId));
      const workouts: Workout[] = workoutItems.map((item) => mapOuraWorkout(item, userId));
      for (const item of vo2MaxItems) samples.push(mapOuraVo2Max(item, userId));

      return {
        workouts: dedupeBySourceRecordId(workouts),
        samples: dedupeBySourceRecordId(samples),
        sleepSessions: dedupeBySourceRecordId(sleepSessions),
        nextCursor: today,
      };
    },

    verifyWebhook,
    parseWebhook,
  };
}

export { mapOuraActivity };
