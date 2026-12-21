import { readFileSync } from 'node:fs';

import { MetricSampleSchema, SleepSessionSchema, Uuid, WorkoutSchema } from '@fuelstride/core';
import { describe, expect, it } from 'vitest';

import {
  computeHmacSha256,
  ConnectorError,
  createOuraAdapter,
  deterministicUuidV7,
  FixtureHarness,
  HttpClient,
  mapOuraActivity,
  mapOuraSleep,
  OURA_AUTHORIZE_ENDPOINT,
  OURA_REVOKE_ENDPOINT,
  OURA_TOKEN_ENDPOINT,
  type FixtureExchange,
  type OuraAdapterConfig,
  type ProviderTokens,
} from '../src/index.js';

const NOW = new Date('2026-12-21T08:00:00Z');
const USER_ID = '01936c8e-1c2a-7000-8000-000000000001';
const BASE_CONFIG: OuraAdapterConfig = {
  clientId: 'oura-client',
  clientSecret: 'oura-secret',
  redirectUri: 'https://api.example.test/connections/oura/callback',
  verificationToken: 'verify-me',
  now: () => NOW,
  sleep: () => Promise.resolve(),
};
const TOKENS: ProviderTokens = {
  userId: USER_ID,
  accessToken: 'access-token',
  refreshToken: 'refresh-token',
  tokenType: 'bearer',
};

function loadFixture(name: string): FixtureExchange[] {
  const path = new URL(`./fixtures/oura/${name}`, import.meta.url);
  const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'));
  return parsed as FixtureExchange[];
}

