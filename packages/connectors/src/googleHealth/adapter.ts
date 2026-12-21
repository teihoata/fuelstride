import { Uuid, type MetricSample, type SleepSession, type Workout } from '@fuelstride/core';
import { z } from 'zod';

import { ConnectorError } from '../errors.js';
import { HttpClient, type HttpClientOptions } from '../http.js';
import { parseProviderPayload } from '../parse.js';
import type {
  AuthorizeUrlParams,
  ExchangeCodeParams,
  OAuthTokens,
  ProviderAdapter,
  ProviderFetchResult,
  ProviderTokens,
} from '../types.js';
import {
  mapGoogleBodyFat,
  mapGoogleDailyHeartRateVariability,
  mapGoogleDailyRestingHeartRate,
  mapGoogleDailyVo2Max,
  mapGoogleExercise,
  mapGoogleHeartRate,
  mapGoogleHeartRateVariability,
  mapGoogleSleep,
  mapGoogleSteps,
  mapGoogleVo2Max,
  mapGoogleWeight,
} from './mapping.js';
import {
  GoogleDataPointsResponseSchema,
  GoogleReconciledDataPointsResponseSchema,
  GoogleTokenResponseSchema,
  type GoogleDataPoint,
  type GoogleHealthPoint,
  type GoogleReconciledDataPoint,
  type GoogleTokenResponse,
} from './schemas.js';

export const GOOGLE_HEALTH_AUTHORIZE_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
export const GOOGLE_HEALTH_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
export const GOOGLE_HEALTH_REVOKE_ENDPOINT = 'https://oauth2.googleapis.com/revoke';
export const GOOGLE_HEALTH_API_BASE = 'https://health.googleapis.com/v4';
export const GOOGLE_HEALTH_SCOPES = [
  'https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly',
  'https://www.googleapis.com/auth/googlehealth.sleep.readonly',
  'https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly',
] as const;
export const GOOGLE_HEALTH_ENV_KEYS = [
  'GOOGLE_HEALTH_CLIENT_ID',
  'GOOGLE_HEALTH_CLIENT_SECRET',
] as const;

const DEFAULT_USER_AGENT = 'Fuelstride/0.0';
const DEFAULT_INITIAL_LOOKBACK_DAYS = 30;
const DEFAULT_MAX_PAGES = 50;

export interface GoogleHealthAdapterConfig extends HttpClientOptions {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  /** Reuse a configured client (for example one backed by the fixture harness). */
  http?: HttpClient;
  userAgent?: string;
  initialLookbackDays?: number;
  maxPages?: number;
}

type GoogleFilterKind = 'interval' | 'sample' | 'daily' | 'sleep' | 'session';

interface GoogleDataTypeSpec {
  dataType: string;
  filterType: string;
  filterKind: GoogleFilterKind;
  mode: 'list' | 'reconcile';
}

const GOOGLE_DATA_TYPES: readonly GoogleDataTypeSpec[] = [
  { dataType: 'exercise', filterType: 'exercise', filterKind: 'session', mode: 'list' },
  { dataType: 'steps', filterType: 'steps', filterKind: 'interval', mode: 'reconcile' },
  { dataType: 'sleep', filterType: 'sleep', filterKind: 'sleep', mode: 'reconcile' },
  { dataType: 'heart-rate', filterType: 'heart_rate', filterKind: 'sample', mode: 'list' },
  {
    dataType: 'daily-resting-heart-rate',
    filterType: 'daily_resting_heart_rate',
    filterKind: 'daily',
    mode: 'reconcile',
  },
  {
    dataType: 'daily-heart-rate-variability',
    filterType: 'daily_heart_rate_variability',
    filterKind: 'daily',
    mode: 'reconcile',
  },
  {
    dataType: 'heart-rate-variability',
    filterType: 'heart_rate_variability',
    filterKind: 'sample',
    mode: 'list',
  },
  { dataType: 'weight', filterType: 'weight', filterKind: 'sample', mode: 'list' },
  { dataType: 'body-fat', filterType: 'body_fat', filterKind: 'sample', mode: 'list' },
  { dataType: 'vo2-max', filterType: 'vo2_max', filterKind: 'sample', mode: 'list' },
  {
    dataType: 'daily-vo2-max',
    filterType: 'daily_vo2_max',
    filterKind: 'daily',
    mode: 'reconcile',
  },
];

function utcDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addDays(date: string, days: number): string {
  const parsed = new Date(`${date}T00:00:00.000Z`);
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return parsed.toISOString().slice(0, 10);
}

function parseCursor(cursor: string): string {
  const result = z.iso.date().safeParse(cursor);
  if (!result.success) {
    throw new ConnectorError('invalid_request', 'Google Health cursor must be a YYYY-MM-DD date', {
      provider: 'google_health',
    });
  }
  return result.data;
}

function buildFilter(spec: GoogleDataTypeSpec, since: string, upper: string): string {
  const startIso = `${since}T00:00:00Z`;
  const endIso = `${upper}T00:00:00Z`;
  switch (spec.filterKind) {
    case 'interval':
      return `${spec.filterType}.interval.start_time >= "${startIso}" AND ${spec.filterType}.interval.start_time < "${endIso}"`;
    case 'sample':
      return `${spec.filterType}.sample_time.physical_time >= "${startIso}" AND ${spec.filterType}.sample_time.physical_time < "${endIso}"`;
    case 'daily':
      return `${spec.filterType}.date >= "${since}" AND ${spec.filterType}.date < "${upper}"`;
    case 'sleep':
      return `${spec.filterType}.interval.end_time >= "${startIso}" AND ${spec.filterType}.interval.end_time < "${endIso}"`;
    case 'session':
      return `${spec.filterType}.interval.civil_start_time >= "${since}" AND ${spec.filterType}.interval.civil_start_time < "${upper}"`;
  }
}

function dedupeBySourceRecordId<T extends { sourceRecordId: string }>(records: readonly T[]): T[] {
  const byRecordId = new Map<string, T>();
  for (const record of records) byRecordId.set(record.sourceRecordId, record);
  return [...byRecordId.values()];
}

interface GooglePage<T> {
  dataPoints: T[];
  nextPageToken?: string;
}

async function fetchGooglePages<T>(
  http: HttpClient,
  headers: Record<string, string>,
  spec: GoogleDataTypeSpec,
  filter: string,
  schema: z.ZodType<GooglePage<T>>,
  maxPages: number,
): Promise<T[]> {
  const items: T[] = [];
  let pageToken: string | undefined;
  for (let page = 0; ; page += 1) {
    if (page >= maxPages) {
      throw new ConnectorError(
        'invalid_response',
        `Google Health ${spec.dataType} exceeded ${String(maxPages)} pages`,
        { provider: 'google_health' },
      );
    }
    const query: Record<string, string | undefined> = { filter };
    if (pageToken !== undefined) query.pageToken = pageToken;
    const suffix = spec.mode === 'list' ? '/dataPoints' : '/dataPoints:reconcile';
    const url = `${GOOGLE_HEALTH_API_BASE}/users/me/dataTypes/${spec.dataType}${suffix}`;
    const response = await http.request({ url, headers, query });
    const parsed = parseProviderPayload(
      schema,
      response.body,
      `Google Health ${spec.dataType} response`,
      'google_health',
    );
    items.push(...parsed.dataPoints);
    pageToken =
      parsed.nextPageToken !== undefined && parsed.nextPageToken.length > 0
        ? parsed.nextPageToken
        : undefined;
    if (pageToken === undefined) return items;
  }
}

async function fetchSpec(
  http: HttpClient,
  headers: Record<string, string>,
  spec: GoogleDataTypeSpec,
  filter: string,
  maxPages: number,
): Promise<GoogleHealthPoint[]> {
  if (spec.mode === 'reconcile') {
    const points: GoogleReconciledDataPoint[] = await fetchGooglePages<GoogleReconciledDataPoint>(
      http,
      headers,
      spec,
      filter,
      GoogleReconciledDataPointsResponseSchema,
      maxPages,
    );
    return points;
  }
  const points: GoogleDataPoint[] = await fetchGooglePages<GoogleDataPoint>(
    http,
    headers,
    spec,
    filter,
    GoogleDataPointsResponseSchema,
    maxPages,
  );
  return points;
}

