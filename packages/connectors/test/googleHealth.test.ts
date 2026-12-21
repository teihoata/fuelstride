import { readFileSync } from 'node:fs';

import { MetricSampleSchema, SleepSessionSchema, Uuid, WorkoutSchema } from '@fuelstride/core';
import { describe, expect, it } from 'vitest';

import {
  ConnectorError,
  createGoogleHealthAdapter,
  deterministicUuidV7,
  FixtureHarness,
  GOOGLE_HEALTH_AUTHORIZE_ENDPOINT,
  GOOGLE_HEALTH_ENV_KEYS,
  GOOGLE_HEALTH_REVOKE_ENDPOINT,
  GOOGLE_HEALTH_SCOPES,
  GOOGLE_HEALTH_TOKEN_ENDPOINT,
  HttpClient,
  mapGoogleBodyFat,
  mapGoogleDailyHeartRateVariability,
  mapGoogleDailyRestingHeartRate,
  mapGoogleDailyVo2Max,
  mapGoogleExercise,
  mapGoogleExerciseType,
  mapGoogleHeartRate,
  mapGoogleHeartRateVariability,
  mapGoogleSleep,
  mapGoogleSteps,
  mapGoogleVo2Max,
  mapGoogleWeight,
  type FixtureExchange,
  type GoogleHealthAdapterConfig,
  type GoogleHealthPoint,
  type ProviderTokens,
} from '../src/index.js';

const NOW = new Date('2026-12-21T08:00:00Z');
const USER_ID = '01936c8e-1c2a-7000-8000-000000000001';
const BASE_CONFIG: GoogleHealthAdapterConfig = {
  clientId: 'google-client',
  clientSecret: 'google-secret',
  redirectUri: 'https://api.example.test/connections/google_health/callback',
  now: () => NOW,
  sleep: () => Promise.resolve(),
};
const TOKENS: ProviderTokens = {
  userId: USER_ID,
  accessToken: 'access-token',
  refreshToken: 'refresh-token',
  tokenType: 'Bearer',
};

function loadFixture(name: string): FixtureExchange[] {
  const path = new URL(`./fixtures/googleHealth/${name}`, import.meta.url);
  const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'));
  return parsed as FixtureExchange[];
}

function setup(fixture: FixtureExchange[], overrides: Partial<GoogleHealthAdapterConfig> = {}) {
  const harness = new FixtureHarness(fixture);
  const adapter = createGoogleHealthAdapter({ ...BASE_CONFIG, fetch: harness.fetch, ...overrides });
  return { adapter, harness };
}

