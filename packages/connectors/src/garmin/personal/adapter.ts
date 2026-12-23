/**
 * Garmin Connect Personal API: a person makes their own key on Garmin Connect and this server
 * reads their own data with it. Endpoints and the token exchange follow Garmin's published
 * OpenAPI document and Garmin's Apache-2.0 client (github.com/garmin/connect-personal-api-python).
 *
 * No error thrown here carries a provider response, a request header or a cause, so the key and
 * the token cannot reach a log or a stored job error through one.
 */
import { addDays, daysBetween, localDateInTimeZone } from '@fuelstride/core';
import { z } from 'zod';

import { ConnectorError } from '../../errors.js';
import { HttpClient, type HttpClientOptions, type HttpRequest } from '../../http.js';
import { parseProviderPayload } from '../../parse.js';
import type {
  FetchContext,
  OAuthTokens,
  ProviderAdapter,
  ProviderFetchResult,
  ProviderTokens,
} from '../../types.js';
import { PERSONAL_KEY_SCOPE } from './scope.js';
import {
  activityRecordId,
  localDay,
  mapActivity,
  mapDailySummary,
  mapHrv,
  mapMaxMet,
  mapSleep,
  mapWeight,
  type MappingContext,
} from './mapping.js';
import {
  ActivityIdSchema,
  ActivityListSchema,
  DailySummaryListSchema,
  HrvListSchema,
  MaxMetListSchema,
  SleepListSchema,
  WeightRangeSchema,
} from './schemas.js';

export const GARMIN_PERSONAL_API_BASE = 'https://personal.connectapi.garmin.com';
export const GARMIN_PERSONAL_TOKEN_PATH =
  '/personalapitoken-service/personal-api/personal-api-key/token';

export const GARMIN_PERSONAL_POLICY_NOTE =
  'Read with your own Garmin key, for your personal use. Not sent to AI unless you allow it, and never shared with outside agents.';

/** Days of history the first sync reads: several times the 42-day fitness and 28-day baselines. */
export const GARMIN_PERSONAL_BACKFILL_DAYS = 180;
/** One fetch covers at most this many days: the shortest range any endpoint used here allows. */
export const GARMIN_PERSONAL_SLICE_DAYS = 28;
/** Health days read again on each sync, for a watch that uploads late. */
const HEALTH_OVERLAP_DAYS = 7;
/** Activities read again on each sync, so late uploads, edits and deletions are seen. */
const ACTIVITY_OVERLAP_DAYS = 30;
const ACTIVITY_PAGE_SIZE = 99;
const MAX_ACTIVITY_PAGES = 10;
const PAUSE_BETWEEN_REQUESTS_MS = 500;
/** The token is exchanged again this long before it expires, as Garmin's own client does. */
const RENEW_BEFORE_EXPIRY_MS = 60 * 60 * 1000;
/** Printable ASCII with no spaces: anything else cannot be a key, or be put in a header. */
const KEY_PATTERN = /^[\x21-\x7e]+$/;

const CursorSchema = z.strictObject({
  v: z.literal(1),
  /** The last local date the newest data was read up to. */
  to: z.iso.date(),
  /** History still to read, newest first. */
  older: z.strictObject({ from: z.iso.date(), until: z.iso.date() }).nullable(),
});
type Cursor = z.infer<typeof CursorSchema>;

export interface GarminPersonalAdapterConfig extends HttpClientOptions {
  /** Reuse a configured client (for example one backed by the fixture harness). */
  http?: HttpClient;
  userAgent?: string;
  pauseMs?: number;
}

export interface GarminPersonalAdapter extends ProviderAdapter {
  connectWithKey(apiKey: string): Promise<OAuthTokens>;
}

interface Slice {
  from: string;
  to: string;
  next: Cursor;
}

