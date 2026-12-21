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
  mapPolarCardioLoad,
  mapPolarDailyActivity,
  mapPolarExercise,
  mapPolarNightlyRecharge,
  mapPolarSleep,
} from './mapping.js';
import {
  PolarActivityListSchema,
  PolarCardioLoadListSchema,
  PolarDate,
  PolarExerciseSchema,
  PolarRechargeListSchema,
  PolarSleepListSchema,
  PolarTokenResponseSchema,
  PolarUserSchema,
  PolarWebhookSchema,
  type PolarTokenResponse,
} from './schemas.js';

export const POLAR_AUTHORIZE_ENDPOINT = 'https://flow.polar.com/oauth2/authorization';
export const POLAR_TOKEN_ENDPOINT = 'https://polarremote.com/v2/oauth2/token';
export const POLAR_API_BASE = 'https://www.polaraccesslink.com';
export const POLAR_SCOPES = ['accesslink.read_all'] as const;
export const POLAR_ENV_KEYS = [
  'POLAR_CLIENT_ID',
  'POLAR_CLIENT_SECRET',
  'POLAR_WEBHOOK_SECRET',
] as const;

const DEFAULT_USER_AGENT = 'Fuelstride/0.0';
const DEFAULT_INITIAL_LOOKBACK_DAYS = 28;
const MAX_ACTIVITY_RANGE_DAYS = 28;

export interface PolarAdapterConfig extends HttpClientOptions {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  /** Signing key returned when the Polar webhook was created. */
  webhookSecret?: string;
  /** Reuse a configured client (for example one backed by the fixture harness). */
  http?: HttpClient;
  userAgent?: string;
  initialLookbackDays?: number;
}

export interface PolarRegisteredUser {
  polarUserId: number;
  memberId: string;
  registrationDate?: string;
  firstName?: string;
  lastName?: string;
}

