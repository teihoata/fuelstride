import { readFileSync } from 'node:fs';

import { MetricSampleSchema, SleepSessionSchema, Uuid } from '@fuelstride/core';
import { describe, expect, it } from 'vitest';

import {
  computeHmacSha256,
  ConnectorError,
  createWithingsAdapter,
  decodeWithingsMeasureValue,
  deterministicUuidV7,
  FixtureHarness,
  HttpClient,
  mapWithingsActivity,
  mapWithingsMeasureGroup,
  mapWithingsMeasureType,
  mapWithingsSleepSummary,
  WITHINGS_ACTIVITY_ENDPOINT,
  WITHINGS_AUTHORIZE_ENDPOINT,
  WITHINGS_MEASURE_ENDPOINT,
  WITHINGS_MEASURE_TYPES,
  WITHINGS_NOTIFY_ENDPOINT,
  WITHINGS_SLEEP_ENDPOINT,
  WITHINGS_SIGNATURE_ENDPOINT,
  WITHINGS_TOKEN_ENDPOINT,
  type FixtureExchange,
  type ProviderTokens,
  type WithingsAdapterConfig,
} from '../src/index.js';

const NOW = new Date('2026-12-21T08:00:00Z');
const USER_ID = '01936c8e-1c2a-7000-8000-000000000001';
const BASE_CONFIG: WithingsAdapterConfig = {
  clientId: 'withings-client',
  clientSecret: 'withings-secret',
  redirectUri: 'https://api.example.test/connections/withings/callback',
  now: () => NOW,
  sleep: () => Promise.resolve(),
};
const TOKENS: ProviderTokens = {
  userId: USER_ID,
  accessToken: 'access-token',
  refreshToken: 'refresh-token',
  providerUserId: '12345',
  tokenType: 'Bearer',
};

function loadFixture(name: string): FixtureExchange[] {
  const path = new URL(`./fixtures/withings/${name}`, import.meta.url);
  const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'));
  return parsed as FixtureExchange[];
}