function formAt(harness: FixtureHarness, index: number): URLSearchParams {
  return new URLSearchParams(harness.requests[index]?.body ?? '');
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

describe('Google Health adapter configuration and authorization', () => {
  it('builds the OAuth URL with PKCE, offline access and the restricted scopes', () => {
    const adapter = createGoogleHealthAdapter(BASE_CONFIG);
    const url = new URL(adapter.authorizeUrl({ state: 'state-1', codeChallenge: 'challenge-1' }));
    expect(url.origin + url.pathname).toBe(GOOGLE_HEALTH_AUTHORIZE_ENDPOINT);
    expect(url.searchParams.get('response_type')).toBe('code');
    expect(url.searchParams.get('client_id')).toBe('google-client');
    expect(url.searchParams.get('redirect_uri')).toBe(
      'https://api.example.test/connections/google_health/callback',
    );
    expect(url.searchParams.get('scope')).toBe(GOOGLE_HEALTH_SCOPES.join(' '));
    expect(url.searchParams.get('state')).toBe('state-1');
    expect(url.searchParams.get('access_type')).toBe('offline');
    expect(url.searchParams.get('prompt')).toBe('consent');
    expect(url.searchParams.get('code_challenge')).toBe('challenge-1');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
  });

  it('allows overriding redirect URI and scopes and omits PKCE when not supplied', () => {
    const adapter = createGoogleHealthAdapter(BASE_CONFIG);
    const url = new URL(
      adapter.authorizeUrl({
        state: 'state-2',
        redirectUri: 'https://other.example/callback',
        scopes: ['scope-a', 'scope-b'],
      }),
    );
    expect(url.searchParams.get('redirect_uri')).toBe('https://other.example/callback');
    expect(url.searchParams.get('scope')).toBe('scope-a scope-b');
    expect(url.searchParams.has('code_challenge')).toBe(false);
    expect(url.searchParams.has('code_challenge_method')).toBe(false);
  });

  it('rejects missing configuration and exposes env keys', () => {
    expect(() => createGoogleHealthAdapter({ ...BASE_CONFIG, clientId: ' ' })).toThrow(
      ConnectorError,
    );
    expect(() => createGoogleHealthAdapter({ ...BASE_CONFIG, clientSecret: '' })).toThrow(
      ConnectorError,
    );
    expect(() => createGoogleHealthAdapter({ ...BASE_CONFIG, redirectUri: '' })).toThrow(
      ConnectorError,
    );
    expect(GOOGLE_HEALTH_ENV_KEYS).toEqual([
      'GOOGLE_HEALTH_CLIENT_ID',
      'GOOGLE_HEALTH_CLIENT_SECRET',
    ]);
  });
});

describe('Google Health token exchange, refresh and revocation', () => {
  it('exchanges a code with PKCE and computes token expiry', async () => {
    const harness = new FixtureHarness([
      {
        method: 'POST',
        url: GOOGLE_HEALTH_TOKEN_ENDPOINT,
        response: {
          body: {
            access_token: 'access-1',
            refresh_token: 'refresh-1',
            expires_in: 3600,
            scope: 'scope-a',
            token_type: 'bearer',
          },
        },
      },
    ]);
    const adapter = createGoogleHealthAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
    const tokens = await adapter.exchangeCode({
      code: 'code-1',
      codeVerifier: 'verifier-1',
      redirectUri: 'https://api.example.test/callback',
    });
    expect(tokens).toEqual({
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      tokenType: 'bearer',
      expiresAt: '2026-12-21T09:00:00.000Z',
      scope: 'scope-a',
    });
    const body = formAt(harness, 0);
    expect(body.get('grant_type')).toBe('authorization_code');
    expect(body.get('code')).toBe('code-1');
    expect(body.get('code_verifier')).toBe('verifier-1');
    expect(body.get('redirect_uri')).toBe('https://api.example.test/callback');
    expect(body.get('client_id')).toBe('google-client');
    expect(body.get('client_secret')).toBe('google-secret');
    expect(harness.requests[0]?.headers['content-type']).toBe('application/x-www-form-urlencoded');
    expect(harness.requests[0]?.headers['user-agent']).toBe('Fuelstride/0.0');
  });

  it('omits optional fields when the token response does not include them', async () => {
    const harness = new FixtureHarness([
      {
        method: 'POST',
        url: GOOGLE_HEALTH_TOKEN_ENDPOINT,
        response: { body: { access_token: 'access-2' } },
      },
    ]);
    const adapter = createGoogleHealthAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
    const tokens = await adapter.exchangeCode({ code: 'code-2' });
    expect(tokens).toEqual({ accessToken: 'access-2', tokenType: 'Bearer' });
    expect(formAt(harness, 0).has('code_verifier')).toBe(false);
  });

  it('maps token endpoint rejections to auth_expired and keeps other failures typed', async () => {
    const harness = new FixtureHarness([
      {
        method: 'POST',
        url: GOOGLE_HEALTH_TOKEN_ENDPOINT,
        response: {
          status: 400,
          body: { error: 'invalid_grant', error_description: 'Code expired' },
        },
      },
      {
        method: 'POST',
        url: GOOGLE_HEALTH_TOKEN_ENDPOINT,
        response: { status: 401, body: { error: 'invalid_client' } },
      },
      {
        method: 'POST',
        url: GOOGLE_HEALTH_TOKEN_ENDPOINT,
        response: { status: 500 },
      },
      {
        method: 'POST',
        url: GOOGLE_HEALTH_TOKEN_ENDPOINT,
        response: { body: { refresh_token: 'only-refresh' } },
      },
    ]);
    const adapter = createGoogleHealthAdapter({
      ...BASE_CONFIG,
      fetch: harness.fetch,
      maxRetries: 0,
    });
    expect((await captureError(adapter.exchangeCode({ code: 'expired' }))).code).toBe(
      'auth_expired',
    );
    expect((await captureError(adapter.exchangeCode({ code: 'bad-client' }))).code).toBe(
      'auth_expired',
    );
    expect((await captureError(adapter.exchangeCode({ code: 'retry' }))).code).toBe(
      'provider_down',
    );
    expect((await captureError(adapter.exchangeCode({ code: 'bad-payload' }))).code).toBe(
      'invalid_response',
    );
  });

  it('refreshes tokens, preserving the refresh token and type when Google omits them', async () => {
    const harness = new FixtureHarness([
      {
        method: 'POST',
        url: GOOGLE_HEALTH_TOKEN_ENDPOINT,
        response: { body: { access_token: 'access-new', expires_in: 3600 } },
      },
      {
        method: 'POST',
        url: GOOGLE_HEALTH_TOKEN_ENDPOINT,
        response: {
          body: {
            access_token: 'access-newer',
            refresh_token: 'refresh-new',
            token_type: 'Bearer',
            scope: 'scope-b',
          },
        },
      },
    ]);
    const adapter = createGoogleHealthAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
    const refreshed = await adapter.refreshTokens(TOKENS);
    expect(refreshed).toEqual({
      userId: USER_ID,
      accessToken: 'access-new',
      refreshToken: 'refresh-token',
      tokenType: 'Bearer',
      expiresAt: '2026-12-21T09:00:00.000Z',
    });
    const firstBody = formAt(harness, 0);
    expect(firstBody.get('grant_type')).toBe('refresh_token');
    expect(firstBody.get('refresh_token')).toBe('refresh-token');
    expect(firstBody.get('client_id')).toBe('google-client');
    expect(firstBody.get('client_secret')).toBe('google-secret');

    const second = await adapter.refreshTokens(refreshed);
    expect(second.accessToken).toBe('access-newer');
    expect(second.refreshToken).toBe('refresh-new');
    expect(second.scope).toBe('scope-b');
    expect(second.expiresAt).toBeUndefined();
  });

  it('fails without a refresh token before making a request', async () => {
    const harness = new FixtureHarness([]);
    const adapter = createGoogleHealthAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
    const missing = await captureError(
      adapter.refreshTokens({ ...TOKENS, refreshToken: undefined }),
    );
    expect(missing.code).toBe('auth_expired');
    expect(harness.requests).toHaveLength(0);
  });

  it('revokes the refresh token (or access token when there is no refresh token)', async () => {
    const harness = new FixtureHarness([
      {
        method: 'POST',
        url: GOOGLE_HEALTH_REVOKE_ENDPOINT,
        response: { body: '' },
      },
      {
        method: 'POST',
        url: GOOGLE_HEALTH_REVOKE_ENDPOINT,
        response: { body: '' },
      },
      {
        method: 'POST',
        url: GOOGLE_HEALTH_REVOKE_ENDPOINT,
        response: { status: 401, body: { error: 'invalid_token' } },
      },
    ]);
    const adapter = createGoogleHealthAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
    await adapter.revoke(TOKENS);
    expect(formAt(harness, 0).get('token')).toBe('refresh-token');
    expect(harness.requests[0]?.headers['user-agent']).toBe('Fuelstride/0.0');
    await adapter.revoke({ ...TOKENS, refreshToken: undefined });
    expect(formAt(harness, 1).get('token')).toBe('access-token');
    const error = await captureError(adapter.revoke({ ...TOKENS, accessToken: 'bad' }));
    expect(error.code).toBe('auth_expired');
  });
});

describe('Google Health fetchSince', () => {
  it('maps recorded list and reconcile responses to valid core records', async () => {
    const { adapter, harness } = setup(loadFixture('full-sync.json'));
    const result = await adapter.fetchSince(TOKENS, null);

    for (const workout of result.workouts) WorkoutSchema.parse(workout);
    for (const sample of result.samples) MetricSampleSchema.parse(sample);
    for (const sleep of result.sleepSessions) SleepSessionSchema.parse(sleep);

    expect(result.nextCursor).toBe('2026-12-21');
    expect(result.workouts).toHaveLength(2);
    expect(result.samples).toHaveLength(13);
    expect(result.sleepSessions).toHaveLength(3);

    const workoutOne = result.workouts.find((workout) => workout.sourceRecordId.endsWith('/ex-1'));
    expect(workoutOne).toMatchObject({
      userId: USER_ID,
      source: 'google_health',
      originApp: 'Google Health',
      originDevice: 'Pixel Watch 4',
      sport: 'run',
      startTime: '2026-12-19T06:00:00.000Z',
      endTime: '2026-12-19T06:50:00.000Z',
      durationS: 3000,
      movingS: 2940,
      distanceM: 10000,
      elevationGainM: 85,
      avgHr: 152,
      avgCadence: 176,
      notes: 'Morning run',
    });
    expect(workoutOne?.energyKJ).toBeCloseTo(2092, 5);

    const workoutTwo = result.workouts.find((workout) => workout.sourceRecordId.endsWith('/ex-2'));
    expect(workoutTwo).toMatchObject({ sport: 'other', durationS: 1800 });
    expect(workoutTwo?.originDevice).toBeUndefined();
    expect(workoutTwo?.movingS).toBeUndefined();
    expect(workoutTwo?.distanceM).toBeUndefined();
    expect(workoutTwo?.energyKJ).toBeUndefined();
    expect(workoutTwo?.avgHr).toBeUndefined();
    expect(workoutTwo?.notes).toBeUndefined();

    const byRecord = new Map(result.samples.map((sample) => [sample.sourceRecordId, sample]));
    expect(
      byRecord.get('google_health:steps:users/me/dataTypes/steps/dataPoints/steps-1'),
    ).toMatchObject({
      type: 'steps',
      value: 120,
      startTime: '2026-12-20T00:00:00.000Z',
      endTime: '2026-12-20T01:00:00.000Z',
    });
    expect(
      byRecord.get('google_health:steps:users/me/dataTypes/steps/dataPoints/steps-2'),
    ).toMatchObject({
      type: 'steps',
      value: 80,
    });
    expect(
      byRecord.get('google_health:heart-rate:users/me/dataTypes/heart-rate/dataPoints/hr-1'),
    ).toMatchObject({
      type: 'heart_rate_bpm',
      value: 58,
      startTime: '2026-12-20T08:00:00.000Z',
    });
    expect(
      byRecord.get('google_health:heart-rate:com.google.fitbit:2026-12-20T08:01:00.000Z'),
    ).toMatchObject({
      type: 'heart_rate_bpm',
      value: 64,
    });
    expect(
      byRecord.get(
        'google_health:daily-resting-heart-rate:users/me/dataTypes/daily-resting-heart-rate/dataPoints/drhr-1',
      ),
    ).toMatchObject({
      type: 'resting_hr',
      value: 48,
      startTime: '2026-12-20T00:00:00.000Z',
    });
    expect(
      byRecord.get(
        'google_health:daily-heart-rate-variability:users/me/dataTypes/daily-heart-rate-variability/dataPoints/dhrv-1',
      ),
    ).toMatchObject({
      type: 'hrv_rmssd_ms',
      value: 62,
      startTime: '2026-12-20T00:00:00.000Z',
    });
    expect(
      byRecord.get(
        'google_health:daily-heart-rate-variability:users/me/dataTypes/daily-heart-rate-variability/dataPoints/dhrv-2',
      ),
    ).toMatchObject({
      type: 'hrv_rmssd_ms',
      value: 55,
      startTime: '2026-12-19T00:00:00.000Z',
    });
    expect(Object.keys(byRecord).some((key) => key.includes('dhrv-3'))).toBe(false);
    expect(
      byRecord.get(
        'google_health:heart-rate-variability:users/me/dataTypes/heart-rate-variability/dataPoints/hrv-1:rmssd',
      ),
    ).toMatchObject({ type: 'hrv_rmssd_ms', value: 58 });
    expect(
      byRecord.get(
        'google_health:heart-rate-variability:users/me/dataTypes/heart-rate-variability/dataPoints/hrv-1:sdnn',
      ),
    ).toMatchObject({ type: 'hrv_sdnn_ms', value: 72 });
    expect(Object.keys(byRecord).some((key) => key.includes('hrv-2'))).toBe(false);
    expect(
      byRecord.get('google_health:weight:users/me/dataTypes/weight/dataPoints/weight-1'),
    ).toMatchObject({
      type: 'weight_kg',
      value: 72.4,
      startTime: '2026-12-20T22:00:00.000Z',
    });
    expect(
      byRecord.get('google_health:body-fat:users/me/dataTypes/body-fat/dataPoints/fat-1'),
    ).toMatchObject({ type: 'body_fat_pct', value: 21.5 });
    expect(
      byRecord.get('google_health:vo2-max:users/me/dataTypes/vo2-max/dataPoints/vo2-1'),
    ).toMatchObject({ type: 'vo2max', value: 49, startTime: '2026-12-19T06:50:00.000Z' });
    expect(
      byRecord.get(
        'google_health:daily-vo2-max:users/me/dataTypes/daily-vo2-max/dataPoints/dvo2-1',
      ),
    ).toMatchObject({ type: 'vo2max', value: 50, startTime: '2026-12-20T00:00:00.000Z' });

    const sleepOne = result.sleepSessions.find((sleep) =>
      sleep.sourceRecordId.endsWith('/sleep-1'),
    );
    expect(sleepOne).toMatchObject({
      userId: USER_ID,
      source: 'google_health',
      startTime: '2026-12-19T13:00:00.000Z',
      endTime: '2026-12-19T21:00:00.000Z',
      stagesS: { awake: 1800, light: 12600, deep: 7200, rem: 7200 },
      efficiencyPct: 93.75,
    });
    const sleepTwo = result.sleepSessions.find((sleep) =>
      sleep.sourceRecordId.endsWith('/sleep-2'),
    );
    expect(sleepTwo).toMatchObject({
      stagesS: { awake: 1800, light: 12600, deep: 7200, rem: 7200 },
      efficiencyPct: 93.75,
    });
    const sleepThree = result.sleepSessions.find((sleep) =>
      sleep.sourceRecordId.endsWith('/sleep-3'),
    );
    expect(sleepThree?.stagesS).toBeUndefined();
    expect(sleepThree?.efficiencyPct).toBe(83.33);

    expect(harness.requests).toHaveLength(12);
    for (const request of harness.requests) {
      expect(request.headers.authorization).toBe('Bearer access-token');
      expect(request.headers['user-agent']).toBe('Fuelstride/0.0');
      expect(request.method).toBe('GET');
    }
    expect(harness.requests[0]?.url).toContain('/users/me/dataTypes/exercise/dataPoints?filter=');
    expect(harness.requests[0]?.url).not.toContain('reconcile');
    expect(new URL(harness.requests[0]?.url ?? '').searchParams.get('filter')).toBe(
      'exercise.interval.civil_start_time >= "2026-11-21" AND exercise.interval.civil_start_time < "2026-12-22"',
    );
    expect(harness.requests[1]?.url).toContain(
      '/users/me/dataTypes/steps/dataPoints:reconcile?filter=',
    );
    expect(new URL(harness.requests[1]?.url ?? '').searchParams.get('filter')).toBe(
      'steps.interval.start_time >= "2026-11-21T00:00:00Z" AND steps.interval.start_time < "2026-12-22T00:00:00Z"',
    );
    expect(harness.requests[2]?.url).toContain('pageToken=steps-page-2');
    expect(harness.requests[3]?.url).toContain(
      '/users/me/dataTypes/sleep/dataPoints:reconcile?filter=',
    );
    expect(harness.requests[4]?.url).toContain('/users/me/dataTypes/heart-rate/dataPoints?filter=');
    expect(harness.requests[5]?.url).toContain(
      '/users/me/dataTypes/daily-resting-heart-rate/dataPoints:reconcile?filter=',
    );
    expect(new URL(harness.requests[5]?.url ?? '').searchParams.get('filter')).toBe(
      'daily_resting_heart_rate.date >= "2026-11-21" AND daily_resting_heart_rate.date < "2026-12-22"',
    );
    expect(harness.requests[6]?.url).toContain(
      '/users/me/dataTypes/daily-heart-rate-variability/dataPoints:reconcile?filter=',
    );
    expect(harness.requests[7]?.url).toContain(
      '/users/me/dataTypes/heart-rate-variability/dataPoints?filter=',
    );
    expect(harness.requests[8]?.url).toContain('/users/me/dataTypes/weight/dataPoints?filter=');
    expect(harness.requests[9]?.url).toContain('/users/me/dataTypes/body-fat/dataPoints?filter=');
    expect(harness.requests[10]?.url).toContain('/users/me/dataTypes/vo2-max/dataPoints?filter=');
    expect(harness.requests[11]?.url).toContain(
      '/users/me/dataTypes/daily-vo2-max/dataPoints:reconcile?filter=',
    );
    harness.assertAllConsumed();
  });

  it('uses the cursor as the next start date and returns empty collections', async () => {
    const { adapter, harness } = setup(loadFixture('incremental-sync.json'));
    const result = await adapter.fetchSince(TOKENS, '2026-12-20');
    expect(result).toEqual({
      workouts: [],
      samples: [],
      sleepSessions: [],
      nextCursor: '2026-12-21',
    });
    expect(harness.requests).toHaveLength(11);
    const exerciseFilter = new URL(harness.requests[0]?.url ?? '').searchParams.get('filter');
    expect(exerciseFilter).toBe(
      'exercise.interval.civil_start_time >= "2026-12-20" AND exercise.interval.civil_start_time < "2026-12-22"',
    );
    const stepsFilter = new URL(harness.requests[1]?.url ?? '').searchParams.get('filter');
    expect(stepsFilter).toBe(
      'steps.interval.start_time >= "2026-12-20T00:00:00Z" AND steps.interval.start_time < "2026-12-22T00:00:00Z"',
    );
    const sleepFilter = new URL(harness.requests[2]?.url ?? '').searchParams.get('filter');
    expect(sleepFilter).toBe(
      'sleep.interval.end_time >= "2026-12-20T00:00:00Z" AND sleep.interval.end_time < "2026-12-22T00:00:00Z"',
    );
    harness.assertAllConsumed();
  });

  it('supports custom lookback, user agent and an injected HTTP client', async () => {
    const harness = new FixtureHarness(loadFixture('incremental-sync.json'));
    const http = new HttpClient({ fetch: harness.fetch, provider: 'google_health' });
    const adapter = createGoogleHealthAdapter({
      ...BASE_CONFIG,
      http,
      initialLookbackDays: 1,
      userAgent: 'CustomAgent/1.0',
    });
    const result = await adapter.fetchSince(TOKENS, null);
    expect(result.nextCursor).toBe('2026-12-21');
    expect(harness.requests[0]?.headers['user-agent']).toBe('CustomAgent/1.0');
    const exerciseFilter = new URL(harness.requests[0]?.url ?? '').searchParams.get('filter');
    expect(exerciseFilter).toContain('>= "2026-12-20"');
    harness.assertAllConsumed();
  });

  it('rejects invalid cursors and user ids before requesting', async () => {
    const harness = new FixtureHarness([]);
    const adapter = createGoogleHealthAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
    const cursorError = await captureError(adapter.fetchSince(TOKENS, '21/12/2026'));
    expect(cursorError.code).toBe('invalid_request');
    const impossibleDate = await captureError(adapter.fetchSince(TOKENS, '2026-99-99'));
    expect(impossibleDate.code).toBe('invalid_request');
    const userError = await captureError(
      adapter.fetchSince({ ...TOKENS, userId: 'not-a-uuid' }, null),
    );
    expect(userError.code).toBe('invalid_response');
    expect(harness.requests).toHaveLength(0);
  });

  it('rejects invalid payloads, maps HTTP errors and stops at the page limit', async () => {
    // Use the exact exercise request URL for the malformed payload.
    const exerciseUrl = new URL(
      'https://health.googleapis.com/v4/users/me/dataTypes/exercise/dataPoints',
    );
    exerciseUrl.searchParams.set(
      'filter',
      'exercise.interval.civil_start_time >= "2026-12-20" AND exercise.interval.civil_start_time < "2026-12-22"',
    );
    const invalidHarness = new FixtureHarness([
      {
        url: exerciseUrl.toString(),
        response: { body: { dataPoints: 'bad' } },
      },
    ]);
    const invalid = await captureError(
      createGoogleHealthAdapter({ ...BASE_CONFIG, fetch: invalidHarness.fetch }).fetchSince(
        TOKENS,
        '2026-12-20',
      ),
    );
    expect(invalid.code).toBe('invalid_response');

    const errorHarness = new FixtureHarness([
      { url: exerciseUrl.toString(), response: { status: 401, body: { error: 'expired' } } },
    ]);
    const unauthorized = await captureError(
      createGoogleHealthAdapter({ ...BASE_CONFIG, fetch: errorHarness.fetch }).fetchSince(
        TOKENS,
        '2026-12-20',
      ),
    );
    expect(unauthorized.code).toBe('auth_expired');

    const { adapter, harness } = setup(loadFixture('full-sync.json'), { maxPages: 1 });
    const pageError = await captureError(adapter.fetchSince(TOKENS, null));
    expect(pageError.code).toBe('invalid_response');
    expect(pageError.message).toContain('exceeded 1 pages');
    expect(harness.requests).toHaveLength(2);
  });
});

describe('Google Health mapping helpers', () => {
  it('maps exercise types explicitly with an other fallback', () => {
    expect(mapGoogleExerciseType('RUNNING')).toBe('run');
    expect(mapGoogleExerciseType('Trail Run')).toBe('trail_run');
    expect(mapGoogleExerciseType('mountain-bike')).toBe('ride');
    expect(mapGoogleExerciseType('SWIMMING_POOL')).toBe('swim');
    expect(mapGoogleExerciseType('swimming_open_water')).toBe('open_water_swim');
    expect(mapGoogleExerciseType('WALKING')).toBe('walk');
    expect(mapGoogleExerciseType('HIKING')).toBe('hike');
    expect(mapGoogleExerciseType('ROWING_MACHINE')).toBe('row');
    expect(mapGoogleExerciseType('strength training')).toBe('strength');
    expect(mapGoogleExerciseType('YOGA_VINYASA')).toBe('yoga');
    expect(mapGoogleExerciseType('PILATES_REFORMER')).toBe('pilates');
    expect(mapGoogleExerciseType('HIIT')).toBe('hiit');
    expect(mapGoogleExerciseType('DOWNHILL_SKI')).toBe('ski');
    expect(mapGoogleExerciseType('KAYAKING')).toBe('paddle');
    expect(mapGoogleExerciseType('SOCCER')).toBe('team_sport');
    expect(mapGoogleExerciseType('MYSTERY_SPORT')).toBe('other');
  });

  it('returns empty results for points that lack the mapped data type', () => {
    const empty: GoogleHealthPoint = {};
    expect(mapGoogleSteps(empty, USER_ID)).toEqual([]);
    expect(mapGoogleHeartRate(empty, USER_ID)).toEqual([]);
    expect(mapGoogleDailyRestingHeartRate(empty, USER_ID)).toEqual([]);
    expect(mapGoogleDailyHeartRateVariability(empty, USER_ID)).toEqual([]);
    expect(mapGoogleHeartRateVariability(empty, USER_ID)).toEqual([]);
    expect(mapGoogleWeight(empty, USER_ID)).toEqual([]);
    expect(mapGoogleBodyFat(empty, USER_ID)).toEqual([]);
    expect(mapGoogleVo2Max(empty, USER_ID)).toEqual([]);
    expect(mapGoogleDailyVo2Max(empty, USER_ID)).toEqual([]);
    expect(mapGoogleExercise(empty, USER_ID)).toBeUndefined();
    expect(mapGoogleSleep(empty, USER_ID)).toBeUndefined();
  });

  it('handles fallback identifiers and optional fields in mapping helpers', () => {
    const sampleTime = { physicalTime: '2026-12-20T08:00:00Z' };
    const heartRate = mapGoogleHeartRate(
      { heartRate: { sampleTime, beatsPerMinute: 60 } },
      USER_ID,
    );
    expect(heartRate[0]?.sourceRecordId).toBe(
      'google_health:heart-rate:reconciled:2026-12-20T08:00:00.000Z',
    );
    const hrvEmpty = mapGoogleHeartRateVariability(
      { heartRateVariability: { sampleTime } },
      USER_ID,
    );
    expect(hrvEmpty).toEqual([]);
    const dailyHrvEmpty = mapGoogleDailyHeartRateVariability(
      { dailyHeartRateVariability: { date: { year: 2026, month: 12, day: 20 } } },
      USER_ID,
    );
    expect(dailyHrvEmpty).toEqual([]);

    const exercise = mapGoogleExercise(
      {
        exercise: {
          interval: { startTime: '2026-12-20T07:00:00Z', endTime: '2026-12-20T07:30:00Z' },
          exerciseType: 'OTHER',
          activeDuration: 'not-a-duration',
          metricsSummary: { elevationGainMillimeters: -500 },
        },
      },
      USER_ID,
    );
    expect(exercise?.sport).toBe('other');
    expect(exercise?.movingS).toBeUndefined();
    expect(exercise?.distanceM).toBeUndefined();
    expect(exercise?.elevationGainM).toBe(0);

    const classicSleep = mapGoogleSleep(
      {
        sleep: {
          interval: { startTime: '2026-12-19T13:00:00Z', endTime: '2026-12-19T21:00:00Z' },
          stages: [],
          summary: { minutesInSleepPeriod: 0, minutesAsleep: 400 },
        },
      },
      USER_ID,
    );
    expect(classicSleep?.stagesS).toBeUndefined();
    expect(classicSleep?.efficiencyPct).toBeUndefined();
  });

  it('creates deterministic valid UUID v7 identifiers', () => {
    const first = deterministicUuidV7('google_health:steps:step-1');
    expect(deterministicUuidV7('google_health:steps:step-1')).toBe(first);
    expect(deterministicUuidV7('google_health:steps:step-2')).not.toBe(first);
    expect(Uuid.safeParse(first).success).toBe(true);
  });
});
