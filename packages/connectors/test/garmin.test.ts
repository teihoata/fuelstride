import { readFileSync } from 'node:fs';

import { MetricSampleSchema, SleepSessionSchema, WorkoutSchema } from '@fuelstride/core';
import { describe, expect, it } from 'vitest';

import {
  ConnectorError,
  createGarminAdapter,
  FixtureHarness,
  HttpClient,
  mapGarminActivityType,
  mapGarminDaily,
  mapGarminHrv,
  mapGarminPayload,
  mapGarminStress,
  mapGarminUserMetrics,
  GARMIN_ATTRIBUTION,
  GARMIN_AUTHORIZE_ENDPOINT,
  GARMIN_METADATA,
  GARMIN_PULL_ENDPOINTS,
  GARMIN_TOKEN_ENDPOINT,
  GARMIN_USER_ID_ENDPOINT,
  GARMIN_USER_REGISTRATION_ENDPOINT,
  type FixtureExchange,
  type GarminAdapterConfig,
  type HeaderBag,
  type ProviderTokens,
} from '../src/index.js';

const NOW = new Date('2026-12-21T08:00:00Z');
const USER_ID = '01936c8e-1c2a-7000-8000-000000000001';
const BASE_CONFIG: GarminAdapterConfig = {
  clientId: 'garmin-client',
  clientSecret: 'garmin-secret',
  redirectUri: 'https://api.example.test/connections/garmin/callback',
  webhookToken: 'webhook-secret',
  now: () => NOW,
  sleep: () => Promise.resolve(),
};
const TOKENS: ProviderTokens = {
  userId: USER_ID,
  providerUserId: 'garmin-user-1',
  accessToken: 'access-token',
  refreshToken: 'refresh-token',
  tokenType: 'bearer',
};

function loadFixture(name: string): FixtureExchange[] {
  const path = new URL(`./fixtures/garmin/${name}`, import.meta.url);
  const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'));
  return parsed as FixtureExchange[];
}

function loadPushPayload(): Record<string, unknown> {
  const path = new URL('./fixtures/garmin/push-payload.json', import.meta.url);
  const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'));
  return parsed as Record<string, unknown>;
}

function setup(fixture: FixtureExchange[], overrides: Partial<GarminAdapterConfig> = {}) {
  const harness = new FixtureHarness(fixture);
  const adapter = createGarminAdapter({ ...BASE_CONFIG, fetch: harness.fetch, ...overrides });
  return { adapter, harness };
}

async function captureError(promise: Promise<unknown>): Promise<ConnectorError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(ConnectorError);
    if (error instanceof ConnectorError) return error;
    throw error;
  }
  throw new Error('Expected a ConnectorError');
}