function mappedRecords(
  dataType: string,
  point: GoogleHealthPoint,
  userId: string,
): { workout?: Workout; samples: MetricSample[]; sleep?: SleepSession } {
  switch (dataType) {
    case 'exercise': {
      const workout = mapGoogleExercise(point, userId);
      return workout === undefined ? { samples: [] } : { workout, samples: [] };
    }
    case 'steps':
      return { samples: mapGoogleSteps(point, userId) };
    case 'sleep': {
      const sleep = mapGoogleSleep(point, userId);
      return sleep === undefined ? { samples: [] } : { sleep, samples: [] };
    }
    case 'heart-rate':
      return { samples: mapGoogleHeartRate(point, userId) };
    case 'daily-resting-heart-rate':
      return { samples: mapGoogleDailyRestingHeartRate(point, userId) };
    case 'daily-heart-rate-variability':
      return { samples: mapGoogleDailyHeartRateVariability(point, userId) };
    case 'heart-rate-variability':
      return { samples: mapGoogleHeartRateVariability(point, userId) };
    case 'weight':
      return { samples: mapGoogleWeight(point, userId) };
    case 'body-fat':
      return { samples: mapGoogleBodyFat(point, userId) };
    case 'vo2-max':
      return { samples: mapGoogleVo2Max(point, userId) };
    case 'daily-vo2-max':
      return { samples: mapGoogleDailyVo2Max(point, userId) };
    default:
      return { samples: [] };
  }
}

/**
 * Google Health API adapter (the Fitbit Web API replacement): OAuth 2 with
 * PKCE, data point listing and reconciliation over exercise, steps, sleep,
 * heart rate, resting heart rate, HRV, weight, body fat and VO2 max. The core
 * source policy marks Google Health as `operator_opt_in` until Google's
 * restricted-scope review passes.
 */
