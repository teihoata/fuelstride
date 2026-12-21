import { Uuid, type MetricSample, type SleepSession, type Workout } from '@fuelstride/core';
import { z } from 'zod';

import { ConnectorError } from '../errors.js';
import { computeHmacSha256 } from '../hmac.js';
import { HttpClient, type HttpClientOptions } from '../http.js';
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
  mapWithingsActivity,
  mapWithingsMeasureGroup,
  mapWithingsSleepSummary,
} from './mapping.js';
import {
  WithingsActivityResponseSchema,
  WithingsDate,
  WithingsEnvelopeSchema,
  WithingsMeasureResponseSchema,
  WithingsNonceResponseSchema,
  WithingsSleepResponseSchema,
  WithingsTokenBodySchema,
  type WithingsActivity,
  type WithingsActivityResponse,
  type WithingsMeasureGroup,
  type WithingsMeasureResponse,
  type WithingsSleepResponse,
  type WithingsSleepSummary,
  type WithingsTokenBody,
} from './schemas.js';

export const WITHINGS_AUTHORIZE_ENDPOINT = 'https://account.withings.com/oauth2_user/authorize2';
export const WITHINGS_API_BASE = 'https://wbsapi.withings.net';
export const WITHINGS_TOKEN_ENDPOINT = `${WITHINGS_API_BASE}/v2/oauth2`;
export const WITHINGS_SIGNATURE_ENDPOINT = `${WITHINGS_API_BASE}/v2/signature`;
export const WITHINGS_MEASURE_ENDPOINT = `${WITHINGS_API_BASE}/measure`;
export const WITHINGS_ACTIVITY_ENDPOINT = `${WITHINGS_API_BASE}/v2/measure`;
export const WITHINGS_SLEEP_ENDPOINT = `${WITHINGS_API_BASE}/v2/sleep`;
export const WITHINGS_NOTIFY_ENDPOINT = `${WITHINGS_API_BASE}/notify`;
export const WITHINGS_SCOPES = [
  'user.metrics',
  'user.activity',
  'user.sleepevents',
  'user.info',
] as const;
export const WITHINGS_ENV_KEYS = ['WITHINGS_CLIENT_ID', 'WITHINGS_CLIENT_SECRET'] as const;
export const WITHINGS_MEASURE_TYPES = [1, 6, 8, 76, 88] as const;
export const WITHINGS_ACTIVITY_DATA_FIELDS = 'steps,calories';
export const WITHINGS_SLEEP_DATA_FIELDS =
  'lightsleepduration,deepsleepduration,remsleepduration,wakeupduration,sleep_efficiency,sleep_score,total_sleep_time,total_timeinbed';

/** Withings notification `appli` values used by the adapter. */
export const WITHINGS_NOTIFICATION_APPLI = {
  body: 1,
  sleep: 4,
  activity: 46,
} as const;

const DEFAULT_USER_AGENT = 'Fuelstride/0.0';
const DEFAULT_INITIAL_LOOKBACK_DAYS = 30;
const DEFAULT_MAX_PAGES = 50;

export interface WithingsAdapterConfig extends HttpClientOptions {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  /** Reuse a configured client (for example one backed by the fixture harness). */
  http?: HttpClient;
  userAgent?: string;
  initialLookbackDays?: number;
  maxPages?: number;
}

export interface WithingsAdapter extends ProviderAdapter {
  /** Subscribes the user's callback URL to one Withings notification type (`appli`). */
  subscribeNotifications(
    tokens: ProviderTokens,
    callbackUrl: string,
    appli?: number,
  ): Promise<void>;
  /** Removes a Withings notification subscription for the callback URL. */
  revokeNotifications(tokens: ProviderTokens, callbackUrl: string, appli?: number): Promise<void>;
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
  const result = WithingsDate.safeParse(cursor);
  if (!result.success) {
    throw new ConnectorError('invalid_request', 'Withings cursor must be a YYYY-MM-DD date', {
      provider: 'withings',
    });
  }
  return result.data;
}