describe('Garmin adapter configuration and authorization', () => {
  it('builds the authorization URL with PKCE and no scope parameter', () => {
    const adapter = createGarminAdapter(BASE_CONFIG);
    const url = new URL(adapter.authorizeUrl({ state: 'state-1', codeChallenge: 'challenge-1' }));
    expect(url.origin + url.pathname).toBe(GARMIN_AUTHORIZE_ENDPOINT);
    expect(url.searchParams.get('response_type')).toBe('code');
    expect(url.searchParams.get('client_id')).toBe('garmin-client');
    expect(url.searchParams.get('redirect_uri')).toBe(
      'https://api.example.test/connections/garmin/callback',
    );
    expect(url.searchParams.get('state')).toBe('state-1');
    expect(url.searchParams.get('code_challenge')).toBe('challenge-1');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.has('scope')).toBe(false);
  });

  it('allows overriding redirect URI and scopes, and requires PKCE', () => {
    const adapter = createGarminAdapter(BASE_CONFIG);
    const url = new URL(
      adapter.authorizeUrl({
        state: 'state-2',
        codeChallenge: 'challenge-2',
        redirectUri: 'https://other.example/callback',
        scopes: ['PARTNER_READ'],
      }),
    );
    expect(url.searchParams.get('redirect_uri')).toBe('https://other.example/callback');
    expect(url.searchParams.get('scope')).toBe('PARTNER_READ');
    expect(() => adapter.authorizeUrl({ state: 'state-3' })).toThrow(ConnectorError);
    try {
      adapter.authorizeUrl({ state: 'state-3', codeChallenge: '' });
    } catch (error) {
      expect(error).toBeInstanceOf(ConnectorError);
      expect((error as ConnectorError).code).toBe('invalid_request');
    }
  });

  it('rejects missing configuration', () => {
    expect(() => createGarminAdapter({ ...BASE_CONFIG, clientId: ' ' })).toThrow(ConnectorError);
    expect(() => createGarminAdapter({ ...BASE_CONFIG, clientSecret: '' })).toThrow(ConnectorError);
    expect(() => createGarminAdapter({ ...BASE_CONFIG, redirectUri: '' })).toThrow(ConnectorError);
  });

  it('exchanges an authorization code, fetches the Garmin user id and computes expiry', async () => {
    const harness = new FixtureHarness([
      {
        method: 'POST',
        url: GARMIN_TOKEN_ENDPOINT,
        response: {
          body: {
            access_token: 'access-1',
            token_type: 'bearer',
            expires_in: 86400,
            refresh_token: 'refresh-1',
            scope: 'PARTNER_READ CONNECT_READ',
            jti: 'jti-1',
          },
        },
      },
      {
        url: GARMIN_USER_ID_ENDPOINT,
        response: { body: { userId: 'garmin-user-1' } },
      },
    ]);
    const adapter = createGarminAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
    const tokens = await adapter.exchangeCode({
      code: 'code-1',
      codeVerifier: 'verifier-1',
      redirectUri: 'https://api.example.test/callback',
    });
    expect(tokens).toEqual({
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      tokenType: 'bearer',
      expiresAt: '2026-12-22T08:00:00.000Z',
      scope: 'PARTNER_READ CONNECT_READ',
      providerUserId: 'garmin-user-1',
    });
    expect(harness.requests[0]?.headers['user-agent']).toBe('Fuelstride/0.0');
    const body = new URLSearchParams(harness.requests[0]?.body ?? '');
    expect(body.get('grant_type')).toBe('authorization_code');
    expect(body.get('code')).toBe('code-1');
    expect(body.get('code_verifier')).toBe('verifier-1');
    expect(body.get('redirect_uri')).toBe('https://api.example.test/callback');
    expect(body.get('client_id')).toBe('garmin-client');
    expect(body.get('client_secret')).toBe('garmin-secret');
    expect(harness.requests[1]?.headers.authorization).toBe('Bearer access-1');
    harness.assertAllConsumed();
  });

  it('requires the PKCE verifier and handles optional token fields', async () => {
    const harness = new FixtureHarness([
      {
        method: 'POST',
        url: GARMIN_TOKEN_ENDPOINT,
        response: { body: { access_token: 'access-2', token_type: 'bearer' } },
      },
      {
        url: GARMIN_USER_ID_ENDPOINT,
        response: { body: { userId: 'garmin-user-2' } },
      },
    ]);
    const adapter = createGarminAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
    const missing = await captureError(adapter.exchangeCode({ code: 'code-2' }));
    expect(missing.code).toBe('invalid_request');
    expect(harness.requests).toHaveLength(0);
    const tokens = await adapter.exchangeCode({ code: 'code-2', codeVerifier: 'verifier-2' });
    expect(tokens).toEqual({
      accessToken: 'access-2',
      tokenType: 'bearer',
      providerUserId: 'garmin-user-2',
    });
    const body = new URLSearchParams(harness.requests[0]?.body ?? '');
    expect(body.get('redirect_uri')).toBe('https://api.example.test/connections/garmin/callback');
    harness.assertAllConsumed();
  });

  it('maps token rejections to typed errors and rejects bad payloads', async () => {
    const harness = new FixtureHarness([
      {
        method: 'POST',
        url: GARMIN_TOKEN_ENDPOINT,
        response: { status: 400, body: { error_description: 'Code expired' } },
      },
      {
        method: 'POST',
        url: GARMIN_TOKEN_ENDPOINT,
        response: { status: 500 },
      },
      {
        method: 'POST',
        url: GARMIN_TOKEN_ENDPOINT,
        response: { body: { token_type: 'bearer' } },
      },
      {
        method: 'POST',
        url: GARMIN_TOKEN_ENDPOINT,
        response: { body: { access_token: 'access-3', token_type: 'bearer' } },
      },
      {
        url: GARMIN_USER_ID_ENDPOINT,
        response: { body: {} },
      },
    ]);
    const adapter = createGarminAdapter({
      ...BASE_CONFIG,
      fetch: harness.fetch,
      maxRetries: 0,
    });
    const rejected = await captureError(
      adapter.exchangeCode({ code: 'expired', codeVerifier: 'verifier' }),
    );
    expect(rejected.code).toBe('auth_expired');
    expect(rejected.status).toBe(400);
    const down = await captureError(
      adapter.exchangeCode({ code: 'retry', codeVerifier: 'verifier' }),
    );
    expect(down.code).toBe('provider_down');
    const invalid = await captureError(
      adapter.exchangeCode({ code: 'bad', codeVerifier: 'verifier' }),
    );
    expect(invalid.code).toBe('invalid_response');
    const badUserId = await captureError(
      adapter.exchangeCode({ code: 'bad-user', codeVerifier: 'verifier' }),
    );
    expect(badUserId.code).toBe('invalid_response');
  });
});