export function createGoogleHealthAdapter(config: GoogleHealthAdapterConfig): ProviderAdapter {
  if (
    config.clientId.trim().length === 0 ||
    config.clientSecret.trim().length === 0 ||
    config.redirectUri.trim().length === 0
  ) {
    throw new ConnectorError(
      'missing_configuration',
      'Google Health adapter requires clientId, clientSecret and redirectUri',
      { provider: 'google_health' },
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
      provider: 'google_health',
    });
  const userAgent = config.userAgent ?? DEFAULT_USER_AGENT;
  const initialLookbackDays = config.initialLookbackDays ?? DEFAULT_INITIAL_LOOKBACK_DAYS;
  const maxPages = config.maxPages ?? DEFAULT_MAX_PAGES;

  function tokensFromResponse(
    payload: GoogleTokenResponse,
    fallback?: { refreshToken?: string; tokenType?: string },
  ): OAuthTokens {
    const tokens: OAuthTokens = {
      accessToken: payload.access_token,
      tokenType: payload.token_type ?? fallback?.tokenType ?? 'Bearer',
    };
    const refreshToken = payload.refresh_token ?? fallback?.refreshToken;
    if (refreshToken !== undefined) tokens.refreshToken = refreshToken;
    if (payload.expires_in !== undefined) {
      tokens.expiresAt = new Date(now().getTime() + payload.expires_in * 1000).toISOString();
    }
    if (payload.scope !== undefined) tokens.scope = payload.scope;
    return tokens;
  }

  async function requestTokens(
    form: Record<string, string>,
    label: string,
  ): Promise<GoogleTokenResponse> {
    try {
      const response = await http.request({
        method: 'POST',
        url: GOOGLE_HEALTH_TOKEN_ENDPOINT,
        headers: { 'User-Agent': userAgent, Accept: 'application/json' },
        form,
      });
      return parseProviderPayload(GoogleTokenResponseSchema, response.body, label, 'google_health');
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
          `Google Health rejected the token request (${String(error.status)})`,
          { provider: 'google_health', status: error.status, cause: error },
        );
      }
      throw error;
    }
  }

  return {
    id: 'google_health',
    displayName: 'Google Health',

    authorizeUrl(params: AuthorizeUrlParams): string {
      const url = new URL(GOOGLE_HEALTH_AUTHORIZE_ENDPOINT);
      url.searchParams.set('response_type', 'code');
      url.searchParams.set('client_id', config.clientId);
      url.searchParams.set('redirect_uri', params.redirectUri ?? config.redirectUri);
      url.searchParams.set('scope', (params.scopes ?? GOOGLE_HEALTH_SCOPES).join(' '));
      url.searchParams.set('state', params.state);
      url.searchParams.set('access_type', 'offline');
      url.searchParams.set('prompt', 'consent');
      if (params.codeChallenge !== undefined && params.codeChallenge.length > 0) {
        url.searchParams.set('code_challenge', params.codeChallenge);
        url.searchParams.set('code_challenge_method', 'S256');
      }
      return url.toString();
    },

    async exchangeCode(params: ExchangeCodeParams): Promise<OAuthTokens> {
      const form: Record<string, string> = {
        grant_type: 'authorization_code',
        code: params.code,
        client_id: config.clientId,
        client_secret: config.clientSecret,
        redirect_uri: params.redirectUri ?? config.redirectUri,
      };
      if (params.codeVerifier !== undefined) form.code_verifier = params.codeVerifier;
      const payload = await requestTokens(form, 'Google Health token exchange');
      return tokensFromResponse(payload);
    },

    async refreshTokens(tokens: ProviderTokens): Promise<ProviderTokens> {
      if (tokens.refreshToken === undefined || tokens.refreshToken.length === 0) {
        throw new ConnectorError('auth_expired', 'Google Health connection has no refresh token', {
          provider: 'google_health',
        });
      }
      const payload = await requestTokens(
        {
          grant_type: 'refresh_token',
          refresh_token: tokens.refreshToken,
          client_id: config.clientId,
          client_secret: config.clientSecret,
        },
        'Google Health token refresh',
      );
      const refreshed = tokensFromResponse(payload, {
        refreshToken: tokens.refreshToken,
        tokenType: tokens.tokenType,
      });
      return { ...refreshed, userId: tokens.userId };
    },

    async revoke(tokens: ProviderTokens): Promise<void> {
      await http.request({
        method: 'POST',
        url: GOOGLE_HEALTH_REVOKE_ENDPOINT,
        headers: { 'User-Agent': userAgent, Accept: 'application/json' },
        form: { token: tokens.refreshToken ?? tokens.accessToken },
      });
    },

    async fetchSince(tokens: ProviderTokens, cursor: string | null): Promise<ProviderFetchResult> {
      const userId = parseProviderPayload(Uuid, tokens.userId, 'tokens.userId', 'google_health');
      const today = utcDate(now());
      const since = cursor === null ? addDays(today, -initialLookbackDays) : parseCursor(cursor);
      const upper = addDays(today, 1);
      const headers = {
        Authorization: `Bearer ${tokens.accessToken}`,
        'User-Agent': userAgent,
        Accept: 'application/json',
      };

      const workouts: Workout[] = [];
      const samples: MetricSample[] = [];
      const sleepSessions: SleepSession[] = [];

      for (const spec of GOOGLE_DATA_TYPES) {
        const filter = buildFilter(spec, since, upper);
        const points = await fetchSpec(http, headers, spec, filter, maxPages);
        for (const point of points) {
          const mapped = mappedRecords(spec.dataType, point, userId);
          if (mapped.workout !== undefined) workouts.push(mapped.workout);
          if (mapped.sleep !== undefined) sleepSessions.push(mapped.sleep);
          samples.push(...mapped.samples);
        }
      }

      return {
        workouts: dedupeBySourceRecordId(workouts),
        samples: dedupeBySourceRecordId(samples),
        sleepSessions: dedupeBySourceRecordId(sleepSessions),
        nextCursor: today,
      };
    },
  };
}