function parseCursor(cursor: string | null): Cursor | null {
  if (cursor === null) return null;
  try {
    const parsed = CursorSchema.safeParse(JSON.parse(cursor));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/**
 * The days to read next. A first sync reads the newest slice, then older ones; later syncs catch
 * up from the last date read, and always read the last few days again.
 */
export function nextSlice(cursor: Cursor | null, today: string): Slice {
  const span = GARMIN_PERSONAL_SLICE_DAYS - 1;
  const later = (a: string, b: string) => (a > b ? a : b);
  if (cursor === null) {
    const target = addDays(today, 1 - GARMIN_PERSONAL_BACKFILL_DAYS);
    const from = later(addDays(today, -span), target);
    return {
      from,
      to: today,
      next: { v: 1, to: today, older: { from: target, until: addDays(from, -1) } },
    };
  }
  if (cursor.older !== null && daysBetween(cursor.to, today) <= 0) {
    const { from: target, until } = cursor.older;
    const from = later(addDays(until, -span), target);
    const older = from === target ? null : { from: target, until: addDays(from, -1) };
    return { from, to: until, next: { v: 1, to: cursor.to, older } };
  }
  const last = cursor.to < today ? cursor.to : today;
  const from = addDays(last, -HEALTH_OVERLAP_DAYS);
  const to = daysBetween(from, today) > span ? addDays(from, span) : today;
  return { from, to, next: { v: 1, to, older: cursor.older } };
}

function sanitised(error: unknown, task: string): ConnectorError {
  if (error instanceof ConnectorError) {
    return new ConnectorError(error.code, `Garmin ${task} failed (${error.code})`, {
      provider: 'garmin',
      status: error.status,
      retryAfterSeconds: error.retryAfterSeconds,
    });
  }
  return new ConnectorError('provider_down', `Garmin ${task} failed`, { provider: 'garmin' });
}

/** The token's expiry from its `exp` claim; the signature is Garmin's to check, not ours. */
function tokenExpiry(token: string): number {
  const payload = token.split('.')[1];
  if (token.split('.').length === 3 && payload !== undefined) {
    try {
      const claims: unknown = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
      const parsed = z.object({ exp: z.number().positive() }).safeParse(claims);
      if (parsed.success) return parsed.data.exp * 1000;
    } catch {
      // Falls through to the error below.
    }
  }
  throw new ConnectorError('invalid_response', 'Garmin returned a token with no expiry', {
    provider: 'garmin',
  });
}

export function createGarminPersonalAdapter(
  config: GarminPersonalAdapterConfig = {},
): GarminPersonalAdapter {
  const now = config.now ?? (() => new Date());
  const sleep =
    config.sleep ??
    ((ms: number) =>
      new Promise<void>((resolve) => {
        setTimeout(resolve, ms);
      }));
  const pauseMs = config.pauseMs ?? PAUSE_BETWEEN_REQUESTS_MS;
  const userAgent = config.userAgent ?? 'Fuelstride/0.0';
  // No retries in the client: the sync schedule backs off and honours Retry-After instead.
  const http =
    config.http ??
    new HttpClient({
      fetch: config.fetch,
      timeoutMs: config.timeoutMs ?? 30_000,
      maxRetries: 0,
      now: config.now,
      provider: 'garmin',
    });

  async function connectWithKey(apiKey: string): Promise<OAuthTokens> {
    if (!KEY_PATTERN.test(apiKey)) {
      throw new ConnectorError('auth_expired', 'The Garmin key is not valid', {
        provider: 'garmin',
      });
    }
    let token: string;
    try {
      const response = await http.request({
        method: 'POST',
        url: `${GARMIN_PERSONAL_API_BASE}${GARMIN_PERSONAL_TOKEN_PATH}`,
        headers: { Accept: '*/*', Authorization: `ApiKey ${apiKey}`, 'User-Agent': userAgent },
        maxRetries: 0,
      });
      token = response.text.trim();
    } catch (error) {
      const failure = sanitised(error, 'key exchange');
      // A request refused outright (not rate limited, not an outage) means the key is no good.
      if (failure.status === 400 || failure.status === 401 || failure.status === 403) {
        throw new ConnectorError('auth_expired', 'Garmin did not accept the key', {
          provider: 'garmin',
          status: failure.status,
        });
      }
      throw failure;
    }
    const expiresMs = tokenExpiry(token) - RENEW_BEFORE_EXPIRY_MS;
    return {
      accessToken: token,
      refreshToken: apiKey,
      tokenType: 'Bearer',
      expiresAt: new Date(expiresMs).toISOString(),
      scope: PERSONAL_KEY_SCOPE,
    };
  }

  function requirePersonalTokens(tokens: ProviderTokens): void {
    if (tokens.scope !== PERSONAL_KEY_SCOPE) {
      throw new ConnectorError('auth_expired', 'This Garmin connection has no personal key', {
        provider: 'garmin',
      });
    }
  }

  async function get<T>(
    accessToken: string,
    schema: z.ZodType<T>,
    path: string,
    query: HttpRequest['query'],
    empty: T,
    options: { missingIsEmpty?: boolean } = {},
  ): Promise<T> {
    let body: unknown;
    try {
      const response = await http.request({
        url: `${GARMIN_PERSONAL_API_BASE}${path}`,
        query,
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${accessToken}`,
          'User-Agent': userAgent,
        },
        maxRetries: 0,
      });
      body = response.body;
    } catch (error) {
      const failure = sanitised(error, 'request');
      if (options.missingIsEmpty === true && failure.status === 404) return empty;
      throw failure;
    } finally {
      await sleep(pauseMs);
    }
    if (body === undefined || body === null) return empty;
    return parseProviderPayload(schema, body, `Garmin ${path.split('/')[1] ?? ''}`, 'garmin');
  }

  async function activities(
    accessToken: string,
    startDate: string,
    endDate: string,
  ): Promise<{ items: unknown[]; complete: boolean }> {
    const items: unknown[] = [];
    for (let page = 0; page < MAX_ACTIVITY_PAGES; page += 1) {
      const batch = await get(
        accessToken,
        ActivityListSchema,
        '/activitylist-service/activities/search/activities',
        { startDate, endDate, start: page * ACTIVITY_PAGE_SIZE, limit: ACTIVITY_PAGE_SIZE },
        [],
      );
      items.push(...batch);
      if (batch.length < ACTIVITY_PAGE_SIZE) return { items, complete: true };
    }
    return { items, complete: false };
  }

  async function fetchSince(
    tokens: ProviderTokens,
    cursor: string | null,
    context?: FetchContext,
  ): Promise<ProviderFetchResult> {
    requirePersonalTokens(tokens);
    const timeZone = context?.timeZone ?? 'Pacific/Auckland';
    const mapping: MappingContext = { userId: tokens.userId, timeZone };
    const today = localDateInTimeZone(now().toISOString(), timeZone);
    const slice = nextSlice(parseCursor(cursor), today);
    const { from, to } = slice;
    const token = tokens.accessToken;
    const range = { startDate: from, endDate: to };
    const newest = to === today;
    const rereadFrom = addDays(today, 1 - ACTIVITY_OVERLAP_DAYS);
    const activitiesFrom = newest && rereadFrom < from ? rereadFrom : from;
    // Tomorrow covers a watch whose clock is ahead of the profile's time zone.
    const listed = await activities(token, activitiesFrom, newest ? addDays(to, 1) : to);
    const missingIsEmpty = { missingIsEmpty: true };

    const daily = await get(
      token,
      DailySummaryListSchema,
      '/usersummary-service/v2/dailysummaries',
      range,
      {},
      missingIsEmpty,
    );
    const nights = await get(
      token,
      SleepListSchema,
      '/sleep-service/sleep/dailySleepSummariesByDate',
      range,
      [],
      missingIsEmpty,
    );
    const hrv = await get(
      token,
      HrvListSchema,
      `/hrv-service/hrv/daily/${from}/${to}`,
      undefined,
      {},
      missingIsEmpty,
    );
    const maxMet = await get(
      token,
      MaxMetListSchema,
      `/metrics-service/metrics/maxmet/daily/${from}/${to}`,
      undefined,
      [],
      missingIsEmpty,
    );
    const weight = await get(
      token,
      WeightRangeSchema,
      `/weight-service/weight/range/${from}/${to}`,
      { includeAll: true },
      {},
      missingIsEmpty,
    );

    const sleep = nights.map((night) => mapSleep(night, mapping));
    const weighIns = (weight.dailyWeightSummaries ?? []).flatMap(
      (day) => day.allWeightMetrics ?? [day.latestWeight],
    );
    const result: ProviderFetchResult = {
      workouts: listed.items.flatMap((item) => mapActivity(item, mapping)),
      samples: [
        ...(daily.data ?? []).flatMap((day) => mapDailySummary(day, mapping)),
        ...sleep.flatMap((night) => night.samples),
        ...(hrv.hrvSummaries ?? []).flatMap((entry) => mapHrv(entry, mapping)),
        ...maxMet.flatMap((entry) => mapMaxMet(entry, mapping)),
        ...weighIns.flatMap((entry) => mapWeight(entry, mapping)),
      ],
      sleepSessions: sleep.flatMap((night) => night.sleepSessions),
      nextCursor: JSON.stringify(slice.next),
      hasMore: slice.next.older !== null || slice.next.to < today,
    };

    // Activities Garmin no longer lists were deleted there. The window is narrowed by two days at
    // each closed end so a time zone difference cannot remove one that is just outside it.
    const ids = listed.items.map((item) => ActivityIdSchema.safeParse(item));
    if (listed.complete && ids.every((id) => id.success)) {
      result.workoutWindow = {
        from: localDay(addDays(activitiesFrom, 2), timeZone).startTime,
        to: localDay(addDays(to, newest ? 2 : -1), timeZone).startTime,
        keepSourceRecordIds: ids.map((id) => activityRecordId(id.data.activityId)),
      };
    }
    return result;
  }

  return {
    id: 'garmin',
    displayName: 'Garmin',
    connectWithKey,
    fetchSince,

    authorizeUrl(): string {
      throw new ConnectorError('invalid_request', 'Garmin connects with a personal key here', {
        provider: 'garmin',
      });
    },

    exchangeCode(): Promise<OAuthTokens> {
      return Promise.reject(
        new ConnectorError('invalid_request', 'Garmin connects with a personal key here', {
          provider: 'garmin',
        }),
      );
    },

    async refreshTokens(tokens: ProviderTokens): Promise<ProviderTokens> {
      requirePersonalTokens(tokens);
      const renewed = await connectWithKey(tokens.refreshToken ?? '');
      return { ...renewed, userId: tokens.userId };
    },

    /** There is nothing to revoke: the person deletes their key on Garmin Connect. */
    revoke(): Promise<void> {
      return Promise.resolve();
    },
  };
}