function setup(fixture: FixtureExchange[], overrides: Partial<OuraAdapterConfig> = {}) {
  const harness = new FixtureHarness(fixture);
  const adapter = createOuraAdapter({ ...BASE_CONFIG, fetch: harness.fetch, ...overrides });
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

describe('Oura adapter configuration and authorization', () => {
  it('builds the authorization URL with PKCE', () => {
    const adapter = createOuraAdapter(BASE_CONFIG);
    const url = new URL(adapter.authorizeUrl({ state: 'state-1', codeChallenge: 'challenge-1' }));
    expect(url.origin + url.pathname).toBe(OURA_AUTHORIZE_ENDPOINT);
    expect(url.searchParams.get('response_type')).toBe('code');
    expect(url.searchParams.get('client_id')).toBe('oura-client');
    expect(url.searchParams.get('redirect_uri')).toBe(
      'https://api.example.test/connections/oura/callback',
    );
    expect(url.searchParams.get('scope')).toBe('daily heartrate workout');
    expect(url.searchParams.get('state')).toBe('state-1');
    expect(url.searchParams.get('code_challenge')).toBe('challenge-1');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
  });

  it('allows overriding redirect URI and scopes and omits PKCE when not supplied', () => {
    const adapter = createOuraAdapter(BASE_CONFIG);
    const url = new URL(
      adapter.authorizeUrl({
        state: 'state-2',
        redirectUri: 'https://other.example/callback',
        scopes: ['daily'],
      }),
    );
    expect(url.searchParams.get('redirect_uri')).toBe('https://other.example/callback');
    expect(url.searchParams.get('scope')).toBe('daily');
    expect(url.searchParams.has('code_challenge')).toBe(false);
  });

  it('rejects missing configuration', () => {
    expect(() => createOuraAdapter({ ...BASE_CONFIG, clientId: ' ' })).toThrow(ConnectorError);
    expect(() => createOuraAdapter({ ...BASE_CONFIG, clientSecret: '' })).toThrow(ConnectorError);
    expect(() => createOuraAdapter({ ...BASE_CONFIG, redirectUri: '' })).toThrow(ConnectorError);
  });

  it('exchanges an authorization code and computes token expiry', async () => {
    const harness = new FixtureHarness([
      {
        method: 'POST',
        url: OURA_TOKEN_ENDPOINT,
        response: {
          body: {
            token_type: 'bearer',
            access_token: 'access-1',
            refresh_token: 'refresh-1',
            expires_in: 3600,
            scope: 'daily heartrate workout',
          },
        },
      },
    ]);
    const adapter = createOuraAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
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
      scope: 'daily heartrate workout',
    });
    expect(harness.requests[0]?.headers['content-type']).toBe('application/x-www-form-urlencoded');
    expect(harness.requests[0]?.headers['user-agent']).toBe('Fuelstride/0.0');
    const body = new URLSearchParams(harness.requests[0]?.body ?? '');
    expect(body.get('grant_type')).toBe('authorization_code');
    expect(body.get('code')).toBe('code-1');
    expect(body.get('code_verifier')).toBe('verifier-1');
    expect(body.get('redirect_uri')).toBe('https://api.example.test/callback');
    expect(body.get('client_id')).toBe('oura-client');
    expect(body.get('client_secret')).toBe('oura-secret');
  });

  it('omits optional fields when the token response does not include them', async () => {
    const harness = new FixtureHarness([
      {
        method: 'POST',
        url: OURA_TOKEN_ENDPOINT,
        response: { body: { token_type: 'bearer', access_token: 'access-2' } },
      },
    ]);
    const adapter = createOuraAdapter({
      ...BASE_CONFIG,
      fetch: harness.fetch,
      redirectUri: 'https://api.example.test/default-callback',
    });
    const tokens = await adapter.exchangeCode({ code: 'code-2' });
    expect(tokens).toEqual({ accessToken: 'access-2', tokenType: 'bearer' });
    const body = new URLSearchParams(harness.requests[0]?.body ?? '');
    expect(body.has('code_verifier')).toBe(false);
    expect(body.get('redirect_uri')).toBe('https://api.example.test/default-callback');
  });

  it('maps OAuth token endpoint rejections to auth_expired and keeps other failures typed', async () => {
    const harness = new FixtureHarness([
      {
        method: 'POST',
        url: OURA_TOKEN_ENDPOINT,
        response: {
          status: 400,
          body: { error: 'invalid_grant', error_description: 'Code expired' },
        },
      },
      {
        method: 'POST',
        url: OURA_TOKEN_ENDPOINT,
        response: { status: 500 },
      },
      {
        method: 'POST',
        url: OURA_TOKEN_ENDPOINT,
        response: { body: { token_type: 'bearer' } },
      },
    ]);
    const adapter = createOuraAdapter({
      ...BASE_CONFIG,
      fetch: harness.fetch,
      maxRetries: 0,
    });
    const rejected = await captureError(adapter.exchangeCode({ code: 'expired' }));
    expect(rejected.code).toBe('auth_expired');
    expect(rejected.status).toBe(400);
    const down = await captureError(adapter.exchangeCode({ code: 'retry' }));
    expect(down.code).toBe('provider_down');
    const invalid = await captureError(adapter.exchangeCode({ code: 'bad-payload' }));
    expect(invalid.code).toBe('invalid_response');
  });
});