export interface PolarAdapter extends ProviderAdapter {
  /**
   * Polar AccessLink requires each authorised user to be registered before
   * their data can be read.
   */
  registerUser(tokens: ProviderTokens, memberId: string): Promise<PolarRegisteredUser>;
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
  const result = PolarDate.safeParse(cursor);
  if (!result.success) {
    throw new ConnectorError('invalid_request', 'Polar cursor must be a YYYY-MM-DD date', {
      provider: 'polar',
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

function basicAuth(clientId: string, clientSecret: string): string {
  return `Basic ${Buffer.from(`${clientId}:${clientSecret}`, 'utf8').toString('base64')}`;
}

/**
 * Polar AccessLink v3 adapter: OAuth 2 with a long-lived bearer token and no
 * refresh grant, user registration, signed webhooks, and incremental sync over
 * exercises, sleep, nightly recharge, daily activity and cardio load.
 */
export function createPolarAdapter(config: PolarAdapterConfig): PolarAdapter {
  if (
    config.clientId.trim().length === 0 ||
    config.clientSecret.trim().length === 0 ||
    config.redirectUri.trim().length === 0
  ) {
    throw new ConnectorError(
      'missing_configuration',
      'Polar adapter requires clientId, clientSecret and redirectUri',
      { provider: 'polar' },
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
      provider: 'polar',
    });
  const userAgent = config.userAgent ?? DEFAULT_USER_AGENT;
  const initialLookbackDays = config.initialLookbackDays ?? DEFAULT_INITIAL_LOOKBACK_DAYS;

  function tokensFromResponse(payload: PolarTokenResponse): OAuthTokens {
    const tokens: OAuthTokens = {
      accessToken: payload.access_token,
      tokenType: payload.token_type,
    };
    if (payload.expires_in !== undefined) {
      tokens.expiresAt = new Date(now().getTime() + payload.expires_in * 1000).toISOString();
    }
    if (payload.x_user_id !== undefined) tokens.providerUserId = String(payload.x_user_id);
    return tokens;
  }

  function verifyPolarWebhook(request: WebhookRequest): boolean {
    if (request.method.toUpperCase() !== 'POST') return false;
    const secret = config.webhookSecret;
    if (secret === undefined || secret.length === 0) return false;
    const signature = getHeader(request.headers, 'polar-webhook-signature');
    if (signature === undefined) return false;
    return verifyHmacSha256({
      secret,
      payload: request.rawBody,
      signature,
      encoding: 'hex',
    });
  }

  function parseWebhook(request: WebhookRequest): WebhookEvent {
    if (!verifyPolarWebhook(request)) {
      throw new ConnectorError('invalid_webhook', 'Polar webhook verification failed', {
        provider: 'polar',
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
      throw new ConnectorError('invalid_webhook', 'Polar webhook body is not valid JSON', {
        provider: 'polar',
        cause: error,
      });
    }
    const result = PolarWebhookSchema.safeParse(parsed);
    if (!result.success) {
      throw new ConnectorError('invalid_webhook', 'Polar webhook payload is invalid', {
        provider: 'polar',
      });
    }
    const payload = result.data;
    if (payload.event === 'PING') {
      return { provider: 'polar', kind: 'challenge', challenge: payload.timestamp };
    }
    const objectId = payload.entity_id ?? payload.date ?? payload.url;
    if (objectId === undefined) {
      throw new ConnectorError(
        'invalid_webhook',
        'Polar webhook payload has no entity id, date or url',
        { provider: 'polar' },
      );
    }
    const event: WebhookEvent = {
      provider: 'polar',
      kind: 'data_change',
      eventType: 'create',
      dataType: payload.event,
      objectId,
      eventTime: new Date(payload.timestamp).toISOString(),
    };
    if (payload.user_id !== undefined) event.providerUserId = String(payload.user_id);
    return event;
  }

  return {
    id: 'polar',
    displayName: 'Polar',

    authorizeUrl(params: AuthorizeUrlParams): string {
      return buildAuthorizationUrl({
        authorizeEndpoint: POLAR_AUTHORIZE_ENDPOINT,
        clientId: config.clientId,
        redirectUri: params.redirectUri ?? config.redirectUri,
        scopes: params.scopes ?? POLAR_SCOPES,
        state: params.state,
        ...(params.codeChallenge === undefined ? {} : { codeChallenge: params.codeChallenge }),
      });
    },

    async exchangeCode(params: ExchangeCodeParams): Promise<OAuthTokens> {
      const form: Record<string, string> = {
        grant_type: 'authorization_code',
        code: params.code,
        redirect_uri: params.redirectUri ?? config.redirectUri,
      };
      try {
        const response = await http.request({
          method: 'POST',
          url: POLAR_TOKEN_ENDPOINT,
          headers: {
            Authorization: basicAuth(config.clientId, config.clientSecret),
            Accept: 'application/json',
            'User-Agent': userAgent,
          },
          form,
        });
        const payload = parseProviderPayload(
          PolarTokenResponseSchema,
          response.body,
          'Polar token exchange',
          'polar',
        );
        return tokensFromResponse(payload);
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
            `Polar rejected the token request (${String(error.status)})`,
            { provider: 'polar', status: error.status, cause: error },
          );
        }
        throw error;
      }
    },

    refreshTokens(): Promise<ProviderTokens> {
      return Promise.reject(
        new ConnectorError(
          'auth_expired',
          'Polar AccessLink tokens are long-lived and have no refresh grant; reconnect the Polar account',
          { provider: 'polar' },
        ),
      );
    },

    async revoke(tokens: ProviderTokens): Promise<void> {
      if (tokens.providerUserId === undefined || tokens.providerUserId.length === 0) {
        throw new ConnectorError(
          'invalid_request',
          'Polar token has no Polar user id to deregister',
          { provider: 'polar' },
        );
      }
      await http.request({
        method: 'DELETE',
        url: `${POLAR_API_BASE}/v3/users/${encodeURIComponent(tokens.providerUserId)}`,
        headers: {
          Authorization: `Bearer ${tokens.accessToken}`,
          'User-Agent': userAgent,
          Accept: 'application/json',
        },
      });
    },

    async registerUser(tokens: ProviderTokens, memberId: string): Promise<PolarRegisteredUser> {
      if (memberId.trim().length === 0) {
        throw new ConnectorError('invalid_request', 'Polar memberId must not be empty', {
          provider: 'polar',
        });
      }
      const response = await http.request({
        method: 'POST',
        url: `${POLAR_API_BASE}/v3/users`,
        headers: {
          Authorization: `Bearer ${tokens.accessToken}`,
          'User-Agent': userAgent,
          Accept: 'application/json',
        },
        json: { 'member-id': memberId },
      });
      const user = parseProviderPayload(
        PolarUserSchema,
        response.body,
        'Polar user registration',
        'polar',
      );
      const registered: PolarRegisteredUser = {
        polarUserId: user['polar-user-id'],
        memberId: user['member-id'],
      };
      if (user['registration-date'] !== undefined) {
        registered.registrationDate = user['registration-date'];
      }
      if (user['first-name'] !== undefined) registered.firstName = user['first-name'];
      if (user['last-name'] !== undefined) registered.lastName = user['last-name'];
      return registered;
    },

    async fetchSince(tokens: ProviderTokens, cursor: string | null): Promise<ProviderFetchResult> {
      const userId = parseProviderPayload(Uuid, tokens.userId, 'tokens.userId', 'polar');
      const today = utcDate(now());
      const requestedStart =
        cursor === null ? addDays(today, -(initialLookbackDays - 1)) : parseCursor(cursor);
      const earliestAllowed = addDays(today, -(MAX_ACTIVITY_RANGE_DAYS - 1));
      const activityFrom = requestedStart < earliestAllowed ? earliestAllowed : requestedStart;
      const headers = {
        Authorization: `Bearer ${tokens.accessToken}`,
        'User-Agent': userAgent,
        Accept: 'application/json',
      };

      const exercisesResponse = await http.request({
        url: `${POLAR_API_BASE}/v3/exercises`,
        headers,
      });
      const exerciseItems = parseProviderPayload(
        z.array(PolarExerciseSchema),
        exercisesResponse.body,
        'Polar exercises response',
        'polar',
      );
      const sleepResponse = await http.request({
        url: `${POLAR_API_BASE}/v3/users/sleep`,
        headers,
      });
      const sleepItems = parseProviderPayload(
        PolarSleepListSchema,
        sleepResponse.body,
        'Polar sleep response',
        'polar',
      ).nights;
      const rechargeResponse = await http.request({
        url: `${POLAR_API_BASE}/v3/users/nightly-recharge`,
        headers,
      });
      const rechargeItems = parseProviderPayload(
        PolarRechargeListSchema,
        rechargeResponse.body,
        'Polar nightly recharge response',
        'polar',
      ).recharges;
      const activityResponse = await http.request({
        url: `${POLAR_API_BASE}/v3/users/activities`,
        headers,
        query: { from: activityFrom, to: today },
      });
      const activityItems = parseProviderPayload(
        PolarActivityListSchema,
        activityResponse.body,
        'Polar activities response',
        'polar',
      );
      const cardioResponse = await http.request({
        url: `${POLAR_API_BASE}/v3/users/cardio-load`,
        headers,
      });
      const cardioItems = parseProviderPayload(
        PolarCardioLoadListSchema,
        cardioResponse.body,
        'Polar cardio load response',
        'polar',
      );

      const workouts: Workout[] = exerciseItems.map((item) => mapPolarExercise(item, userId));
      const sleepSessions: SleepSession[] = [];
      const samples: MetricSample[] = [];
      for (const item of sleepItems) {
        const mapped = mapPolarSleep(item, userId);
        sleepSessions.push(mapped.sleepSession);
        samples.push(...mapped.samples);
      }
      for (const item of rechargeItems) samples.push(...mapPolarNightlyRecharge(item, userId));
      for (const item of activityItems) samples.push(...mapPolarDailyActivity(item, userId));
      for (const item of cardioItems) samples.push(...mapPolarCardioLoad(item, userId));

      return {
        workouts: dedupeBySourceRecordId(workouts),
        samples: dedupeBySourceRecordId(samples),
        sleepSessions: dedupeBySourceRecordId(sleepSessions),
        nextCursor: today,
      };
    },

    verifyWebhook: verifyPolarWebhook,
    parseWebhook,
  };
}