describe('Garmin token refresh and revocation', () => {
  it('rotates the refresh token and preserves user identity', async () => {
    const harness = new FixtureHarness([
      {
        method: 'POST',
        url: GARMIN_TOKEN_ENDPOINT,
        response: {
          body: {
            access_token: 'access-new',
            token_type: 'bearer',
            expires_in: 3600,
            refresh_token: 'refresh-new',
            scope: 'PARTNER_READ',
          },
        },
      },
    ]);
    const adapter = createGarminAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
    const refreshed = await adapter.refreshTokens(TOKENS);
    expect(refreshed).toEqual({
      userId: USER_ID,
      providerUserId: 'garmin-user-1',
      accessToken: 'access-new',
      refreshToken: 'refresh-new',
      tokenType: 'bearer',
      expiresAt: '2026-12-21T09:00:00.000Z',
      scope: 'PARTNER_READ',
    });
    const body = new URLSearchParams(harness.requests[0]?.body ?? '');
    expect(body.get('grant_type')).toBe('refresh_token');
    expect(body.get('refresh_token')).toBe('refresh-token');
    expect(body.get('client_id')).toBe('garmin-client');
    expect(body.get('client_secret')).toBe('garmin-secret');
    harness.assertAllConsumed();
  });

  it('keeps an absent providerUserId and rejects missing refresh tokens', async () => {
    const harness = new FixtureHarness([
      {
        method: 'POST',
        url: GARMIN_TOKEN_ENDPOINT,
        response: {
          body: { access_token: 'access-2', token_type: 'bearer', refresh_token: 'refresh-2' },
        },
      },
      {
        method: 'POST',
        url: GARMIN_TOKEN_ENDPOINT,
        response: { body: { access_token: 'access-3', token_type: 'bearer' } },
      },
    ]);
    const adapter = createGarminAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
    const noProviderId: ProviderTokens = {
      userId: USER_ID,
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
      tokenType: 'bearer',
    };
    const refreshed = await adapter.refreshTokens(noProviderId);
    expect(refreshed.providerUserId).toBeUndefined();
    const missingRefresh = await captureError(
      adapter.refreshTokens({ userId: USER_ID, accessToken: 'token', tokenType: 'bearer' }),
    );
    expect(missingRefresh.code).toBe('auth_expired');
    const noRotation = await captureError(adapter.refreshTokens(TOKENS));
    expect(noRotation.code).toBe('invalid_response');
  });

  it('deletes the user registration on revoke', async () => {
    const harness = new FixtureHarness([
      { method: 'DELETE', url: GARMIN_USER_REGISTRATION_ENDPOINT, response: { status: 204 } },
    ]);
    const adapter = createGarminAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
    await adapter.revoke(TOKENS);
    expect(harness.requests[0]?.method).toBe('DELETE');
    expect(harness.requests[0]?.headers.authorization).toBe('Bearer access-token');
    harness.assertAllConsumed();
  });
});

