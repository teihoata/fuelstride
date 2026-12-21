import { timingSafeEqual } from 'node:crypto';

import { policyFor, Uuid, type SourcePolicy, type Workout } from '@fuelstride/core';
import { z } from 'zod';

import { ConnectorError } from '../errors.js';
import { HttpClient, type HttpClientOptions } from '../http.js';
import { buildAuthorizationUrl } from '../oauth.js';
import { parseProviderPayload } from '../parse.js';
import type {
  AuthorizeUrlParams,
  ExchangeCodeParams,
  OAuthTokens,
  ProviderAdapter,
  ProviderFetchResult,
  ProviderTokens,
  WebhookEvent,
  WebhookRequest,
} from '../types.js';
import {
  STRAVA_ACTIVITIES_ENDPOINT,
  STRAVA_AUTHORIZE_ENDPOINT,
  STRAVA_ENV_KEYS,
  STRAVA_POLICY_NOTE,
  STRAVA_PUSH_SUBSCRIPTIONS_ENDPOINT,
  STRAVA_REVOKE_ENDPOINT,
  STRAVA_SCOPES,
  STRAVA_TOKEN_ENDPOINT,
  stravaActivityEndpoint,
} from './endpoints.js';
import { mapStravaActivity } from './mapping.js';
import { parseStravaRateLimit, type StravaRateLimit } from './rateLimit.js';
import {
  StravaActivitySchema,
  StravaSubscriptionResponseSchema,
  StravaSubscriptionSchema,
  StravaTokenResponseSchema,
  StravaWebhookEventSchema,
  type StravaActivity,
  type StravaTokenResponse,
  type StravaWebhookEventPayload,
} from './schemas.js';

export { STRAVA_ENV_KEYS };

const DEFAULT_USER_AGENT = 'Fuelstride/0.0';
const DEFAULT_INITIAL_LOOKBACK_DAYS = 30;
const DEFAULT_MAX_PAGES = 20;
const DEFAULT_PER_PAGE = 100;
/** Re-read a short window before the cursor so late uploads are not missed. */
const LOOKBACK_OVERLAP_SECONDS = 3600;

export interface StravaAdapterConfig extends HttpClientOptions {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  /** `hub.verify_token` expected on the subscription handshake. */
  verifyToken?: string;
  /** Optional subscription id filter for push events. */
  subscriptionId?: number | string;
  /** Reuse a configured client (for example one backed by the fixture harness). */
  http?: HttpClient;
  userAgent?: string;
  initialLookbackDays?: number;
  maxPages?: number;
  perPage?: number;
}

export interface StravaAdapterMetadata {
  provider: 'strava';
  displayName: 'Strava';
  availability: 'operator_opt_in';
  policy: SourcePolicy;
  /** Strava API data is display only. */
  displayOnly: true;
  aiUse: 'forbidden';
  externalAgents: false;
  maxRetentionDays: 7;
  policyNote: string;
}

export const STRAVA_METADATA: StravaAdapterMetadata = {
  provider: 'strava',
  displayName: 'Strava',
  availability: 'operator_opt_in',
  policy: policyFor('strava'),
  displayOnly: true,
  aiUse: 'forbidden',
  externalAgents: false,
  maxRetentionDays: 7,
  policyNote: STRAVA_POLICY_NOTE,
};

export interface StravaFetchResult extends ProviderFetchResult {
  rateLimit: StravaRateLimit | null;
}

export interface StravaAdapter extends ProviderAdapter {
  readonly metadata: StravaAdapterMetadata;
  fetchSince(tokens: ProviderTokens, cursor: string | null): Promise<StravaFetchResult>;
  createWebhookSubscription(params: {
    callbackUrl: string;
    verifyToken?: string;
  }): Promise<{ id: number }>;
  getWebhookSubscription(): Promise<{ id: number } | null>;
  deleteWebhookSubscription(id: number): Promise<void>;
}

/** JSON body Strava expects when validating the callback URL. */
export function stravaChallengeResponse(challenge: string): Record<string, string> {
  return { 'hub.challenge': challenge };
}

function safeStringEqual(left: string | undefined, right: string | undefined): boolean {
  if (left === undefined || right === undefined || left.length === 0 || right.length === 0) {
    return false;
  }
  const leftBytes = Buffer.from(left, 'utf8');
  const rightBytes = Buffer.from(right, 'utf8');
  return leftBytes.length === rightBytes.length && timingSafeEqual(leftBytes, rightBytes);
}

