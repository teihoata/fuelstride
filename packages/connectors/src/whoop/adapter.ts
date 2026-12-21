import { randomBytes } from 'node:crypto';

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
  WebhookEventType,
  WebhookRequest,
} from '../types.js';
import {
  mapWhoopCycle,
  mapWhoopRecovery,
  mapWhoopSleep,
  mapWhoopWorkout,
  type SleepWindow,
} from './mapping.js';
import {
  WhoopDateTime,
  whoopCollectionSchema,
  WhoopCycleSchema,
  WhoopRecoverySchema,
  WhoopSleepSchema,
  WhoopTokenResponseSchema,
  WhoopWebhookSchema,
  WhoopWorkoutSchema,
  type WhoopTokenResponse,
} from './schemas.js';

export const WHOOP_AUTHORIZE_ENDPOINT = 'https://api.prod.whoop.com/oauth/oauth2/auth';
export const WHOOP_TOKEN_ENDPOINT = 'https://api.prod.whoop.com/oauth/oauth2/token';
export const WHOOP_API_BASE = 'https://api.prod.whoop.com';
export const WHOOP_REVOKE_ENDPOINT = 'https://api.prod.whoop.com/v2/user/access';
export const WHOOP_SCOPES = [
  'read:recovery',
  'read:cycles',
  'read:workout',
  'read:sleep',
  'read:profile',
  'read:body_measurement',
  'offline',
] as const;
export const WHOOP_ENV_KEYS = ['WHOOP_CLIENT_ID', 'WHOOP_CLIENT_SECRET'] as const;
export const WHOOP_STATE_LENGTH = 8;

const DEFAULT_USER_AGENT = 'Fuelstride/0.0';
const DEFAULT_INITIAL_LOOKBACK_DAYS = 30;
const DEFAULT_MAX_PAGES = 50;
const PAGE_LIMIT = 25;

export interface WhoopAdapterConfig extends HttpClientOptions {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  /** Reuse a configured client (for example one backed by the fixture harness). */
  http?: HttpClient;
  userAgent?: string;
  initialLookbackDays?: number;
  maxPages?: number;
}

/** WHOOP requires OAuth `state` to be exactly eight characters long. */
export function generateWhoopState(): string {
  return randomBytes(6).toString('base64url');
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}

function parseCursor(cursor: string): string {
  const result = WhoopDateTime.safeParse(cursor);
  if (!result.success) {
    throw new ConnectorError(
      'invalid_request',
      'WHOOP cursor must be an ISO 8601 timestamp with an offset or Z',
      { provider: 'whoop' },
    );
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

async function fetchCollection<T>(
  http: HttpClient,
  headers: Record<string, string>,
  path: string,
  baseQuery: Record<string, string | number>,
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
        `WHOOP ${path} exceeded ${String(maxPages)} pages`,
        { provider: 'whoop' },
      );
    }
    const query: Record<string, string | number | undefined> = { ...baseQuery };
    if (nextToken !== undefined) query.nextToken = nextToken;
    const response = await http.request({
      url: `${WHOOP_API_BASE}${path}`,
      headers,
      query,
    });
    const parsed = parseProviderPayload(
      whoopCollectionSchema(itemSchema),
      response.body,
      `WHOOP ${path} response`,
      'whoop',
    );
    items.push(...parsed.records);
    nextToken = parsed.next_token ?? undefined;
    page += 1;
    if (nextToken === undefined) return items;
  }
}

/**
 * WHOOP API v2 adapter: OAuth 2 with the eight-character state rule, rotating
 * refresh tokens, HMAC-signed webhooks, and incremental sync over cycles,
 * recoveries, sleeps and workouts.
 */
