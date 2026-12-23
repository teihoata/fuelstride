import { timingSafeEqual } from 'node:crypto';

import { IsoDateTime, policyFor, Uuid, type SourcePolicy } from '@fuelstride/core';
import { z } from 'zod';

import { ConnectorError } from '../errors.js';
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
  GARMIN_AUTHORIZE_ENDPOINT,
  GARMIN_ENV_KEYS,
  GARMIN_PULL_ENDPOINTS,
  GARMIN_PULL_WINDOW_PARAMS,
  GARMIN_SCOPES,
  GARMIN_TOKEN_ENDPOINT,
  GARMIN_USER_ID_ENDPOINT,
  GARMIN_USER_REGISTRATION_ENDPOINT,
} from './endpoints.js';
import { PERSONAL_KEY_SCOPE } from './personal/scope.js';
import { GARMIN_ATTRIBUTION, mapGarminPayload, type GarminRecordSet } from './mapping.js';
import {
  GarminActivitySchema,
  GarminBodyCompSchema,
  GarminDailySchema,
  GarminHrvSchema,
  GarminPushPayloadSchema,
  GarminSleepSchema,
  GarminStressSchema,
  GarminTokenResponseSchema,
  GarminUserMetricsSchema,
  GarminUserIdSchema,
  garminPullItemsSchema,
  type GarminPushPayload,
  type GarminTokenResponse,
} from './schemas.js';

export { GARMIN_ENV_KEYS };

const DEFAULT_USER_AGENT = 'Fuelstride/0.0';
const DEFAULT_INITIAL_LOOKBACK_DAYS = 30;

export interface GarminAdapterConfig extends HttpClientOptions {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  /**
   * Secret token placed in the callback URL registered in the Garmin portal
   * (`?token=...`). Garmin does not sign push notifications and its client id
   * is public, so webhook verification fails closed unless this is set.
   */
  webhookToken?: string;
  /** Reuse a configured client (for example one backed by the fixture harness). */
  http?: HttpClient;
  userAgent?: string;
  initialLookbackDays?: number;
}

export interface GarminAdapterMetadata {
  provider: 'garmin';
  displayName: 'Garmin';
  availability: 'operator_opt_in';
  policy: SourcePolicy;
  attribution: string;
  policyNote: string;
}

export const GARMIN_METADATA: GarminAdapterMetadata = {
  provider: 'garmin',
  displayName: 'Garmin',
  availability: 'operator_opt_in',
  policy: policyFor('garmin'),
  attribution: GARMIN_ATTRIBUTION,
  policyNote:
    'Shown to you only, not shared with services Garmin has not approved, attributed to Garmin',
};

export interface GarminFetchResult extends ProviderFetchResult {
  attributed: GarminRecordSet;
}

export interface GarminPushResult extends GarminRecordSet {
  event: WebhookEvent;
  deregistrations: string[];
  permissionChanges: { userId: string; permissions?: string[] }[];
}

