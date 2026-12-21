import { readFileSync } from 'node:fs';

import {
  canServeExternalAgents,
  canUseForAi,
  kcalToKj,
  policyFor,
  WorkoutSchema,
} from '@fuelstride/core';
import { describe, expect, it } from 'vitest';

import {
  ConnectorError,
  createStravaAdapter,
  FixtureHarness,
  HttpClient,
  mapStravaActivity,
  mapStravaSport,
  parseStravaRateLimit,
  stravaChallengeResponse,
  STRAVA_ACTIVITIES_ENDPOINT,
  STRAVA_AUTHORIZE_ENDPOINT,
  STRAVA_METADATA,
  STRAVA_POLICY_NOTE,
  STRAVA_PUSH_SUBSCRIPTIONS_ENDPOINT,
  STRAVA_REVOKE_ENDPOINT,
  STRAVA_SCOPES,
  STRAVA_TOKEN_ENDPOINT,
  type FixtureExchange,
  type ProviderTokens,
  type StravaAdapterConfig,
} from '../src/index.js';

const NOW = new Date('2026-12-21T08:00:00Z');
const USER_ID = '01936c8e-1c2a-7000-8000-000000000001';
const BASE_CONFIG: StravaAdapterConfig = {
  clientId: '12345',
  clientSecret: 'strava-secret',
  redirectUri: 'https://api.example.test/connections/strava/callback',
  verifyToken: 'verify-me',
  subscriptionId: 555,
  now: () => NOW,
  sleep: () => Promise.resolve(),
};
const TOKENS: ProviderTokens = {
  userId: USER_ID,
  providerUserId: '134815',
  accessToken: 'access-token',
  refreshToken: 'refresh-token',
  tokenType: 'Bearer',
};

function loadFixture(name: string): FixtureExchange[] {
  const path = new URL(`./fixtures/strava/${name}`, import.meta.url);
  const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'));
  return parsed as FixtureExchange[];
}