describe('Oura token refresh and revocation', () => {
  it('rotates the single-use refresh token and preserves the user', async () => {
    const harness = new FixtureHarness([
      {
        method: 'POST',
        url: OURA_TOKEN_ENDPOINT,
        response: {
          body: {
            token_type: 'bearer',
            access_token: 'access-new',
            refresh_token: 'refresh-new',
            expires_in: 7200,
            scope: 'daily',
          },
        },
      },
      {
        method: 'POST',
        url: OURA_TOKEN_ENDPOINT,
        response: {
          body: {
            token_type: 'bearer',
            access_token: 'access-newer',
            refresh_token: 'refresh-newer',
          },
        },
      },
    ]);
    const adapter = createOuraAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
    const refreshed = await adapter.refreshTokens(TOKENS);
    expect(refreshed).toEqual({
      userId: USER_ID,
      accessToken: 'access-new',
      refreshToken: 'refresh-new',
      tokenType: 'bearer',
      expiresAt: '2026-12-21T10:00:00.000Z',
      scope: 'daily',
    });
    const firstBody = new URLSearchParams(harness.requests[0]?.body ?? '');
    expect(firstBody.get('grant_type')).toBe('refresh_token');
    expect(firstBody.get('refresh_token')).toBe('refresh-token');
    expect(firstBody.get('client_id')).toBe('oura-client');
    expect(firstBody.get('client_secret')).toBe('oura-secret');

    const second = await adapter.refreshTokens(refreshed);
    expect(second.accessToken).toBe('access-newer');
    expect(second.refreshToken).toBe('refresh-newer');
    expect(second.expiresAt).toBeUndefined();
    const secondBody = new URLSearchParams(harness.requests[1]?.body ?? '');
    expect(secondBody.get('refresh_token')).toBe('refresh-new');
  });

  it('fails without a refresh token before making a request', async () => {
    const harness = new FixtureHarness([]);
    const adapter = createOuraAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
    const error = await captureError(adapter.refreshTokens({ ...TOKENS, refreshToken: undefined }));
    expect(error.code).toBe('auth_expired');
    expect(harness.requests).toHaveLength(0);
  });

  it('fails typed when the refresh response omits the rotated token or is rejected', async () => {
    const harness = new FixtureHarness([
      {
        method: 'POST',
        url: OURA_TOKEN_ENDPOINT,
        response: { body: { token_type: 'bearer', access_token: 'access-only' } },
      },
      {
        method: 'POST',
        url: OURA_TOKEN_ENDPOINT,
        response: {
          status: 400,
          body: { error: 'invalid_grant', error_description: 'Token already used' },
        },
      },
    ]);
    const adapter = createOuraAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
    const missingRefresh = await captureError(adapter.refreshTokens(TOKENS));
    expect(missingRefresh.code).toBe('invalid_response');
    const reused = await captureError(adapter.refreshTokens(TOKENS));
    expect(reused.code).toBe('auth_expired');
    expect(reused.status).toBe(400);
  });

  it('revokes the access token and maps errors', async () => {
    const harness = new FixtureHarness([
      {
        url: `${OURA_REVOKE_ENDPOINT}?access_token=access-token`,
        response: { status: 200, body: '' },
      },
      {
        url: `${OURA_REVOKE_ENDPOINT}?access_token=bad-token`,
        response: { status: 401, body: { detail: 'Invalid access token' } },
      },
    ]);
    const adapter = createOuraAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
    await adapter.revoke(TOKENS);
    expect(harness.requests[0]?.headers['user-agent']).toBe('Fuelstride/0.0');
    expect(new URL(harness.requests[0]?.url ?? '').searchParams.get('access_token')).toBe(
      'access-token',
    );
    const error = await captureError(adapter.revoke({ ...TOKENS, accessToken: 'bad-token' }));
    expect(error.code).toBe('auth_expired');
  });
});