function isMore(value: boolean | number | undefined): boolean {
  return value === true || value === 1;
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

function mapWithingsErrorStatus(status: number, label: string): ConnectorError {
  // 343 access token invalid/missing, 304 code invalid, 342 credentials invalid, 247/250 user mismatch.
  if (status === 343 || status === 304 || status === 342 || status === 247 || status === 250) {
    return new ConnectorError('auth_expired', `${label} rejected by Withings (${String(status)})`, {
      provider: 'withings',
      status,
    });
  }
  if (status === 601) {
    return new ConnectorError('rate_limited', `${label} rate limited by Withings (601)`, {
      provider: 'withings',
      status,
      retryAfterSeconds: 600,
    });
  }
  return new ConnectorError(
    'provider_rejected',
    `${label} rejected by Withings (${String(status)})`,
    { provider: 'withings', status },
  );
}

function signWithingsParams(params: Readonly<Record<string, string>>, secret: string): string {
  const payload = Object.keys(params)
    .filter((key) => key !== 'signature' && key !== 'signature_type')
    .sort()
    .map((key) => params[key] ?? '')
    .join(',');
  return computeHmacSha256(secret, payload, 'hex');
}

function textBody(rawBody: string | Uint8Array): string {
  return typeof rawBody === 'string' ? rawBody : new TextDecoder().decode(rawBody);
}

interface WithingsNotificationPayload {
  userid: string;
  startdate: number;
  enddate: number;
  appli: number;
}

function parseNotification(request: WebhookRequest): WithingsNotificationPayload | undefined {
  if (request.method.toUpperCase() !== 'POST') return undefined;
  const contentType = getHeader(request.headers, 'content-type');
  if (contentType !== undefined && !contentType.toLowerCase().includes('form-urlencoded')) {
    return undefined;
  }
  const params = new URLSearchParams(textBody(request.rawBody));
  const userid = params.get('userid');
  const startdate = params.get('startdate');
  const enddate = params.get('enddate');
  const appli = params.get('appli');
  if (
    userid === null ||
    startdate === null ||
    enddate === null ||
    appli === null ||
    !/^\d+$/.test(userid) ||
    !/^\d+$/.test(startdate) ||
    !/^\d+$/.test(enddate) ||
    !/^\d+$/.test(appli)
  ) {
    return undefined;
  }
  const start = Number(startdate);
  const end = Number(enddate);
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || end < start) return undefined;
  return { userid, startdate: start, enddate: end, appli: Number(appli) };
}

function notificationDataType(appli: number): string {
  switch (appli) {
    case WITHINGS_NOTIFICATION_APPLI.body:
      return 'body';
    case WITHINGS_NOTIFICATION_APPLI.sleep:
      return 'sleep';
    case WITHINGS_NOTIFICATION_APPLI.activity:
      return 'activity';
    case 16:
      return 'blood_pressure';
    case 44:
      return 'ecg';
    case 54:
      return 'afib';
    default:
      return `appli_${String(appli)}`;
  }
}

/**
 * Withings Public API adapter: OAuth 2 token exchange through
 * `POST /v2/oauth2 action=requesttoken`, rotating refresh tokens, body
 * composition measures (`value × 10^unit`), daily activity and sleep
 * summaries, and notification subscriptions plus webhook parsing.
 */