export function createWhoopAdapter(config: WhoopAdapterConfig): ProviderAdapter {
  if (
    config.clientId.trim().length === 0 ||
    config.clientSecret.trim().length === 0 ||
    config.redirectUri.trim().length === 0
  ) {
    throw new ConnectorError(
      'missing_configuration',
      'WHOOP adapter requires clientId, clientSecret and redirectUri',
      { provider: 'whoop' },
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
      provider: 'whoop',
    });
  const userAgent = config.userAgent ?? DEFAULT_USER_AGENT;
  const initialLookbackDays = config.initialLookbackDays ?? DEFAULT_INITIAL_LOOKBACK_DAYS;
  const maxPages = config.maxPages ?? DEFAULT_MAX_PAGES;

  function tokensFromResponse(
    payload: WhoopTokenResponse,
    requireRefreshToken: boolean,
  ): OAuthTokens {
    if (requireRefreshToken && payload.refresh_token === undefined) {
      throw new ConnectorError(
        'invalid_response',
        'WHOOP token refresh response did not include a new refresh token',
        { provider: 'whoop' },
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
        url: WHOOP_TOKEN_ENDPOINT,
        headers: {
          'User-Agent': userAgent,
          Accept: 'application/json',
        },
        form,
      });
      const payload = parseProviderPayload(WhoopTokenResponseSchema, response.body, label, 'whoop');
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
          `WHOOP rejected the token request (${String(error.status)})`,
          { provider: 'whoop', status: error.status, cause: error },
        );
      }
      throw error;
    }
  }

  function verifyWhoopWebhook(request: WebhookRequest): {
    ok: boolean;
    timestamp?: string;
  } {
    if (request.method.toUpperCase() !== 'POST') return { ok: false };
    const signature = getHeader(request.headers, 'x-whoop-signature');
    const timestamp = getHeader(request.headers, 'x-whoop-signature-timestamp');
    if (signature === undefined || timestamp === undefined) return { ok: false };
    const payload =
      typeof request.rawBody === 'string'
        ? Buffer.concat([Buffer.from(timestamp, 'utf8'), Buffer.from(request.rawBody, 'utf8')])
        : Buffer.concat([Buffer.from(timestamp, 'utf8'), Buffer.from(request.rawBody)]);
    const valid = verifyHmacSha256({
      secret: config.clientSecret,
      payload,
      signature,
      encoding: 'base64',
    });
    return valid ? { ok: true, timestamp } : { ok: false };
  }

  function verifyWebhook(request: WebhookRequest): boolean {
    return verifyWhoopWebhook(request).ok;
  }

  function parseWebhook(request: WebhookRequest): WebhookEvent {
    const verified = verifyWhoopWebhook(request);
    if (!verified.ok || verified.timestamp === undefined) {
      throw new ConnectorError('invalid_webhook', 'WHOOP webhook verification failed', {
        provider: 'whoop',
      });
    }
    const text =
      typeof request.rawBody === 'string'
        ? request.rawBody
        : new TextDecoder().decode(request.rawBody);
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch (error) {
      throw new ConnectorError('invalid_webhook', 'WHOOP webhook body is not valid JSON', {
        provider: 'whoop',
        cause: error,
      });
    }
    const result = WhoopWebhookSchema.safeParse(parsed);
    if (!result.success) {
      throw new ConnectorError('invalid_webhook', 'WHOOP webhook payload is invalid', {
        provider: 'whoop',
      });
    }
    const payload = result.data;
    const [dataType = '', action = ''] = payload.type.split('.');
    const eventType: WebhookEventType = action === 'deleted' ? 'delete' : 'update';
    const timestampMs = Number(verified.timestamp);
    if (!Number.isFinite(timestampMs)) {
      throw new ConnectorError(
        'invalid_webhook',
        'WHOOP webhook timestamp header is not a millisecond value',
        { provider: 'whoop' },
      );
    }
    return {
      provider: 'whoop',
      kind: 'data_change',
      eventType,
      dataType,
      objectId: String(payload.id),
      eventTime: new Date(timestampMs).toISOString(),
      providerUserId: String(payload.user_id),
    };
  }

  return {
    id: 'whoop',
    displayName: 'WHOOP',

    authorizeUrl(params: AuthorizeUrlParams): string {
      if (params.state.length !== WHOOP_STATE_LENGTH) {
        throw new ConnectorError(
          'invalid_request',
          `WHOOP OAuth state must be exactly ${String(WHOOP_STATE_LENGTH)} characters`,
          { provider: 'whoop' },
        );
      }
      return buildAuthorizationUrl({
        authorizeEndpoint: WHOOP_AUTHORIZE_ENDPOINT,
        clientId: config.clientId,
        redirectUri: params.redirectUri ?? config.redirectUri,
        scopes: params.scopes ?? WHOOP_SCOPES,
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
      return requestTokens(form, 'WHOOP token exchange');
    },

    async refreshTokens(tokens: ProviderTokens): Promise<ProviderTokens> {
      if (tokens.refreshToken === undefined || tokens.refreshToken.length === 0) {
        throw new ConnectorError('auth_expired', 'WHOOP connection has no refresh token', {
          provider: 'whoop',
        });
      }
      const refreshed = await requestTokens(
        {
          grant_type: 'refresh_token',
          refresh_token: tokens.refreshToken,
          client_id: config.clientId,
          client_secret: config.clientSecret,
          scope: 'offline',
        },
        'WHOOP token refresh',
        true,
      );
      const merged: ProviderTokens = { ...refreshed, userId: tokens.userId };
      if (tokens.providerUserId !== undefined) merged.providerUserId = tokens.providerUserId;
      return merged;
    },

    async revoke(tokens: ProviderTokens): Promise<void> {
      await http.request({
        method: 'DELETE',
        url: WHOOP_REVOKE_ENDPOINT,
        headers: {
          Authorization: `Bearer ${tokens.accessToken}`,
          'User-Agent': userAgent,
          Accept: 'application/json',
        },
      });
    },

    async fetchSince(tokens: ProviderTokens, cursor: string | null): Promise<ProviderFetchResult> {
      const userId = parseProviderPayload(Uuid, tokens.userId, 'tokens.userId', 'whoop');
      const end = now();
      const endIso = end.toISOString();
      const startIso =
        cursor === null ? addDays(end, -initialLookbackDays).toISOString() : parseCursor(cursor);
      const headers = {
        Authorization: `Bearer ${tokens.accessToken}`,
        'User-Agent': userAgent,
        Accept: 'application/json',
      };
      const baseQuery = { start: startIso, end: endIso, limit: PAGE_LIMIT };
      const cycleItems = await fetchCollection(
        http,
        headers,
        '/v2/cycle',
        baseQuery,
        WhoopCycleSchema,
        maxPages,
      );
      const recoveryItems = await fetchCollection(
        http,
        headers,
        '/v2/recovery',
        baseQuery,
        WhoopRecoverySchema,
        maxPages,
      );
      const sleepItems = await fetchCollection(
        http,
        headers,
        '/v2/activity/sleep',
        baseQuery,
        WhoopSleepSchema,
        maxPages,
      );
      const workoutItems = await fetchCollection(
        http,
        headers,
        '/v2/activity/workout',
        baseQuery,
        WhoopWorkoutSchema,
        maxPages,
      );

      const sleepSessions: SleepSession[] = [];
      const samples: MetricSample[] = [];
      const sleepWindows = new Map<string, SleepWindow>();
      for (const item of sleepItems) {
        const mapped = mapWhoopSleep(item, userId);
        sleepSessions.push(mapped.sleepSession);
        samples.push(...mapped.samples);
        sleepWindows.set(item.id, {
          startTime: mapped.sleepSession.startTime,
          endTime: mapped.sleepSession.endTime,
        });
      }
      for (const item of cycleItems) samples.push(...mapWhoopCycle(item, userId));
      for (const item of recoveryItems) {
        samples.push(...mapWhoopRecovery(item, userId, sleepWindows.get(item.sleep_id)));
      }
      const workouts: Workout[] = workoutItems.map((item) => mapWhoopWorkout(item, userId));

      return {
        workouts: dedupeBySourceRecordId(workouts),
        samples: dedupeBySourceRecordId(samples),
        sleepSessions: dedupeBySourceRecordId(sleepSessions),
        nextCursor: endIso,
      };
    },

    verifyWebhook,
    parseWebhook,
  };
}