describe('Oura fetchSince', () => {
  it('maps recorded responses to valid core records across all collections', async () => {
    const { adapter, harness } = setup(loadFixture('full-sync.json'));
    const result = await adapter.fetchSince(TOKENS, null);

    for (const workout of result.workouts) WorkoutSchema.parse(workout);
    for (const sample of result.samples) MetricSampleSchema.parse(sample);
    for (const sleep of result.sleepSessions) SleepSessionSchema.parse(sleep);

    expect(result.nextCursor).toBe('2026-12-21');
    expect(result.sleepSessions).toHaveLength(2);
    expect(result.workouts).toHaveLength(2);
    expect(result.samples).toHaveLength(12);

    const sleepOne = result.sleepSessions.find(
      (session) => session.sourceRecordId === 'oura:sleep:sleep-1',
    );
    expect(sleepOne).toMatchObject({
      userId: USER_ID,
      source: 'oura',
      startTime: '2026-12-19T10:00:00.000Z',
      endTime: '2026-12-19T18:00:00.000Z',
      stagesS: { awake: 1800, light: 12600, deep: 7200, rem: 7200 },
      efficiencyPct: 92,
    });
    const sleepThree = result.sleepSessions.find(
      (session) => session.sourceRecordId === 'oura:sleep:sleep-3',
    );
    expect(sleepThree?.stagesS).toBeUndefined();
    expect(sleepThree?.efficiencyPct).toBeUndefined();
    expect(result.samples.some((sample) => sample.sourceRecordId.includes('sleep-2'))).toBe(false);

    const workoutOne = result.workouts.find(
      (workout) => workout.sourceRecordId === 'oura:workout:workout-1',
    );
    expect(workoutOne).toMatchObject({
      userId: USER_ID,
      source: 'oura',
      originApp: 'Oura',
      sport: 'run',
      startTime: '2026-12-19T17:00:00.000Z',
      endTime: '2026-12-19T17:50:00.000Z',
      durationS: 3000,
      distanceM: 10000,
      notes: 'Morning run',
    });
    expect(workoutOne?.energyKJ).toBeCloseTo(1464.4, 5);

    const workoutTwo = result.workouts.find(
      (workout) => workout.sourceRecordId === 'oura:workout:workout-2',
    );
    expect(workoutTwo).toMatchObject({
      sport: 'other',
      durationS: 1800,
    });
    expect(workoutTwo?.distanceM).toBeUndefined();
    expect(workoutTwo?.energyKJ).toBeUndefined();
    expect(workoutTwo?.notes).toBeUndefined();

    const byRecord = new Map(result.samples.map((sample) => [sample.sourceRecordId, sample]));
    expect(byRecord.get('oura:sleep:sleep-1:hrv')).toMatchObject({
      type: 'hrv_rmssd_ms',
      value: 62,
    });
    expect(byRecord.get('oura:sleep:sleep-1:lowest_hr')).toMatchObject({
      type: 'resting_hr',
      value: 48,
    });
    expect(byRecord.get('oura:sleep:sleep-3:hrv')).toMatchObject({
      type: 'hrv_rmssd_ms',
      value: 55,
    });
    expect(byRecord.get('oura:daily_sleep:daily-sleep-1:score')).toMatchObject({
      type: 'sleep_score',
      value: 84,
      startTime: '2026-12-20T00:00:00.000Z',
    });
    expect(byRecord.get('oura:daily_sleep:daily-sleep-3:score')).toMatchObject({
      type: 'sleep_score',
      value: 79,
      startTime: '2026-12-18T00:00:00.000Z',
    });
    expect(byRecord.get('oura:daily_readiness:daily-readiness-1:score')).toMatchObject({
      type: 'readiness_score',
      value: 81,
    });
    expect(
      byRecord.get('oura:daily_readiness:daily-readiness-1:temperature_deviation'),
    ).toMatchObject({
      type: 'skin_temp_delta_c',
      value: -0.2,
    });
    expect(byRecord.get('oura:daily_activity:daily-activity-1:steps')).toMatchObject({
      type: 'steps',
      value: 8420,
    });
    const activeEnergy = byRecord.get('oura:daily_activity:daily-activity-1:active_energy_kj');
    expect(activeEnergy?.type).toBe('active_energy_kj');
    expect(activeEnergy?.value).toBeCloseTo(1757.28, 5);
    expect(byRecord.get('oura:heartrate:1797746400000')).toMatchObject({
      type: 'heart_rate_bpm',
      value: 58,
    });
    expect(byRecord.get('oura:heartrate:1797746700000')).toMatchObject({
      type: 'heart_rate_bpm',
      value: 64,
    });
    expect(byRecord.get('oura:vo2_max:vo2-max-1')).toMatchObject({
      type: 'vo2max',
      value: 49,
    });

    expect(harness.requests).toHaveLength(8);
    for (const request of harness.requests) {
      expect(request.headers.authorization).toBe('Bearer access-token');
      expect(request.headers['user-agent']).toBe('Fuelstride/0.0');
    }
    const sleepRequests = harness.requests.filter((request) =>
      request.url.includes('/usercollection/sleep'),
    );
    expect(sleepRequests).toHaveLength(2);
    expect(sleepRequests[0]?.url).toContain('start_date=2026-11-21');
    expect(sleepRequests[0]?.url).toContain('end_date=2026-12-21');
    expect(sleepRequests[1]?.url).toContain('next_token=sleep-page-2');
    const heartRateRequest = harness.requests.find((request) =>
      request.url.includes('/usercollection/heartrate'),
    );
    expect(heartRateRequest?.url).toContain('start_datetime=2026-11-21T00%3A00%3A00Z');
    expect(heartRateRequest?.url).toContain('end_datetime=2026-12-21T23%3A59%3A59Z');
    const vo2Request = harness.requests.find((request) => request.url.includes('/vO2_max'));
    expect(vo2Request?.url).toContain('/v2/usercollection/vO2_max');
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
    expect(harness.requests).toHaveLength(7);
    expect(harness.requests[0]?.url).toContain('start_date=2026-12-20');
    const heartRateRequest = harness.requests.find((request) =>
      request.url.includes('/usercollection/heartrate'),
    );
    expect(heartRateRequest?.url).toContain('start_datetime=2026-12-20T00%3A00%3A00Z');
    harness.assertAllConsumed();
  });

  it('supports custom lookback, user agent and an injected HTTP client', async () => {
    const harness = new FixtureHarness(loadFixture('incremental-sync.json'));
    const http = new HttpClient({ fetch: harness.fetch, provider: 'oura' });
    const adapter = createOuraAdapter({
      ...BASE_CONFIG,
      http,
      initialLookbackDays: 1,
      userAgent: 'CustomAgent/1.0',
    });
    const result = await adapter.fetchSince(TOKENS, null);
    expect(result.nextCursor).toBe('2026-12-21');
    expect(harness.requests[0]?.headers['user-agent']).toBe('CustomAgent/1.0');
    expect(harness.requests[0]?.url).toContain('start_date=2026-12-20');
    harness.assertAllConsumed();
  });

  it('rejects an invalid cursor and an invalid user id before requesting', async () => {
    const harness = new FixtureHarness([]);
    const adapter = createOuraAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
    const cursorError = await captureError(adapter.fetchSince(TOKENS, '21/12/2026'));
    expect(cursorError.code).toBe('invalid_request');
    const userError = await captureError(
      adapter.fetchSince({ ...TOKENS, userId: 'not-a-uuid' }, null),
    );
    expect(userError.code).toBe('invalid_response');
    expect(harness.requests).toHaveLength(0);
  });

  it('rejects invalid provider payloads and invalid mapped records', async () => {
    const badShapeHarness = new FixtureHarness([
      {
        url: '/v2/usercollection/sleep?start_date=2026-12-20&end_date=2026-12-21',
        response: { body: { data: 'not-an-array' } },
      },
    ]);
    const badShapeAdapter = createOuraAdapter({
      ...BASE_CONFIG,
      fetch: badShapeHarness.fetch,
    });
    const badShape = await captureError(badShapeAdapter.fetchSince(TOKENS, '2026-12-20'));
    expect(badShape.code).toBe('invalid_response');

    const badItemHarness = new FixtureHarness(
      loadFixture('full-sync.json').map((exchange, index) =>
        index === 0
          ? {
              ...exchange,
              response: {
                body: {
                  data: [
                    {
                      id: 'bad-sleep',
                      bedtime_start: '2026-12-19T23:00:00+13:00',
                      bedtime_end: '2026-12-20T07:00:00+13:00',
                      efficiency: 150,
                    },
                  ],
                  next_token: null,
                },
              },
            }
          : exchange,
      ),
    );
    const badItemAdapter = createOuraAdapter({ ...BASE_CONFIG, fetch: badItemHarness.fetch });
    const badItem = await captureError(badItemAdapter.fetchSince(TOKENS, null));
    expect(badItem.code).toBe('invalid_response');
  });

  it('stops pagination at the configured page limit', async () => {
    const { adapter, harness } = setup(loadFixture('full-sync.json'), { maxPages: 1 });
    const error = await captureError(adapter.fetchSince(TOKENS, null));
    expect(error.code).toBe('invalid_response');
    expect(error.message).toContain('exceeded 1 pages');
    expect(harness.requests).toHaveLength(1);
  });
});

