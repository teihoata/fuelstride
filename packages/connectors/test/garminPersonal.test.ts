import { describe, expect, it } from 'vitest';

import { ConnectorError } from '../src/errors.js';
import { createGarminAdapter } from '../src/garmin/adapter.js';
import {
  createGarminPersonalAdapter,
  GARMIN_PERSONAL_BACKFILL_DAYS,
  PERSONAL_KEY_SCOPE,
} from '../src/garmin/personal/index.js';
import { nextSlice } from '../src/garmin/personal/adapter.js';
import type { FetchLike } from '../src/http.js';
import responses from './fixtures/garmin-personal/responses.json' with { type: 'json' };

const USER_ID = '01936c8e-1c2a-7000-8000-000000000001';
const KEY = 'invented-personal-key-000';
const NOW = new Date('2026-12-23T00:00:00.000Z');
const EXPIRES = NOW.getTime() / 1000 + 86_400;
const TOKEN = `header.${Buffer.from(JSON.stringify({ exp: EXPIRES })).toString('base64url')}.sig`;

interface Call {
  method: string;
  url: URL;
  authorization: string | null;
}

function body(path: string): unknown {
  if (path.includes('/activitylist-service/')) return responses.activities;
  if (path.includes('/dailysummaries')) return responses.daily;
  if (path.includes('/dailySleepSummariesByDate')) return responses.sleep;
  if (path.includes('/hrv-service/')) return responses.hrv;
  if (path.includes('/maxmet/')) return responses.maxMet;
  return responses.weight;
}

function fakeGarmin(override: (url: URL) => Response | undefined = () => undefined) {
  const calls: Call[] = [];
  const fetch: FetchLike = (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input.toString());
    calls.push({
      method: init?.method ?? 'GET',
      url,
      authorization: new Headers(init?.headers).get('authorization'),
    });
    const given = override(url);
    if (given !== undefined) return Promise.resolve(given);
    if (url.pathname.endsWith('/token')) return Promise.resolve(new Response(TOKEN));
    return Promise.resolve(Response.json(body(url.pathname)));
  };
  const adapter = createGarminPersonalAdapter({
    fetch,
    sleep: () => Promise.resolve(),
    now: () => NOW,
  });
  return { adapter, calls };
}

const tokens = {
  accessToken: TOKEN,
  refreshToken: KEY,
  tokenType: 'Bearer',
  scope: PERSONAL_KEY_SCOPE,
  userId: USER_ID,
};
const context = { timeZone: 'Pacific/Auckland' };

async function failureOf(run: Promise<unknown>): Promise<ConnectorError> {
  try {
    await run;
  } catch (error) {
    if (error instanceof ConnectorError) return error;
    throw error;
  }
  throw new Error('expected a failure');
}

