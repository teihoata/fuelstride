import { readFileSync } from 'node:fs';

import { MetricSampleSchema, SleepSessionSchema, Uuid, WorkoutSchema } from '@fuelstride/core';
import { describe, expect, it } from 'vitest';

import {
  computeHmacSha256,
  ConnectorError,
  createWhoopAdapter,
  deterministicUuidV7,
  FixtureHarness,
  generateWhoopState,
  HttpClient,
  mapWhoopCycle,
  mapWhoopRecovery,
  mapWhoopSleep,
  mapWhoopSport,
  mapWhoopWorkout,
  WHOOP_AUTHORIZE_ENDPOINT,
  WHOOP_REVOKE_ENDPOINT,
  WHOOP_SCOPES,
  WHOOP_STATE_LENGTH,
  WHOOP_TOKEN_ENDPOINT,
  type FixtureExchange,
  type ProviderTokens,
  type WhoopAdapterConfig,
} from '../src/index.js';

const NOW = new Date('2026-12-21T08:00:00Z');
const USER_ID = '01936c8e-1c2a-7000-8000-000000000001';
const BASE_CONFIG: WhoopAdapterConfig = {
  clientId: 'whoop-client',
  clientSecret: 'whoop-secret',
  redirectUri: 'https://api.example.test/connections/whoop/callback',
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
  const path = new URL(`./fixtures/whoop/${name}`, import.meta.url);
  const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'));
  return parsed as FixtureExchange[];
}