describe('Garmin fetchSince', () => {
  it('maps recorded pull responses to valid attributed core records', async () => {
    const { adapter, harness } = setup(loadFixture('full-sync.json'));
    const result = await adapter.fetchSince(TOKENS, null);

    for (const workout of result.workouts) WorkoutSchema.parse(workout);
    for (const sample of result.samples) MetricSampleSchema.parse(sample);
    for (const sleep of result.sleepSessions) SleepSessionSchema.parse(sleep);
    for (const entry of result.attributed.workouts) expect(entry.attribution).toBe('Garmin');
    for (const entry of result.attributed.samples) expect(entry.attribution).toBe('Garmin');
    for (const entry of result.attributed.sleepSessions) {
      expect(entry.attribution).toBe('Garmin');
    }

    expect(result.nextCursor).toBe('2026-12-21T08:00:00.000Z');
    expect(result.workouts).toHaveLength(3);
    expect(result.sleepSessions).toHaveLength(2);

    const activityOne = result.workouts.find(
      (workout) => workout.sourceRecordId === 'garmin:activity:1001',
    );
    expect(activityOne).toMatchObject({
      userId: USER_ID,
      source: 'garmin',
      originApp: 'Garmin Connect',
      originDevice: 'Forerunner 965',
      sport: 'run',
      startTime: '2026-12-20T17:00:00.000Z',
      endTime: '2026-12-20T17:50:00.000Z',
      durationS: 3000,
      movingS: 2950,
      distanceM: 10000,
      elevationGainM: 120,
      avgHr: 152,
      maxHr: 178,
      avgPowerW: 250,
      normPowerW: 265,
      avgCadence: 176,
      notes: 'Morning Run',
    });
    expect(activityOne?.energyKJ).toBeCloseTo(1464.4, 5);

    const activityTwo = result.workouts.find(
      (workout) => workout.sourceRecordId === 'garmin:activity:1002',
    );
    expect(activityTwo).toMatchObject({
      sport: 'virtual_ride',
      durationS: 1800,
      elevationGainM: 0,
      avgPowerW: 200,
      normPowerW: 210,
      avgCadence: 90,
    });
    expect(activityTwo?.originDevice).toBeUndefined();
    expect(activityTwo?.notes).toBeUndefined();
    expect(activityTwo?.avgHr).toBeUndefined();

    const activityThree = result.workouts.find(
      (workout) => workout.sourceRecordId === 'garmin:activity:1003',
    );
    expect(activityThree).toMatchObject({ sport: 'other', durationS: 600 });
    expect(activityThree?.originApp).toBeUndefined();

    const byRecord = new Map(result.samples.map((sample) => [sample.sourceRecordId, sample]));
    expect(byRecord.get('garmin:daily:daily-1:steps')).toMatchObject({
      type: 'steps',
      value: 8420,
    });
    expect(byRecord.get('garmin:daily:daily-1:active_energy_kj')?.value).toBeCloseTo(1757.28, 5);
    expect(byRecord.get('garmin:daily:daily-1:resting_energy_kj')?.value).toBeCloseTo(6276, 5);
    expect(byRecord.get('garmin:daily:daily-1:resting_hr')).toMatchObject({
      type: 'resting_hr',
      value: 48,
    });
    expect(byRecord.get('garmin:daily:daily-1:spo2_pct')).toMatchObject({
      type: 'spo2_pct',
      value: 96.4,
    });
    expect(byRecord.get('garmin:daily:daily-1:respiratory_rate')).toMatchObject({
      type: 'respiratory_rate',
      value: 14.5,
    });
    expect(byRecord.get('garmin:daily:daily-1:body_battery')).toMatchObject({
      type: 'body_battery',
      value: 72,
    });
    expect(byRecord.get('garmin:daily:daily-1:heart_rate:0')).toMatchObject({
      type: 'heart_rate_bpm',
      value: 58,
      startTime: '2026-12-20T17:00:00.000Z',
    });
    expect(byRecord.get('garmin:daily:daily-1:heart_rate:60')).toMatchObject({
      type: 'heart_rate_bpm',
      value: 65,
      startTime: '2026-12-20T17:01:00.000Z',
    });
    expect(byRecord.get('garmin:daily:daily-2:steps')).toMatchObject({
      type: 'steps',
      value: 100,
    });
    expect(byRecord.get('garmin:daily:daily-2:spo2_pct')).toMatchObject({
      type: 'spo2_pct',
      value: 91,
    });
    expect(byRecord.get('garmin:daily:daily-2:steps')?.endTime).toBe('2026-12-21T17:00:00.000Z');
    expect(byRecord.get('garmin:hrv:hrv-1:last_night_avg')).toMatchObject({
      type: 'hrv_rmssd_ms',
      value: 62,
    });
    expect(byRecord.has('garmin:hrv:hrv-2:last_night_avg')).toBe(false);
    expect(byRecord.get('garmin:stress:stress-1:body_battery:0')).toMatchObject({
      type: 'body_battery',
      value: 75,
    });
    expect(byRecord.get('garmin:stress:stress-1:body_battery:180')?.startTime).toBe(
      '2026-12-20T17:03:00.000Z',
    );
    expect(byRecord.has('garmin:stress:stress-2:body_battery:0')).toBe(false);
    expect(byRecord.get('garmin:bodycomp:bodycomp-1:weight_kg')?.value).toBeCloseTo(72.4, 5);
    expect(byRecord.get('garmin:bodycomp:bodycomp-1:body_fat_pct')?.value).toBe(18.5);
    expect(byRecord.has('garmin:bodycomp:bodycomp-2:weight_kg')).toBe(false);
    expect(byRecord.get('garmin:user_metrics:metrics-1:vo2max')).toMatchObject({
      type: 'vo2max',
      value: 49.5,
    });
    expect(byRecord.get('garmin:user_metrics:metrics-2:vo2max')).toMatchObject({
      value: 47,
      startTime: '2026-12-19T00:00:00.000Z',
    });

    const sleepOne = result.sleepSessions.find(
      (sleep) => sleep.sourceRecordId === 'garmin:sleep:sleep-1',
    );
    expect(sleepOne).toMatchObject({
      userId: USER_ID,
      source: 'garmin',
      stagesS: { awake: 1800, light: 14400, deep: 7200, rem: 5400 },
    });
    const sleepTwo = result.sleepSessions.find(
      (sleep) => sleep.sourceRecordId === 'garmin:sleep:sleep-2',
    );
    expect(sleepTwo?.stagesS).toBeUndefined();

    expect(harness.requests).toHaveLength(7);
    for (const request of harness.requests) {
      expect(request.headers.authorization).toBe('Bearer access-token');
      expect(request.headers['user-agent']).toBe('Fuelstride/0.0');
      expect(request.url).toContain('uploadStartTimeInSeconds=1795248000');
      expect(request.url).toContain('uploadEndTimeInSeconds=1797840000');
    }
    expect(harness.requests[0]?.url).toContain(GARMIN_PULL_ENDPOINTS.activities);
    harness.assertAllConsumed();
  });

  it('uses the cursor as the window start and returns empty collections', async () => {
    const emptyEndpoints = Object.values(GARMIN_PULL_ENDPOINTS);
    const fixture: FixtureExchange[] = emptyEndpoints.map((endpoint) => ({
      url: `${endpoint}?uploadStartTimeInSeconds=1797724800&uploadEndTimeInSeconds=1797840000`,
      response: { body: [] },
    }));
    const { adapter, harness } = setup(fixture);
    const result = await adapter.fetchSince(TOKENS, '2026-12-20T00:00:00.000Z');
    expect(result.workouts).toEqual([]);
    expect(result.samples).toEqual([]);
    expect(result.sleepSessions).toEqual([]);
    expect(result.attributed).toEqual({ workouts: [], samples: [], sleepSessions: [] });
    expect(result.nextCursor).toBe('2026-12-21T08:00:00.000Z');
    harness.assertAllConsumed();
  });

  it('supports custom lookback, user agent and an injected HTTP client', async () => {
    const fixture: FixtureExchange[] = Object.values(GARMIN_PULL_ENDPOINTS).map((endpoint) => ({
      url: `${endpoint}?uploadStartTimeInSeconds=1797753600&uploadEndTimeInSeconds=1797840000`,
      response: { body: [] },
    }));
    const harness = new FixtureHarness(fixture);
    const http = new HttpClient({ fetch: harness.fetch, provider: 'garmin' });
    const adapter = createGarminAdapter({
      ...BASE_CONFIG,
      http,
      initialLookbackDays: 1,
      userAgent: 'CustomAgent/1.0',
    });
    const result = await adapter.fetchSince(TOKENS, null);
    expect(result.nextCursor).toBe('2026-12-21T08:00:00.000Z');
    expect(harness.requests[0]?.headers['user-agent']).toBe('CustomAgent/1.0');
    harness.assertAllConsumed();
  });

  it('rejects an invalid cursor and an invalid user id before requesting', async () => {
    const harness = new FixtureHarness([]);
    const adapter = createGarminAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
    const cursorError = await captureError(adapter.fetchSince(TOKENS, '21/12/2026'));
    expect(cursorError.code).toBe('invalid_request');
    const userError = await captureError(
      adapter.fetchSince({ ...TOKENS, userId: 'not-a-uuid' }, null),
    );
    expect(userError.code).toBe('invalid_response');
    expect(harness.requests).toHaveLength(0);
  });

  it('rejects invalid pull payloads', async () => {
    const fixture = loadFixture('full-sync.json');
    const badShape = new FixtureHarness(
      fixture.map((exchange, index) =>
        index === 1 ? { ...exchange, response: { body: { dailies: 'not-an-array' } } } : exchange,
      ),
    );
    const badShapeAdapter = createGarminAdapter({ ...BASE_CONFIG, fetch: badShape.fetch });
    const error = await captureError(badShapeAdapter.fetchSince(TOKENS, null));
    expect(error.code).toBe('invalid_response');

    const missingKey = new FixtureHarness(
      fixture.map((exchange, index) =>
        index === 1 ? { ...exchange, response: { body: { other: [] } } } : exchange,
      ),
    );
    const missingKeyAdapter = createGarminAdapter({ ...BASE_CONFIG, fetch: missingKey.fetch });
    const missing = await captureError(missingKeyAdapter.fetchSince(TOKENS, null));
    expect(missing.code).toBe('invalid_response');
  });
});