describe('Oura mapping helpers', () => {
  it('maps Oura activity names explicitly with an other fallback', () => {
    expect(mapOuraActivity('Running')).toBe('run');
    expect(mapOuraActivity('trail-running')).toBe('trail_run');
    expect(mapOuraActivity('indoor cycling')).toBe('virtual_ride');
    expect(mapOuraActivity('Strength Training')).toBe('strength');
    expect(mapOuraActivity('mystery sport')).toBe('other');
  });

  it('skips deleted sleep periods and accepts sleep without derived metrics', () => {
    const deleted = mapOuraSleep(
      {
        id: 'sleep-deleted',
        bedtime_start: '2026-12-19T23:00:00+13:00',
        bedtime_end: '2026-12-20T07:00:00+13:00',
        type: 'deleted',
      },
      USER_ID,
    );
    expect(deleted).toEqual({ samples: [] });
    const minimal = mapOuraSleep(
      {
        id: 'sleep-minimal',
        bedtime_start: '2026-12-19T23:00:00+13:00',
        bedtime_end: '2026-12-20T07:00:00+13:00',
      },
      USER_ID,
    );
    expect(minimal.samples).toEqual([]);
    expect(minimal.sleepSession?.sourceRecordId).toBe('oura:sleep:sleep-minimal');
    expect(minimal.sleepSession?.stagesS).toBeUndefined();
  });

  it('creates deterministic valid UUID v7 identifiers', () => {
    const first = deterministicUuidV7('oura:sleep:sleep-1');
    expect(deterministicUuidV7('oura:sleep:sleep-1')).toBe(first);
    expect(deterministicUuidV7('oura:sleep:sleep-2')).not.toBe(first);
    expect(Uuid.safeParse(first).success).toBe(true);
  });
});