function setup(fixture: FixtureExchange[], overrides: Partial<WhoopAdapterConfig> = {}) {
  const harness = new FixtureHarness(fixture);
  const adapter = createWhoopAdapter({ ...BASE_CONFIG, fetch: harness.fetch, ...overrides });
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

describe('WHOOP adapter configuration and authorization', () => {
  it('builds the authorization URL with scopes, offline and PKCE', () => {
    const adapter = createWhoopAdapter(BASE_CONFIG);
    const url = new URL(adapter.authorizeUrl({ state: 'state-01', codeChallenge: 'challenge-1' }));
    expect(url.origin + url.pathname).toBe(WHOOP_AUTHORIZE_ENDPOINT);
    expect(url.searchParams.get('response_type')).toBe('code');
    expect(url.searchParams.get('client_id')).toBe('whoop-client');
    expect(url.searchParams.get('redirect_uri')).toBe(
      'https://api.example.test/connections/whoop/callback',
    );
    expect(url.searchParams.get('scope')).toBe(WHOOP_SCOPES.join(' '));
    expect(url.searchParams.get('scope')).toContain('offline');
    expect(url.searchParams.get('state')).toBe('state-01');
    expect(url.searchParams.get('code_challenge')).toBe('challenge-1');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
  });

  it('enforces the eight-character state rule and generates valid states', () => {
    const adapter = createWhoopAdapter(BASE_CONFIG);
    expect(WHOOP_STATE_LENGTH).toBe(8);
    const generated = generateWhoopState();
    expect(generated).toHaveLength(8);
    expect(generateWhoopState()).not.toBe(generated);
    expect(() => adapter.authorizeUrl({ state: 'short' })).toThrow(ConnectorError);
    expect(() => adapter.authorizeUrl({ state: 'too-long-state' })).toThrow(ConnectorError);
    try {
      adapter.authorizeUrl({ state: '1234567' });
    } catch (error) {
      expect(error).toBeInstanceOf(ConnectorError);
      expect((error as ConnectorError).code).toBe('invalid_request');
    }
  });

  it('allows overriding redirect URI and scopes and omits PKCE when not supplied', () => {
    const adapter = createWhoopAdapter(BASE_CONFIG);
    const url = new URL(
      adapter.authorizeUrl({
        state: 'state-02',
        redirectUri: 'https://other.example/callback',
        scopes: ['read:sleep'],
      }),
    );
    expect(url.searchParams.get('redirect_uri')).toBe('https://other.example/callback');
    expect(url.searchParams.get('scope')).toBe('read:sleep');
    expect(url.searchParams.has('code_challenge')).toBe(false);
  });

  it('rejects missing configuration', () => {
    expect(() => createWhoopAdapter({ ...BASE_CONFIG, clientId: ' ' })).toThrow(ConnectorError);
    expect(() => createWhoopAdapter({ ...BASE_CONFIG, clientSecret: '' })).toThrow(ConnectorError);
    expect(() => createWhoopAdapter({ ...BASE_CONFIG, redirectUri: '' })).toThrow(ConnectorError);
  });

  it('exchanges an authorization code and computes token expiry', async () => {
    const harness = new FixtureHarness([
      {
        method: 'POST',
        url: WHOOP_TOKEN_ENDPOINT,
        response: {
          body: {
            token_type: 'bearer',
            access_token: 'access-1',
            refresh_token: 'refresh-1',
            expires_in: 3600,
            scope: 'offline read:recovery',
          },
        },
      },
    ]);
    const adapter = createWhoopAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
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
      scope: 'offline read:recovery',
    });
    expect(harness.requests[0]?.headers['content-type']).toBe('application/x-www-form-urlencoded');
    expect(harness.requests[0]?.headers['user-agent']).toBe('Fuelstride/0.0');
    const body = new URLSearchParams(harness.requests[0]?.body ?? '');
    expect(body.get('grant_type')).toBe('authorization_code');
    expect(body.get('code')).toBe('code-1');
    expect(body.get('code_verifier')).toBe('verifier-1');
    expect(body.get('redirect_uri')).toBe('https://api.example.test/callback');
    expect(body.get('client_id')).toBe('whoop-client');
    expect(body.get('client_secret')).toBe('whoop-secret');
  });

  it('omits optional fields when the token response does not include them', async () => {
    const harness = new FixtureHarness([
      {
        method: 'POST',
        url: WHOOP_TOKEN_ENDPOINT,
        response: { body: { token_type: 'bearer', access_token: 'access-2' } },
      },
    ]);
    const adapter = createWhoopAdapter({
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
        url: WHOOP_TOKEN_ENDPOINT,
        response: {
          status: 400,
          body: { error: 'invalid_grant', error_description: 'Code expired' },
        },
      },
      {
        method: 'POST',
        url: WHOOP_TOKEN_ENDPOINT,
        response: { status: 500 },
      },
      {
        method: 'POST',
        url: WHOOP_TOKEN_ENDPOINT,
        response: { body: { token_type: 'bearer' } },
      },
    ]);
    const adapter = createWhoopAdapter({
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

describe('WHOOP token refresh and revocation', () => {
  it('rotates the refresh token and requires a new refresh token in the response', async () => {
    const harness = new FixtureHarness([
      {
        method: 'POST',
        url: WHOOP_TOKEN_ENDPOINT,
        response: {
          body: {
            token_type: 'bearer',
            access_token: 'access-new',
            refresh_token: 'refresh-new',
            expires_in: 3600,
            scope: 'offline',
          },
        },
      },
      {
        method: 'POST',
        url: WHOOP_TOKEN_ENDPOINT,
        response: { body: { token_type: 'bearer', access_token: 'access-only' } },
      },
    ]);
    const adapter = createWhoopAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
    const refreshed = await adapter.refreshTokens({ ...TOKENS, providerUserId: '42' });
    expect(refreshed).toEqual({
      userId: USER_ID,
      providerUserId: '42',
      accessToken: 'access-new',
      refreshToken: 'refresh-new',
      tokenType: 'bearer',
      expiresAt: '2026-12-21T09:00:00.000Z',
      scope: 'offline',
    });
    const firstBody = new URLSearchParams(harness.requests[0]?.body ?? '');
    expect(firstBody.get('grant_type')).toBe('refresh_token');
    expect(firstBody.get('refresh_token')).toBe('refresh-token');
    expect(firstBody.get('client_id')).toBe('whoop-client');
    expect(firstBody.get('client_secret')).toBe('whoop-secret');
    expect(firstBody.get('scope')).toBe('offline');

    const missingRotation = await captureError(adapter.refreshTokens(TOKENS));
    expect(missingRotation.code).toBe('invalid_response');
  });

  it('fails without a refresh token before making a request', async () => {
    const harness = new FixtureHarness([]);
    const adapter = createWhoopAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
    const error = await captureError(adapter.refreshTokens({ ...TOKENS, refreshToken: undefined }));
    expect(error.code).toBe('auth_expired');
    expect(harness.requests).toHaveLength(0);
  });

  it('revokes the access token with DELETE', async () => {
    const harness = new FixtureHarness([
      { method: 'DELETE', url: WHOOP_REVOKE_ENDPOINT, response: { status: 204 } },
    ]);
    const adapter = createWhoopAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
    await adapter.revoke(TOKENS);
    expect(harness.requests[0]?.method).toBe('DELETE');
    expect(harness.requests[0]?.headers.authorization).toBe('Bearer access-token');
    expect(harness.requests[0]?.headers['user-agent']).toBe('Fuelstride/0.0');
  });
});

describe('WHOOP fetchSince', () => {
  it('maps recorded responses to valid core records across all collections', async () => {
    const { adapter, harness } = setup(loadFixture('full-sync.json'));
    const result = await adapter.fetchSince(TOKENS, null);

    for (const workout of result.workouts) WorkoutSchema.parse(workout);
    for (const sample of result.samples) MetricSampleSchema.parse(sample);
    for (const sleep of result.sleepSessions) SleepSessionSchema.parse(sleep);

    expect(result.nextCursor).toBe('2026-12-21T08:00:00.000Z');
    expect(result.sleepSessions).toHaveLength(2);
    expect(result.workouts).toHaveLength(2);
    // cycle 1: strain, avg hr, steps (3); sleep 1: score + respiratory (2);
    // recovery 1: score, hrv, resting hr, spo2 (4)
    expect(result.samples).toHaveLength(9);

    const sleepOne = result.sleepSessions.find(
      (session) => session.sourceRecordId === `whoop:sleep:01936c8e-1c2a-7000-8000-000000000101`,
    );
    expect(sleepOne).toMatchObject({
      userId: USER_ID,
      source: 'whoop',
      startTime: '2026-12-19T10:00:00.000Z',
      endTime: '2026-12-19T18:00:00.000Z',
      stagesS: { awake: 1800, light: 12600, deep: 7200, rem: 7200 },
      efficiencyPct: 91.5,
    });
    const sleepTwo = result.sleepSessions.find((session) => session.sourceRecordId.endsWith('102'));
    expect(sleepTwo?.stagesS).toBeUndefined();
    expect(sleepTwo?.efficiencyPct).toBeUndefined();

    const workoutOne = result.workouts.find(
      (workout) => workout.sourceRecordId === 'whoop:workout:ecfc6a15-4661-442f-a9a4-f160dd7afae8',
    );
    expect(workoutOne).toMatchObject({
      userId: USER_ID,
      source: 'whoop',
      originApp: 'WHOOP',
      sport: 'run',
      startTime: '2026-12-19T17:00:00.000Z',
      endTime: '2026-12-19T17:50:00.000Z',
      durationS: 3000,
      distanceM: 10000,
      elevationGainM: 46.64,
      energyKJ: 1464.4,
      avgHr: 139,
      maxHr: 171,
      load: 8.2463,
      hrZoneSeconds: [600, 900, 900, 600, 300],
    });
    const workoutTwo = result.workouts.find(
      (workout) => workout.sourceRecordId === `whoop:workout:01936c8e-1c2a-7000-8000-000000000201`,
    );
    expect(workoutTwo).toMatchObject({ sport: 'other', durationS: 1800 });
    expect(workoutTwo?.distanceM).toBeUndefined();
    expect(workoutTwo?.energyKJ).toBeUndefined();
    expect(workoutTwo?.hrZoneSeconds).toBeUndefined();

    const byRecord = new Map(result.samples.map((sample) => [sample.sourceRecordId, sample]));
    expect(byRecord.get('whoop:cycle:93845:strain')).toMatchObject({
      type: 'strain_score',
      value: 12.5,
      startTime: '2026-12-19T17:00:00.000Z',
      endTime: '2026-12-20T17:00:00.000Z',
    });
    expect(byRecord.get('whoop:cycle:93845:average_hr')).toMatchObject({
      type: 'heart_rate_bpm',
      value: 68,
    });
    expect(byRecord.get('whoop:cycle:93845:steps')).toMatchObject({ type: 'steps', value: 8234 });
    expect(byRecord.get('whoop:cycle:93846:strain')).toBeUndefined();
    expect(byRecord.get('whoop:recovery:93845:recovery_score')).toMatchObject({
      type: 'recovery_score',
      value: 44,
      startTime: '2026-12-19T10:00:00.000Z',
      endTime: '2026-12-19T18:00:00.000Z',
    });
    expect(byRecord.get('whoop:recovery:93845:hrv_rmssd')).toMatchObject({
      type: 'hrv_rmssd_ms',
      value: 31.813562,
    });
    expect(byRecord.get('whoop:recovery:93845:resting_hr')).toMatchObject({
      type: 'resting_hr',
      value: 64,
    });
    expect(byRecord.get('whoop:recovery:93845:spo2')).toMatchObject({
      type: 'spo2_pct',
      value: 95.6875,
    });
    expect(byRecord.get('whoop:recovery:93846:recovery_score')).toBeUndefined();
    expect(
      byRecord.get('whoop:sleep:01936c8e-1c2a-7000-8000-000000000101:sleep_score'),
    ).toMatchObject({ type: 'sleep_score', value: 88 });
    expect(
      byRecord.get('whoop:sleep:01936c8e-1c2a-7000-8000-000000000101:respiratory_rate'),
    ).toMatchObject({ type: 'respiratory_rate', value: 14.6 });

    expect(harness.requests).toHaveLength(5);
    for (const request of harness.requests) {
      expect(request.headers.authorization).toBe('Bearer access-token');
      expect(request.headers['user-agent']).toBe('Fuelstride/0.0');
    }
    const cycleRequests = harness.requests.filter((request) => request.url.includes('/v2/cycle?'));
    expect(cycleRequests).toHaveLength(2);
    expect(cycleRequests[0]?.url).toContain('start=2026-11-21T08%3A00%3A00.000Z');
    expect(cycleRequests[0]?.url).toContain('end=2026-12-21T08%3A00%3A00.000Z');
    expect(cycleRequests[0]?.url).toContain('limit=25');
    expect(cycleRequests[1]?.url).toContain('nextToken=cycle-page-2');
    harness.assertAllConsumed();
  });

  it('uses the cursor as the next start and returns empty collections', async () => {
    const { adapter, harness } = setup(loadFixture('incremental-sync.json'));
    const result = await adapter.fetchSince(TOKENS, '2026-12-20T00:00:00.000Z');
    expect(result).toEqual({
      workouts: [],
      samples: [],
      sleepSessions: [],
      nextCursor: '2026-12-21T08:00:00.000Z',
    });
    expect(harness.requests).toHaveLength(4);
    expect(harness.requests[0]?.url).toContain('start=2026-12-20T00%3A00%3A00.000Z');
    harness.assertAllConsumed();
  });

  it('supports custom lookback, user agent and an injected HTTP client', async () => {
    const query = 'start=2026-12-20T08:00:00.000Z&end=2026-12-21T08:00:00.000Z&limit=25';
    const emptyBody = { records: [], next_token: null };
    const harness = new FixtureHarness([
      { url: `/v2/cycle?${query}`, response: { body: emptyBody } },
      { url: `/v2/recovery?${query}`, response: { body: emptyBody } },
      { url: `/v2/activity/sleep?${query}`, response: { body: emptyBody } },
      { url: `/v2/activity/workout?${query}`, response: { body: emptyBody } },
    ]);
    const http = new HttpClient({ fetch: harness.fetch, provider: 'whoop' });
    const adapter = createWhoopAdapter({
      ...BASE_CONFIG,
      http,
      initialLookbackDays: 1,
      userAgent: 'CustomAgent/1.0',
    });
    const result = await adapter.fetchSince(TOKENS, null);
    expect(result.nextCursor).toBe('2026-12-21T08:00:00.000Z');
    expect(harness.requests[0]?.headers['user-agent']).toBe('CustomAgent/1.0');
    expect(harness.requests[0]?.url).toContain('start=2026-12-20T08%3A00%3A00.000Z');
    harness.assertAllConsumed();
  });

  it('rejects an invalid cursor and user id before requesting', async () => {
    const harness = new FixtureHarness([]);
    const adapter = createWhoopAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
    const cursorError = await captureError(adapter.fetchSince(TOKENS, '21/12/2026'));
    expect(cursorError.code).toBe('invalid_request');
    const userError = await captureError(
      adapter.fetchSince({ ...TOKENS, userId: 'not-a-uuid' }, null),
    );
    expect(userError.code).toBe('invalid_response');
    expect(harness.requests).toHaveLength(0);
  });

  it('rejects invalid provider payloads', async () => {
    const badShapeHarness = new FixtureHarness([
      {
        url: '/v2/cycle?start=2026-12-20T00:00:00.000Z&end=2026-12-21T08:00:00.000Z&limit=25',
        response: { body: { records: 'not-an-array' } },
      },
    ]);
    const badShapeAdapter = createWhoopAdapter({
      ...BASE_CONFIG,
      fetch: badShapeHarness.fetch,
    });
    const badShape = await captureError(
      badShapeAdapter.fetchSince(TOKENS, '2026-12-20T00:00:00.000Z'),
    );
    expect(badShape.code).toBe('invalid_response');
  });

  it('stops pagination at the configured page limit', async () => {
    const { adapter, harness } = setup(loadFixture('full-sync.json'), { maxPages: 1 });
    const error = await captureError(adapter.fetchSince(TOKENS, null));
    expect(error.code).toBe('invalid_response');
    expect(error.message).toContain('exceeded 1 pages');
    expect(harness.requests).toHaveLength(1);
  });
});

describe('WHOOP mapping helpers', () => {
  it('maps WHOOP sport names explicitly with an other fallback', () => {
    expect(mapWhoopSport('running')).toBe('run');
    expect(mapWhoopSport('Trail Running')).toBe('trail_run');
    expect(mapWhoopSport('spin')).toBe('virtual_ride');
    expect(mapWhoopSport('Mountain-Biking')).toBe('ride');
    expect(mapWhoopSport('Weightlifting')).toBe('strength');
    expect(mapWhoopSport('mystery sport')).toBe('other');
  });

  it('skips unscored cycles and recoveries and maps cycles without an end', () => {
    const start = '2026-12-20T17:00:00.000Z';
    expect(
      mapWhoopCycle(
        {
          id: 1,
          user_id: 1,
          created_at: start,
          updated_at: start,
          start,
          timezone_offset: '+13:00',
          score_state: 'PENDING_SCORE',
          score: null,
        },
        USER_ID,
      ),
    ).toEqual([]);
    expect(
      mapWhoopRecovery(
        {
          cycle_id: 1,
          sleep_id: 'sleep-1',
          user_id: 1,
          created_at: start,
          updated_at: start,
          score_state: 'PENDING_SCORE',
          score: null,
        },
        USER_ID,
      ),
    ).toEqual([]);
  });

  it('maps a cycle without steps or an end time', () => {
    const start = '2026-12-20T17:00:00.000Z';
    const samples = mapWhoopCycle(
      {
        id: 2,
        user_id: 1,
        created_at: start,
        updated_at: start,
        start,
        end: null,
        timezone_offset: '+13:00',
        score_state: 'SCORED',
        score: { strain: 4, kilojoule: 100, average_heart_rate: 60, max_heart_rate: 120 },
        step_count: null,
      },
      USER_ID,
    );
    expect(samples).toHaveLength(2);
    expect(samples[0]?.endTime).toBe(start);
  });

  it('maps recovery without sleep window or SpO2 using created_at', () => {
    const created = '2026-12-19T19:00:00.000Z';
    const samples = mapWhoopRecovery(
      {
        cycle_id: 5,
        sleep_id: 'sleep-5',
        user_id: 1,
        created_at: created,
        updated_at: created,
        score_state: 'SCORED',
        score: {
          user_calibrating: false,
          recovery_score: 80,
          resting_heart_rate: 52,
          hrv_rmssd_milli: 70,
        },
      },
      USER_ID,
    );
    expect(samples).toHaveLength(3);
    expect(samples[0]?.startTime).toBe(created);
    expect(samples.some((sample) => sample.type === 'spo2_pct')).toBe(false);
  });

  it('skips optional sleep metrics and workout extras when absent', () => {
    const start = '2026-12-19T17:00:00.000Z';
    const sleep = mapWhoopSleep(
      {
        id: 'sleep-min',
        cycle_id: 1,
        user_id: 1,
        created_at: start,
        updated_at: start,
        start,
        end: '2026-12-19T18:00:00.000Z',
        timezone_offset: '+13:00',
        nap: true,
        score_state: 'UNSCORABLE',
      },
      USER_ID,
    );
    expect(sleep.sleepSession.stagesS).toBeUndefined();
    expect(sleep.samples).toEqual([]);

    const workout = mapWhoopWorkout(
      {
        id: 'workout-min',
        user_id: 1,
        created_at: start,
        updated_at: start,
        start,
        end: start,
        timezone_offset: '+13:00',
        sport_name: 'yoga',
        score_state: 'PENDING_SCORE',
      },
      USER_ID,
    );
    expect(workout.sport).toBe('yoga');
    expect(workout.durationS).toBe(0);
    expect(workout.energyKJ).toBeUndefined();
    expect(workout.hrZoneSeconds).toBeUndefined();
  });

  it('omits elevation gain when negative and zones when incomplete', () => {
    const start = '2026-12-19T17:00:00.000Z';
    const workout = mapWhoopWorkout(
      {
        id: 'workout-partial',
        user_id: 1,
        created_at: start,
        updated_at: start,
        start,
        end: '2026-12-19T17:30:00.000Z',
        timezone_offset: '+13:00',
        sport_name: 'cycling',
        score_state: 'SCORED',
        score: {
          strain: 5,
          average_heart_rate: 120,
          max_heart_rate: 150,
          kilojoule: 500,
          percent_recorded: 99,
          distance_meter: null,
          altitude_gain_meter: -2,
          zone_durations: { zone_one_milli: 1000 },
        },
      },
      USER_ID,
    );
    expect(workout.elevationGainM).toBeUndefined();
    expect(workout.hrZoneSeconds).toBeUndefined();
  });

  it('creates deterministic valid UUID v7 identifiers', () => {
    const first = deterministicUuidV7('whoop:sleep:sleep-1');
    expect(deterministicUuidV7('whoop:sleep:sleep-1')).toBe(first);
    expect(deterministicUuidV7('whoop:sleep:sleep-2')).not.toBe(first);
    expect(Uuid.safeParse(first).success).toBe(true);
  });
});

describe('WHOOP webhooks', () => {
  const eventBody = JSON.stringify({
    user_id: 10129,
    id: '550e8400-e29b-41d4-a716-446655440000',
    type: 'workout.updated',
    trace_id: 'e369c784-5100-49e8-8098-75d35c47b31b',
  });

  function signedHeaders(body: string, timestamp = '1797878400000') {
    const signature = computeHmacSha256('whoop-secret', `${timestamp}${body}`, 'base64');
    return {
      'x-whoop-signature': signature,
      'x-whoop-signature-timestamp': timestamp,
    };
  }

  it('verifies and parses signed event deliveries', () => {
    const adapter = createWhoopAdapter(BASE_CONFIG);
    const request = {
      method: 'POST',
      headers: signedHeaders(eventBody),
      rawBody: eventBody,
    };
    expect(adapter.verifyWebhook?.(request)).toBe(true);
    expect(adapter.parseWebhook?.(request)).toEqual({
      provider: 'whoop',
      kind: 'data_change',
      eventType: 'update',
      dataType: 'workout',
      objectId: '550e8400-e29b-41d4-a716-446655440000',
      eventTime: new Date(1797878400000).toISOString(),
      providerUserId: '10129',
    });
  });

  it('maps deleted events and numeric ids', () => {
    const body = JSON.stringify({ user_id: 7, id: 1234, type: 'sleep.deleted' });
    const adapter = createWhoopAdapter(BASE_CONFIG);
    const request = {
      method: 'post',
      headers: signedHeaders(body),
      rawBody: body,
    };
    expect(adapter.parseWebhook?.(request)).toMatchObject({
      eventType: 'delete',
      dataType: 'sleep',
      objectId: '1234',
      providerUserId: '7',
    });
  });

  it('accepts Uint8Array bodies and Headers objects', () => {
    const adapter = createWhoopAdapter(BASE_CONFIG);
    const bodyBytes = new TextEncoder().encode(eventBody);
    const timestamp = '1797878400000';
    const signature = computeHmacSha256(
      'whoop-secret',
      Buffer.concat([Buffer.from(timestamp, 'utf8'), Buffer.from(bodyBytes)]),
      'base64',
    );
    const headers = new Headers({
      'X-WHOOP-Signature': signature,
      'X-WHOOP-Signature-Timestamp': timestamp,
    });
    const request = { method: 'POST', headers, rawBody: bodyBytes };
    expect(adapter.verifyWebhook?.(request)).toBe(true);
    expect(adapter.parseWebhook?.(request)).toMatchObject({
      provider: 'whoop',
      objectId: '550e8400-e29b-41d4-a716-446655440000',
    });
  });

  it('rejects bad signatures, wrong secrets, missing headers and tampered bodies', () => {
    const adapter = createWhoopAdapter(BASE_CONFIG);
    const valid = {
      method: 'POST',
      headers: signedHeaders(eventBody),
      rawBody: eventBody,
    };
    expect(adapter.verifyWebhook?.(valid)).toBe(true);
    expect(
      adapter.verifyWebhook?.({
        ...valid,
        headers: { ...valid.headers, 'x-whoop-signature': 'deadbeef' },
      }),
    ).toBe(false);
    const wrongSecret = computeHmacSha256('other-secret', `1797878400000${eventBody}`, 'base64');
    expect(
      adapter.verifyWebhook?.({
        ...valid,
        headers: { ...valid.headers, 'x-whoop-signature': wrongSecret },
      }),
    ).toBe(false);
    expect(
      adapter.verifyWebhook?.({
        ...valid,
        headers: { 'x-whoop-signature-timestamp': '1797878400000' },
      }),
    ).toBe(false);
    expect(
      adapter.verifyWebhook?.({
        ...valid,
        headers: { 'x-whoop-signature': valid.headers['x-whoop-signature'] },
      }),
    ).toBe(false);
    expect(adapter.verifyWebhook?.({ ...valid, rawBody: `${eventBody} ` })).toBe(false);
    expect(adapter.verifyWebhook?.({ ...valid, method: 'PUT' })).toBe(false);
    const other = createWhoopAdapter({ ...BASE_CONFIG, clientSecret: 'different' });
    expect(other.verifyWebhook?.(valid)).toBe(false);
  });

  it('rejects malformed webhook JSON, payloads and timestamps', async () => {
    const adapter = createWhoopAdapter(BASE_CONFIG);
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

    const invalidPayloadBody = JSON.stringify({ user_id: 1, type: 'workout.updated' });
    const invalidPayload = {
      method: 'POST',
      headers: signedHeaders(invalidPayloadBody),
      rawBody: invalidPayloadBody,
    };
    const payloadError = await captureError(
      Promise.resolve().then(() => adapter.parseWebhook?.(invalidPayload)),
    );
    expect(payloadError.code).toBe('invalid_webhook');

    const badTimestampBody = JSON.stringify({
      user_id: 1,
      id: 'abc',
      type: 'workout.updated',
    });
    const badTimestamp = {
      method: 'POST',
      headers: signedHeaders(badTimestampBody, 'not-a-timestamp'),
      rawBody: badTimestampBody,
    };
    expect(adapter.verifyWebhook?.(badTimestamp)).toBe(true);
    const timestampError = await captureError(
      Promise.resolve().then(() => adapter.parseWebhook?.(badTimestamp)),
    );
    expect(timestampError.code).toBe('invalid_webhook');

    const unverifiedError = await captureError(
      Promise.resolve().then(() =>
        adapter.parseWebhook?.({
          method: 'POST',
          headers: { 'x-whoop-signature': 'bad', 'x-whoop-signature-timestamp': '1' },
          rawBody: eventBody,
        }),
      ),
    );
    expect(unverifiedError.code).toBe('invalid_webhook');
  });
});