describe('Garmin mapping helpers', () => {
  it('maps Garmin activity types explicitly with an other fallback', () => {
    expect(mapGarminActivityType('RUNNING')).toBe('run');
    expect(mapGarminActivityType('trail-running')).toBe('trail_run');
    expect(mapGarminActivityType('road biking')).toBe('ride');
    expect(mapGarminActivityType('VIRTUAL_CYCLING')).toBe('virtual_ride');
    expect(mapGarminActivityType('lap_swimming')).toBe('swim');
    expect(mapGarminActivityType('high intensity interval training')).toBe('hiit');
    expect(mapGarminActivityType('mystery sport')).toBe('other');
    expect(mapGarminActivityType('')).toBe('other');
  });

  it('skips absent optional values and invalid offsets', () => {
    const hrvNoAverage = mapGarminHrv({ summaryId: 'hrv-x', calendarDate: '2026-12-20' }, USER_ID);
    expect(hrvNoAverage).toEqual([]);
    const hrvNoTime = mapGarminHrv({ summaryId: 'hrv-y', lastNightAvg: 60 }, USER_ID);
    expect(hrvNoTime).toEqual([]);
    const daily = mapGarminDaily(
      {
        summaryId: 'daily-x',
        startTimeInSeconds: 1797786000,
        timeOffsetHeartRateSamples: { bad: 60, '0': 55 },
      },
      USER_ID,
    );
    expect(daily).toHaveLength(1);
    expect(daily[0]?.record.sourceRecordId).toBe('garmin:daily:daily-x:heart_rate:0');
    const stressNoBattery = mapGarminStress(
      {
        summaryId: 'stress-x',
        startTimeInSeconds: 1797786000,
        timeOffsetBodyBatteryValues: { bad: 50 },
      },
      USER_ID,
    );
    expect(stressNoBattery).toEqual([]);
    const stressNoValues = mapGarminStress(
      { summaryId: 'stress-y', startTimeInSeconds: 1797786000 },
      USER_ID,
    );
    expect(stressNoValues).toEqual([]);
    const metricsNoVo2 = mapGarminUserMetrics(
      { summaryId: 'metrics-x', calendarDate: '2026-12-20' },
      USER_ID,
    );
    expect(metricsNoVo2).toEqual([]);
    const metricsNoTime = mapGarminUserMetrics({ summaryId: 'metrics-y', vo2Max: 50 }, USER_ID);
    expect(metricsNoTime).toEqual([]);
    const payload = mapGarminPayload(
      {
        dailies: [
          { summaryId: 'daily-dup', startTimeInSeconds: 1797786000, steps: 1 },
          { summaryId: 'daily-dup', startTimeInSeconds: 1797786000, steps: 2 },
        ],
      },
      USER_ID,
    );
    expect(payload.samples).toHaveLength(1);
    expect(payload.samples[0]?.record.value).toBe(2);
  });
});