export interface GarminAdapter extends ProviderAdapter {
  readonly metadata: GarminAdapterMetadata;
  fetchSince(tokens: ProviderTokens, cursor: string | null): Promise<GarminFetchResult>;
  /** Verifies and maps a push notification to attributed core records. */
  parsePush(request: WebhookRequest, userId: string): GarminPushResult;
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

function addDaysMs(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}

function requestBodyText(rawBody: string | Uint8Array): string {
  return typeof rawBody === 'string' ? rawBody : new TextDecoder().decode(rawBody);
}

function eventTimeForItem(item: Record<string, unknown>, fallbackIso: string): string {
  const epochCandidates = [item.startTimeInSeconds, item.measurementTimeInSeconds];
  for (const candidate of epochCandidates) {
    if (typeof candidate === 'number' && Number.isFinite(candidate)) {
      return new Date(candidate * 1000).toISOString();
    }
  }
  const calendarDate = item.calendarDate;
  if (typeof calendarDate === 'string' && calendarDate.length > 0) {
    return `${calendarDate}T00:00:00.000Z`;
  }
  return fallbackIso;
}

/**
 * Garmin Connect Developer Program adapter: OAuth 2 with PKCE, push webhook
 * parsing for the Health API and Activity API, and ping/pull fetchSince for
 * Enterprise access. Every mapped record carries the "Garmin" attribution text.
 */
export function createGarminAdapter(config: GarminAdapterConfig): GarminAdapter {
  if (
    config.clientId.trim().length === 0 ||
    config.clientSecret.trim().length === 0 ||
    config.redirectUri.trim().length === 0
  ) {
    throw new ConnectorError(
      'missing_configuration',
      'Garmin adapter requires clientId, clientSecret and redirectUri',
      { provider: 'garmin' },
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
      provider: 'garmin',
    });
  const userAgent = config.userAgent ?? DEFAULT_USER_AGENT;
  const initialLookbackDays = config.initialLookbackDays ?? DEFAULT_INITIAL_LOOKBACK_DAYS;

  function tokensFromResponse(
    payload: GarminTokenResponse,
    requireRefreshToken: boolean,
  ): OAuthTokens {
    if (requireRefreshToken && payload.refresh_token === undefined) {
      throw new ConnectorError(
        'invalid_response',
        'Garmin token refresh response did not include a new refresh token',
        { provider: 'garmin' },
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
        url: GARMIN_TOKEN_ENDPOINT,
        headers: { 'User-Agent': userAgent, Accept: 'application/json' },
        form,
      });
      const payload = parseProviderPayload(
        GarminTokenResponseSchema,
        response.body,
        label,
        'garmin',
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
          `Garmin rejected the token request (${String(error.status)})`,
          { provider: 'garmin', status: error.status, cause: error },
        );
      }
      throw error;
    }
  }

  function verifyGarminWebhook(request: WebhookRequest): boolean {
    if (request.method.toUpperCase() !== 'POST') return false;
    // Garmin does not sign push notifications and its client id is public, so
    // the secret callback token is the credential. Fail closed without it.
    const webhookToken = config.webhookToken;
    if (webhookToken === undefined || webhookToken.length === 0) return false;
    if (!safeStringEqual(webhookToken, request.query?.token)) return false;
    const clientId = getHeader(request.headers, 'garmin-client-id');
    return safeStringEqual(config.clientId, clientId);
  }

  function parseVerifiedPayload(request: WebhookRequest): GarminPushPayload {
    if (!verifyGarminWebhook(request)) {
      throw new ConnectorError('invalid_webhook', 'Garmin webhook verification failed', {
        provider: 'garmin',
      });
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(requestBodyText(request.rawBody)) as unknown;
    } catch (error) {
      throw new ConnectorError('invalid_webhook', 'Garmin webhook body is not valid JSON', {
        provider: 'garmin',
        cause: error,
      });
    }
    const result = GarminPushPayloadSchema.safeParse(parsed);
    if (!result.success) {
      throw new ConnectorError('invalid_webhook', 'Garmin webhook payload is invalid', {
        provider: 'garmin',
      });
    }
    return result.data;
  }

  function eventFromPayload(payload: GarminPushPayload): WebhookEvent {
    const deregistration = payload.deregistrations?.[0];
    if (deregistration !== undefined) {
      return {
        provider: 'garmin',
        kind: 'data_change',
        eventType: 'delete',
        dataType: 'deregistration',
        objectId: deregistration.userId,
        eventTime: now().toISOString(),
        providerUserId: deregistration.userId,
      };
    }
    const permissions = payload.userPermissionsChange?.[0];
    if (permissions !== undefined) {
      return {
        provider: 'garmin',
        kind: 'data_change',
        eventType: 'update',
        dataType: 'user_permissions',
        objectId: permissions.userId,
        eventTime: now().toISOString(),
        providerUserId: permissions.userId,
      };
    }
    const dataTypes = [
      'activities',
      'dailies',
      'sleeps',
      'hrv',
      'stressDetails',
      'bodyComps',
      'userMetrics',
    ] as const;
    for (const dataType of dataTypes) {
      const items = payload[dataType];
      const first: Record<string, unknown> | undefined = items?.[0];
      if (first === undefined) continue;
      const rawId = dataType === 'activities' ? first.activityId : first.summaryId;
      const objectId =
        typeof rawId === 'string' || typeof rawId === 'number' ? String(rawId) : dataType;
      const providerUserId = typeof first.userId === 'string' ? first.userId : undefined;
      return {
        provider: 'garmin',
        kind: 'data_change',
        eventType: 'create',
        dataType,
        objectId,
        eventTime: eventTimeForItem(first, now().toISOString()),
        ...(providerUserId === undefined ? {} : { providerUserId }),
      };
    }
    throw new ConnectorError('invalid_webhook', 'Garmin webhook payload contains no data', {
      provider: 'garmin',
    });
  }

  async function fetchPullItems<T>(
    dataType: string,
    endpoint: string,
    itemSchema: z.ZodType<T>,
    headers: Record<string, string>,
    startEpochSeconds: number,
    endEpochSeconds: number,
  ): Promise<T[]> {
    const response = await http.request({
      url: endpoint,
      headers,
      query: {
        [GARMIN_PULL_WINDOW_PARAMS.start]: startEpochSeconds,
        [GARMIN_PULL_WINDOW_PARAMS.end]: endEpochSeconds,
      },
    });
    const parsed = parseProviderPayload(
      garminPullItemsSchema(dataType, itemSchema),
      response.body,
      `Garmin ${dataType} response`,
      'garmin',
    );
    if (Array.isArray(parsed)) return parsed as T[];
    const record = parsed as Record<string, T[] | undefined>;
    return record[dataType] ?? [];
  }

  return {
    id: 'garmin',
    displayName: 'Garmin',
    metadata: GARMIN_METADATA,

    authorizeUrl(params: AuthorizeUrlParams): string {
      if (params.codeChallenge === undefined || params.codeChallenge.length === 0) {
        throw new ConnectorError('invalid_request', 'Garmin OAuth requires a PKCE code challenge', {
          provider: 'garmin',
        });
      }
      const url = buildAuthorizationUrl({
        authorizeEndpoint: GARMIN_AUTHORIZE_ENDPOINT,
        clientId: config.clientId,
        redirectUri: params.redirectUri ?? config.redirectUri,
        scopes: params.scopes ?? GARMIN_SCOPES,
        state: params.state,
        codeChallenge: params.codeChallenge,
      });
      const result = new URL(url);
      if ((params.scopes ?? GARMIN_SCOPES).length === 0) result.searchParams.delete('scope');
      return result.toString();
    },

    async exchangeCode(params: ExchangeCodeParams): Promise<OAuthTokens> {
      if (params.codeVerifier === undefined || params.codeVerifier.trim().length === 0) {
        throw new ConnectorError(
          'invalid_request',
          'Garmin code exchange requires the PKCE code verifier',
          { provider: 'garmin' },
        );
      }
      const tokens = await requestTokens(
        {
          grant_type: 'authorization_code',
          code: params.code,
          redirect_uri: params.redirectUri ?? config.redirectUri,
          client_id: config.clientId,
          client_secret: config.clientSecret,
          code_verifier: params.codeVerifier,
        },
        'Garmin token exchange',
      );
      const userIdResponse = await http.request({
        url: GARMIN_USER_ID_ENDPOINT,
        headers: {
          Authorization: `Bearer ${tokens.accessToken}`,
          'User-Agent': userAgent,
          Accept: 'application/json',
        },
      });
      const userId = parseProviderPayload(
        GarminUserIdSchema,
        userIdResponse.body,
        'Garmin user id',
        'garmin',
      );
      return { ...tokens, providerUserId: userId.userId };
    },

    async refreshTokens(tokens: ProviderTokens): Promise<ProviderTokens> {
      // A personal key is stored where a refresh token would be; never send it to these endpoints.
      if (
        tokens.scope === PERSONAL_KEY_SCOPE ||
        tokens.refreshToken === undefined ||
        tokens.refreshToken.length === 0
      ) {
        throw new ConnectorError('auth_expired', 'Garmin connection has no refresh token', {
          provider: 'garmin',
        });
      }
      const refreshed = await requestTokens(
        {
          grant_type: 'refresh_token',
          refresh_token: tokens.refreshToken,
          client_id: config.clientId,
          client_secret: config.clientSecret,
        },
        'Garmin token refresh',
        true,
      );
      return {
        ...refreshed,
        userId: tokens.userId,
        ...(tokens.providerUserId === undefined ? {} : { providerUserId: tokens.providerUserId }),
      };
    },

    async revoke(tokens: ProviderTokens): Promise<void> {
      await http.request({
        method: 'DELETE',
        url: GARMIN_USER_REGISTRATION_ENDPOINT,
        headers: {
          Authorization: `Bearer ${tokens.accessToken}`,
          'User-Agent': userAgent,
          Accept: 'application/json',
        },
      });
    },

    async fetchSince(tokens: ProviderTokens, cursor: string | null): Promise<GarminFetchResult> {
      if (tokens.scope === PERSONAL_KEY_SCOPE) {
        throw new ConnectorError('auth_expired', 'This Garmin connection uses a personal key', {
          provider: 'garmin',
        });
      }
      const userId = parseProviderPayload(Uuid, tokens.userId, 'tokens.userId', 'garmin');
      const end = now();
      let start: Date;
      if (cursor === null) {
        start = addDaysMs(end, -initialLookbackDays);
      } else {
        const parsedCursor = IsoDateTime.safeParse(cursor);
        if (!parsedCursor.success) {
          throw new ConnectorError(
            'invalid_request',
            'Garmin cursor must be an ISO 8601 UTC timestamp',
            { provider: 'garmin' },
          );
        }
        start = new Date(parsedCursor.data);
      }
      const startEpochSeconds = Math.floor(start.getTime() / 1000);
      const endEpochSeconds = Math.floor(end.getTime() / 1000);
      const headers = {
        Authorization: `Bearer ${tokens.accessToken}`,
        'User-Agent': userAgent,
        Accept: 'application/json',
      };
      const activities = await fetchPullItems(
        'activities',
        GARMIN_PULL_ENDPOINTS.activities,
        GarminActivitySchema,
        headers,
        startEpochSeconds,
        endEpochSeconds,
      );
      const dailies = await fetchPullItems(
        'dailies',
        GARMIN_PULL_ENDPOINTS.dailies,
        GarminDailySchema,
        headers,
        startEpochSeconds,
        endEpochSeconds,
      );
      const sleeps = await fetchPullItems(
        'sleeps',
        GARMIN_PULL_ENDPOINTS.sleeps,
        GarminSleepSchema,
        headers,
        startEpochSeconds,
        endEpochSeconds,
      );
      const hrv = await fetchPullItems(
        'hrv',
        GARMIN_PULL_ENDPOINTS.hrv,
        GarminHrvSchema,
        headers,
        startEpochSeconds,
        endEpochSeconds,
      );
      const stressDetails = await fetchPullItems(
        'stressDetails',
        GARMIN_PULL_ENDPOINTS.stressDetails,
        GarminStressSchema,
        headers,
        startEpochSeconds,
        endEpochSeconds,
      );
      const bodyComps = await fetchPullItems(
        'bodyComps',
        GARMIN_PULL_ENDPOINTS.bodyComps,
        GarminBodyCompSchema,
        headers,
        startEpochSeconds,
        endEpochSeconds,
      );
      const userMetrics = await fetchPullItems(
        'userMetrics',
        GARMIN_PULL_ENDPOINTS.userMetrics,
        GarminUserMetricsSchema,
        headers,
        startEpochSeconds,
        endEpochSeconds,
      );
      const attributed = mapGarminPayload(
        { activities, dailies, sleeps, hrv, stressDetails, bodyComps, userMetrics },
        userId,
      );
      return {
        workouts: attributed.workouts.map((entry) => entry.record),
        samples: attributed.samples.map((entry) => entry.record),
        sleepSessions: attributed.sleepSessions.map((entry) => entry.record),
        nextCursor: end.toISOString(),
        attributed,
      };
    },

    verifyWebhook(request: WebhookRequest): boolean {
      return verifyGarminWebhook(request);
    },

    parseWebhook(request: WebhookRequest): WebhookEvent {
      return eventFromPayload(parseVerifiedPayload(request));
    },

    parsePush(request: WebhookRequest, userId: string): GarminPushResult {
      const fuelstrideUserId = parseProviderPayload(Uuid, userId, 'Garmin push userId', 'garmin');
      const payload = parseVerifiedPayload(request);
      return {
        event: eventFromPayload(payload),
        ...mapGarminPayload(payload, fuelstrideUserId),
        deregistrations: (payload.deregistrations ?? []).map((item) => item.userId),
        permissionChanges: payload.userPermissionsChange ?? [],
      };
    },
  };
}