describe('Oura webhooks', () => {
  const eventBody = JSON.stringify({
    event_type: 'update',
    data_type: 'sleep',
    object_id: 'sleep-1',
    event_time: '2026-12-20T07:05:00+13:00',
    user_id: 'oura-user-1',
  });

  function signedHeaders(body: string, timestamp = '1797878400') {
    const signature = computeHmacSha256('oura-secret', `${timestamp}${body}`, 'hex').toUpperCase();
    return {
      'x-oura-signature': signature,
      'x-oura-timestamp': timestamp,
    };
  }

  it('verifies and parses the subscription challenge handshake', () => {
    const adapter = createOuraAdapter(BASE_CONFIG);
    const request = {
      method: 'GET',
      headers: {},
      rawBody: '',
      query: { verification_token: 'verify-me', challenge: 'challenge-123' },
    };
    expect(adapter.verifyWebhook?.(request)).toBe(true);
    expect(adapter.parseWebhook?.(request)).toEqual({
      provider: 'oura',
      kind: 'challenge',
      challenge: 'challenge-123',
    });
  });

  it('rejects a handshake with a wrong token or missing challenge', async () => {
    const adapter = createOuraAdapter(BASE_CONFIG);
    const wrongToken = {
      method: 'GET',
      headers: {},
      rawBody: '',
      query: { verification_token: 'wrong', challenge: 'challenge-123' },
    };
    expect(adapter.verifyWebhook?.(wrongToken)).toBe(false);
    const missingChallenge = {
      method: 'GET',
      headers: {},
      rawBody: '',
      query: { verification_token: 'verify-me' },
    };
    expect(adapter.verifyWebhook?.(missingChallenge)).toBe(false);
    const unconfigured = createOuraAdapter({ ...BASE_CONFIG, verificationToken: undefined });
    expect(unconfigured.verifyWebhook?.(requestWithToken())).toBe(false);
    const error = await captureError(
      Promise.resolve().then(() => adapter.parseWebhook?.(wrongToken)),
    );
    expect(error.code).toBe('invalid_webhook');
  });

  function requestWithToken() {
    return {
      method: 'GET',
      headers: {},
      rawBody: '',
      query: { verification_token: 'verify-me', challenge: 'challenge-123' },
    };
  }

  it('verifies and parses signed event deliveries', () => {
    const adapter = createOuraAdapter(BASE_CONFIG);
    const request = {
      method: 'POST',
      headers: signedHeaders(eventBody),
      rawBody: eventBody,
    };
    expect(adapter.verifyWebhook?.(request)).toBe(true);
    expect(adapter.parseWebhook?.(request)).toEqual({
      provider: 'oura',
      kind: 'data_change',
      eventType: 'update',
      dataType: 'sleep',
      objectId: 'sleep-1',
      eventTime: '2026-12-19T18:05:00.000Z',
      providerUserId: 'oura-user-1',
    });
  });

  it('accepts lowercase signatures, Uint8Array bodies and Headers objects', () => {
    const adapter = createOuraAdapter(BASE_CONFIG);
    const bodyBytes = new TextEncoder().encode(eventBody);
    const timestamp = '1797878400';
    const signature = computeHmacSha256(
      'oura-secret',
      Buffer.concat([Buffer.from(timestamp, 'utf8'), Buffer.from(bodyBytes)]),
      'hex',
    ).toLowerCase();
    const headers = new Headers({
      'X-Oura-Signature': signature,
      'X-Oura-Timestamp': timestamp,
    });
    const request = {
      method: 'post',
      headers,
      rawBody: bodyBytes,
    };
    expect(adapter.verifyWebhook?.(request)).toBe(true);
    expect(adapter.parseWebhook?.(request)).toMatchObject({
      provider: 'oura',
      kind: 'data_change',
      objectId: 'sleep-1',
    });
  });

  it('rejects bad signatures, missing headers, tampered bodies and other methods', () => {
    const adapter = createOuraAdapter(BASE_CONFIG);
    const valid = {
      method: 'POST',
      headers: signedHeaders(eventBody),
      rawBody: eventBody,
    };
    expect(
      adapter.verifyWebhook?.({
        ...valid,
        headers: { ...valid.headers, 'x-oura-signature': 'deadbeef' },
      }),
    ).toBe(false);
    expect(
      adapter.verifyWebhook?.({
        ...valid,
        headers: { 'x-oura-timestamp': '1797878400' },
      }),
    ).toBe(false);
    expect(
      adapter.verifyWebhook?.({
        ...valid,
        headers: { 'x-oura-signature': valid.headers['x-oura-signature'] },
      }),
    ).toBe(false);
    expect(adapter.verifyWebhook?.({ ...valid, rawBody: `${eventBody} ` })).toBe(false);
    expect(adapter.verifyWebhook?.({ ...valid, method: 'PUT' })).toBe(false);
  });

  it('rejects malformed webhook JSON and payloads', async () => {
    const adapter = createOuraAdapter(BASE_CONFIG);
    const malformedBody = 'not json';
    const malformed = {
      method: 'POST',
      headers: signedHeaders(malformedBody),
      rawBody: malformedBody,
    };
    expect(adapter.verifyWebhook?.(malformed)).toBe(true);
    const malformedError = await captureError(
      Promise.resolve().then(() => adapter.parseWebhook?.(malformed)),
    );
    expect(malformedError.code).toBe('invalid_webhook');

    const invalidPayloadBody = JSON.stringify({ event_type: 'update', data_type: 'sleep' });
    const invalidPayload = {
      method: 'POST',
      headers: signedHeaders(invalidPayloadBody),
      rawBody: invalidPayloadBody,
    };
    const payloadError = await captureError(
      Promise.resolve().then(() => adapter.parseWebhook?.(invalidPayload)),
    );
    expect(payloadError.code).toBe('invalid_webhook');
  });
});
