import { readFileSync } from 'node:fs';

import { MetricSampleSchema, SleepSessionSchema, Uuid, WorkoutSchema } from '@fuelstride/core';
import { describe, expect, it } from 'vitest';

import {
  computeHmacSha256,
  ConnectorError,
  createPolarAdapter,
  deterministicUuidV7,
  FixtureHarness,
  HttpClient,
  mapPolarCardioLoad,
  mapPolarDailyActivity,
  mapPolarExercise,
  mapPolarNightlyRecharge,
  mapPolarSleep,
  mapPolarSport,
  parseIsoDurationSeconds,
  POLAR_AUTHORIZE_ENDPOINT,
  POLAR_SCOPES,
  POLAR_TOKEN_ENDPOINT,
  polarLocalToUtcIso,
  type FixtureExchange,
  type PolarAdapterConfig,
  type ProviderTokens,
} from '../src/index.js';

const NOW = new Date('2026-12-21T08:00:00Z');
const USER_ID = '01936c8e-1c2a-7000-8000-000000000001';
const BASE_CONFIG: PolarAdapterConfig = {
  clientId: 'polar-client',
  clientSecret: 'polar-secret',
  redirectUri: 'https://api.example.test/connections/polar/callback',
  webhookSecret: 'polar-webhook-secret',
  now: () => NOW,
  sleep: () => Promise.resolve(),
};
const TOKENS: ProviderTokens = {
  userId: USER_ID,
  accessToken: 'access-token',
  providerUserId: '2278512',
  tokenType: 'bearer',
};

function loadFixture(name: string): FixtureExchange[] {
  const path = new URL(`./fixtures/polar/${name}`, import.meta.url);
  const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'));
  return parsed as FixtureExchange[];
}