export function createWithingsAdapter(config: WithingsAdapterConfig): WithingsAdapter {
  if (
    config.clientId.trim().length === 0 ||
    config.clientSecret.trim().length === 0 ||
    config.redirectUri.trim().length === 0
  ) {
    throw new ConnectorError(
      'missing_configuration',
      'Withings adapter requires clientId, clientSecret and redirectUri',
      { provider: 'withings' },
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
      provider: 'withings',
    });
  const userAgent = config.userAgent ?? DEFAULT_USER_AGENT;
  const initialLookbackDays = config.initialLookbackDays ?? DEFAULT_INITIAL_LOOKBACK_DAYS;
  const maxPages = config.maxPages ?? DEFAULT_MAX_PAGES;

  async function requestEnvelope<T>(
    url: string,
    form: Record<string, string>,
    schema: z.ZodType<T>,
    label: string,
    accessToken?: string,
  ): Promise<T> {
    const headers: Record<string, string> = {
      'User-Agent': userAgent,
      Accept: 'application/json',
    };
    if (accessToken !== undefined) headers.Authorization = `Bearer ${accessToken}`;
    const response = await http.request({ method: 'POST', url, headers, form });
    const envelope = parseProviderPayload(
      WithingsEnvelopeSchema,
      response.body,
      `${label} envelope`,
      'withings',
    );
    if (envelope.status !== 0 && envelope.status !== 100) {
      throw mapWithingsErrorStatus(envelope.status, label);
    }
    // Status 100 means the request succeeded but no data was found.
    return parseProviderPayload(
      schema,
      envelope.status === 100 ? {} : (envelope.body ?? {}),
      label,
      'withings',
    );
  }

  function tokensFromBody(body: WithingsTokenBody, requireRefreshToken: boolean): OAuthTokens {
    if (requireRefreshToken && body.refresh_token === undefined) {
      throw new ConnectorError(
        'invalid_response',
        'Withings token refresh response did not include a new refresh token',
        { provider: 'withings' },
      );
    }
    const tokens: OAuthTokens = {
      accessToken: body.access_token,
      tokenType: body.token_type ?? 'Bearer',
    };
    if (body.refresh_token !== undefined) tokens.refreshToken = body.refresh_token;
    if (body.expires_in !== undefined) {
      tokens.expiresAt = new Date(now().getTime() + body.expires_in * 1000).toISOString();
    }
    if (body.scope !== undefined) tokens.scope = body.scope;
    if (body.userid !== undefined) tokens.providerUserId = body.userid;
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
        url: WITHINGS_TOKEN_ENDPOINT,
        headers: { 'User-Agent': userAgent, Accept: 'application/json' },
        form: { action: 'requesttoken', ...form },
      });
      const envelope = parseProviderPayload(
        WithingsEnvelopeSchema,
        response.body,
        `${label} envelope`,
        'withings',
      );
      if (envelope.status !== 0) {
        throw mapWithingsErrorStatus(envelope.status, label);
      }
      const body = parseProviderPayload(WithingsTokenBodySchema, envelope.body, label, 'withings');
      return tokensFromBody(body, requireRefreshToken);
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
          `Withings rejected the token request (${String(error.status)})`,
          { provider: 'withings', status: error.status, cause: error },
        );
      }
      throw error;
    }
  }

  async function notificationAction(
    tokens: ProviderTokens,
    form: Record<string, string>,
    label: string,
  ): Promise<void> {
    await requestEnvelope(WITHINGS_NOTIFY_ENDPOINT, form, z.object({}), label, tokens.accessToken);
  }

  return {
    id: 'withings',
    displayName: 'Withings',

    authorizeUrl(params: AuthorizeUrlParams): string {
      const url = new URL(WITHINGS_AUTHORIZE_ENDPOINT);
      url.searchParams.set('response_type', 'code');
      url.searchParams.set('client_id', config.clientId);
      url.searchParams.set('redirect_uri', params.redirectUri ?? config.redirectUri);
      // Withings separates scopes with commas rather than spaces.
      url.searchParams.set('scope', (params.scopes ?? WITHINGS_SCOPES).join(','));
      url.searchParams.set('state', params.state);
      return url.toString();
    },

    async exchangeCode(params: ExchangeCodeParams): Promise<OAuthTokens> {
      const form: Record<string, string> = {
        grant_type: 'authorization_code',
        code: params.code,
        redirect_uri: params.redirectUri ?? config.redirectUri,
        client_id: config.clientId,
        client_secret: config.clientSecret,
      };
      return requestTokens(form, 'Withings token exchange');
    },

    async refreshTokens(tokens: ProviderTokens): Promise<ProviderTokens> {
      if (tokens.refreshToken === undefined || tokens.refreshToken.length === 0) {
        throw new ConnectorError('auth_expired', 'Withings connection has no refresh token', {
          provider: 'withings',
        });
      }
      const refreshed = await requestTokens(
        {
          grant_type: 'refresh_token',
          refresh_token: tokens.refreshToken,
          client_id: config.clientId,
          client_secret: config.clientSecret,
        },
        'Withings token refresh',
        true,
      );
      return {
        ...refreshed,
        userId: tokens.userId,
        providerUserId: refreshed.providerUserId ?? tokens.providerUserId,
      };
    },

    async revoke(tokens: ProviderTokens): Promise<void> {
      if (tokens.providerUserId === undefined || tokens.providerUserId.length === 0) {
        throw new ConnectorError(
          'invalid_request',
          'Withings revoke requires the providerUserId returned by token exchange',
          { provider: 'withings' },
        );
      }
      const timestamp = String(Math.floor(now().getTime() / 1000));
      const nonceSignature = signWithingsParams(
        { action: 'getnonce', client_id: config.clientId, timestamp },
        config.clientSecret,
      );
      const nonceBody = await requestEnvelope(
        WITHINGS_SIGNATURE_ENDPOINT,
        {
          action: 'getnonce',
          client_id: config.clientId,
          timestamp,
          signature: nonceSignature,
        },
        WithingsNonceResponseSchema,
        'Withings nonce',
      );
      const params: Record<string, string> = {
        action: 'revoke',
        client_id: config.clientId,
        nonce: nonceBody.nonce,
        userid: tokens.providerUserId,
      };
      // Withings' signing guide signs action, client_id and nonce only.
      params.signature = signWithingsParams(
        { action: 'revoke', client_id: config.clientId, nonce: nonceBody.nonce },
        config.clientSecret,
      );
      await requestEnvelope(WITHINGS_TOKEN_ENDPOINT, params, z.object({}), 'Withings revoke');
    },

    async subscribeNotifications(
      tokens: ProviderTokens,
      callbackUrl: string,
      appli: number = WITHINGS_NOTIFICATION_APPLI.body,
    ): Promise<void> {
      if (callbackUrl.trim().length === 0) {
        throw new ConnectorError('invalid_request', 'Withings callbackUrl must not be empty', {
          provider: 'withings',
        });
      }
      await notificationAction(
        tokens,
        {
          action: 'subscribe',
          callbackurl: callbackUrl,
          appli: String(appli),
        },
        'Withings notification subscribe',
      );
    },

    async revokeNotifications(
      tokens: ProviderTokens,
      callbackUrl: string,
      appli?: number,
    ): Promise<void> {
      if (callbackUrl.trim().length === 0) {
        throw new ConnectorError('invalid_request', 'Withings callbackUrl must not be empty', {
          provider: 'withings',
        });
      }
      const form: Record<string, string> = {
        action: 'revoke',
        callbackurl: callbackUrl,
      };
      if (appli !== undefined) form.appli = String(appli);
      await notificationAction(tokens, form, 'Withings notification revoke');
    },

    async fetchSince(tokens: ProviderTokens, cursor: string | null): Promise<ProviderFetchResult> {
      const userId = parseProviderPayload(Uuid, tokens.userId, 'tokens.userId', 'withings');
      const today = utcDate(now());
      const since = cursor === null ? addDays(today, -initialLookbackDays) : parseCursor(cursor);
      const startEpoch = Math.floor(Date.parse(`${since}T00:00:00Z`) / 1000);
      const endEpoch = Math.floor(Date.parse(`${today}T23:59:59Z`) / 1000);

      const measureGroups: WithingsMeasureGroup[] = [];
      let measureOffset: number | undefined;
      for (let page = 0; ; page += 1) {
        if (page >= maxPages) {
          throw new ConnectorError(
            'invalid_response',
            `Withings measure exceeded ${String(maxPages)} pages`,
            { provider: 'withings' },
          );
        }
        const form: Record<string, string> = {
          action: 'getmeas',
          startdate: String(startEpoch),
          enddate: String(endEpoch),
          meastypes: WITHINGS_MEASURE_TYPES.join(','),
        };
        if (measureOffset !== undefined) form.offset = String(measureOffset);
        const body = await requestEnvelope<WithingsMeasureResponse>(
          WITHINGS_MEASURE_ENDPOINT,
          form,
          WithingsMeasureResponseSchema,
          'Withings measure response',
          tokens.accessToken,
        );
        measureGroups.push(...body.measuregrps);
        if (!isMore(body.more)) break;
        if (body.offset === undefined) {
          throw new ConnectorError('invalid_response', 'Withings measure response omitted offset', {
            provider: 'withings',
          });
        }
        measureOffset = body.offset;
      }

      const activities: WithingsActivity[] = [];
      let activityOffset: number | undefined;
      for (let page = 0; ; page += 1) {
        if (page >= maxPages) {
          throw new ConnectorError(
            'invalid_response',
            `Withings activity exceeded ${String(maxPages)} pages`,
            { provider: 'withings' },
          );
        }
        const form: Record<string, string> = {
          action: 'getactivity',
          startdateymd: since,
          enddateymd: today,
          data_fields: WITHINGS_ACTIVITY_DATA_FIELDS,
        };
        if (activityOffset !== undefined) form.offset = String(activityOffset);
        const body = await requestEnvelope<WithingsActivityResponse>(
          WITHINGS_ACTIVITY_ENDPOINT,
          form,
          WithingsActivityResponseSchema,
          'Withings activity response',
          tokens.accessToken,
        );
        activities.push(...body.activities);
        if (!isMore(body.more)) break;
        if (body.offset === undefined) {
          throw new ConnectorError(
            'invalid_response',
            'Withings activity response omitted offset',
            {
              provider: 'withings',
            },
          );
        }
        activityOffset = body.offset;
      }

      const sleepSummaries: WithingsSleepSummary[] = [];
      let sleepOffset: number | undefined;
      for (let page = 0; ; page += 1) {
        if (page >= maxPages) {
          throw new ConnectorError(
            'invalid_response',
            `Withings sleep exceeded ${String(maxPages)} pages`,
            { provider: 'withings' },
          );
        }
        const form: Record<string, string> = {
          action: 'getsummary',
          startdateymd: since,
          enddateymd: today,
          data_fields: WITHINGS_SLEEP_DATA_FIELDS,
        };
        if (sleepOffset !== undefined) form.offset = String(sleepOffset);
        const body = await requestEnvelope<WithingsSleepResponse>(
          WITHINGS_SLEEP_ENDPOINT,
          form,
          WithingsSleepResponseSchema,
          'Withings sleep response',
          tokens.accessToken,
        );
        sleepSummaries.push(...body.series);
        if (!isMore(body.more)) break;
        if (body.offset === undefined) {
          throw new ConnectorError('invalid_response', 'Withings sleep response omitted offset', {
            provider: 'withings',
          });
        }
        sleepOffset = body.offset;
      }

      const samples: MetricSample[] = [];
      for (const group of measureGroups) samples.push(...mapWithingsMeasureGroup(group, userId));
      for (const activity of activities) samples.push(...mapWithingsActivity(activity, userId));
      const sleepSessions: SleepSession[] = [];
      for (const summary of sleepSummaries) {
        const mapped = mapWithingsSleepSummary(summary, userId);
        sleepSessions.push(mapped.sleepSession);
        samples.push(...mapped.samples);
      }
      const workouts: Workout[] = [];

      return {
        workouts: dedupeBySourceRecordId(workouts),
        samples: dedupeBySourceRecordId(samples),
        sleepSessions: dedupeBySourceRecordId(sleepSessions),
        nextCursor: today,
      };
    },

    verifyWebhook(request: WebhookRequest): boolean {
      return parseNotification(request) !== undefined;
    },

    parseWebhook(request: WebhookRequest): WebhookEvent {
      const payload = parseNotification(request);
      if (payload === undefined) {
        throw new ConnectorError('invalid_webhook', 'Withings webhook payload is invalid', {
          provider: 'withings',
        });
      }
      return {
        provider: 'withings',
        kind: 'data_change',
        eventType: 'update',
        dataType: notificationDataType(payload.appli),
        objectId: `withings:${String(payload.appli)}:${String(payload.startdate)}-${String(payload.enddate)}`,
        eventTime: new Date(payload.enddate * 1000).toISOString(),
        providerUserId: payload.userid,
      };
    },
  };
}