describe('Garmin personal key', () => {
  it('exchanges the key for a token that is renewed an hour before it expires', async () => {
    const { adapter, calls } = fakeGarmin();
    const connected = await adapter.connectWithKey(KEY);
    expect(connected).toEqual({
      accessToken: TOKEN,
      refreshToken: KEY,
      tokenType: 'Bearer',
      scope: PERSONAL_KEY_SCOPE,
      expiresAt: new Date((EXPIRES - 3600) * 1000).toISOString(),
    });
    expect(calls[0]?.method).toBe('POST');
    expect(calls[0]?.url.toString()).toBe(
      'https://personal.connectapi.garmin.com/personalapitoken-service/personal-api/personal-api-key/token',
    );
    expect(calls[0]?.authorization).toBe(`ApiKey ${KEY}`);
    const renewed = await adapter.refreshTokens(tokens);
    expect(renewed.userId).toBe(USER_ID);
    expect(calls).toHaveLength(2);
  });

  it.each([
    [401, 'auth_expired'],
    [403, 'auth_expired'],
    [400, 'auth_expired'],
    [429, 'rate_limited'],
    [503, 'provider_down'],
  ])('maps a %i exchange to %s without carrying the response or key', async (status, code) => {
    const { adapter, calls } = fakeGarmin(
      () => new Response(`echo ${KEY}`, { status, headers: { 'retry-after': '120' } }),
    );
    const failure = await failureOf(adapter.connectWithKey(KEY));
    expect(failure.code).toBe(code);
    expect(calls).toHaveLength(1);
    expect(failure.cause).toBeUndefined();
    expect(`${failure.message}${failure.stack ?? ''}${JSON.stringify(failure)}`).not.toContain(KEY);
    if (status === 429) expect(failure.retryAfterSeconds).toBe(120);
  });

  it('never sends a key that could not be a header value', async () => {
    const { adapter, calls } = fakeGarmin();
    const failure = await failureOf(adapter.connectWithKey('two words\nand a line'));
    expect(failure.code).toBe('auth_expired');
    expect(failure.message).not.toContain('two words');
    expect(calls).toHaveLength(0);
  });

  it('reads the newest 28 days with one request per kind of data and maps them', async () => {
    const { adapter, calls } = fakeGarmin();
    const result = await adapter.fetchSince(tokens, null, context);
    expect(calls.map((call) => call.url.pathname)).toEqual([
      '/activitylist-service/activities/search/activities',
      '/usersummary-service/v2/dailysummaries',
      '/sleep-service/sleep/dailySleepSummariesByDate',
      '/hrv-service/hrv/daily/2026-11-26/2026-12-23',
      '/metrics-service/metrics/maxmet/daily/2026-11-26/2026-12-23',
      '/weight-service/weight/range/2026-11-26/2026-12-23',
    ]);
    expect(calls[0]?.url.searchParams.get('startDate')).toBe('2026-11-24');
    expect(calls.every((call) => call.authorization === `Bearer ${TOKEN}`)).toBe(true);
    expect(result.hasMore).toBe(true);

    expect(result.workouts).toHaveLength(1);
    expect(result.workouts[0]).toMatchObject({
      sourceRecordId: 'garmin:activity:900001',
      sport: 'run',
      startTime: '2026-12-21T18:00:00.000Z',
      endTime: '2026-12-21T18:51:40.200Z',
      durationS: 3000.4,
      distanceM: 10000.5,
      energyKJ: 2677.76,
      hrZoneSeconds: [100, 400, 1500, 900, 0],
    });
    // A skipped activity is still listed, so it is not taken for a deleted one.
    expect(result.workoutWindow?.keepSourceRecordIds).toEqual([
      'garmin:activity:900001',
      'garmin:activity:900002',
    ]);

    const values = Object.fromEntries(result.samples.map((entry) => [entry.type, entry.value]));
    expect(values).toEqual({
      steps: 12345,
      active_energy_kj: 2092,
      resting_energy_kj: 7112.8,
      resting_hr: 48,
      respiratory_rate: 14,
      spo2_pct: 96,
      body_battery: 62,
      sleep_score: 81,
      hrv_rmssd_ms: 58,
      vo2max: 52.4,
      weight_kg: 72.5,
      body_fat_pct: 15.5,
      bone_mass_kg: 3.2,
      muscle_mass_kg: 34,
    });
    const steps = result.samples.find((entry) => entry.type === 'steps');
    expect(steps).toMatchObject({
      startTime: '2026-12-21T11:00:00.000Z',
      endTime: '2026-12-22T11:00:00.000Z',
    });

    expect(result.sleepSessions).toHaveLength(2);
    expect(result.sleepSessions[0]).toMatchObject({
      startTime: new Date(1797935400000).toISOString(),
      endTime: '2026-12-22T17:30:00.000Z',
      stagesS: { awake: 900, light: 14400, deep: 5400, rem: 6000 },
    });
  });

  it('treats an empty or missing health answer as no data', async () => {
    const { adapter } = fakeGarmin((url) => {
      if (url.pathname.includes('hrv-service')) return new Response(null, { status: 204 });
      if (url.pathname.includes('maxmet')) return new Response('', { status: 404 });
      if (url.pathname.includes('weight')) return Response.json({});
      return undefined;
    });
    const result = await adapter.fetchSince(tokens, null, context);
    expect(result.samples.some((entry) => entry.type === 'hrv_rmssd_ms')).toBe(false);
  });

  it('fails the slice, keeping no cursor, when Garmin limits a request', async () => {
    const { adapter, calls } = fakeGarmin((url) =>
      url.pathname.includes('dailySleep')
        ? new Response('slow down', { status: 429, headers: { 'retry-after': '600' } })
        : undefined,
    );
    const failure = await failureOf(adapter.fetchSince(tokens, null, context));
    expect(failure).toMatchObject({ code: 'rate_limited', retryAfterSeconds: 600 });
    expect(calls).toHaveLength(3);
  });

  it('pages through activities', async () => {
    const page = Array.from({ length: 99 }, (_, index) => ({ activityId: index }));
    const { adapter, calls } = fakeGarmin((url) => {
      if (!url.pathname.includes('activitylist')) return undefined;
      return Response.json(url.searchParams.get('start') === '0' ? page : []);
    });
    await adapter.fetchSince(tokens, null, context);
    const starts = calls
      .filter((call) => call.url.pathname.includes('activitylist'))
      .map((call) => call.url.searchParams.get('start'));
    expect(starts).toEqual(['0', '99']);
  });

  it('keeps personal and business tokens apart', async () => {
    const { adapter, calls } = fakeGarmin();
    const business = { ...tokens, scope: undefined };
    expect((await failureOf(adapter.refreshTokens(business))).code).toBe('auth_expired');
    expect((await failureOf(adapter.fetchSince(business, null))).code).toBe('auth_expired');
    const programme = createGarminAdapter({
      clientId: 'id',
      clientSecret: 'secret',
      redirectUri: 'https://example.test/callback',
      fetch: () => Promise.reject(new Error('must not be called')),
    });
    expect((await failureOf(programme.refreshTokens(tokens))).code).toBe('auth_expired');
    expect((await failureOf(programme.fetchSince(tokens, null))).code).toBe('auth_expired');
    expect(calls).toHaveLength(0);
  });
});

describe('Garmin sync positions', () => {
  it('walks history newest first, then syncs with an overlap', () => {
    let slice = nextSlice(null, '2026-12-23');
    let days = 0;
    let oldest = slice.from;
    for (let step = 0; step < 20; step += 1) {
      days += (Date.parse(slice.to) - Date.parse(slice.from)) / 86_400_000 + 1;
      oldest = slice.from;
      if (slice.next.older === null) break;
      slice = nextSlice(slice.next, '2026-12-23');
    }
    expect(days).toBe(GARMIN_PERSONAL_BACKFILL_DAYS);
    expect(oldest).toBe('2026-06-27');
    expect(nextSlice(slice.next, '2026-12-24')).toMatchObject({
      from: '2026-12-16',
      to: '2026-12-24',
    });
  });

  it('catches up in slices after a long gap, keeping unread history', () => {
    const older = { from: '2026-05-01', until: '2026-05-31' };
    const slice = nextSlice({ v: 1, to: '2026-09-01', older }, '2026-12-23');
    expect(slice).toMatchObject({ from: '2026-08-25', to: '2026-09-21', next: { older } });
  });
});