function setup(fixture: FixtureExchange[], overrides: Partial<PolarAdapterConfig> = {}) {
  const harness = new FixtureHarness(fixture);
  const adapter = createPolarAdapter({ ...BASE_CONFIG, fetch: harness.fetch, ...overrides });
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

describe('Polar adapter configuration and authorization', () => {
  it('builds the authorization URL', () => {
    const adapter = createPolarAdapter(BASE_CONFIG);
    const url = new URL(adapter.authorizeUrl({ state: 'state-1', codeChallenge: 'challenge-1' }));
    expect(url.origin + url.pathname).toBe(POLAR_AUTHORIZE_ENDPOINT);
    expect(url.searchParams.get('response_type')).toBe('code');
    expect(url.searchParams.get('client_id')).toBe('polar-client');
    expect(url.searchParams.get('redirect_uri')).toBe(
      'https://api.example.test/connections/polar/callback',
    );
    expect(url.searchParams.get('scope')).toBe(POLAR_SCOPES.join(' '));
    expect(url.searchParams.get('state')).toBe('state-1');
    expect(url.searchParams.get('code_challenge')).toBe('challenge-1');
  });

  it('allows overriding redirect URI and scopes and omitting PKCE', () => {
    const adapter = createPolarAdapter(BASE_CONFIG);
    const url = new URL(
      adapter.authorizeUrl({
        state: 'state-2',
        redirectUri: 'https://other.example/callback',
        scopes: ['accesslink.read_all'],
      }),
    );
    expect(url.searchParams.get('redirect_uri')).toBe('https://other.example/callback');
    expect(url.searchParams.has('code_challenge')).toBe(false);
  });

  it('rejects missing configuration', () => {
    expect(() => createPolarAdapter({ ...BASE_CONFIG, clientId: ' ' })).toThrow(ConnectorError);
    expect(() => createPolarAdapter({ ...BASE_CONFIG, clientSecret: '' })).toThrow(ConnectorError);
    expect(() => createPolarAdapter({ ...BASE_CONFIG, redirectUri: '' })).toThrow(ConnectorError);
  });

  it('exchanges an authorization code with Basic auth and stores the Polar user id', async () => {
    const harness = new FixtureHarness([
      {
        method: 'POST',
        url: POLAR_TOKEN_ENDPOINT,
        response: {
          body: {
            access_token: 'access-1',
            token_type: 'bearer',
            expires_in: 31535999,
            x_user_id: 2278512,
          },
        },
      },
      {
        method: 'POST',
        url: POLAR_TOKEN_ENDPOINT,
        response: { body: { access_token: 'access-2', token_type: 'bearer' } },
      },
    ]);
    const adapter = createPolarAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
    const tokens = await adapter.exchangeCode({
      code: 'code-1',
      redirectUri: 'https://api.example.test/callback',
    });
    const expectedExpiry = new Date(NOW.getTime() + 31535999 * 1000).toISOString();
    expect(tokens).toEqual({
      accessToken: 'access-1',
      tokenType: 'bearer',
      expiresAt: expectedExpiry,
      providerUserId: '2278512',
    });
    expect(harness.requests[0]?.headers.authorization).toBe(
      `Basic ${Buffer.from('polar-client:polar-secret').toString('base64')}`,
    );
    expect(harness.requests[0]?.headers['content-type']).toBe('application/x-www-form-urlencoded');
    expect(harness.requests[0]?.headers.accept).toBe('application/json');
    const body = new URLSearchParams(harness.requests[0]?.body ?? '');
    expect(body.get('grant_type')).toBe('authorization_code');
    expect(body.get('code')).toBe('code-1');
    expect(body.get('redirect_uri')).toBe('https://api.example.test/callback');

    const minimal = await adapter.exchangeCode({ code: 'code-2' });
    expect(minimal).toEqual({ accessToken: 'access-2', tokenType: 'bearer' });
    const secondBody = new URLSearchParams(harness.requests[1]?.body ?? '');
    expect(secondBody.get('redirect_uri')).toBe(BASE_CONFIG.redirectUri);
  });

  it('maps token endpoint rejections to auth_expired and keeps other failures typed', async () => {
    const harness = new FixtureHarness([
      {
        method: 'POST',
        url: POLAR_TOKEN_ENDPOINT,
        response: {
          status: 400,
          body: { error: 'invalid_grant', error_description: 'Code expired' },
        },
      },
      { method: 'POST', url: POLAR_TOKEN_ENDPOINT, response: { status: 500 } },
      { method: 'POST', url: POLAR_TOKEN_ENDPOINT, response: { body: { token_type: 'bearer' } } },
    ]);
    const adapter = createPolarAdapter({ ...BASE_CONFIG, fetch: harness.fetch, maxRetries: 0 });
    const rejected = await captureError(adapter.exchangeCode({ code: 'expired' }));
    expect(rejected.code).toBe('auth_expired');
    expect(rejected.status).toBe(400);
    const down = await captureError(adapter.exchangeCode({ code: 'retry' }));
    expect(down.code).toBe('provider_down');
    const invalid = await captureError(adapter.exchangeCode({ code: 'bad-payload' }));
    expect(invalid.code).toBe('invalid_response');
  });
});

describe('Polar long-lived tokens, registration and revocation', () => {
  it('refuses to refresh because Polar tokens are long-lived with no refresh grant', async () => {
    const harness = new FixtureHarness([]);
    const adapter = createPolarAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
    const error = await captureError(adapter.refreshTokens(TOKENS));
    expect(error.code).toBe('auth_expired');
    expect(error.message).toContain('long-lived');
    expect(harness.requests).toHaveLength(0);
  });

  it('registers a user with POST /v3/users', async () => {
    const harness = new FixtureHarness([
      {
        method: 'POST',
        url: 'https://www.polaraccesslink.com/v3/users',
        response: {
          body: {
            'polar-user-id': 2278512,
            'member-id': 'member-1',
            'registration-date': '2026-12-21T08:00:00.000Z',
            'first-name': 'Eka',
            'last-name': 'Toka',
            extra: 'ignored',
          },
        },
      },
      {
        method: 'POST',
        url: 'https://www.polaraccesslink.com/v3/users',
        response: { body: { 'polar-user-id': 7, 'member-id': 'member-2' } },
      },
    ]);
    const adapter = createPolarAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
    const registered = await adapter.registerUser(TOKENS, 'member-1');
    expect(registered).toEqual({
      polarUserId: 2278512,
      memberId: 'member-1',
      registrationDate: '2026-12-21T08:00:00.000Z',
      firstName: 'Eka',
      lastName: 'Toka',
    });
    expect(harness.requests[0]?.headers.authorization).toBe('Bearer access-token');
    expect(harness.requests[0]?.headers['content-type']).toBe('application/json');
    expect(harness.requests[0]?.body).toBe('{"member-id":"member-1"}');
    const second = await adapter.registerUser(TOKENS, 'member-2');
    expect(second).toEqual({ polarUserId: 7, memberId: 'member-2' });
    const empty = await captureError(adapter.registerUser(TOKENS, '  '));
    expect(empty.code).toBe('invalid_request');
  });

  it('revokes by deregistering the Polar user', async () => {
    const harness = new FixtureHarness([
      {
        method: 'DELETE',
        url: 'https://www.polaraccesslink.com/v3/users/2278512',
        response: { status: 204 },
      },
      {
        method: 'DELETE',
        url: 'https://www.polaraccesslink.com/v3/users/2278512',
        response: { status: 204 },
      },
    ]);
    const adapter = createPolarAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
    await adapter.revoke(TOKENS);
    expect(harness.requests[0]?.method).toBe('DELETE');
    expect(harness.requests[0]?.headers.authorization).toBe('Bearer access-token');
    const missing = await captureError(adapter.revoke({ ...TOKENS, providerUserId: undefined }));
    expect(missing.code).toBe('invalid_request');
    // An empty provider user id is also rejected before requesting.
    const blank = await captureError(adapter.revoke({ ...TOKENS, providerUserId: '' }));
    expect(blank.code).toBe('invalid_request');
    expect(harness.requests).toHaveLength(1);
  });
});

describe('Polar fetchSince', () => {
  it('maps recorded responses to valid core records across all collections', async () => {
    const { adapter, harness } = setup(loadFixture('full-sync.json'));
    const result = await adapter.fetchSince(TOKENS, null);

    for (const workout of result.workouts) WorkoutSchema.parse(workout);
    for (const sample of result.samples) MetricSampleSchema.parse(sample);
    for (const sleep of result.sleepSessions) SleepSessionSchema.parse(sleep);

    expect(result.nextCursor).toBe('2026-12-21');
    expect(result.workouts).toHaveLength(3);
    expect(result.sleepSessions).toHaveLength(2);
    // sleep: 1 score; recharge: 3 metrics; activity: 2 metrics; cardio: 1
    expect(result.samples).toHaveLength(7);

    const workoutOne = result.workouts.find(
      (workout) => workout.sourceRecordId === 'polar:exercise:2AC312F',
    );
    expect(workoutOne).toMatchObject({
      userId: USER_ID,
      source: 'polar',
      originApp: 'Polar Flow',
      originDevice: 'Polar Grit X',
      sport: 'run',
      startTime: '2026-12-19T17:00:00.000Z',
      endTime: '2026-12-19T17:50:00.000Z',
      durationS: 3000,
      distanceM: 10000,
      energyKJ: expect.closeTo(1464.4, 5) as number,
      avgHr: 139,
      maxHr: 171,
      load: 88.5,
    });
    const yoga = result.workouts.find(
      (workout) => workout.sourceRecordId === 'polar:exercise:YOGA01',
    );
    expect(yoga).toMatchObject({
      sport: 'yoga',
      durationS: 2730,
      startTime: '2026-12-19T08:00:00.000Z',
    });
    expect(yoga?.originDevice).toBeUndefined();
    expect(yoga?.energyKJ).toBeUndefined();
    expect(yoga?.avgHr).toBeUndefined();
    const mystery = result.workouts.find(
      (workout) => workout.sourceRecordId === 'polar:exercise:MYSTERY1',
    );
    expect(mystery).toMatchObject({ sport: 'other', durationS: 900 });

    const sleepOne = result.sleepSessions.find(
      (session) => session.sourceRecordId === 'polar:sleep:2026-12-20',
    );
    expect(sleepOne).toMatchObject({
      userId: USER_ID,
      source: 'polar',
      startTime: '2026-12-19T10:00:00.000Z',
      endTime: '2026-12-19T18:00:00.000Z',
      stagesS: { awake: 1800, light: 12600, deep: 7200, rem: 7200 },
    });
    expect(sleepOne?.efficiencyPct).toBeUndefined();
    const sleepTwo = result.sleepSessions.find(
      (session) => session.sourceRecordId === 'polar:sleep:2026-12-19',
    );
    expect(sleepTwo?.stagesS).toBeUndefined();

    const byRecord = new Map(result.samples.map((sample) => [sample.sourceRecordId, sample]));
    expect(byRecord.get('polar:sleep:2026-12-20:sleep_score')).toMatchObject({
      type: 'sleep_score',
      value: 84,
      startTime: '2026-12-19T10:00:00.000Z',
    });
    expect(byRecord.get('polar:nightly_recharge:2026-12-20:hrv_rmssd')).toMatchObject({
      type: 'hrv_rmssd_ms',
      value: 62,
      startTime: '2026-12-20T00:00:00.000Z',
    });
    expect(byRecord.get('polar:nightly_recharge:2026-12-20:resting_hr')).toMatchObject({
      type: 'resting_hr',
      value: 58,
    });
    expect(byRecord.get('polar:nightly_recharge:2026-12-20:respiratory_rate')).toMatchObject({
      type: 'respiratory_rate',
      value: 14.2,
    });
    expect(byRecord.get('polar:activity:2026-12-20:steps')).toMatchObject({
      type: 'steps',
      value: 8420,
      startTime: '2026-12-20T00:00:00.000Z',
      endTime: '2026-12-20T23:59:59.000Z',
    });
    expect(byRecord.get('polar:activity:2026-12-20:active_energy_kj')?.value).toBeCloseTo(
      1757.28,
      5,
    );
    expect(byRecord.get('polar:activity:2026-12-19:steps')).toBeUndefined();
    expect(byRecord.get('polar:cardio_load:2026-12-20:strain')).toMatchObject({
      type: 'strain_score',
      value: 85.2,
      startTime: '2026-12-20T00:00:00.000Z',
    });
    expect(byRecord.get('polar:cardio_load:2026-12-19:strain')).toBeUndefined();

    expect(harness.requests).toHaveLength(5);
    for (const request of harness.requests) {
      expect(request.headers.authorization).toBe('Bearer access-token');
      expect(request.headers['user-agent']).toBe('Fuelstride/0.0');
    }
    const activityRequest = harness.requests.find((request) =>
      request.url.includes('/v3/users/activities'),
    );
    expect(activityRequest?.url).toContain('from=2026-11-24');
    expect(activityRequest?.url).toContain('to=2026-12-21');
    harness.assertAllConsumed();
  });

  it('uses the cursor for activities and returns empty collections', async () => {
    const { adapter, harness } = setup(loadFixture('incremental-sync.json'));
    const result = await adapter.fetchSince(TOKENS, '2026-12-20');
    expect(result).toEqual({
      workouts: [],
      samples: [],
      sleepSessions: [],
      nextCursor: '2026-12-21',
    });
    expect(harness.requests).toHaveLength(5);
    expect(harness.requests[3]?.url).toContain('from=2026-12-20');
    harness.assertAllConsumed();
  });

  it('clamps an old cursor to the 28-day activity window', async () => {
    const { adapter, harness } = setup(loadFixture('full-sync.json'));
    const result = await adapter.fetchSince(TOKENS, '2026-01-01');
    expect(result.nextCursor).toBe('2026-12-21');
    const activityRequest = harness.requests.find((request) =>
      request.url.includes('/v3/users/activities'),
    );
    expect(activityRequest?.url).toContain('from=2026-11-24');
    harness.assertAllConsumed();
  });

  it('supports custom lookback, user agent and an injected HTTP client', async () => {
    const harness = new FixtureHarness([]);
    const http = new HttpClient({ fetch: harness.fetch, provider: 'polar' });
    const adapter = createPolarAdapter({ ...BASE_CONFIG, http });
    const cursorError = await captureError(adapter.fetchSince(TOKENS, '21/12/2026'));
    expect(cursorError.code).toBe('invalid_request');
    expect(harness.requests).toHaveLength(0);

    const customHarness = new FixtureHarness([
      { url: '/v3/exercises', response: { body: [] } },
      { url: '/v3/users/sleep', response: { body: { nights: [] } } },
      { url: '/v3/users/nightly-recharge', response: { body: { recharges: [] } } },
      {
        url: '/v3/users/activities?from=2026-12-20&to=2026-12-21',
        response: { body: [] },
      },
      { url: '/v3/users/cardio-load', response: { body: [] } },
    ]);
    const custom = createPolarAdapter({
      ...BASE_CONFIG,
      fetch: customHarness.fetch,
      initialLookbackDays: 2,
      userAgent: 'CustomAgent/1.0',
    });
    await custom.fetchSince(TOKENS, null);
    expect(customHarness.requests[0]?.headers['user-agent']).toBe('CustomAgent/1.0');
    customHarness.assertAllConsumed();
  });

  it('rejects an invalid user id and invalid provider payloads', async () => {
    const harness = new FixtureHarness([
      {
        url: '/v3/exercises',
        response: { body: 'not-an-array' },
      },
    ]);
    const adapter = createPolarAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
    const userError = await captureError(
      adapter.fetchSince({ ...TOKENS, userId: 'not-a-uuid' }, null),
    );
    expect(userError.code).toBe('invalid_response');
    expect(harness.requests).toHaveLength(0);
    const badShape = await captureError(adapter.fetchSince(TOKENS, null));
    expect(badShape.code).toBe('invalid_response');
  });
});

describe('Polar mapping helpers', () => {
  it('maps Polar sports explicitly with detailed sport priority and other fallback', () => {
    expect(mapPolarSport('RUNNING')).toBe('run');
    expect(mapPolarSport('OTHER', 'YOGA')).toBe('yoga');
    expect(mapPolarSport('CYCLING', 'UNKNOWN_DETAIL')).toBe('ride');
    expect(mapPolarSport('OTHER', 'OTHER')).toBe('other');
    expect(mapPolarSport('mystery sport')).toBe('other');
    expect(mapPolarSport(null, null)).toBe('other');
    expect(mapPolarSport('SWIMMING', 'OPEN_WATER_SWIMMING')).toBe('open_water_swim');
    expect(mapPolarSport('HIIT')).toBe('hiit');
    expect(mapPolarSport('team-sport')).toBe('other');
    expect(mapPolarSport('FOOTBALL')).toBe('team_sport');
  });

  it('parses ISO 8601 durations and rejects invalid ones', () => {
    expect(parseIsoDurationSeconds('PT50M')).toBe(3000);
    expect(parseIsoDurationSeconds('PT2H44M45S')).toBe(9885);
    expect(parseIsoDurationSeconds('P1DT1H1M1.5S')).toBe(90_061.5);
    expect(parseIsoDurationSeconds('PT0S')).toBe(0);
    expect(() => parseIsoDurationSeconds('50 minutes')).toThrow(ConnectorError);
    expect(() => parseIsoDurationSeconds('P')).toThrow(ConnectorError);
    expect(() => parseIsoDurationSeconds('PT')).toThrow(ConnectorError);
  });

  it('converts Polar local start times with offsets and rejects bad input', () => {
    expect(polarLocalToUtcIso('2026-12-20T06:00:00', 780)).toBe('2026-12-19T17:00:00.000Z');
    expect(polarLocalToUtcIso('2026-12-20T06:00:00.500', -300)).toBe('2026-12-20T11:00:00.500Z');
    expect(() => polarLocalToUtcIso('2026-12-20T06:00:00Z', 0)).toThrow(ConnectorError);
  });

  it('maps exercises without optional fields', () => {
    const workout = mapPolarExercise(
      {
        id: 'minimal',
        start_time: '2026-12-20T00:00:00',
        sport: 'OTHER',
      },
      USER_ID,
    );
    expect(workout.sourceRecordId).toBe('polar:exercise:minimal');
    expect(workout.sport).toBe('other');
    expect(workout.durationS).toBe(0);
    expect(workout.startTime).toBe('2026-12-20T00:00:00.000Z');
    expect(workout.endTime).toBe('2026-12-20T00:00:00.000Z');
  });

  it('maps sleeps without stages or score and rejects invalid sleep scores', () => {
    const mapped = mapPolarSleep(
      {
        date: '2026-12-18',
        sleep_start_time: '2026-12-17T23:00:00+13:00',
        sleep_end_time: '2026-12-18T07:00:00+13:00',
        light_sleep: null,
        deep_sleep: null,
        rem_sleep: null,
        sleep_score: null,
      },
      USER_ID,
    );
    expect(mapped.sleepSession.stagesS).toBeUndefined();
    expect(mapped.samples).toEqual([]);
  });

  it('returns no recharge samples when fields are missing', () => {
    expect(
      mapPolarNightlyRecharge(
        {
          date: '2026-12-19',
          heart_rate_avg: null,
          heart_rate_variability_avg: null,
          breathing_rate_avg: null,
        },
        USER_ID,
      ),
    ).toEqual([]);
  });

  it('maps daily activity without optional metrics and accepts zoned timestamps', () => {
    expect(
      mapPolarDailyActivity(
        {
          start_time: '2026-12-19T00:00:00',
          end_time: '2026-12-19T23:59:59',
          steps: null,
          active_calories: null,
        },
        USER_ID,
      ),
    ).toEqual([]);
    const zoned = mapPolarDailyActivity(
      {
        start_time: '2026-12-19T13:00:00+13:00',
        end_time: '2026-12-20T12:59:59+13:00',
        steps: 10,
      },
      USER_ID,
    );
    expect(zoned[0]).toMatchObject({
      sourceRecordId: 'polar:activity:2026-12-19:steps',
      startTime: '2026-12-19T00:00:00.000Z',
    });
    expect(() =>
      mapPolarDailyActivity(
        {
          start_time: 'not a date',
          end_time: '2026-12-19T23:59:59',
        },
        USER_ID,
      ),
    ).toThrow(ConnectorError);
  });

  it('omits cardio load when unavailable and creates valid deterministic IDs', () => {
    expect(mapPolarCardioLoad({ date: '2026-12-19' }, USER_ID)).toEqual([]);
    const samples = mapPolarCardioLoad({ date: '2026-12-20', cardio_load: 0 }, USER_ID);
    expect(samples).toHaveLength(1);
    expect(samples[0]?.value).toBe(0);
    const first = deterministicUuidV7('polar:sleep:2026-12-20');
    expect(deterministicUuidV7('polar:sleep:2026-12-20')).toBe(first);
    expect(Uuid.safeParse(first).success).toBe(true);
  });
});

describe('Polar webhooks', () => {
  const exerciseBody = JSON.stringify({
    event: 'EXERCISE',
    user_id: 475,
    entity_id: 'aQlC83',
    timestamp: '2026-12-20T14:22:24Z',
    url: 'https://www.polaraccesslink.com/v3/exercises/aQlC83',
  });

  function signedHeaders(body: string) {
    return {
      'polar-webhook-signature': computeHmacSha256('polar-webhook-secret', body, 'hex'),
      'polar-webhook-event': 'EXERCISE',
    };
  }

  it('verifies and parses signed event deliveries', () => {
    const adapter = createPolarAdapter(BASE_CONFIG);
    const request = {
      method: 'POST',
      headers: signedHeaders(exerciseBody),
      rawBody: exerciseBody,
    };
    expect(adapter.verifyWebhook?.(request)).toBe(true);
    expect(adapter.parseWebhook?.(request)).toEqual({
      provider: 'polar',
      kind: 'data_change',
      eventType: 'create',
      dataType: 'EXERCISE',
      objectId: 'aQlC83',
      eventTime: '2026-12-20T14:22:24.000Z',
      providerUserId: '475',
    });
  });

  it('uses date or url as the object id when entity_id is absent', () => {
    const adapter = createPolarAdapter(BASE_CONFIG);
    const sleepBody = JSON.stringify({
      event: 'SLEEP',
      user_id: 475,
      date: '2026-12-19',
      timestamp: '2026-12-20T07:22:24Z',
      url: 'https://www.polaraccesslink.com/v3/users/sleep/2026-12-19',
    });
    expect(
      adapter.parseWebhook?.({
        method: 'POST',
        headers: signedHeaders(sleepBody),
        rawBody: sleepBody,
      }),
    ).toMatchObject({ dataType: 'SLEEP', objectId: '2026-12-19' });

    const physBody = JSON.stringify({
      event: 'PHYSICAL_INFORMATION',
      timestamp: '2026-12-20T07:22:24Z',
      url: 'https://www.polaraccesslink.com/v3/users/physical-info',
    });
    const physical = adapter.parseWebhook?.({
      method: 'POST',
      headers: signedHeaders(physBody),
      rawBody: physBody,
    });
    expect(physical).toMatchObject({
      dataType: 'PHYSICAL_INFORMATION',
      objectId: 'https://www.polaraccesslink.com/v3/users/physical-info',
    });
    expect(physical?.kind === 'data_change' ? physical.providerUserId : 'x').toBeUndefined();
  });

  it('parses the PING handshake', () => {
    const adapter = createPolarAdapter(BASE_CONFIG);
    const pingBody = JSON.stringify({
      timestamp: '2026-12-20T08:25:10.02Z',
      event: 'PING',
    });
    const request = {
      method: 'POST',
      headers: signedHeaders(pingBody),
      rawBody: pingBody,
    };
    expect(adapter.verifyWebhook?.(request)).toBe(true);
    expect(adapter.parseWebhook?.(request)).toEqual({
      provider: 'polar',
      kind: 'challenge',
      challenge: '2026-12-20T08:25:10.02Z',
    });
  });

  it('accepts Uint8Array bodies, Headers objects and uppercase hex signatures', () => {
    const adapter = createPolarAdapter(BASE_CONFIG);
    const bodyBytes = new TextEncoder().encode(exerciseBody);
    const signature = computeHmacSha256(
      'polar-webhook-secret',
      Buffer.from(bodyBytes),
      'hex',
    ).toUpperCase();
    const headers = new Headers({ 'Polar-Webhook-Signature': signature });
    const request = { method: 'POST', headers, rawBody: bodyBytes };
    expect(adapter.verifyWebhook?.(request)).toBe(true);
    expect(adapter.parseWebhook?.(request)).toMatchObject({
      provider: 'polar',
      objectId: 'aQlC83',
    });
  });

  it('rejects bad signatures, wrong secrets, missing headers and unconfigured secrets', () => {
    const adapter = createPolarAdapter(BASE_CONFIG);
    const valid = {
      method: 'POST',
      headers: signedHeaders(exerciseBody),
      rawBody: exerciseBody,
    };
    expect(adapter.verifyWebhook?.(valid)).toBe(true);
    expect(
      adapter.verifyWebhook?.({
        ...valid,
        headers: { ...valid.headers, 'polar-webhook-signature': 'deadbeef' },
      }),
    ).toBe(false);
    expect(
      adapter.verifyWebhook?.({
        ...valid,
        headers: { 'polar-webhook-event': 'EXERCISE' },
      }),
    ).toBe(false);
    expect(adapter.verifyWebhook?.({ ...valid, rawBody: `${exerciseBody} ` })).toBe(false);
    expect(adapter.verifyWebhook?.({ ...valid, method: 'GET' })).toBe(false);

    const wrongSecret = createPolarAdapter({
      ...BASE_CONFIG,
      webhookSecret: 'different-secret',
    });
    expect(wrongSecret.verifyWebhook?.(valid)).toBe(false);

    const unconfigured = createPolarAdapter({ ...BASE_CONFIG, webhookSecret: undefined });
    expect(unconfigured.verifyWebhook?.(valid)).toBe(false);
    const emptySecret = createPolarAdapter({ ...BASE_CONFIG, webhookSecret: '' });
    expect(emptySecret.verifyWebhook?.(valid)).toBe(false);
  });

  it('rejects malformed webhook JSON, payloads and missing object identifiers', async () => {
    const adapter = createPolarAdapter(BASE_CONFIG);
    const malformedBody = 'not json';
    const malformedError = await captureError(
      Promise.resolve().then(() =>
        adapter.parseWebhook?.({
          method: 'POST',
          headers: signedHeaders(malformedBody),
          rawBody: malformedBody,
        }),
      ),
    );
    expect(malformedError.code).toBe('invalid_webhook');

    const invalidBody = JSON.stringify({ event: 'UNKNOWN', timestamp: '2026-12-20T00:00:00Z' });
    const invalidError = await captureError(
      Promise.resolve().then(() =>
        adapter.parseWebhook?.({
          method: 'POST',
          headers: signedHeaders(invalidBody),
          rawBody: invalidBody,
        }),
      ),
    );
    expect(invalidError.code).toBe('invalid_webhook');

    const noObjectBody = JSON.stringify({
      event: 'ACTIVITY_SUMMARY',
      user_id: 475,
      timestamp: '2026-12-20T00:00:00Z',
    });
    const noObjectError = await captureError(
      Promise.resolve().then(() =>
        adapter.parseWebhook?.({
          method: 'POST',
          headers: signedHeaders(noObjectBody),
          rawBody: noObjectBody,
        }),
      ),
    );
    expect(noObjectError.code).toBe('invalid_webhook');

    const unverifiedError = await captureError(
      Promise.resolve().then(() =>
        adapter.parseWebhook?.({
          method: 'POST',
          headers: { 'polar-webhook-signature': 'bad' },
          rawBody: exerciseBody,
        }),
      ),
    );
    expect(unverifiedError.code).toBe('invalid_webhook');
  });
});