function setup(fixture: FixtureExchange[], overrides: Partial<StravaAdapterConfig> = {}) {
  const harness = new FixtureHarness(fixture);
  const adapter = createStravaAdapter({ ...BASE_CONFIG, fetch: harness.fetch, ...overrides });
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

describe('Strava adapter configuration and authorization', () => {
  it('builds the authorization URL with activity read scope', () => {
    const adapter = createStravaAdapter(BASE_CONFIG);
    const url = new URL(adapter.authorizeUrl({ state: 'state-1' }));
    expect(url.origin + url.pathname).toBe(STRAVA_AUTHORIZE_ENDPOINT);
    expect(url.searchParams.get('response_type')).toBe('code');
    expect(url.searchParams.get('client_id')).toBe('12345');
    expect(url.searchParams.get('redirect_uri')).toBe(
      'https://api.example.test/connections/strava/callback',
    );
    expect(url.searchParams.get('scope')).toBe(STRAVA_SCOPES.join(' '));
    expect(url.searchParams.get('state')).toBe('state-1');
    expect(url.searchParams.get('approval_prompt')).toBe('auto');
    expect(url.searchParams.has('code_challenge')).toBe(false);
  });

  it('allows overriding redirect URI and scopes', () => {
    const adapter = createStravaAdapter(BASE_CONFIG);
    const url = new URL(
      adapter.authorizeUrl({
        state: 'state-2',
        redirectUri: 'https://other.example/callback',
        scopes: ['activity:read'],
      }),
    );
    expect(url.searchParams.get('redirect_uri')).toBe('https://other.example/callback');
    expect(url.searchParams.get('scope')).toBe('activity:read');
  });

  it('rejects missing configuration', () => {
    expect(() => createStravaAdapter({ ...BASE_CONFIG, clientId: ' ' })).toThrow(ConnectorError);
    expect(() => createStravaAdapter({ ...BASE_CONFIG, clientSecret: '' })).toThrow(ConnectorError);
    expect(() => createStravaAdapter({ ...BASE_CONFIG, redirectUri: '' })).toThrow(ConnectorError);
  });

  it('exchanges an authorization code server-side and reads the athlete id', async () => {
    const harness = new FixtureHarness([
      {
        method: 'POST',
        url: STRAVA_TOKEN_ENDPOINT,
        response: {
          body: {
            token_type: 'Bearer',
            expires_at: 1797843600,
            expires_in: 3600,
            refresh_token: 'refresh-1',
            access_token: 'access-1',
            athlete: { id: 134815, username: 'invented_athlete' },
            scope: 'activity:read_all',
          },
        },
      },
    ]);
    const adapter = createStravaAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
    const tokens = await adapter.exchangeCode({ code: 'code-1' });
    expect(tokens).toEqual({
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      tokenType: 'Bearer',
      expiresAt: '2026-12-21T09:00:00.000Z',
      scope: 'activity:read_all',
      providerUserId: '134815',
    });
    const body = new URLSearchParams(harness.requests[0]?.body ?? '');
    expect(body.get('grant_type')).toBe('authorization_code');
    expect(body.get('code')).toBe('code-1');
    expect(body.get('redirect_uri')).toBe('https://api.example.test/connections/strava/callback');
    expect(body.get('client_id')).toBe('12345');
    expect(body.get('client_secret')).toBe('strava-secret');
    expect(harness.requests[0]?.headers['user-agent']).toBe('Fuelstride/0.0');
    harness.assertAllConsumed();
  });

  it('falls back to expires_in and omits optional fields', async () => {
    const harness = new FixtureHarness([
      {
        method: 'POST',
        url: STRAVA_TOKEN_ENDPOINT,
        response: {
          body: { access_token: 'access-2', expires_in: 1800, refresh_token: 'refresh-2' },
        },
      },
    ]);
    const adapter = createStravaAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
    const tokens = await adapter.exchangeCode({
      code: 'code-2',
      redirectUri: 'https://api.example.test/custom-callback',
    });
    expect(tokens).toEqual({
      accessToken: 'access-2',
      refreshToken: 'refresh-2',
      tokenType: 'Bearer',
      expiresAt: '2026-12-21T08:30:00.000Z',
    });
    const body = new URLSearchParams(harness.requests[0]?.body ?? '');
    expect(body.get('redirect_uri')).toBe('https://api.example.test/custom-callback');
  });

  it('maps token rejections to typed errors and rejects bad payloads', async () => {
    const harness = new FixtureHarness([
      {
        method: 'POST',
        url: STRAVA_TOKEN_ENDPOINT,
        response: { status: 400, body: { message: 'Bad Request', errors: [] } },
      },
      {
        method: 'POST',
        url: STRAVA_TOKEN_ENDPOINT,
        response: { status: 500 },
      },
      {
        method: 'POST',
        url: STRAVA_TOKEN_ENDPOINT,
        response: { body: { token_type: 'Bearer' } },
      },
    ]);
    const adapter = createStravaAdapter({
      ...BASE_CONFIG,
      fetch: harness.fetch,
      maxRetries: 0,
    });
    const rejected = await captureError(adapter.exchangeCode({ code: 'expired' }));
    expect(rejected.code).toBe('auth_expired');
    expect(rejected.status).toBe(400);
    const down = await captureError(adapter.exchangeCode({ code: 'retry' }));
    expect(down.code).toBe('provider_down');
    const invalid = await captureError(adapter.exchangeCode({ code: 'bad' }));
    expect(invalid.code).toBe('invalid_response');
  });
});

describe('Strava token refresh and revocation', () => {
  it('rotates the refresh token and preserves the user and provider id', async () => {
    const harness = new FixtureHarness([
      {
        method: 'POST',
        url: STRAVA_TOKEN_ENDPOINT,
        response: {
          body: {
            token_type: 'Bearer',
            access_token: 'access-new',
            refresh_token: 'refresh-new',
            expires_at: 1797847200,
            expires_in: 7200,
          },
        },
      },
    ]);
    const adapter = createStravaAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
    const refreshed = await adapter.refreshTokens(TOKENS);
    expect(refreshed).toEqual({
      userId: USER_ID,
      providerUserId: '134815',
      accessToken: 'access-new',
      refreshToken: 'refresh-new',
      tokenType: 'Bearer',
      expiresAt: '2026-12-21T10:00:00.000Z',
    });
    const body = new URLSearchParams(harness.requests[0]?.body ?? '');
    expect(body.get('grant_type')).toBe('refresh_token');
    expect(body.get('refresh_token')).toBe('refresh-token');
    expect(body.get('client_id')).toBe('12345');
    expect(body.get('client_secret')).toBe('strava-secret');
    harness.assertAllConsumed();
  });

  it('uses a provider id from the refresh response when present and rejects bad responses', async () => {
    const harness = new FixtureHarness([
      {
        method: 'POST',
        url: STRAVA_TOKEN_ENDPOINT,
        response: {
          body: {
            access_token: 'access-newer',
            refresh_token: 'refresh-newer',
            athlete: { id: 999 },
            expires_in: 3600,
          },
        },
      },
      {
        method: 'POST',
        url: STRAVA_TOKEN_ENDPOINT,
        response: { body: { access_token: 'access-3' } },
      },
    ]);
    const adapter = createStravaAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
    const refreshed = await adapter.refreshTokens({
      userId: USER_ID,
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
      tokenType: 'Bearer',
    });
    expect(refreshed.providerUserId).toBe('999');
    expect(refreshed.tokenType).toBe('Bearer');
    const noRotation = await captureError(adapter.refreshTokens(TOKENS));
    expect(noRotation.code).toBe('invalid_response');
    const missingRefresh = await captureError(
      adapter.refreshTokens({ userId: USER_ID, accessToken: 'token', tokenType: 'Bearer' }),
    );
    expect(missingRefresh.code).toBe('auth_expired');
  });

  it('revokes with Basic auth using the refresh token when present', async () => {
    const harness = new FixtureHarness([
      { method: 'POST', url: STRAVA_REVOKE_ENDPOINT, response: { status: 200 } },
      { method: 'POST', url: STRAVA_REVOKE_ENDPOINT, response: { status: 200 } },
    ]);
    const adapter = createStravaAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
    await adapter.revoke(TOKENS);
    expect(harness.requests[0]?.headers.authorization).toBe(
      `Basic ${Buffer.from('12345:strava-secret').toString('base64')}`,
    );
    const body = new URLSearchParams(harness.requests[0]?.body ?? '');
    expect(body.get('token')).toBe('refresh-token');
    expect(body.get('token_type_hint')).toBe('refresh_token');
    await adapter.revoke({
      userId: USER_ID,
      accessToken: 'access-only',
      tokenType: 'Bearer',
    });
    const accessBody = new URLSearchParams(harness.requests[1]?.body ?? '');
    expect(accessBody.get('token')).toBe('access-only');
    expect(accessBody.get('token_type_hint')).toBe('access_token');
    harness.assertAllConsumed();
  });
});

describe('Strava fetchSince', () => {
  it('maps activity list and detail responses to valid workouts with rate-limit headers', async () => {
    const { adapter, harness } = setup(loadFixture('full-sync.json'));
    const result = await adapter.fetchSince(TOKENS, null);
    for (const workout of result.workouts) WorkoutSchema.parse(workout);
    expect(result.samples).toEqual([]);
    expect(result.sleepSessions).toEqual([]);
    expect(result.nextCursor).toBe('1797840000');
    expect(result.rateLimit).toEqual({
      overall: { limit15Min: 200, limitDaily: 2000, usage15Min: 11, usageDaily: 101 },
      read: { limit15Min: 100, limitDaily: 1000, usage15Min: 6, usageDaily: 51 },
    });
    expect(result.workouts).toHaveLength(2);
    const run = result.workouts.find(
      (workout) => workout.sourceRecordId === 'strava:activity:9001',
    );
    expect(run).toMatchObject({
      userId: USER_ID,
      source: 'strava',
      originApp: 'Strava',
      originDevice: 'Garmin Forerunner 965',
      sport: 'run',
      startTime: '2026-12-20T17:00:00.000Z',
      endTime: '2026-12-20T17:50:00.000Z',
      durationS: 3000,
      movingS: 2950,
      distanceM: 10000,
      elevationGainM: 120,
      avgHr: 152,
      maxHr: 178,
      avgCadence: 176,
      load: 85,
      notes: 'Morning Run',
    });
    expect(run?.energyKJ).toBe(1464);
    expect(run?.avgPowerW).toBeUndefined();
    const ride = result.workouts.find(
      (workout) => workout.sourceRecordId === 'strava:activity:9002',
    );
    expect(ride).toMatchObject({
      sport: 'virtual_ride',
      durationS: 3600,
      movingS: 3500,
      distanceM: 30000,
      elevationGainM: 0,
      avgPowerW: 210,
      normPowerW: 230,
      avgCadence: 88,
    });
    expect(ride?.energyKJ).toBeCloseTo(kcalToKj(600), 5);
    expect(ride?.avgHr).toBeUndefined();
    expect(ride?.maxHr).toBeUndefined();
    expect(ride?.notes).toBeUndefined();
    expect(ride?.originDevice).toBeUndefined();
    expect(ride?.load).toBeUndefined();

    expect(harness.requests).toHaveLength(3);
    expect(harness.requests[0]?.url).toContain(STRAVA_ACTIVITIES_ENDPOINT);
    expect(harness.requests[0]?.url).toContain('after=1795248000');
    expect(harness.requests[0]?.url).toContain('page=1');
    expect(harness.requests[0]?.url).toContain('per_page=100');
    expect(harness.requests[1]?.url).toContain('/api/v3/activities/9001');
    for (const request of harness.requests) {
      expect(request.headers.authorization).toBe('Bearer access-token');
      expect(request.headers['user-agent']).toBe('Fuelstride/0.0');
    }
    harness.assertAllConsumed();
  });

  it('uses the cursor with a short overlap and returns empty results', async () => {
    const { adapter, harness } = setup(loadFixture('incremental-sync.json'));
    const result = await adapter.fetchSince(TOKENS, '1797840000');
    expect(result).toEqual({
      workouts: [],
      samples: [],
      sleepSessions: [],
      nextCursor: '1797840000',
      rateLimit: null,
    });
    expect(harness.requests).toHaveLength(1);
    expect(harness.requests[0]?.url).toContain('after=1797836400');
    harness.assertAllConsumed();
  });

  it('supports custom lookback, user agent and an injected HTTP client', async () => {
    const harness = new FixtureHarness([
      {
        url: `${STRAVA_ACTIVITIES_ENDPOINT}?after=1797753600&page=1&per_page=100`,
        response: { body: [] },
      },
    ]);
    const http = new HttpClient({ fetch: harness.fetch, provider: 'strava' });
    const adapter = createStravaAdapter({
      ...BASE_CONFIG,
      http,
      initialLookbackDays: 1,
      userAgent: 'CustomAgent/1.0',
    });
    const result = await adapter.fetchSince(TOKENS, null);
    expect(result.workouts).toEqual([]);
    expect(harness.requests[0]?.headers['user-agent']).toBe('CustomAgent/1.0');
    harness.assertAllConsumed();
  });

  it('paginates the activity list and deduplicates repeated ids', async () => {
    const summary = (id: number) => ({
      id,
      elapsed_time: 600,
      start_date: '2026-12-20T17:00:00Z',
      sport_type: 'Run',
    });
    const detail = (id: number) => ({
      ...summary(id),
      name: `Activity ${String(id)}`,
    });
    const { adapter, harness } = setup(
      [
        {
          url: `${STRAVA_ACTIVITIES_ENDPOINT}?after=1797836400&page=1&per_page=1`,
          response: { body: [summary(9101)] },
        },
        {
          url: `${STRAVA_ACTIVITIES_ENDPOINT}?after=1797836400&page=2&per_page=1`,
          response: { body: [summary(9101), summary(9102)] },
        },
        {
          url: `${STRAVA_ACTIVITIES_ENDPOINT}?after=1797836400&page=3&per_page=1`,
          response: { body: [] },
        },
        {
          url: 'https://www.strava.com/api/v3/activities/9101',
          response: { body: detail(9101) },
        },
        {
          url: 'https://www.strava.com/api/v3/activities/9102',
          response: { body: detail(9102) },
        },
      ],
      { perPage: 1 },
    );
    const result = await adapter.fetchSince(TOKENS, '1797840000');
    expect(result.workouts.map((workout) => workout.sourceRecordId)).toEqual([
      'strava:activity:9101',
      'strava:activity:9102',
    ]);
    expect(
      harness.requests.filter((request) => request.url.includes('/athlete/activities')),
    ).toHaveLength(3);
    harness.assertAllConsumed();
  });

  it('stops pagination at the page limit and rejects bad payloads', async () => {
    const fullPage = [
      { id: 9201, elapsed_time: 600, start_date: '2026-12-20T17:00:00Z', sport_type: 'Run' },
    ];
    const limit = setup(
      [
        {
          url: `${STRAVA_ACTIVITIES_ENDPOINT}?after=1797836400&page=1&per_page=1`,
          response: { body: fullPage },
        },
      ],
      { perPage: 1, maxPages: 1 },
    );
    const limitError = await captureError(limit.adapter.fetchSince(TOKENS, '1797840000'));
    expect(limitError.code).toBe('invalid_response');
    expect(limitError.message).toContain('exceeded 1 pages');

    const badList = setup([
      {
        url: `${STRAVA_ACTIVITIES_ENDPOINT}?after=1797836400&page=1&per_page=100`,
        response: { body: { not: 'an array' } },
      },
    ]);
    const badListError = await captureError(badList.adapter.fetchSince(TOKENS, '1797840000'));
    expect(badListError.code).toBe('invalid_response');

    const badDetail = setup([
      {
        url: `${STRAVA_ACTIVITIES_ENDPOINT}?after=1797836400&page=1&per_page=100`,
        response: { body: [fullPage[0]] },
      },
      {
        url: 'https://www.strava.com/api/v3/activities/9201',
        response: { body: { id: 9201 } },
      },
    ]);
    const badDetailError = await captureError(badDetail.adapter.fetchSince(TOKENS, '1797840000'));
    expect(badDetailError.code).toBe('invalid_response');
  });

  it('rejects invalid cursors and user ids before requesting', async () => {
    const harness = new FixtureHarness([]);
    const adapter = createStravaAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
    const badCursor = await captureError(adapter.fetchSince(TOKENS, '21/12/2026'));
    expect(badCursor.code).toBe('invalid_request');
    const hugeCursor = await captureError(
      adapter.fetchSince(TOKENS, '999999999999999999999999999999'),
    );
    expect(hugeCursor.code).toBe('invalid_request');
    const badUser = await captureError(
      adapter.fetchSince({ ...TOKENS, userId: 'not-a-uuid' }, null),
    );
    expect(badUser.code).toBe('invalid_response');
    expect(harness.requests).toHaveLength(0);
  });
});

describe('Strava rate-limit headers', () => {
  function headers(values: Record<string, string>): Headers {
    return new Headers(values);
  }

  it('parses overall and read limit and usage pairs', () => {
    const parsed = parseStravaRateLimit(
      headers({
        'x-ratelimit-limit': '200,2000',
        'x-ratelimit-usage': '10,100',
        'x-readratelimit-limit': '100,1000',
        'x-readratelimit-usage': '5,50',
      }),
    );
    expect(parsed).toEqual({
      overall: { limit15Min: 200, limitDaily: 2000, usage15Min: 10, usageDaily: 100 },
      read: { limit15Min: 100, limitDaily: 1000, usage15Min: 5, usageDaily: 50 },
    });
  });

  it('returns null buckets for absent or malformed headers', () => {
    expect(parseStravaRateLimit(headers({}))).toEqual({ overall: null, read: null });
    expect(
      parseStravaRateLimit(headers({ 'x-ratelimit-limit': '200', 'x-ratelimit-usage': '10,100' }))
        .overall,
    ).toBeNull();
    expect(
      parseStravaRateLimit(
        headers({ 'x-ratelimit-limit': '200,2000,1', 'x-ratelimit-usage': '10,100' }),
      ).overall,
    ).toBeNull();
    expect(
      parseStravaRateLimit(
        headers({ 'x-ratelimit-limit': '-1,2000', 'x-ratelimit-usage': '10,100' }),
      ).overall,
    ).toBeNull();
    expect(
      parseStravaRateLimit(
        headers({ 'x-ratelimit-limit': '200,2000', 'x-ratelimit-usage': 'abc,100' }),
      ).overall,
    ).toBeNull();
    const partial = parseStravaRateLimit(
      headers({ 'x-readratelimit-limit': '100,1000', 'x-readratelimit-usage': '5,50' }),
    );
    expect(partial.overall).toBeNull();
    expect(partial.read).toMatchObject({ limit15Min: 100, usageDaily: 50 });
  });
});

describe('Strava mapping helpers', () => {
  it('maps Strava sport types explicitly with an other fallback', () => {
    expect(mapStravaSport('Run')).toBe('run');
    expect(mapStravaSport('TrailRun')).toBe('trail_run');
    expect(mapStravaSport('MountainBikeRide')).toBe('ride');
    expect(mapStravaSport('VirtualRide')).toBe('virtual_ride');
    expect(mapStravaSport('OpenWaterSwim')).toBe('open_water_swim');
    expect(mapStravaSport('WeightTraining')).toBe('strength');
    expect(mapStravaSport('HighIntensityIntervalTraining')).toBe('hiit');
    expect(mapStravaSport('BackcountrySki')).toBe('ski');
    expect(mapStravaSport('StandUpPaddling')).toBe('paddle');
    expect(mapStravaSport('Soccer')).toBe('team_sport');
    expect(mapStravaSport('Golf')).toBe('other');
    expect(mapStravaSport(undefined, 'Run')).toBe('run');
    expect(mapStravaSport('Unknown', '  ')).toBe('other');
  });

  it('maps a minimal activity and rejects inconsistent heart rates', () => {
    const minimal = mapStravaActivity(
      {
        id: '9301',
        elapsed_time: 600,
        start_date: '2026-12-20T17:00:00Z',
      },
      USER_ID,
    );
    expect(minimal).toMatchObject({
      source: 'strava',
      sourceRecordId: 'strava:activity:9301',
      originApp: 'Strava',
      sport: 'other',
      durationS: 600,
      endTime: '2026-12-20T17:10:00.000Z',
    });
    expect(minimal.originDevice).toBeUndefined();
    expect(minimal.energyKJ).toBeUndefined();
    expect(() =>
      mapStravaActivity(
        {
          id: 9302,
          elapsed_time: 600,
          start_date: '2026-12-20T17:00:00Z',
          average_heartrate: 180,
          max_heartrate: 150,
        },
        USER_ID,
      ),
    ).toThrow(ConnectorError);
  });
});

describe('Strava webhooks', () => {
  const event = {
    aspect_type: 'create',
    event_time: 1797786000,
    object_id: 9001,
    object_type: 'activity',
    owner_id: 134815,
    subscription_id: 555,
    updates: {},
  };

  function handshake(overrides: Record<string, string | undefined> = {}) {
    return {
      method: 'GET',
      headers: {},
      rawBody: '',
      query: {
        'hub.mode': 'subscribe',
        'hub.challenge': 'challenge-123',
        'hub.verify_token': 'verify-me',
        ...overrides,
      },
    };
  }

  function eventRequest(body: unknown, method = 'POST') {
    return {
      method,
      headers: { 'content-type': 'application/json' },
      rawBody: typeof body === 'string' ? body : JSON.stringify(body),
    };
  }

  it('verifies and parses the hub.challenge handshake', () => {
    const adapter = createStravaAdapter(BASE_CONFIG);
    const request = handshake();
    expect(adapter.verifyWebhook?.(request)).toBe(true);
    expect(adapter.parseWebhook?.(request)).toEqual({
      provider: 'strava',
      kind: 'challenge',
      challenge: 'challenge-123',
    });
    expect(stravaChallengeResponse('challenge-123')).toEqual({ 'hub.challenge': 'challenge-123' });
  });

  it('rejects a handshake with a wrong token, mode or missing challenge', async () => {
    const adapter = createStravaAdapter(BASE_CONFIG);
    expect(adapter.verifyWebhook?.(handshake({ 'hub.verify_token': 'wrong' }))).toBe(false);
    expect(adapter.verifyWebhook?.(handshake({ 'hub.mode': 'unsubscribe' }))).toBe(false);
    expect(adapter.verifyWebhook?.(handshake({ 'hub.challenge': '' }))).toBe(false);
    expect(
      adapter.verifyWebhook?.({
        method: 'GET',
        headers: {},
        rawBody: '',
      }),
    ).toBe(false);
    const unconfigured = createStravaAdapter({ ...BASE_CONFIG, verifyToken: undefined });
    expect(unconfigured.verifyWebhook?.(handshake())).toBe(false);
    const error = await captureError(
      Promise.resolve().then(() => adapter.parseWebhook?.(handshake({ 'hub.verify_token': 'no' }))),
    );
    expect(error.code).toBe('invalid_webhook');
  });

  it('verifies and parses activity create, update and delete events', () => {
    const adapter = createStravaAdapter(BASE_CONFIG);
    expect(adapter.verifyWebhook?.(eventRequest(event))).toBe(true);
    expect(adapter.parseWebhook?.(eventRequest(event))).toEqual({
      provider: 'strava',
      kind: 'data_change',
      eventType: 'create',
      dataType: 'activity',
      objectId: '9001',
      eventTime: '2026-12-20T17:00:00.000Z',
      providerUserId: '134815',
    });
    const update = {
      ...event,
      aspect_type: 'update',
      updates: { title: 'Evening Run', type: 'Run' },
    };
    expect(adapter.parseWebhook?.(eventRequest(update))).toMatchObject({
      eventType: 'update',
      dataType: 'activity',
      objectId: '9001',
    });
    const deletion = { ...event, aspect_type: 'delete', object_id: '9002' };
    expect(adapter.parseWebhook?.(eventRequest(deletion))).toMatchObject({
      eventType: 'delete',
      objectId: '9002',
    });
  });

  it('maps deauthorization and other athlete events', () => {
    const adapter = createStravaAdapter(BASE_CONFIG);
    const deauth = {
      ...event,
      object_type: 'athlete',
      aspect_type: 'update',
      object_id: 134815,
      updates: { authorized: 'false' },
    };
    expect(adapter.parseWebhook?.(eventRequest(deauth))).toMatchObject({
      eventType: 'delete',
      dataType: 'athlete',
      objectId: '134815',
      providerUserId: '134815',
    });
    const booleanDeauth = {
      ...deauth,
      updates: { authorized: false },
    };
    expect(adapter.parseWebhook?.(eventRequest(booleanDeauth))).toMatchObject({
      eventType: 'delete',
      dataType: 'athlete',
    });
    const otherAthlete = {
      ...deauth,
      updates: { authorized: 'true' },
    };
    expect(adapter.parseWebhook?.(eventRequest(otherAthlete))).toMatchObject({
      eventType: 'update',
      dataType: 'athlete',
    });
  });

  it('filters events by subscription id and accepts Uint8Array bodies', () => {
    const adapter = createStravaAdapter({ ...BASE_CONFIG, subscriptionId: '555' });
    const bytes = new TextEncoder().encode(JSON.stringify(event));
    const request = { method: 'post', headers: {}, rawBody: bytes };
    expect(adapter.verifyWebhook?.(request)).toBe(true);
    expect(adapter.parseWebhook?.(request)).toMatchObject({ dataType: 'activity' });
    const mismatch = createStravaAdapter({ ...BASE_CONFIG, subscriptionId: 999 });
    expect(mismatch.verifyWebhook?.(eventRequest(event))).toBe(false);
    const noFilter = createStravaAdapter({ ...BASE_CONFIG, subscriptionId: undefined });
    expect(noFilter.verifyWebhook?.(eventRequest({ ...event, subscription_id: 777 }))).toBe(true);
  });

  it('rejects malformed bodies, invalid payloads and other methods', async () => {
    const adapter = createStravaAdapter(BASE_CONFIG);
    expect(adapter.verifyWebhook?.(eventRequest('not json'))).toBe(false);
    expect(adapter.verifyWebhook?.(eventRequest({ aspect_type: 'create' }))).toBe(false);
    expect(adapter.verifyWebhook?.(eventRequest(event, 'PUT'))).toBe(false);
    for (const bad of ['not json', { aspect_type: 'update' }]) {
      const error = await captureError(
        Promise.resolve().then(() => adapter.parseWebhook?.(eventRequest(bad))),
      );
      expect(error.code).toBe('invalid_webhook');
    }
  });
});

describe('Strava webhook subscription management', () => {
  it('creates the single subscription with form credentials', async () => {
    const harness = new FixtureHarness([
      {
        method: 'POST',
        url: STRAVA_PUSH_SUBSCRIPTIONS_ENDPOINT,
        response: { body: { id: 120475 } },
      },
    ]);
    const adapter = createStravaAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
    const created = await adapter.createWebhookSubscription({
      callbackUrl: 'https://api.example.test/v1/webhooks/strava',
    });
    expect(created).toEqual({ id: 120475 });
    const body = new URLSearchParams(harness.requests[0]?.body ?? '');
    expect(body.get('client_id')).toBe('12345');
    expect(body.get('client_secret')).toBe('strava-secret');
    expect(body.get('callback_url')).toBe('https://api.example.test/v1/webhooks/strava');
    expect(body.get('verify_token')).toBe('verify-me');
    harness.assertAllConsumed();
  });

  it('requires a verify token and allows overriding it', async () => {
    const noToken = createStravaAdapter({
      ...BASE_CONFIG,
      verifyToken: undefined,
      fetch: () => Promise.reject(new Error('should not fetch')),
    });
    const missing = await captureError(
      noToken.createWebhookSubscription({ callbackUrl: 'https://api.example.test/hook' }),
    );
    expect(missing.code).toBe('invalid_request');
    const harness = new FixtureHarness([
      {
        method: 'POST',
        url: STRAVA_PUSH_SUBSCRIPTIONS_ENDPOINT,
        response: { body: { id: 2 } },
      },
    ]);
    const adapter = createStravaAdapter({
      ...BASE_CONFIG,
      verifyToken: undefined,
      fetch: harness.fetch,
    });
    await adapter.createWebhookSubscription({
      callbackUrl: 'https://api.example.test/hook',
      verifyToken: 'override-token',
    });
    expect(new URLSearchParams(harness.requests[0]?.body ?? '').get('verify_token')).toBe(
      'override-token',
    );
  });

  it('reads and deletes the subscription', async () => {
    const harness = new FixtureHarness([
      {
        url: `${STRAVA_PUSH_SUBSCRIPTIONS_ENDPOINT}?client_id=12345&client_secret=strava-secret`,
        response: { body: [{ id: 120475, callback_url: 'https://api.example.test/hook' }] },
      },
      {
        url: `${STRAVA_PUSH_SUBSCRIPTIONS_ENDPOINT}?client_id=12345&client_secret=strava-secret`,
        response: { body: [] },
      },
      {
        url: `${STRAVA_PUSH_SUBSCRIPTIONS_ENDPOINT}?client_id=12345&client_secret=strava-secret`,
        response: { body: { id: 120476 } },
      },
      {
        url: `${STRAVA_PUSH_SUBSCRIPTIONS_ENDPOINT}?client_id=12345&client_secret=strava-secret`,
        response: { status: 404, body: { message: 'Not Found' } },
      },
      {
        method: 'DELETE',
        url: `${STRAVA_PUSH_SUBSCRIPTIONS_ENDPOINT}/120475?client_id=12345&client_secret=strava-secret`,
        response: { status: 204 },
      },
    ]);
    const adapter = createStravaAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
    expect(await adapter.getWebhookSubscription()).toEqual({ id: 120475 });
    expect(await adapter.getWebhookSubscription()).toBeNull();
    expect(await adapter.getWebhookSubscription()).toEqual({ id: 120476 });
    expect(await adapter.getWebhookSubscription()).toBeNull();
    await adapter.deleteWebhookSubscription(120475);
    expect(harness.requests[4]?.method).toBe('DELETE');
    expect(harness.requests[4]?.url).toContain('/push_subscriptions/120475');
    harness.assertAllConsumed();
  });

  it('propagates non-404 subscription errors', async () => {
    const harness = new FixtureHarness([
      {
        url: `${STRAVA_PUSH_SUBSCRIPTIONS_ENDPOINT}?client_id=12345&client_secret=strava-secret`,
        response: { status: 500 },
      },
    ]);
    const adapter = createStravaAdapter({
      ...BASE_CONFIG,
      fetch: harness.fetch,
      maxRetries: 0,
    });
    const error = await captureError(adapter.getWebhookSubscription());
    expect(error.code).toBe('provider_down');
  });
});

describe('Strava policy metadata', () => {
  it('states display only, no AI, no external agents and 7-day retention', () => {
    const adapter = createStravaAdapter(BASE_CONFIG);
    expect(adapter.metadata).toBe(STRAVA_METADATA);
    const metadata = adapter.metadata;
    expect(metadata.policy).toEqual(policyFor('strava'));
    expect(metadata.policy).toEqual({
      aiUse: 'forbidden',
      externalAgents: false,
      maxRetentionDays: 7,
      attribution: null,
      availability: 'operator_opt_in',
    });
    expect(metadata.displayOnly).toBe(true);
    expect(metadata.aiUse).toBe('forbidden');
    expect(metadata.externalAgents).toBe(false);
    expect(metadata.maxRetentionDays).toBe(7);
    expect(metadata.availability).toBe('operator_opt_in');
    expect(metadata.policyNote).toBe(STRAVA_POLICY_NOTE);
    expect(canUseForAi('strava', { aiProcessing: true, aiSources: ['strava'] })).toBe(false);
    expect(canServeExternalAgents('strava')).toBe(false);
  });
});