function requestBodyText(rawBody: string | Uint8Array): string {
  return typeof rawBody === 'string' ? rawBody : new TextDecoder().decode(rawBody);
}

/**
 * Strava API v3 adapter: server-side OAuth code exchange with rotating refresh
 * tokens and `/oauth/revoke`, activities list and detail, the single webhook
 * subscription with the `hub.challenge` handshake, and rate-limit header
 * parsing. Strava data is display only: never used by AI, never served to
 * external agents, and retained for at most 7 days.
 */
export function createStravaAdapter(config: StravaAdapterConfig): StravaAdapter {
  if (
    config.clientId.trim().length === 0 ||
    config.clientSecret.trim().length === 0 ||
    config.redirectUri.trim().length === 0
  ) {
    throw new ConnectorError(
      'missing_configuration',
      'Strava adapter requires clientId, clientSecret and redirectUri',
      { provider: 'strava' },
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
      provider: 'strava',
    });
  const userAgent = config.userAgent ?? DEFAULT_USER_AGENT;
  const initialLookbackDays = config.initialLookbackDays ?? DEFAULT_INITIAL_LOOKBACK_DAYS;
  const maxPages = config.maxPages ?? DEFAULT_MAX_PAGES;
  const perPage = config.perPage ?? DEFAULT_PER_PAGE;
  const basicAuth = `Basic ${Buffer.from(`${config.clientId}:${config.clientSecret}`, 'utf8').toString('base64')}`;

  function tokensFromResponse(
    payload: StravaTokenResponse,
    requireRefreshToken: boolean,
  ): OAuthTokens {
    if (requireRefreshToken && payload.refresh_token === undefined) {
      throw new ConnectorError(
        'invalid_response',
        'Strava token response did not include a new refresh token',
        { provider: 'strava' },
      );
    }
    const tokens: OAuthTokens = {
      accessToken: payload.access_token,
      tokenType: payload.token_type ?? 'Bearer',
    };
    if (payload.refresh_token !== undefined) tokens.refreshToken = payload.refresh_token;
    if (payload.expires_at !== undefined) {
      tokens.expiresAt = new Date(payload.expires_at * 1000).toISOString();
    } else if (payload.expires_in !== undefined) {
      tokens.expiresAt = new Date(now().getTime() + payload.expires_in * 1000).toISOString();
    }
    if (payload.scope !== undefined) tokens.scope = payload.scope;
    if (payload.athlete !== undefined) tokens.providerUserId = String(payload.athlete.id);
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
        url: STRAVA_TOKEN_ENDPOINT,
        headers: { 'User-Agent': userAgent, Accept: 'application/json' },
        form,
      });
      const payload = parseProviderPayload(
        StravaTokenResponseSchema,
        response.body,
        label,
        'strava',
      );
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
          `Strava rejected the token request (${String(error.status)})`,
          { provider: 'strava', status: error.status, cause: error },
        );
      }
      throw error;
    }
  }

  type VerifiedStravaWebhook =
    | { ok: true; kind: 'challenge'; challenge: string }
    | { ok: true; kind: 'event'; payload: StravaWebhookEventPayload };

  function verifyStravaWebhook(request: WebhookRequest): VerifiedStravaWebhook | null {
    const method = request.method.toUpperCase();
    if (method === 'GET') {
      const mode = request.query?.['hub.mode'];
      const challenge = request.query?.['hub.challenge'];
      const verifyToken = request.query?.['hub.verify_token'];
      if (
        mode !== 'subscribe' ||
        challenge === undefined ||
        challenge.length === 0 ||
        !safeStringEqual(config.verifyToken, verifyToken)
      ) {
        return null;
      }
      return { ok: true, kind: 'challenge', challenge };
    }
    if (method !== 'POST') return null;
    let parsed: unknown;
    try {
      parsed = JSON.parse(requestBodyText(request.rawBody)) as unknown;
    } catch {
      return null;
    }
    const result = StravaWebhookEventSchema.safeParse(parsed);
    if (!result.success) return null;
    if (
      config.subscriptionId !== undefined &&
      String(result.data.subscription_id) !== String(config.subscriptionId)
    ) {
      return null;
    }
    return { ok: true, kind: 'event', payload: result.data };
  }

  function recordRateLimit(
    current: StravaRateLimit | null,
    headers: Headers,
  ): StravaRateLimit | null {
    const parsed = parseStravaRateLimit(headers);
    if (parsed.overall === null && parsed.read === null) return current;
    return parsed;
  }

  async function fetchActivityList(
    afterEpoch: number,
    headers: Record<string, string>,
  ): Promise<{ summaries: StravaActivity[]; rateLimit: StravaRateLimit | null }> {
    const summaries: StravaActivity[] = [];
    let rateLimit: StravaRateLimit | null = null;
    for (let page = 1; ; page += 1) {
      if (page > maxPages) {
        throw new ConnectorError(
          'invalid_response',
          `Strava activities exceeded ${String(maxPages)} pages`,
          { provider: 'strava' },
        );
      }
      const response = await http.request({
        url: STRAVA_ACTIVITIES_ENDPOINT,
        headers,
        query: { after: afterEpoch, page, per_page: perPage },
      });
      rateLimit = recordRateLimit(rateLimit, response.headers);
      const items = parseProviderPayload(
        z.array(StravaActivitySchema),
        response.body,
        `Strava activities page ${String(page)}`,
        'strava',
      );
      summaries.push(...items);
      if (items.length === 0 || items.length < perPage) return { summaries, rateLimit };
    }
  }

  async function createWebhookSubscription(params: {
    callbackUrl: string;
    verifyToken?: string;
  }): Promise<{ id: number }> {
    const verifyToken = params.verifyToken ?? config.verifyToken;
    if (verifyToken === undefined || verifyToken.length === 0) {
      throw new ConnectorError(
        'invalid_request',
        'Strava verifyToken is required to create a webhook subscription',
        { provider: 'strava' },
      );
    }
    const response = await http.request({
      method: 'POST',
      url: STRAVA_PUSH_SUBSCRIPTIONS_ENDPOINT,
      headers: { 'User-Agent': userAgent, Accept: 'application/json' },
      form: {
        client_id: config.clientId,
        client_secret: config.clientSecret,
        callback_url: params.callbackUrl,
        verify_token: verifyToken,
      },
    });
    const parsed = parseProviderPayload(
      StravaSubscriptionSchema,
      response.body,
      'Strava create push subscription',
      'strava',
    );
    return { id: parsed.id };
  }

  async function getWebhookSubscription(): Promise<{ id: number } | null> {
    try {
      const response = await http.request({
        url: STRAVA_PUSH_SUBSCRIPTIONS_ENDPOINT,
        headers: { 'User-Agent': userAgent, Accept: 'application/json' },
        query: { client_id: config.clientId, client_secret: config.clientSecret },
      });
      const parsed = parseProviderPayload(
        StravaSubscriptionResponseSchema,
        response.body,
        'Strava push subscription',
        'strava',
      );
      if (Array.isArray(parsed)) {
        const first = parsed[0];
        return first === undefined ? null : { id: first.id };
      }
      return { id: parsed.id };
    } catch (error) {
      if (
        error instanceof ConnectorError &&
        error.code === 'provider_rejected' &&
        error.status === 404
      ) {
        return null;
      }
      throw error;
    }
  }

  async function deleteWebhookSubscription(id: number): Promise<void> {
    await http.request({
      method: 'DELETE',
      url: `${STRAVA_PUSH_SUBSCRIPTIONS_ENDPOINT}/${String(id)}`,
      headers: { 'User-Agent': userAgent, Accept: 'application/json' },
      query: { client_id: config.clientId, client_secret: config.clientSecret },
    });
  }

  return {
    id: 'strava',
    displayName: 'Strava',
    metadata: STRAVA_METADATA,

    authorizeUrl(params: AuthorizeUrlParams): string {
      const url = new URL(
        buildAuthorizationUrl({
          authorizeEndpoint: STRAVA_AUTHORIZE_ENDPOINT,
          clientId: config.clientId,
          redirectUri: params.redirectUri ?? config.redirectUri,
          scopes: params.scopes ?? STRAVA_SCOPES,
          state: params.state,
        }),
      );
      url.searchParams.set('approval_prompt', 'auto');
      return url.toString();
    },

    async exchangeCode(params: ExchangeCodeParams): Promise<OAuthTokens> {
      return requestTokens(
        {
          grant_type: 'authorization_code',
          code: params.code,
          redirect_uri: params.redirectUri ?? config.redirectUri,
          client_id: config.clientId,
          client_secret: config.clientSecret,
        },
        'Strava token exchange',
      );
    },

    async refreshTokens(tokens: ProviderTokens): Promise<ProviderTokens> {
      if (tokens.refreshToken === undefined || tokens.refreshToken.length === 0) {
        throw new ConnectorError('auth_expired', 'Strava connection has no refresh token', {
          provider: 'strava',
        });
      }
      const refreshed = await requestTokens(
        {
          grant_type: 'refresh_token',
          refresh_token: tokens.refreshToken,
          client_id: config.clientId,
          client_secret: config.clientSecret,
        },
        'Strava token refresh',
        true,
      );
      const result: ProviderTokens = { ...refreshed, userId: tokens.userId };
      if (result.providerUserId === undefined && tokens.providerUserId !== undefined) {
        result.providerUserId = tokens.providerUserId;
      }
      return result;
    },

    async revoke(tokens: ProviderTokens): Promise<void> {
      const refreshToken = tokens.refreshToken;
      const useRefresh = refreshToken !== undefined && refreshToken.length > 0;
      await http.request({
        method: 'POST',
        url: STRAVA_REVOKE_ENDPOINT,
        headers: {
          Authorization: basicAuth,
          'User-Agent': userAgent,
          Accept: 'application/json',
        },
        form: {
          token: useRefresh ? refreshToken : tokens.accessToken,
          token_type_hint: useRefresh ? 'refresh_token' : 'access_token',
        },
      });
    },

    async fetchSince(tokens: ProviderTokens, cursor: string | null): Promise<StravaFetchResult> {
      const userId = parseProviderPayload(Uuid, tokens.userId, 'tokens.userId', 'strava');
      const end = now();
      let afterEpoch: number;
      if (cursor === null) {
        afterEpoch = Math.floor(end.getTime() / 1000) - initialLookbackDays * 86_400;
      } else {
        if (!/^\d+$/.test(cursor)) {
          throw new ConnectorError('invalid_request', 'Strava cursor must be Unix epoch seconds', {
            provider: 'strava',
          });
        }
        const cursorEpoch = Number(cursor);
        if (!Number.isSafeInteger(cursorEpoch)) {
          throw new ConnectorError('invalid_request', 'Strava cursor must be Unix epoch seconds', {
            provider: 'strava',
          });
        }
        afterEpoch = Math.max(0, cursorEpoch - LOOKBACK_OVERLAP_SECONDS);
      }
      const nextCursor = String(Math.floor(end.getTime() / 1000));
      const headers = {
        Authorization: `Bearer ${tokens.accessToken}`,
        'User-Agent': userAgent,
        Accept: 'application/json',
      };
      const list = await fetchActivityList(afterEpoch, headers);
      let rateLimit = list.rateLimit;
      const workouts: Workout[] = [];
      const seen = new Set<string>();
      for (const summary of list.summaries) {
        const id = String(summary.id);
        if (seen.has(id)) continue;
        seen.add(id);
        const response = await http.request({
          url: stravaActivityEndpoint(id),
          headers,
        });
        rateLimit = recordRateLimit(rateLimit, response.headers);
        const detail = parseProviderPayload(
          StravaActivitySchema,
          response.body,
          `Strava activity ${id}`,
          'strava',
        );
        workouts.push(mapStravaActivity(detail, userId));
      }
      return {
        workouts,
        samples: [],
        sleepSessions: [],
        nextCursor,
        rateLimit,
      };
    },

    verifyWebhook(request: WebhookRequest): boolean {
      return verifyStravaWebhook(request) !== null;
    },

    parseWebhook(request: WebhookRequest): WebhookEvent {
      const verified = verifyStravaWebhook(request);
      if (verified === null) {
        throw new ConnectorError('invalid_webhook', 'Strava webhook verification failed', {
          provider: 'strava',
        });
      }
      if (verified.kind === 'challenge') {
        return { provider: 'strava', kind: 'challenge', challenge: verified.challenge };
      }
      const payload = verified.payload;
      const eventTime = new Date(payload.event_time * 1000).toISOString();
      const providerUserId = String(payload.owner_id);
      const objectId = String(payload.object_id);
      const deauthorized =
        payload.object_type === 'athlete' &&
        payload.aspect_type === 'update' &&
        (payload.updates?.authorized === 'false' || payload.updates?.authorized === false);
      return {
        provider: 'strava',
        kind: 'data_change',
        eventType: deauthorized ? 'delete' : payload.aspect_type,
        dataType: payload.object_type,
        objectId: payload.object_type === 'athlete' ? providerUserId : objectId,
        eventTime,
        providerUserId,
      };
    },

    createWebhookSubscription,
    getWebhookSubscription,
    deleteWebhookSubscription,
  };
}