function setup(fixture: FixtureExchange[], overrides: Partial<WithingsAdapterConfig> = {}) {
  const harness = new FixtureHarness(fixture);
  const adapter = createWithingsAdapter({ ...BASE_CONFIG, fetch: harness.fetch, ...overrides });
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

describe('Withings adapter configuration and authorization', () => {
  it('builds the authorization URL with comma-separated scopes', () => {
    const adapter = createWithingsAdapter(BASE_CONFIG);
    const url = new URL(adapter.authorizeUrl({ state: 'state-1' }));
    expect(url.origin + url.pathname).toBe(WITHINGS_AUTHORIZE_ENDPOINT);
    expect(url.searchParams.get('response_type')).toBe('code');
    expect(url.searchParams.get('client_id')).toBe('withings-client');
    expect(url.searchParams.get('redirect_uri')).toBe(
      'https://api.example.test/connections/withings/callback',
    );
    expect(url.searchParams.get('scope')).toBe(
      'user.metrics,user.activity,user.sleepevents,user.info',
    );
    expect(url.searchParams.get('state')).toBe('state-1');
    expect(url.searchParams.has('code_challenge')).toBe(false);
  });

  it('allows overriding the redirect URI and scopes', () => {
    const adapter = createWithingsAdapter(BASE_CONFIG);
    const url = new URL(
      adapter.authorizeUrl({
        state: 'state-2',
        redirectUri: 'https://other.example/callback',
        scopes: ['user.metrics', 'user.activity'],
      }),
    );
    expect(url.searchParams.get('redirect_uri')).toBe('https://other.example/callback');
    expect(url.searchParams.get('scope')).toBe('user.metrics,user.activity');
  });

  it('rejects missing configuration', () => {
    expect(() => createWithingsAdapter({ ...BASE_CONFIG, clientId: ' ' })).toThrow(ConnectorError);
    expect(() => createWithingsAdapter({ ...BASE_CONFIG, clientSecret: '' })).toThrow(
      ConnectorError,
    );
    expect(() => createWithingsAdapter({ ...BASE_CONFIG, redirectUri: '' })).toThrow(
      ConnectorError,
    );
  });
});

describe('Withings token exchange and refresh', () => {
  it('exchanges a code with action=requesttoken and computes expiry', async () => {
    const harness = new FixtureHarness([
      {
        method: 'POST',
        url: WITHINGS_TOKEN_ENDPOINT,
        response: {
          body: {
            status: 0,
            body: {
              userid: 12345,
              access_token: 'access-1',
              refresh_token: 'refresh-1',
              expires_in: 10800,
              scope: 'user.metrics,user.activity',
              token_type: 'Bearer',
            },
          },
        },
      },
    ]);
    const adapter = createWithingsAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
    const tokens = await adapter.exchangeCode({
      code: 'code-1',
      redirectUri: 'https://api.example.test/callback',
    });
    expect(tokens).toEqual({
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      providerUserId: '12345',
      tokenType: 'Bearer',
      expiresAt: '2026-12-21T11:00:00.000Z',
      scope: 'user.metrics,user.activity',
    });
    const body = formAt(harness, 0);
    expect(body.get('action')).toBe('requesttoken');
    expect(body.get('grant_type')).toBe('authorization_code');
    expect(body.get('code')).toBe('code-1');
    expect(body.get('redirect_uri')).toBe('https://api.example.test/callback');
    expect(body.get('client_id')).toBe('withings-client');
    expect(body.get('client_secret')).toBe('withings-secret');
    expect(harness.requests[0]?.headers['content-type']).toBe('application/x-www-form-urlencoded');
    expect(harness.requests[0]?.headers['user-agent']).toBe('Fuelstride/0.0');
  });

  it('maps token endpoint errors through the Withings envelope and HTTP status', async () => {
    const harness = new FixtureHarness([
      {
        method: 'POST',
        url: WITHINGS_TOKEN_ENDPOINT,
        response: { body: { status: 342, body: {} } },
      },
      {
        method: 'POST',
        url: WITHINGS_TOKEN_ENDPOINT,
        response: { body: { status: 601 } },
      },
      {
        method: 'POST',
        url: WITHINGS_TOKEN_ENDPOINT,
        response: { body: { status: 305 } },
      },
      {
        method: 'POST',
        url: WITHINGS_TOKEN_ENDPOINT,
        response: { body: { status: 0, body: { token_type: 'Bearer' } } },
      },
      {
        method: 'POST',
        url: WITHINGS_TOKEN_ENDPOINT,
        response: { status: 500 },
      },
      {
        method: 'POST',
        url: WITHINGS_TOKEN_ENDPOINT,
        response: {
          status: 400,
          body: { error: 'invalid_grant', error_description: 'Code expired' },
        },
      },
    ]);
    const adapter = createWithingsAdapter({
      ...BASE_CONFIG,
      fetch: harness.fetch,
      maxRetries: 0,
    });
    expect((await captureError(adapter.exchangeCode({ code: 'a' }))).code).toBe('auth_expired');
    const limited = await captureError(adapter.exchangeCode({ code: 'b' }));
    expect(limited.code).toBe('rate_limited');
    expect(limited.retryAfterSeconds).toBe(600);
    expect((await captureError(adapter.exchangeCode({ code: 'c' }))).code).toBe(
      'provider_rejected',
    );
    expect((await captureError(adapter.exchangeCode({ code: 'd' }))).code).toBe('invalid_response');
    expect((await captureError(adapter.exchangeCode({ code: 'e' }))).code).toBe('provider_down');
    expect((await captureError(adapter.exchangeCode({ code: 'f' }))).code).toBe('auth_expired');
  });

  it('rotates the refresh token and keeps the user identity', async () => {
    const harness = new FixtureHarness([
      {
        method: 'POST',
        url: WITHINGS_TOKEN_ENDPOINT,
        response: {
          body: {
            status: 0,
            body: {
              userid: '12345',
              access_token: 'access-new',
              refresh_token: 'refresh-new',
              expires_in: 10800,
              scope: 'user.metrics',
              token_type: 'Bearer',
            },
          },
        },
      },
      {
        method: 'POST',
        url: WITHINGS_TOKEN_ENDPOINT,
        response: {
          body: {
            status: 0,
            body: {
              userid: '67890',
              access_token: 'access-newer',
              refresh_token: 'refresh-newer',
            },
          },
        },
      },
    ]);
    const adapter = createWithingsAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
    const refreshed = await adapter.refreshTokens(TOKENS);
    expect(refreshed).toEqual({
      userId: USER_ID,
      providerUserId: '12345',
      accessToken: 'access-new',
      refreshToken: 'refresh-new',
      tokenType: 'Bearer',
      expiresAt: '2026-12-21T11:00:00.000Z',
      scope: 'user.metrics',
    });
    const firstBody = formAt(harness, 0);
    expect(firstBody.get('action')).toBe('requesttoken');
    expect(firstBody.get('grant_type')).toBe('refresh_token');
    expect(firstBody.get('refresh_token')).toBe('refresh-token');
    expect(firstBody.get('client_id')).toBe('withings-client');
    expect(firstBody.get('client_secret')).toBe('withings-secret');

    const second = await adapter.refreshTokens({ ...TOKENS, providerUserId: undefined });
    expect(second.providerUserId).toBe('67890');
    expect(second.accessToken).toBe('access-newer');
    expect(second.refreshToken).toBe('refresh-newer');
    expect(second.tokenType).toBe('Bearer');
    expect(second.expiresAt).toBeUndefined();
    expect(formAt(harness, 1).get('refresh_token')).toBe('refresh-token');
  });

  it('fails without a refresh token or a rotated refresh token', async () => {
    const empty = new FixtureHarness([]);
    const adapter = createWithingsAdapter({ ...BASE_CONFIG, fetch: empty.fetch });
    const missing = await captureError(
      adapter.refreshTokens({ ...TOKENS, refreshToken: undefined }),
    );
    expect(missing.code).toBe('auth_expired');
    expect(empty.requests).toHaveLength(0);

    const harness = new FixtureHarness([
      {
        method: 'POST',
        url: WITHINGS_TOKEN_ENDPOINT,
        response: {
          body: { status: 0, body: { access_token: 'access-only', token_type: 'Bearer' } },
        },
      },
    ]);
    const missingRotated = await captureError(
      createWithingsAdapter({ ...BASE_CONFIG, fetch: harness.fetch }).refreshTokens(TOKENS),
    );
    expect(missingRotated.code).toBe('invalid_response');
  });
});

describe('Withings revoke and notifications', () => {
  it('revokes access with a signed getnonce request and revoke call', async () => {
    const harness = new FixtureHarness([
      {
        method: 'POST',
        url: WITHINGS_SIGNATURE_ENDPOINT,
        response: { body: { status: 0, body: { nonce: 'nonce-abc' } } },
      },
      {
        method: 'POST',
        url: WITHINGS_TOKEN_ENDPOINT,
        response: { body: { status: 0, body: {} } },
      },
    ]);
    const adapter = createWithingsAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
    await adapter.revoke(TOKENS);
    const nonceForm = formAt(harness, 0);
    expect(nonceForm.get('action')).toBe('getnonce');
    expect(nonceForm.get('client_id')).toBe('withings-client');
    expect(nonceForm.get('timestamp')).toBe('1797840000');
    expect(nonceForm.get('signature')).toBe(
      computeHmacSha256('withings-secret', 'getnonce,withings-client,1797840000', 'hex'),
    );
    const revokeForm = formAt(harness, 1);
    expect(revokeForm.get('action')).toBe('revoke');
    expect(revokeForm.get('client_id')).toBe('withings-client');
    expect(revokeForm.get('nonce')).toBe('nonce-abc');
    expect(revokeForm.get('userid')).toBe('12345');
    expect(revokeForm.get('signature')).toBe(
      computeHmacSha256('withings-secret', 'revoke,withings-client,nonce-abc', 'hex'),
    );
  });

  it('requires providerUserId to revoke and maps revoke errors', async () => {
    const harness = new FixtureHarness([
      {
        method: 'POST',
        url: WITHINGS_SIGNATURE_ENDPOINT,
        response: { body: { status: 601 } },
      },
      {
        method: 'POST',
        url: WITHINGS_TOKEN_ENDPOINT,
        response: { body: { status: 343 } },
      },
      {
        method: 'POST',
        url: WITHINGS_SIGNATURE_ENDPOINT,
        response: { body: { status: 0, body: { nonce: 'nonce-abc' } } },
      },
    ]);
    const adapter = createWithingsAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
    const missing = await captureError(adapter.revoke({ ...TOKENS, providerUserId: undefined }));
    expect(missing.code).toBe('invalid_request');
    expect((await captureError(adapter.revoke(TOKENS))).code).toBe('rate_limited');
    expect((await captureError(adapter.revoke(TOKENS))).code).toBe('auth_expired');
  });

  it('subscribes and revokes notification callbacks with the access token', async () => {
    const harness = new FixtureHarness([
      {
        method: 'POST',
        url: WITHINGS_NOTIFY_ENDPOINT,
        response: { body: { status: 0, body: {} } },
      },
      {
        method: 'POST',
        url: WITHINGS_NOTIFY_ENDPOINT,
        response: { body: { status: 0, body: {} } },
      },
      {
        method: 'POST',
        url: WITHINGS_NOTIFY_ENDPOINT,
        response: { body: { status: 293 } },
      },
      {
        method: 'POST',
        url: WITHINGS_NOTIFY_ENDPOINT,
        response: { body: { status: 0, body: {} } },
      },
    ]);
    const adapter = createWithingsAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
    await adapter.subscribeNotifications(TOKENS, 'https://api.example.test/webhooks/withings');
    const subscribeForm = formAt(harness, 0);
    expect(subscribeForm.get('action')).toBe('subscribe');
    expect(subscribeForm.get('callbackurl')).toBe('https://api.example.test/webhooks/withings');
    expect(subscribeForm.get('appli')).toBe('1');
    expect(harness.requests[0]?.headers.authorization).toBe('Bearer access-token');

    await adapter.revokeNotifications(TOKENS, 'https://api.example.test/webhooks/withings', 4);
    const revokeForm = formAt(harness, 1);
    expect(revokeForm.get('action')).toBe('revoke');
    expect(revokeForm.get('appli')).toBe('4');
    expect(revokeForm.get('callbackurl')).toBe('https://api.example.test/webhooks/withings');

    const rejected = await captureError(
      adapter.subscribeNotifications(TOKENS, 'https://api.example.test/webhooks/withings', 46),
    );
    expect(rejected.code).toBe('provider_rejected');
    expect(rejected.status).toBe(293);

    // Revoking without an appli omits the appli form field.
    await adapter.revokeNotifications(TOKENS, 'https://api.example.test/webhooks/withings');
    expect(formAt(harness, 3).has('appli')).toBe(false);

    const blank = await captureError(adapter.subscribeNotifications(TOKENS, '  '));
    expect(blank.code).toBe('invalid_request');
    const blankRevoke = await captureError(adapter.revokeNotifications(TOKENS, ''));
    expect(blankRevoke.code).toBe('invalid_request');
  });
});

describe('Withings fetchSince', () => {
  it('maps recorded measure, activity and sleep responses to valid core records', async () => {
    const { adapter, harness } = setup(loadFixture('full-sync.json'));
    const result = await adapter.fetchSince(TOKENS, null);

    for (const sample of result.samples) MetricSampleSchema.parse(sample);
    for (const sleep of result.sleepSessions) SleepSessionSchema.parse(sleep);
    expect(result.workouts).toEqual([]);
    expect(result.nextCursor).toBe('2026-12-21');

    const byRecord = new Map(result.samples.map((sample) => [sample.sourceRecordId, sample]));
    expect(result.samples).toHaveLength(10);
    expect(byRecord.get('withings:measure:1001:1')).toMatchObject({
      userId: USER_ID,
      source: 'withings',
      type: 'weight_kg',
      value: 75,
      startTime: '2026-12-20T06:00:00.000Z',
      endTime: '2026-12-20T06:00:00.000Z',
    });
    expect(byRecord.get('withings:measure:1001:6')).toMatchObject({
      type: 'body_fat_pct',
      value: 21.5,
    });
    expect(byRecord.get('withings:measure:1001:8')).toMatchObject({
      type: 'body_fat_mass_kg',
      value: 16.125,
    });
    expect(byRecord.get('withings:measure:1001:76')).toMatchObject({
      type: 'muscle_mass_kg',
      value: 56.25,
    });
    expect(byRecord.get('withings:measure:1001:88')).toMatchObject({
      type: 'bone_mass_kg',
      value: 3.15,
    });
    expect(byRecord.get('withings:measure:1002:1')).toMatchObject({
      type: 'weight_kg',
      value: 74.9,
      startTime: '2026-12-19T06:00:00.000Z',
    });
    expect(byRecord.has('withings:measure:1001:9')).toBe(false);
    expect(byRecord.get('withings:activity:2026-12-20:steps')).toMatchObject({
      type: 'steps',
      value: 8420,
      startTime: '2026-12-20T00:00:00.000Z',
    });
    expect(byRecord.get('withings:activity:2026-12-20:active_energy_kj')?.value).toBeCloseTo(
      1757.28,
      5,
    );
    expect(byRecord.get('withings:activity:2026-12-19:steps')?.value).toBe(5000);
    expect(byRecord.has('withings:activity:2026-12-19:active_energy_kj')).toBe(false);
    expect(byRecord.get('withings:sleep:2001:sleep_score')).toMatchObject({
      type: 'sleep_score',
      value: 84,
      startTime: '2026-12-19T13:00:00.000Z',
      endTime: '2026-12-19T21:00:00.000Z',
    });

    expect(result.sleepSessions).toHaveLength(2);
    const sleepOne = result.sleepSessions.find(
      (session) => session.sourceRecordId === 'withings:sleep:2001',
    );
    expect(sleepOne).toMatchObject({
      userId: USER_ID,
      source: 'withings',
      startTime: '2026-12-19T13:00:00.000Z',
      endTime: '2026-12-19T21:00:00.000Z',
      stagesS: { awake: 1800, light: 12600, deep: 7200, rem: 7200 },
      efficiencyPct: 92,
    });
    const sleepTwo = result.sleepSessions.find(
      (session) => session.sourceRecordId === 'withings:sleep:2002',
    );
    expect(sleepTwo?.stagesS).toBeUndefined();
    expect(sleepTwo?.efficiencyPct).toBeUndefined();

    expect(harness.requests).toHaveLength(4);
    for (const request of harness.requests) {
      expect(request.headers.authorization).toBe('Bearer access-token');
      expect(request.headers['user-agent']).toBe('Fuelstride/0.0');
      expect(request.method).toBe('POST');
    }
    const firstMeasure = formAt(harness, 0);
    expect(harness.requests[0]?.url).toBe(WITHINGS_MEASURE_ENDPOINT);
    expect(firstMeasure.get('action')).toBe('getmeas');
    expect(firstMeasure.get('startdate')).toBe(String(Date.parse('2026-11-21T00:00:00Z') / 1000));
    expect(firstMeasure.get('enddate')).toBe(String(Date.parse('2026-12-21T23:59:59Z') / 1000));
    expect(firstMeasure.get('meastypes')).toBe(WITHINGS_MEASURE_TYPES.join(','));
    expect(firstMeasure.has('offset')).toBe(false);
    expect(formAt(harness, 1).get('offset')).toBe('2');
    const activityForm = formAt(harness, 2);
    expect(harness.requests[2]?.url).toBe(WITHINGS_ACTIVITY_ENDPOINT);
    expect(activityForm.get('action')).toBe('getactivity');
    expect(activityForm.get('startdateymd')).toBe('2026-11-21');
    expect(activityForm.get('enddateymd')).toBe('2026-12-21');
    expect(activityForm.get('data_fields')).toBe('steps,calories');
    const sleepForm = formAt(harness, 3);
    expect(harness.requests[3]?.url).toBe(WITHINGS_SLEEP_ENDPOINT);
    expect(sleepForm.get('action')).toBe('getsummary');
    expect(sleepForm.get('startdateymd')).toBe('2026-11-21');
    expect(sleepForm.get('enddateymd')).toBe('2026-12-21');
    expect(sleepForm.get('data_fields')).toContain('lightsleepduration');
    expect(sleepForm.get('data_fields')).toContain('sleep_score');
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
    expect(harness.requests).toHaveLength(3);
    expect(formAt(harness, 0).get('startdate')).toBe(
      String(Date.parse('2026-12-20T00:00:00Z') / 1000),
    );
    expect(formAt(harness, 1).get('startdateymd')).toBe('2026-12-20');
    expect(formAt(harness, 2).get('startdateymd')).toBe('2026-12-20');
    harness.assertAllConsumed();
  });

  it('supports custom lookback, user agent and an injected HTTP client', async () => {
    const harness = new FixtureHarness(loadFixture('incremental-sync.json'));
    const http = new HttpClient({ fetch: harness.fetch, provider: 'withings' });
    const adapter = createWithingsAdapter({
      ...BASE_CONFIG,
      http,
      initialLookbackDays: 1,
      userAgent: 'CustomAgent/1.0',
    });
    const result = await adapter.fetchSince(TOKENS, null);
    expect(result.nextCursor).toBe('2026-12-21');
    expect(harness.requests[0]?.headers['user-agent']).toBe('CustomAgent/1.0');
    expect(formAt(harness, 0).get('startdate')).toBe(
      String(Date.parse('2026-12-20T00:00:00Z') / 1000),
    );
    harness.assertAllConsumed();
  });

  it('rejects invalid cursors and user ids before requesting', async () => {
    const harness = new FixtureHarness([]);
    const adapter = createWithingsAdapter({ ...BASE_CONFIG, fetch: harness.fetch });
    const cursorError = await captureError(adapter.fetchSince(TOKENS, '21/12/2026'));
    expect(cursorError.code).toBe('invalid_request');
    const userError = await captureError(
      adapter.fetchSince({ ...TOKENS, userId: 'not-a-uuid' }, null),
    );
    expect(userError.code).toBe('invalid_response');
    expect(harness.requests).toHaveLength(0);
  });

  it('treats Withings status 100 as empty data and rejects invalid payloads', async () => {
    const emptyHarness = new FixtureHarness([
      { method: 'POST', url: WITHINGS_MEASURE_ENDPOINT, response: { body: { status: 100 } } },
      { method: 'POST', url: WITHINGS_ACTIVITY_ENDPOINT, response: { body: { status: 100 } } },
      { method: 'POST', url: WITHINGS_SLEEP_ENDPOINT, response: { body: { status: 100 } } },
    ]);
    const emptyAdapter = createWithingsAdapter({
      ...BASE_CONFIG,
      fetch: emptyHarness.fetch,
    });
    const empty = await emptyAdapter.fetchSince(TOKENS, '2026-12-20');
    expect(empty.samples).toEqual([]);
    expect(empty.sleepSessions).toEqual([]);

    const badHarness = new FixtureHarness([
      {
        method: 'POST',
        url: WITHINGS_MEASURE_ENDPOINT,
        response: { body: { status: 0, body: { measuregrps: 'bad' } } },
      },
    ]);
    const badAdapter = createWithingsAdapter({ ...BASE_CONFIG, fetch: badHarness.fetch });
    const bad = await captureError(badAdapter.fetchSince(TOKENS, '2026-12-20'));
    expect(bad.code).toBe('invalid_response');
  });

  it('maps Withings status errors during fetch and stops at the page limit', async () => {
    const expiredHarness = new FixtureHarness([
      {
        method: 'POST',
        url: WITHINGS_MEASURE_ENDPOINT,
        response: { body: { status: 343 } },
      },
    ]);
    const expired = await captureError(
      createWithingsAdapter({ ...BASE_CONFIG, fetch: expiredHarness.fetch }).fetchSince(
        TOKENS,
        '2026-12-20',
      ),
    );
    expect(expired.code).toBe('auth_expired');

    const limitedHarness = new FixtureHarness([
      {
        method: 'POST',
        url: WITHINGS_MEASURE_ENDPOINT,
        response: { body: { status: 601 } },
      },
    ]);
    const limited = await captureError(
      createWithingsAdapter({ ...BASE_CONFIG, fetch: limitedHarness.fetch }).fetchSince(
        TOKENS,
        '2026-12-20',
      ),
    );
    expect(limited.code).toBe('rate_limited');

    const { adapter, harness } = setup(loadFixture('full-sync.json'), { maxPages: 1 });
    const pageError = await captureError(adapter.fetchSince(TOKENS, null));
    expect(pageError.code).toBe('invalid_response');
    expect(pageError.message).toContain('exceeded 1 pages');
    expect(harness.requests).toHaveLength(1);
  });

  it('rejects paginated responses that do not supply an offset', async () => {
    const measureHarness = new FixtureHarness([
      {
        method: 'POST',
        url: WITHINGS_MEASURE_ENDPOINT,
        response: { body: { status: 0, body: { measuregrps: [], more: 1 } } },
      },
    ]);
    const measure = await captureError(
      createWithingsAdapter({ ...BASE_CONFIG, fetch: measureHarness.fetch }).fetchSince(
        TOKENS,
        '2026-12-20',
      ),
    );
    expect(measure.code).toBe('invalid_response');
    expect(measure.message).toContain('measure response omitted offset');

    const activityHarness = new FixtureHarness([
      {
        method: 'POST',
        url: WITHINGS_MEASURE_ENDPOINT,
        response: { body: { status: 0, body: { measuregrps: [], more: 0 } } },
      },
      {
        method: 'POST',
        url: WITHINGS_ACTIVITY_ENDPOINT,
        response: { body: { status: 0, body: { activities: [], more: true } } },
      },
    ]);
    const activity = await captureError(
      createWithingsAdapter({ ...BASE_CONFIG, fetch: activityHarness.fetch }).fetchSince(
        TOKENS,
        '2026-12-20',
      ),
    );
    expect(activity.code).toBe('invalid_response');
    expect(activity.message).toContain('activity response omitted offset');

    const sleepHarness = new FixtureHarness([
      {
        method: 'POST',
        url: WITHINGS_MEASURE_ENDPOINT,
        response: { body: { status: 0, body: { measuregrps: [], more: 0 } } },
      },
      {
        method: 'POST',
        url: WITHINGS_ACTIVITY_ENDPOINT,
        response: { body: { status: 0, body: { activities: [], more: false } } },
      },
      {
        method: 'POST',
        url: WITHINGS_SLEEP_ENDPOINT,
        response: { body: { status: 0, body: { series: [], more: true } } },
      },
    ]);
    const sleep = await captureError(
      createWithingsAdapter({ ...BASE_CONFIG, fetch: sleepHarness.fetch }).fetchSince(
        TOKENS,
        '2026-12-20',
      ),
    );
    expect(sleep.code).toBe('invalid_response');
    expect(sleep.message).toContain('sleep response omitted offset');
  });
});

describe('Withings mapping helpers and webhooks', () => {
  it('decodes measure values with the unit exponent', () => {
    expect(decodeWithingsMeasureValue(7500, -2)).toBe(75);
    expect(decodeWithingsMeasureValue(74900, -3)).toBe(74.9);
    expect(decodeWithingsMeasureValue(215, -1)).toBe(21.5);
    expect(decodeWithingsMeasureValue(120, 0)).toBe(120);
    expect(decodeWithingsMeasureValue(15, 1)).toBe(150);
    expect(mapWithingsMeasureType(1)).toBe('weight_kg');
    expect(mapWithingsMeasureType(88)).toBe('bone_mass_kg');
    expect(mapWithingsMeasureType(9)).toBeUndefined();
  });

  it('maps partial and empty mapper inputs safely', () => {
    expect(mapWithingsMeasureGroup({ grpid: '1', date: 0, measures: [] }, USER_ID)).toEqual([]);
    expect(mapWithingsActivity({ date: '2026-12-20' }, USER_ID)).toEqual([]);
    const sleep = mapWithingsSleepSummary(
      {
        id: 'sleep-empty',
        startdate: 1797744000,
        enddate: 1797763200,
      },
      USER_ID,
    );
    expect(sleep.sleepSession.sourceRecordId).toBe('withings:sleep:sleep-empty');
    expect(sleep.sleepSession.stagesS).toBeUndefined();
    expect(sleep.sleepSession.efficiencyPct).toBeUndefined();
    expect(sleep.samples).toEqual([]);
    const percentEfficiency = mapWithingsSleepSummary(
      {
        id: 'sleep-percent',
        startdate: 1797744000,
        enddate: 1797763200,
        data: { sleep_efficiency: 88 },
      },
      USER_ID,
    );
    expect(percentEfficiency.sleepSession.efficiencyPct).toBe(88);
  });

  it('creates deterministic valid UUID v7 identifiers', () => {
    const first = deterministicUuidV7('withings:measure:1001:1');
    expect(deterministicUuidV7('withings:measure:1001:1')).toBe(first);
    expect(deterministicUuidV7('withings:measure:1001:6')).not.toBe(first);
    expect(Uuid.safeParse(first).success).toBe(true);
  });

  it('verifies and parses Withings notification deliveries', () => {
    const adapter = createWithingsAdapter(BASE_CONFIG);
    const body = 'userid=12345&startdate=1797744000&enddate=1797763200&appli=4';
    const request = {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      rawBody: body,
    };
    expect(adapter.verifyWebhook?.(request)).toBe(true);
    expect(adapter.parseWebhook?.(request)).toEqual({
      provider: 'withings',
      kind: 'data_change',
      eventType: 'update',
      dataType: 'sleep',
      objectId: 'withings:4:1797744000-1797763200',
      eventTime: new Date(1797763200 * 1000).toISOString(),
      providerUserId: '12345',
    });
    expect(
      adapter.parseWebhook?.({
        method: 'post',
        headers: new Headers({ 'Content-Type': 'application/x-www-form-urlencoded' }),
        rawBody: new TextEncoder().encode(body.replace('appli=4', 'appli=46')),
      }),
    ).toMatchObject({ dataType: 'activity', providerUserId: '12345' });
    for (const [appli, dataType] of [
      ['1', 'body'],
      ['16', 'blood_pressure'],
      ['44', 'ecg'],
      ['54', 'afib'],
      ['99', 'appli_99'],
    ] as const) {
      expect(
        adapter.parseWebhook?.({
          method: 'POST',
          headers: {},
          rawBody: body.replace('appli=4', `appli=${appli}`),
        }),
      ).toMatchObject({ dataType });
    }
  });

  it('rejects malformed Withings notifications', () => {
    const adapter = createWithingsAdapter(BASE_CONFIG);
    const valid = {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      rawBody: 'userid=12345&startdate=1797744000&enddate=1797763200&appli=1',
    };
    expect(adapter.verifyWebhook?.({ ...valid, method: 'PUT' })).toBe(false);
    expect(
      adapter.verifyWebhook?.({ ...valid, headers: { 'content-type': 'application/json' } }),
    ).toBe(false);
    expect(adapter.verifyWebhook?.({ ...valid, rawBody: 'userid=abc&appli=1' })).toBe(false);
    expect(
      adapter.verifyWebhook?.({
        ...valid,
        rawBody: 'userid=12345&startdate=1797763200&enddate=1797744000&appli=1',
      }),
    ).toBe(false);
    expect(() => {
      adapter.parseWebhook?.({ ...valid, rawBody: 'not a notification' });
    }).toThrow(ConnectorError);
    try {
      adapter.parseWebhook?.({ ...valid, rawBody: 'not a notification' });
    } catch (error) {
      expect(error).toBeInstanceOf(ConnectorError);
      expect((error as ConnectorError).code).toBe('invalid_webhook');
    }
  });
});