describe('Garmin webhooks', () => {
  const pushBody = JSON.stringify(loadPushPayload());

  function signedRequest(
    overrides: {
      method?: string;
      headers?: HeaderBag;
      query?: Record<string, string | undefined>;
      rawBody?: string | Uint8Array;
    } = {},
  ) {
    return {
      method: overrides.method ?? 'POST',
      headers: overrides.headers ?? { 'garmin-client-id': 'garmin-client' },
      rawBody: overrides.rawBody ?? pushBody,
      query: overrides.query ?? { token: 'webhook-secret' },
    };
  }

  it('verifies the client id header and callback token', () => {
    const adapter = createGarminAdapter(BASE_CONFIG);
    expect(adapter.verifyWebhook?.(signedRequest())).toBe(true);
    expect(
      adapter.verifyWebhook?.(
        signedRequest({
          headers: new Headers({ 'garmin-client-id': 'garmin-client' }),
        }),
      ),
    ).toBe(true);
    expect(adapter.verifyWebhook?.(signedRequest({ method: 'GET' }))).toBe(false);
    expect(adapter.verifyWebhook?.(signedRequest({ headers: {} }))).toBe(false);
    expect(
      adapter.verifyWebhook?.(signedRequest({ headers: { 'garmin-client-id': 'other' } })),
    ).toBe(false);
    expect(adapter.verifyWebhook?.(signedRequest({ query: {} }))).toBe(false);
    expect(adapter.verifyWebhook?.(signedRequest({ query: { token: 'wrong' } }))).toBe(false);
    const noTokenConfig = createGarminAdapter({ ...BASE_CONFIG, webhookToken: undefined });
    expect(noTokenConfig.verifyWebhook?.(signedRequest({ query: {} }))).toBe(false);
    expect(noTokenConfig.verifyWebhook?.(signedRequest())).toBe(false);
    const blankTokenConfig = createGarminAdapter({ ...BASE_CONFIG, webhookToken: '' });
    expect(blankTokenConfig.verifyWebhook?.(signedRequest({ query: {} }))).toBe(false);
    expect(blankTokenConfig.verifyWebhook?.(signedRequest())).toBe(false);
  });

  it('parses a push payload into a webhook event', () => {
    const adapter = createGarminAdapter(BASE_CONFIG);
    expect(adapter.parseWebhook?.(signedRequest())).toEqual({
      provider: 'garmin',
      kind: 'data_change',
      eventType: 'create',
      dataType: 'activities',
      objectId: '2001',
      eventTime: '2026-12-20T17:00:00.000Z',
      providerUserId: 'garmin-user-1',
    });
  });

  it('parses each data type and lifecycle notification', () => {
    const adapter = createGarminAdapter(BASE_CONFIG);
    const parse = (body: unknown) =>
      adapter.parseWebhook?.(signedRequest({ rawBody: JSON.stringify(body) }));
    expect(
      parse({ dailies: [{ summaryId: 'd-1', startTimeInSeconds: 1797786000 }] }),
    ).toMatchObject({
      dataType: 'dailies',
      objectId: 'd-1',
      eventTime: '2026-12-20T17:00:00.000Z',
    });
    expect(
      parse({
        sleeps: [{ summaryId: 's-1', startTimeInSeconds: 1797786000, durationInSeconds: 60 }],
      }),
    ).toMatchObject({
      dataType: 'sleeps',
      objectId: 's-1',
    });
    expect(
      parse({ hrv: [{ summaryId: 'h-1', calendarDate: '2026-12-20', lastNightAvg: 60 }] }),
    ).toMatchObject({
      dataType: 'hrv',
      objectId: 'h-1',
      eventTime: '2026-12-20T00:00:00.000Z',
    });
    expect(
      parse({ stressDetails: [{ summaryId: 'st-1', startTimeInSeconds: 1797786000 }] }),
    ).toMatchObject({
      dataType: 'stressDetails',
      objectId: 'st-1',
    });
    expect(
      parse({ bodyComps: [{ summaryId: 'b-1', measurementTimeInSeconds: 1797786000 }] }),
    ).toMatchObject({
      dataType: 'bodyComps',
      objectId: 'b-1',
      eventTime: '2026-12-20T17:00:00.000Z',
    });
    expect(
      parse({ userMetrics: [{ summaryId: 'u-1', calendarDate: '2026-12-20' }] }),
    ).toMatchObject({
      dataType: 'userMetrics',
      objectId: 'u-1',
      eventTime: '2026-12-20T00:00:00.000Z',
    });
    expect(parse({ userMetrics: [{ summaryId: 'u-2' }] })).toMatchObject({
      dataType: 'userMetrics',
      eventTime: '2026-12-21T08:00:00.000Z',
    });
    expect(parse({ deregistrations: [{ userId: 'garmin-user-9' }] })).toMatchObject({
      eventType: 'delete',
      dataType: 'deregistration',
      objectId: 'garmin-user-9',
      providerUserId: 'garmin-user-9',
    });
    expect(
      parse({
        userPermissionsChange: [{ userId: 'garmin-user-9', permissions: ['HEALTH_EXPORT'] }],
      }),
    ).toMatchObject({
      eventType: 'update',
      dataType: 'user_permissions',
      objectId: 'garmin-user-9',
      providerUserId: 'garmin-user-9',
    });
  });

  it('maps a push payload to attributed core records with parsePush', () => {
    const adapter = createGarminAdapter(BASE_CONFIG);
    const result = adapter.parsePush(signedRequest(), USER_ID);
    expect(result.event).toMatchObject({ dataType: 'activities', objectId: '2001' });
    expect(result.workouts).toHaveLength(1);
    expect(result.sleepSessions).toHaveLength(1);
    expect(result.workouts[0]?.record).toMatchObject({
      source: 'garmin',
      sport: 'ride',
      notes: 'Lunch Ride',
      originDevice: 'Edge 1040',
      avgCadence: 85,
    });
    expect(result.workouts[0]?.attribution).toBe(GARMIN_ATTRIBUTION);
    expect(result.sleepSessions[0]?.record.stagesS).toEqual({
      awake: 0,
      light: 14400,
      deep: 7200,
      rem: 5400,
    });
    expect(result.samples.every((entry) => entry.attribution === 'Garmin')).toBe(true);
    expect(result.samples.map((entry) => entry.record.sourceRecordId)).toContain(
      'garmin:stress:push-stress-1:body_battery:0',
    );
    expect(result.deregistrations).toEqual([]);
    expect(result.permissionChanges).toEqual([]);
    for (const entry of result.workouts) WorkoutSchema.parse(entry.record);
    for (const entry of result.samples) MetricSampleSchema.parse(entry.record);
    for (const entry of result.sleepSessions) SleepSessionSchema.parse(entry.record);

    const lifecycle = adapter.parsePush(
      signedRequest({
        rawBody: new TextEncoder().encode(
          JSON.stringify({
            deregistrations: [{ userId: 'garmin-user-9' }],
            userPermissionsChange: [{ userId: 'garmin-user-9', permissions: ['HEALTH_EXPORT'] }],
          }),
        ),
      }),
      USER_ID,
    );
    expect(lifecycle.deregistrations).toEqual(['garmin-user-9']);
    expect(lifecycle.permissionChanges).toHaveLength(1);
    expect(lifecycle.workouts).toEqual([]);
  });

  it('rejects bad verification, malformed bodies, invalid payloads and bad user ids', async () => {
    const adapter = createGarminAdapter(BASE_CONFIG);
    const badVerification = signedRequest({ headers: { 'garmin-client-id': 'wrong' } });
    expect(adapter.verifyWebhook?.(badVerification)).toBe(false);
    const error = await captureError(
      Promise.resolve().then(() => adapter.parseWebhook?.(badVerification)),
    );
    expect(error.code).toBe('invalid_webhook');
    const malformed = await captureError(
      Promise.resolve().then(() => adapter.parseWebhook?.(signedRequest({ rawBody: 'not json' }))),
    );
    expect(malformed.code).toBe('invalid_webhook');
    const invalid = await captureError(
      Promise.resolve().then(() =>
        adapter.parseWebhook?.(signedRequest({ rawBody: JSON.stringify({ dailies: 'nope' }) })),
      ),
    );
    expect(invalid.code).toBe('invalid_webhook');
    const empty = await captureError(
      Promise.resolve().then(() =>
        adapter.parseWebhook?.(signedRequest({ rawBody: JSON.stringify({ dailies: [] }) })),
      ),
    );
    expect(empty.code).toBe('invalid_webhook');
    const badUser = await captureError(
      Promise.resolve().then(() => adapter.parsePush(signedRequest(), 'not-a-uuid')),
    );
    expect(badUser.code).toBe('invalid_response');
  });

  it('describes the Garmin policy metadata', () => {
    const adapter = createGarminAdapter(BASE_CONFIG);
    expect(adapter.metadata).toBe(GARMIN_METADATA);
    expect(adapter.metadata.policy.attribution).toBe('Garmin');
    expect(adapter.metadata.policy.availability).toBe('operator_opt_in');
    expect(adapter.metadata.attribution).toBe('Garmin');
  });
});
