import {
  ConnectorError,
  STRAVA_POLICY_NOTE,
  codeChallengeS256,
  type AuthorizeUrlParams,
  type ExchangeCodeParams,
  type OAuthTokens,
  type ProviderAdapter,
  type ProviderFetchResult,
  type ProviderId,
  type ProviderTokens,
  type WebhookEvent,
  type WebhookRequest,
} from '@fuelstride/connectors';
import { SOURCE_IDS, type SourceId } from '@fuelstride/core';
import { and, eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { loadConfig } from '../src/config.js';
import { ingestBatch } from '../src/data/ingest.js';
import {
  connections,
  jobs,
  metricSamples,
  oauthStates,
  sleepSessions,
  workouts,
} from '../src/db/schema.js';
import { JobRunner } from '../src/jobs/runner.js';
import { createSyncJobHandlers, SYNC_CONNECTION_JOB } from '../src/jobs/sync/index.js';
import {
  createDefaultProviderAdapterRegistry,
  createProviderAdapterRegistry,
  isProviderId,
  policyNoteFor,
  providerIdFor,
} from '../src/jobs/sync/providers.js';
import { syncConnection } from '../src/jobs/sync/service.js';
import { saveConnection } from '../src/jobs/sync/store.js';
import {
  decryptCodeVerifier,
  decryptTokens,
  encryptCodeVerifier,
  encryptTokens,
  encryptionKeyId,
  oauthStateAad,
  stripProviderUserId,
  tokenNeedsRefresh,
  tokensAad,
} from '../src/jobs/sync/tokens.js';
import {
  apiRequest,
  BASE_TEST_ENV,
  createHarness,
  readJson,
  signUp,
  type SignedUpUser,
  type TestHarness,
} from './harness.js';
import { makeSample, makeSleep, makeWorkout } from './health-fixtures.js';

interface ErrorBody {
  error: { code: string; message: string; details?: unknown };
}

interface ConnectionBody {
  provider: SourceId;
  status: string;
  available: boolean;
  connectMethod: string;
  attribution: string | null;
  policyNote: string | null;
  connectedAt?: string;
  lastSyncedAt?: string;
}

interface FakeAdapter extends ProviderAdapter {
  authorizeCalls: AuthorizeUrlParams[];
  exchangeCalls: ExchangeCodeParams[];
  refreshCalls: ProviderTokens[];
  revokeCalls: ProviderTokens[];
  fetchCalls: { tokens: ProviderTokens; cursor: string | null }[];
  exchangeTokens: OAuthTokens;
  exchangeError: Error | null;
  refreshTokensResult: OAuthTokens | null;
  refreshError: Error | null;
  refreshDelayMs: number;
  revokeError: Error | null;
  fetchResults: (ProviderFetchResult | Error)[];
  verifyWebhookImpl: (request: WebhookRequest) => boolean;
  parseWebhookImpl: (request: WebhookRequest) => WebhookEvent;
}

const ACCESS_TOKEN = 'oura-access-token-secret-value';
const REFRESH_TOKEN = 'oura-refresh-token-secret-value';
const REFRESHED_TOKEN = 'oura-refreshed-access-secret-value';
const AUTH_CODE = 'authorization-code-secret-value';

function futureIso(offsetMs = 3_600_000): string {
  return new Date(Date.parse('2026-12-21T00:00:00.000Z') + offsetMs).toISOString();
}

function emptyFetchResult(nextCursor: string | null = null): ProviderFetchResult {
  return { workouts: [], samples: [], sleepSessions: [], nextCursor };
}

function headerValue(headers: WebhookRequest['headers'], name: string): string | undefined {
  if (headers instanceof Headers) return headers.get(name) ?? undefined;
  const target = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target) return value;
  }
  return undefined;
}

function createFakeAdapter(id: ProviderId = 'oura'): FakeAdapter {
  const fake: FakeAdapter = {
    id,
    displayName: id === 'whoop' ? 'WHOOP' : 'Oura',
    authorizeCalls: [],
    exchangeCalls: [],
    refreshCalls: [],
    revokeCalls: [],
    fetchCalls: [],
    exchangeTokens: {
      accessToken: ACCESS_TOKEN,
      refreshToken: REFRESH_TOKEN,
      providerUserId: 'oura-user-1',
      tokenType: 'Bearer',
      expiresAt: futureIso(),
      scope: 'daily heartrate workout',
    },
    exchangeError: null,
    refreshTokensResult: {
      accessToken: REFRESHED_TOKEN,
      refreshToken: 'oura-refreshed-refresh-secret',
      providerUserId: 'oura-user-1',
      tokenType: 'Bearer',
      expiresAt: futureIso(),
    },
    refreshError: null,
    refreshDelayMs: 0,
    revokeError: null,
    fetchResults: [emptyFetchResult('2026-12-21')],
    verifyWebhookImpl: (request) => headerValue(request.headers, 'x-oura-signature') === 'sig-good',
    parseWebhookImpl: (request) => {
      if (!fake.verifyWebhookImpl(request)) {
        throw new ConnectorError('invalid_webhook', 'bad signature', { provider: id });
      }
      const parsed = JSON.parse(String(request.rawBody)) as {
        challenge?: string;
        user_id?: string;
      };
      if (parsed.challenge !== undefined) {
        return { provider: id, kind: 'challenge', challenge: parsed.challenge };
      }
      return {
        provider: id,
        kind: 'data_change',
        eventType: 'update',
        dataType: 'sleep',
        objectId: 'object-1',
        eventTime: '2026-12-21T00:00:00.000Z',
        ...(parsed.user_id === undefined ? {} : { providerUserId: parsed.user_id }),
      };
    },

    authorizeUrl(params) {
      fake.authorizeCalls.push(params);
      const url = new URL('https://provider.example.test/oauth/authorize');
      url.searchParams.set('state', params.state);
      if (params.codeChallenge !== undefined) {
        url.searchParams.set('code_challenge', params.codeChallenge);
        url.searchParams.set('code_challenge_method', 'S256');
      }
      if (params.redirectUri !== undefined) {
        url.searchParams.set('redirect_uri', params.redirectUri);
      }
      return url.toString();
    },

    exchangeCode(params) {
      fake.exchangeCalls.push(params);
      if (fake.exchangeError !== null) return Promise.reject(fake.exchangeError);
      return Promise.resolve(fake.exchangeTokens);
    },

    async refreshTokens(tokens) {
      fake.refreshCalls.push(tokens);
      if (fake.refreshDelayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, fake.refreshDelayMs));
      }
      if (fake.refreshError !== null) throw fake.refreshError;
      if (fake.refreshTokensResult === null) throw new Error('missing test refresh result');
      return { ...fake.refreshTokensResult, userId: tokens.userId };
    },

    revoke(tokens) {
      fake.revokeCalls.push(tokens);
      if (fake.revokeError !== null) return Promise.reject(fake.revokeError);
      return Promise.resolve();
    },

    fetchSince(tokens, cursor) {
      fake.fetchCalls.push({ tokens, cursor });
      const next = fake.fetchResults.shift() ?? emptyFetchResult(null);
      if (next instanceof Error) return Promise.reject(next);
      return Promise.resolve(next);
    },

    verifyWebhook(request) {
      return fake.verifyWebhookImpl(request);
    },

    parseWebhook(request) {
      return fake.parseWebhookImpl(request);
    },
  };
  return fake;
}

function makeRunner(harness: TestHarness, backoffBaseMs = 1_000): JobRunner {
  return new JobRunner({
    db: harness.db,
    logger: harness.logger,
    handlers: createSyncJobHandlers(harness.deps),
    now: harness.clock.now,
    backoffBaseMs,
  });
}

async function startConnection(
  harness: TestHarness,
  user: SignedUpUser,
  provider = 'oura',
): Promise<{ state: string; authorizationUrl: string }> {
  const response = await apiRequest(harness.app, `/v1/connections/${provider}/start`, {
    method: 'POST',
    token: user.accessToken,
  });
  expect(response.status).toBe(200);
  return readJson<{ state: string; authorizationUrl: string }>(response);
}

async function runCallback(
  harness: TestHarness,
  provider: string,
  state: string,
  options: { code?: string; error?: string; browser?: boolean } = {},
): Promise<Response> {
  const query = new URLSearchParams();
  if (options.code !== undefined) query.set('code', options.code);
  if (options.error !== undefined) query.set('error', options.error);
  query.set('state', state);
  return apiRequest(
    harness.app,
    `/v1/connections/${provider}/callback?${query.toString()}`,
    options.browser === true ? { headers: { accept: 'text/html' } } : {},
  );
}

async function connectOura(
  harness: TestHarness,
  user: SignedUpUser,
  options: { browser?: boolean } = {},
): Promise<{ response: Response; state: string }> {
  const started = await startConnection(harness, user, 'oura');
  const response = await runCallback(harness, 'oura', started.state, {
    code: AUTH_CODE,
    browser: options.browser ?? true,
  });
  return { response, state: started.state };
}

describe('provider connections API', () => {
  let harness: TestHarness;
  let user: SignedUpUser;
  let fake: FakeAdapter;

  beforeEach(async () => {
    fake = createFakeAdapter('oura');
    harness = await createHarness({ adapters: { oura: fake } });
    user = await signUp(harness);
  });

  afterEach(async () => {
    await harness.close();
  });

  it('gives providers the public address when PUBLIC_URL is set', async () => {
    await harness.close();
    harness = await createHarness({
      adapters: { oura: fake },
      env: { PUBLIC_URL: 'https://api.example.test' },
    });
    user = await signUp(harness);
    await connectOura(harness, user);
    const expected = 'https://api.example.test/v1/connections/oura/callback';
    expect(fake.authorizeCalls[0]?.redirectUri).toBe(expected);
    expect(fake.exchangeCalls[0]?.redirectUri).toBe(expected);
  });

  it('lists every source with availability, status and policy notes, with pagination', async () => {
    const unauthorized = await apiRequest(harness.app, '/v1/connections');
    expect(unauthorized.status).toBe(401);

    const response = await apiRequest(harness.app, '/v1/connections', {
      token: user.accessToken,
    });
    expect(response.status).toBe(200);
    const body = await readJson<{ items: ConnectionBody[]; nextCursor: string | null }>(response);
    expect(body.items.map((item) => item.provider)).toEqual([...SOURCE_IDS]);
    expect(body.nextCursor).toBeNull();
    expect(body.items.find((item) => item.provider === 'oura')).toEqual({
      provider: 'oura',
      status: 'disconnected',
      available: true,
      connectMethod: 'oauth',
      attribution: null,
      policyNote: 'Not sent to AI unless you allow it.',
    });
    expect(body.items.find((item) => item.provider === 'whoop')?.available).toBe(false);
    expect(body.items.find((item) => item.provider === 'apple_health')).toMatchObject({
      available: true,
      status: 'disconnected',
    });
    expect(body.items.find((item) => item.provider === 'strava')).toMatchObject({
      available: false,
      policyNote: STRAVA_POLICY_NOTE,
    });
    expect(body.items.find((item) => item.provider === 'garmin')?.policyNote).toContain('Garmin');

    const firstPage = await apiRequest(harness.app, '/v1/connections?limit=3', {
      token: user.accessToken,
    });
    const page = await readJson<{ items: ConnectionBody[]; nextCursor: string | null }>(firstPage);
    expect(page.items).toHaveLength(3);
    expect(page.nextCursor).toBe(page.items[2]?.provider);

    const secondPage = await apiRequest(
      harness.app,
      `/v1/connections?limit=3&cursor=${page.nextCursor ?? ''}`,
      { token: user.accessToken },
    );
    const next = await readJson<{ items: ConnectionBody[]; nextCursor: string | null }>(secondPage);
    expect(next.items[0]?.provider).toBe(SOURCE_IDS[3]);
    expect(next.items.some((item) => item.provider === SOURCE_IDS[0])).toBe(false);

    const badCursor = await apiRequest(harness.app, '/v1/connections?cursor=nope', {
      token: user.accessToken,
    });
    expect(badCursor.status).toBe(400);
    expect((await readJson<ErrorBody>(badCursor)).error.code).toBe('validation_error');
  });

  it('runs the full connect, sync, webhook and disconnect flow without leaking tokens', async () => {
    const workout = makeWorkout(user.userId, {
      n: 1,
      source: 'oura',
      sourceRecordId: 'oura-workout-1',
    });
    const sample = makeSample(user.userId, {
      n: 2,
      source: 'oura',
      sourceRecordId: 'oura-sample-2',
    });
    const sleep = makeSleep(user.userId, { n: 3, source: 'oura', sourceRecordId: 'oura-sleep-3' });
    fake.fetchResults = [
      { workouts: [workout], samples: [sample], sleepSessions: [sleep], nextCursor: 'cursor-1' },
    ];

    const started = await startConnection(harness, user);
    expect(fake.authorizeCalls).toHaveLength(1);
    expect(fake.authorizeCalls[0]?.state).toBe(started.state);
    expect(fake.authorizeCalls[0]?.redirectUri).toContain('/v1/connections/oura/callback');
    expect(started.authorizationUrl).toContain(`state=${started.state}`);
    expect(started.authorizationUrl).toContain('code_challenge_method=S256');
    expect(started.authorizationUrl).not.toContain('code_verifier');

    const stateRows = await harness.db.select().from(oauthStates);
    expect(stateRows).toHaveLength(1);
    expect(stateRows[0]?.stateHash).not.toBe(started.state);
    expect(stateRows[0]?.encryptedCodeVerifier).not.toContain(
      fake.authorizeCalls[0]?.codeChallenge ?? '',
    );

    const badStateJson = await runCallback(harness, 'oura', 'not-the-state', { code: AUTH_CODE });
    expect(badStateJson.status).toBe(400);
    expect(fake.exchangeCalls).toHaveLength(0);

    const badStateBrowser = await runCallback(harness, 'oura', 'not-the-state', {
      code: AUTH_CODE,
      browser: true,
    });
    expect(badStateBrowser.status).toBe(302);
    expect(badStateBrowser.headers.get('location')).toBe(
      'fuelstride://connections/callback?provider=oura&status=error',
    );
    expect(fake.exchangeCalls).toHaveLength(0);

    const providerErrorStart = await startConnection(harness, user);
    const providerError = await runCallback(harness, 'oura', providerErrorStart.state, {
      error: 'access_denied',
      browser: true,
    });
    expect(providerError.status).toBe(302);
    expect(providerError.headers.get('location')).toContain('status=error');
    expect(fake.exchangeCalls).toHaveLength(0);

    const callback = await runCallback(harness, 'oura', started.state, {
      code: AUTH_CODE,
      browser: true,
    });
    expect(callback.status).toBe(302);
    expect(callback.headers.get('location')).toBe(
      'fuelstride://connections/callback?provider=oura&status=connected',
    );
    expect(fake.exchangeCalls).toHaveLength(1);
    expect(fake.exchangeCalls[0]?.code).toBe(AUTH_CODE);
    expect(fake.exchangeCalls[0]?.codeVerifier).toBeDefined();
    expect(fake.authorizeCalls[0]?.codeChallenge).toBe(
      codeChallengeS256(fake.exchangeCalls[0]?.codeVerifier ?? 'short'),
    );

    const reused = await runCallback(harness, 'oura', started.state, {
      code: AUTH_CODE,
      browser: true,
    });
    expect(reused.status).toBe(302);
    expect(reused.headers.get('location')).toContain('status=error');
    expect(fake.exchangeCalls).toHaveLength(1);

    const rows = await harness.db.select().from(connections);
    expect(rows).toHaveLength(1);
    const row = rows[0];
    expect(row).toMatchObject({
      userId: user.userId,
      provider: 'oura',
      status: 'connected',
      providerUserId: 'oura-user-1',
      cursor: null,
      lastSyncedAt: null,
    });
    expect(row?.tokenKeyId).toBe(encryptionKeyId(harness.config.tokenEncryptionKey));
    expect(row?.encryptedTokens).not.toContain(ACCESS_TOKEN);
    expect(row?.encryptedTokens).not.toContain(REFRESH_TOKEN);

    const queued = await harness.db.select().from(jobs);
    expect(queued).toHaveLength(1);
    expect(queued[0]).toMatchObject({
      kind: SYNC_CONNECTION_JOB,
      status: 'queued',
      payload: { connectionId: row?.id },
      userId: user.userId,
    });

    const runner = makeRunner(harness);
    const synced = await runner.processNext();
    expect(synced?.status).toBe('succeeded');
    expect(synced?.result).toMatchObject({
      status: 'synced',
      workouts: 1,
      samples: 1,
      sleep: 1,
      nextCursor: 'cursor-1',
    });
    expect(fake.fetchCalls).toHaveLength(1);
    expect(fake.fetchCalls[0]?.cursor).toBeNull();
    expect(fake.fetchCalls[0]?.tokens.accessToken).toBe(ACCESS_TOKEN);
    expect(fake.fetchCalls[0]?.tokens.userId).toBe(user.userId);

    const storedWorkouts = await harness.db
      .select()
      .from(workouts)
      .where(and(eq(workouts.userId, user.userId), eq(workouts.source, 'oura')));
    expect(storedWorkouts).toHaveLength(1);
    const storedSamples = await harness.db
      .select()
      .from(metricSamples)
      .where(eq(metricSamples.source, 'oura'));
    expect(storedSamples).toHaveLength(1);
    const storedSleep = await harness.db
      .select()
      .from(sleepSessions)
      .where(eq(sleepSessions.source, 'oura'));
    expect(storedSleep).toHaveLength(1);

    const afterSync = await harness.db.select().from(connections);
    expect(afterSync[0]?.cursor).toBe('cursor-1');
    expect(afterSync[0]?.lastSyncedAt?.toISOString()).toBe('2026-12-21T00:00:00.000Z');

    const listed = await apiRequest(harness.app, '/v1/connections', { token: user.accessToken });
    const listBody = await readJson<{ items: ConnectionBody[] }>(listed);
    const oura = listBody.items.find((item) => item.provider === 'oura');
    expect(oura).toMatchObject({
      status: 'connected',
      available: true,
      connectedAt: '2026-12-21T00:00:00.000Z',
      lastSyncedAt: '2026-12-21T00:00:00.000Z',
    });

    const badSignature = await apiRequest(harness.app, '/v1/webhooks/oura', {
      method: 'POST',
      token: undefined,
      rawBody: JSON.stringify({ user_id: 'oura-user-1' }),
      headers: { 'x-oura-signature': 'sig-bad' },
    });
    expect(badSignature.status).toBe(401);
    expect((await readJson<ErrorBody>(badSignature)).error.code).toBe('unauthorized');
    expect(await harness.db.select().from(jobs)).toHaveLength(1);

    fake.fetchResults = [
      {
        workouts: [
          makeWorkout(user.userId, {
            n: 4,
            source: 'oura',
            sourceRecordId: 'oura-workout-4',
          }),
        ],
        samples: [],
        sleepSessions: [],
        nextCursor: 'cursor-2',
      },
    ];
    const challenge = await apiRequest(harness.app, '/v1/webhooks/oura', {
      method: 'POST',
      rawBody: JSON.stringify({ challenge: 'abc' }),
      headers: { 'x-oura-signature': 'sig-good' },
    });
    expect(challenge.status).toBe(200);
    await expect(readJson(challenge)).resolves.toEqual({ ok: true });
    expect(await harness.db.select().from(jobs)).toHaveLength(1);

    const webhook = await apiRequest(harness.app, '/v1/webhooks/oura', {
      method: 'POST',
      rawBody: JSON.stringify({ user_id: 'oura-user-1' }),
      headers: { 'x-oura-signature': 'sig-good' },
    });
    expect(webhook.status).toBe(200);
    await expect(readJson(webhook)).resolves.toEqual({ ok: true });
    expect(fake.fetchCalls).toHaveLength(1);
    const afterWebhookJobs = await harness.db.select().from(jobs);
    expect(afterWebhookJobs).toHaveLength(2);
    expect(afterWebhookJobs[1]?.status).toBe('queued');
    expect(afterWebhookJobs[1]?.payload).toEqual({ connectionId: row?.id });

    const webhookSync = await runner.processNext();
    expect(webhookSync?.status).toBe('succeeded');
    expect(fake.fetchCalls).toHaveLength(2);
    expect(fake.fetchCalls[1]?.cursor).toBe('cursor-1');
    const storedAfterWebhook = await harness.db
      .select()
      .from(workouts)
      .where(eq(workouts.source, 'oura'));
    expect(storedAfterWebhook).toHaveLength(2);

    const noUserIdWebhook = await apiRequest(harness.app, '/v1/webhooks/oura', {
      method: 'POST',
      rawBody: JSON.stringify({}),
      headers: { 'x-oura-signature': 'sig-good' },
    });
    expect(noUserIdWebhook.status).toBe(200);
    expect(await harness.db.select().from(jobs)).toHaveLength(2);

    await ingestBatch(harness.db, {
      userId: user.userId,
      body: { workouts: [makeWorkout(user.userId, { n: 99, source: 'manual' })] },
      now: harness.clock.now(),
    });

    const deleted = await apiRequest(harness.app, '/v1/connections/oura', {
      method: 'DELETE',
      token: user.accessToken,
    });
    expect(deleted.status).toBe(204);
    expect(fake.revokeCalls).toHaveLength(1);
    expect(fake.revokeCalls[0]?.accessToken).toBe(ACCESS_TOKEN);
    expect(fake.revokeCalls[0]?.userId).toBe(user.userId);
    expect(await harness.db.select().from(connections)).toHaveLength(0);
    expect(
      await harness.db.select().from(workouts).where(eq(workouts.source, 'oura')),
    ).toHaveLength(0);
    expect(
      await harness.db.select().from(metricSamples).where(eq(metricSamples.source, 'oura')),
    ).toHaveLength(0);
    expect(
      await harness.db.select().from(sleepSessions).where(eq(sleepSessions.source, 'oura')),
    ).toHaveLength(0);
    expect(
      await harness.db.select().from(workouts).where(eq(workouts.source, 'manual')),
    ).toHaveLength(1);

    const responses = JSON.stringify([started, listBody]);
    const logs = JSON.stringify(harness.logs);
    for (const secret of [ACCESS_TOKEN, REFRESH_TOKEN, AUTH_CODE]) {
      expect(responses).not.toContain(secret);
      expect(logs).not.toContain(secret);
    }
    expect(logs).not.toContain(fake.exchangeCalls[0]?.codeVerifier ?? 'code-verifier-not-logged');
  });

  it('refreshes expired tokens once under the per-connection lock', async () => {
    fake.exchangeTokens = {
      ...fake.exchangeTokens,
      expiresAt: '2026-12-20T23:00:00.000Z',
    };
    fake.refreshDelayMs = 20;
    const { response } = await connectOura(harness, user, { browser: false });
    expect(response.status).toBe(200);
    const callbackBody = await readJson<ConnectionBody>(response);
    expect(callbackBody).toMatchObject({ provider: 'oura', status: 'connected' });
    expect(JSON.stringify(callbackBody)).not.toContain(ACCESS_TOKEN);
    const row = (await harness.db.select().from(connections))[0];
    expect(row).toBeDefined();

    const runner = makeRunner(harness);
    expect((await runner.processNext())?.status).toBe('succeeded');
    expect(fake.refreshCalls).toHaveLength(1);
    expect(fake.fetchCalls[0]?.tokens.accessToken).toBe(REFRESHED_TOKEN);
    const updated = (await harness.db.select().from(connections))[0];
    expect(updated?.encryptedTokens).not.toContain(REFRESHED_TOKEN);
    expect(updated?.encryptedTokens).not.toContain(ACCESS_TOKEN);
    expect(updated?.cursor).toBe('2026-12-21');

    const secondStart = await startConnection(harness, user);
    const secondCallback = await runCallback(harness, 'oura', secondStart.state, {
      code: AUTH_CODE,
      browser: false,
    });
    expect(secondCallback.status).toBe(200);
    await harness.db
      .update(connections)
      .set({
        encryptedTokens: encryptTokens(
          {
            ...fake.exchangeTokens,
            accessToken: ACCESS_TOKEN,
            expiresAt: '2026-12-20T23:00:00.000Z',
          },
          harness.config.tokenEncryptionKey,
          tokensAad(user.userId, 'oura'),
        ).encrypted,
      })
      .where(eq(connections.userId, user.userId));
    fake.refreshCalls.length = 0;
    fake.fetchCalls.length = 0;
    fake.refreshDelayMs = 10;
    const [first, second] = await Promise.all([
      syncConnection(harness.db, {
        connectionId: row?.id ?? '',
        adapter: fake,
        key: harness.config.tokenEncryptionKey,
        now: harness.clock.now(),
      }),
      syncConnection(harness.db, {
        connectionId: row?.id ?? '',
        adapter: fake,
        key: harness.config.tokenEncryptionKey,
        now: harness.clock.now(),
      }),
    ]);
    expect(first.status).toBe('synced');
    expect(second.status).toBe('synced');
    expect(fake.refreshCalls).toHaveLength(1);
  });

  it('routes webhooks only to the matching provider user', async () => {
    const otherUser = await signUp(harness, 'sam.tane@example.test');
    const first = await saveConnection(harness.db, {
      userId: user.userId,
      provider: 'oura',
      tokens: {
        accessToken: 'first-token',
        providerUserId: 'oura-user-1',
        tokenType: 'Bearer',
        expiresAt: futureIso(),
      },
      key: harness.config.tokenEncryptionKey,
      now: harness.clock.now(),
    });
    await saveConnection(harness.db, {
      userId: otherUser.userId,
      provider: 'oura',
      tokens: {
        accessToken: 'second-token',
        providerUserId: 'oura-user-2',
        tokenType: 'Bearer',
        expiresAt: futureIso(),
      },
      key: harness.config.tokenEncryptionKey,
      now: harness.clock.now(),
    });

    const response = await apiRequest(harness.app, '/v1/webhooks/oura', {
      method: 'POST',
      rawBody: JSON.stringify({ user_id: 'oura-user-1' }),
      headers: { 'x-oura-signature': 'sig-good' },
    });
    expect(response.status).toBe(200);
    const queued = await harness.db.select().from(jobs);
    expect(queued).toHaveLength(1);
    expect(queued[0]).toMatchObject({
      userId: user.userId,
      payload: { connectionId: first.id },
    });

    const noIdentity = await apiRequest(harness.app, '/v1/webhooks/oura', {
      method: 'POST',
      rawBody: JSON.stringify({}),
      headers: { 'x-oura-signature': 'sig-good' },
    });
    expect(noIdentity.status).toBe(200);
    expect(await harness.db.select().from(jobs)).toHaveLength(1);
  });

  it('marks a connection needs_reauth when stored tokens cannot be decrypted', async () => {
    await connectOura(harness, user);
    await harness.db
      .update(connections)
      .set({ tokenKeyId: 'rotated-key-id' })
      .where(eq(connections.userId, user.userId));
    const runner = makeRunner(harness);
    const finished = await runner.processNext();
    expect(finished?.status).toBe('succeeded');
    expect(finished?.result).toEqual({ status: 'needs_reauth' });
    const row = (await harness.db.select().from(connections))[0];
    expect(row?.status).toBe('needs_reauth');
    expect(fake.fetchCalls).toHaveLength(0);
    expect(fake.refreshCalls).toHaveLength(0);
  });

  it('marks a connection needs_reauth when token refresh fails', async () => {
    fake.exchangeTokens = {
      ...fake.exchangeTokens,
      expiresAt: '2026-12-20T22:00:00.000Z',
    };
    await connectOura(harness, user);
    fake.refreshError = new ConnectorError('auth_expired', 'refresh token expired', {
      provider: 'oura',
    });
    const runner = makeRunner(harness);
    const finished = await runner.processNext();
    expect(finished?.status).toBe('succeeded');
    expect(finished?.result).toEqual({ status: 'needs_reauth' });
    const row = (await harness.db.select().from(connections))[0];
    expect(row?.status).toBe('needs_reauth');

    const listed = await apiRequest(harness.app, '/v1/connections', { token: user.accessToken });
    const body = await readJson<{ items: ConnectionBody[] }>(listed);
    expect(body.items.find((item) => item.provider === 'oura')?.status).toBe('needs_reauth');

    const before = fake.refreshCalls.length;
    await harness.db.insert(jobs).values({
      id: '01936c8e-1c2a-7000-8000-000000000777',
      userId: user.userId,
      kind: SYNC_CONNECTION_JOB,
      payload: { connectionId: row?.id },
      status: 'queued',
      attempts: 0,
      maxAttempts: 1,
      runAt: harness.clock.now(),
      createdAt: harness.clock.now(),
    });
    const skipped = await runner.processNext();
    expect(skipped?.status).toBe('succeeded');
    expect(skipped?.result).toEqual({ status: 'needs_reauth' });
    expect(fake.refreshCalls).toHaveLength(before);
  });

  it('forces a refresh when fetchSince reports an expired token, and reauth if it still fails', async () => {
    await connectOura(harness, user);
    fake.fetchResults = [
      new ConnectorError('auth_expired', 'token rejected', { provider: 'oura' }),
      {
        ...emptyFetchResult('cursor-a'),
        workouts: [
          makeWorkout(user.userId, { n: 10, source: 'oura', sourceRecordId: 'oura-workout-10' }),
        ],
      },
    ];
    const runner = makeRunner(harness);
    const finished = await runner.processNext();
    expect(finished?.status).toBe('succeeded');
    expect(finished?.result).toMatchObject({ status: 'synced', nextCursor: 'cursor-a' });
    expect(fake.refreshCalls).toHaveLength(1);
    expect(fake.fetchCalls).toHaveLength(2);
    expect(fake.fetchCalls[1]?.tokens.accessToken).toBe(REFRESHED_TOKEN);

    const secondStart = await startConnection(harness, user);
    await runCallback(harness, 'oura', secondStart.state, { code: AUTH_CODE, browser: false });
    await harness.db
      .update(connections)
      .set({ cursor: null })
      .where(eq(connections.userId, user.userId));
    fake.fetchResults = [
      new ConnectorError('auth_expired', 'token rejected', { provider: 'oura' }),
      new ConnectorError('auth_expired', 'new token rejected too', { provider: 'oura' }),
    ];
    const restarted = await harness.db.select().from(jobs);
    const queuedJob = restarted[restarted.length - 1];
    expect(queuedJob).toBeDefined();
    const failed = await runner.processNext();
    expect(failed?.id).toBe(queuedJob?.id);
    expect(failed?.result).toEqual({ status: 'needs_reauth' });
    const row = (await harness.db.select().from(connections))[0];
    expect(row?.status).toBe('needs_reauth');
  });

  it('backs off retryably on rate limits and provider failures', async () => {
    await connectOura(harness, user);
    fake.fetchResults = [
      new ConnectorError('rate_limited', 'slow down', { provider: 'oura', retryAfterSeconds: 5 }),
    ];
    const runner = makeRunner(harness, 1_000);
    const rateLimited = await runner.processNext();
    expect(rateLimited?.status).toBe('queued');
    expect(rateLimited?.error?.code).toBe('rate_limited');
    expect(rateLimited?.runAt.toISOString()).toBe('2026-12-21T00:00:01.000Z');
    const row = (await harness.db.select().from(connections))[0];
    expect(row?.status).toBe('connected');

    harness.clock.advance(1_000);
    fake.fetchResults = [new ConnectorError('provider_down', 'offline', { provider: 'oura' })];
    const providerDown = await runner.processNext();
    expect(providerDown?.status).toBe('queued');
    expect(providerDown?.error?.code).toBe('upstream_error');

    harness.clock.advance(2_000);
    fake.fetchResults = [
      new ConnectorError('invalid_response', 'bad payload', { provider: 'oura' }),
    ];
    const invalid = await runner.processNext();
    expect(invalid?.status).toBe('failed');
    expect(invalid?.error?.code).toBe('upstream_error');

    await expect(
      syncConnection(harness.db, {
        connectionId: row?.id ?? '',
        adapter: {
          ...fake,
          fetchSince: () =>
            Promise.reject(
              new ConnectorError('provider_rejected', 'bad request', { provider: 'oura' }),
            ),
        },
        key: harness.config.tokenEncryptionKey,
        now: harness.clock.now(),
      }),
    ).rejects.toMatchObject({ code: 'upstream_error' });

    fake.refreshError = new ConnectorError('rate_limited', 'refresh slow down', {
      provider: 'oura',
    });
    await harness.db
      .update(connections)
      .set({
        encryptedTokens: encryptTokens(
          { ...fake.exchangeTokens, expiresAt: '2026-12-20T22:00:00.000Z' },
          harness.config.tokenEncryptionKey,
          tokensAad(user.userId, 'oura'),
        ).encrypted,
      })
      .where(eq(connections.userId, user.userId));
    await expect(
      syncConnection(harness.db, {
        connectionId: row?.id ?? '',
        adapter: fake,
        key: harness.config.tokenEncryptionKey,
        now: harness.clock.now(),
      }),
    ).rejects.toMatchObject({ code: 'rate_limited' });
    const afterRefreshLimit = (await harness.db.select().from(connections))[0];
    expect(afterRefreshLimit?.status).toBe('connected');
  });

  it('handles callback validation, expiry, provider failures and missing providers', async () => {
    const unauthStart = await apiRequest(harness.app, '/v1/connections/oura/start', {
      method: 'POST',
    });
    expect(unauthStart.status).toBe(401);

    const nonCloudStart = await apiRequest(harness.app, '/v1/connections/apple_health/start', {
      method: 'POST',
      token: user.accessToken,
    });
    expect(nonCloudStart.status).toBe(400);
    expect((await readJson<ErrorBody>(nonCloudStart)).error.code).toBe('validation_error');

    const disabledStart = await apiRequest(harness.app, '/v1/connections/whoop/start', {
      method: 'POST',
      token: user.accessToken,
    });
    expect(disabledStart.status).toBe(503);
    expect((await readJson<ErrorBody>(disabledStart)).error.code).toBe('feature_unavailable');

    const missingStateQuery = await apiRequest(harness.app, '/v1/connections/oura/callback', {
      headers: { accept: 'text/html' },
    });
    expect(missingStateQuery.status).toBe(302);
    expect(missingStateQuery.headers.get('location')).toBe(
      'fuelstride://connections/callback?provider=oura&status=error',
    );

    const missingStateJson = await apiRequest(harness.app, '/v1/connections/oura/callback');
    expect(missingStateJson.status).toBe(400);

    const nonCloudCallback = await runCallback(harness, 'apple_health', 'state', {
      code: AUTH_CODE,
      browser: true,
    });
    expect(nonCloudCallback.status).toBe(302);
    expect(nonCloudCallback.headers.get('location')).toContain('status=error');

    const disabledCallback = await runCallback(harness, 'whoop', 'state', {
      code: AUTH_CODE,
      browser: true,
    });
    expect(disabledCallback.status).toBe(302);
    expect(disabledCallback.headers.get('location')).toContain('status=error');

    const jsonBadProvider = await runCallback(harness, 'apple_health', 'state', {
      code: AUTH_CODE,
    });
    expect(jsonBadProvider.status).toBe(400);

    const jsonDisabled = await runCallback(harness, 'whoop', 'state', { code: AUTH_CODE });
    expect(jsonDisabled.status).toBe(503);

    const expiredStart = await startConnection(harness, user);
    harness.clock.advance(11 * 60 * 1000);
    const expired = await runCallback(harness, 'oura', expiredStart.state, {
      code: AUTH_CODE,
      browser: true,
    });
    expect(expired.status).toBe(302);
    expect(expired.headers.get('location')).toContain('status=error');
    expect(fake.exchangeCalls).toHaveLength(0);

    const failingStart = await startConnection(harness, user);
    fake.exchangeError = new ConnectorError('provider_rejected', 'bad code', { provider: 'oura' });
    const failedExchange = await runCallback(harness, 'oura', failingStart.state, {
      code: AUTH_CODE,
      browser: false,
    });
    expect(failedExchange.status).toBe(502);
    expect((await readJson<ErrorBody>(failedExchange)).error.code).toBe('upstream_error');
    expect(await harness.db.select().from(connections)).toHaveLength(0);
    expect(JSON.stringify(harness.logs)).not.toContain(AUTH_CODE);

    const failingBrowserStart = await startConnection(harness, user);
    const failedBrowser = await runCallback(harness, 'oura', failingBrowserStart.state, {
      code: AUTH_CODE,
      browser: true,
    });
    expect(failedBrowser.status).toBe(302);
    expect(failedBrowser.headers.get('location')).toContain('status=error');
  });

  it('handles webhook validation, unsupported providers and missing adapters', async () => {
    const nonCloud = await apiRequest(harness.app, '/v1/webhooks/apple_health', {
      method: 'POST',
      rawBody: JSON.stringify({ event: 'x' }),
    });
    expect(nonCloud.status).toBe(400);

    const disabled = await apiRequest(harness.app, '/v1/webhooks/whoop', {
      method: 'POST',
      rawBody: JSON.stringify({ event: 'x' }),
    });
    expect(disabled.status).toBe(503);

    const invalidJson = await apiRequest(harness.app, '/v1/webhooks/oura', {
      method: 'POST',
      rawBody: '{not json',
    });
    expect(invalidJson.status).toBe(401);

    const signedInvalidJson = await apiRequest(harness.app, '/v1/webhooks/oura', {
      method: 'POST',
      rawBody: '{not json',
      headers: { 'x-oura-signature': 'sig-good' },
    });
    expect(signedInvalidJson.status).toBe(400);

    const arrayBody = await apiRequest(harness.app, '/v1/webhooks/oura', {
      method: 'POST',
      rawBody: '[]',
      headers: { 'x-oura-signature': 'sig-good' },
    });
    expect(arrayBody.status).toBe(400);

    const noWebhooks = createFakeAdapter('oura');
    noWebhooks.verifyWebhook = undefined;
    noWebhooks.parseWebhook = undefined;
    const other = await createHarness({ adapters: { oura: noWebhooks } });
    try {
      const response = await apiRequest(other.app, '/v1/webhooks/oura', {
        method: 'POST',
        rawBody: JSON.stringify({}),
      });
      expect(response.status).toBe(503);
      expect((await readJson<ErrorBody>(response)).error.code).toBe('feature_unavailable');
    } finally {
      await other.close();
    }

    const badParse = createFakeAdapter('oura');
    badParse.verifyWebhookImpl = () => true;
    badParse.parseWebhookImpl = () => {
      throw new ConnectorError('invalid_webhook', 'bad', { provider: 'oura' });
    };
    const parseHarness = await createHarness({ adapters: { oura: badParse } });
    try {
      const response = await apiRequest(parseHarness.app, '/v1/webhooks/oura', {
        method: 'POST',
        rawBody: JSON.stringify({}),
      });
      expect(response.status).toBe(401);
    } finally {
      await parseHarness.close();
    }

    const throwingVerify = createFakeAdapter('oura');
    throwingVerify.verifyWebhookImpl = () => {
      throw new Error('boom');
    };
    const verifyHarness = await createHarness({ adapters: { oura: throwingVerify } });
    try {
      const response = await apiRequest(verifyHarness.app, '/v1/webhooks/oura', {
        method: 'POST',
        rawBody: JSON.stringify({}),
      });
      expect(response.status).toBe(401);
    } finally {
      await verifyHarness.close();
    }

    const passthroughError = createFakeAdapter('oura');
    passthroughError.verifyWebhookImpl = () => true;
    passthroughError.parseWebhookImpl = () => {
      throw new Error('unexpected');
    };
    const crashHarness = await createHarness({ adapters: { oura: passthroughError } });
    try {
      const response = await apiRequest(crashHarness.app, '/v1/webhooks/oura', {
        method: 'POST',
        rawBody: JSON.stringify({}),
      });
      expect(response.status).toBe(500);
    } finally {
      await crashHarness.close();
    }
  });

  it('handles disconnect errors and connections whose provider is no longer configured', async () => {
    const missing = await apiRequest(harness.app, '/v1/connections/oura', {
      method: 'DELETE',
      token: user.accessToken,
    });
    expect(missing.status).toBe(404);

    const nonCloud = await apiRequest(harness.app, '/v1/connections/manual', {
      method: 'DELETE',
      token: user.accessToken,
    });
    expect(nonCloud.status).toBe(404);

    await connectOura(harness, user);
    fake.revokeError = new ConnectorError('provider_down', 'offline', { provider: 'oura' });
    const failed = await apiRequest(harness.app, '/v1/connections/oura', {
      method: 'DELETE',
      token: user.accessToken,
    });
    expect(failed.status).toBe(502);
    expect(await harness.db.select().from(connections)).toHaveLength(1);

    fake.revokeError = new ConnectorError('auth_expired', 'already revoked', {
      provider: 'oura',
    });
    const alreadyRevoked = await apiRequest(harness.app, '/v1/connections/oura', {
      method: 'DELETE',
      token: user.accessToken,
    });
    expect(alreadyRevoked.status).toBe(204);

    await connectOura(harness, user);
    fake.revokeError = new Error('local crypto failure');
    const localFailure = await apiRequest(harness.app, '/v1/connections/oura', {
      method: 'DELETE',
      token: user.accessToken,
    });
    expect(localFailure.status).toBe(204);

    await connectOura(harness, user);
    fake.revokeError = new ConnectorError('provider_rejected', 'not allowed', { provider: 'oura' });
    const rejected = await apiRequest(harness.app, '/v1/connections/oura', {
      method: 'DELETE',
      token: user.accessToken,
    });
    expect(rejected.status).toBe(204);

    const orphan = await saveConnection(harness.db, {
      userId: user.userId,
      provider: 'whoop',
      tokens: { accessToken: 'orphan-token', tokenType: 'Bearer' },
      key: harness.config.tokenEncryptionKey,
      now: harness.clock.now(),
    });
    expect(orphan.provider).toBe('whoop');
    const noAdapter = await apiRequest(harness.app, '/v1/connections/whoop', {
      method: 'DELETE',
      token: user.accessToken,
    });
    expect(noAdapter.status).toBe(204);
    expect(await harness.db.select().from(connections)).toHaveLength(0);
  });

  it('handles missing connections and unconfigured adapters in sync jobs', async () => {
    await connectOura(harness, user);
    const queued = await harness.db.select().from(jobs);
    const connectionId = (queued[0]?.payload as { connectionId: string }).connectionId;
    await harness.db
      .update(connections)
      .set({ status: 'connected' })
      .where(eq(connections.id, connectionId));
    const noAdapterHandlers = createSyncJobHandlers({
      ...harness.deps,
      adapters: createProviderAdapterRegistry({}),
    });
    const runner = new JobRunner({
      db: harness.db,
      logger: harness.logger,
      handlers: noAdapterHandlers,
      now: harness.clock.now,
    });
    const failed = await runner.processNext();
    expect(failed?.status).toBe('queued');
    expect(failed?.error?.code).toBe('feature_unavailable');

    await harness.db.insert(jobs).values({
      id: '01936c8e-1c2a-7000-8000-000000000888',
      userId: user.userId,
      kind: SYNC_CONNECTION_JOB,
      payload: { connectionId: '01936c8e-1c2a-7000-8000-000000000999' },
      status: 'queued',
      attempts: 0,
      maxAttempts: 1,
      runAt: harness.clock.now(),
      createdAt: harness.clock.now(),
    });
    const missing = await runner.processNext();
    expect(missing?.status).toBe('succeeded');
    expect(missing?.result).toEqual({ status: 'skipped' });

    expect(
      await syncConnection(harness.db, {
        connectionId: '01936c8e-1c2a-7000-8000-000000000999',
        adapter: fake,
        key: harness.config.tokenEncryptionKey,
        now: harness.clock.now(),
      }),
    ).toEqual({ status: 'skipped' });
  });

  it('uses eight-character state for WHOOP', async () => {
    const whoop = createFakeAdapter('whoop');
    const other = await createHarness({ adapters: { whoop } });
    try {
      const whoopUser = await signUp(other);
      const started = await startConnection(other, whoopUser, 'whoop');
      expect(started.state).toHaveLength(8);
    } finally {
      await other.close();
    }
  });
});

describe('connection token encryption and provider registry', () => {
  const key = Buffer.alloc(32, 9);
  const aad = tokensAad('user-1', 'oura');

  it('encrypts and decrypts tokens with AES-256-GCM and a stored key id', () => {
    const tokens: OAuthTokens = {
      accessToken: 'access-secret',
      refreshToken: 'refresh-secret',
      providerUserId: 'provider-user',
      tokenType: 'Bearer',
      expiresAt: '2026-12-21T01:00:00.000Z',
      scope: 'read',
    };
    const encrypted = encryptTokens({ ...tokens, userId: 'user-1' } as OAuthTokens, key, aad);
    expect(encrypted.keyId).toBe(encryptionKeyId(key));
    expect(encrypted.encrypted).not.toContain('access-secret');
    expect(encrypted.encrypted).not.toContain('refresh-secret');
    expect(decryptTokens(encrypted.encrypted, encrypted.keyId, key, aad)).toEqual(tokens);
    expect(stripProviderUserId({ ...tokens, userId: 'user-1' })).toEqual(tokens);
    expect(stripProviderUserId({ accessToken: 'a', tokenType: 'Bearer' })).toEqual({
      accessToken: 'a',
      tokenType: 'Bearer',
    });

    expect(() => decryptTokens(encrypted.encrypted, encrypted.keyId, key, 'other-aad')).toThrow(
      /could not be decrypted/,
    );
    expect(() => decryptTokens(encrypted.encrypted, 'wrong-key-id', key, aad)).toThrow(
      /different key id/,
    );
    // Flip one bit of the decoded ciphertext: editing the base64url text can leave the bytes as they were.
    const [iv, tag, ciphertext = ''] = encrypted.encrypted.split('.');
    const bytes = Buffer.from(ciphertext, 'base64url');
    bytes.writeUInt8(bytes.readUInt8(0) ^ 1, 0);
    const tampered = [iv, tag, bytes.toString('base64url')].join('.');
    expect(() => decryptTokens(tampered, encrypted.keyId, key, aad)).toThrow(/decrypted|malformed/);
    expect(() => decryptTokens('only.two', encrypted.keyId, key, aad)).toThrow(/malformed/);
    expect(() => decryptTokens('a.b', encrypted.keyId, key, aad)).toThrow(/malformed/);
    expect(() => decryptTokens('a.b.c', encrypted.keyId, key, aad)).toThrow(/malformed/);
    expect(() => encryptionKeyId(Buffer.alloc(16))).toThrow(RangeError);

    const notJson = encryptCodeVerifier('not json', key, aad);
    expect(() => decryptTokens(notJson.encrypted, notJson.keyId, key, aad)).toThrow(
      /not valid JSON/,
    );
    const wrongShape = encryptCodeVerifier('{}', key, aad);
    expect(() => decryptTokens(wrongShape.encrypted, wrongShape.keyId, key, aad)).toThrow(
      /tokens are invalid/,
    );

    const verifier = encryptCodeVerifier('verifier-secret', key, aad);
    expect(decryptCodeVerifier(verifier.encrypted, verifier.keyId, key, aad)).toBe(
      'verifier-secret',
    );
    const empty = encryptCodeVerifier('', key, aad);
    expect(() => decryptCodeVerifier(empty.encrypted, empty.keyId, key, aad)).toThrow(/empty/);
    expect(oauthStateAad('user-1', 'oura')).toContain('oauth_state');
  });

  it('detects tokens that need refresh', () => {
    const now = new Date('2026-12-21T00:00:00.000Z');
    expect(tokenNeedsRefresh({ accessToken: 'a', tokenType: 'Bearer' }, now)).toBe(false);
    expect(
      tokenNeedsRefresh(
        { accessToken: 'a', tokenType: 'Bearer', expiresAt: '2026-12-21T00:05:00.000Z' },
        now,
      ),
    ).toBe(false);
    expect(
      tokenNeedsRefresh(
        { accessToken: 'a', tokenType: 'Bearer', expiresAt: '2026-12-21T00:00:30.000Z' },
        now,
      ),
    ).toBe(true);
    expect(
      tokenNeedsRefresh(
        { accessToken: 'a', tokenType: 'Bearer', expiresAt: '2026-12-20T23:59:00.000Z' },
        now,
      ),
    ).toBe(true);
    expect(
      tokenNeedsRefresh(
        { accessToken: 'a', tokenType: 'Bearer', expiresAt: '2026-13-99T99:99:99.000Z' },
        now,
      ),
    ).toBe(true);
  });

  it('builds the default provider adapter registry only from configured credentials', () => {
    const config = loadConfig({
      ...BASE_TEST_ENV,
      OURA_CLIENT_ID: 'oura-id',
      OURA_CLIENT_SECRET: 'oura-secret',
      WHOOP_CLIENT_ID: 'whoop-id',
      WHOOP_CLIENT_SECRET: 'whoop-secret',
      POLAR_CLIENT_ID: 'polar-id',
      POLAR_CLIENT_SECRET: 'polar-secret',
      WITHINGS_CLIENT_ID: 'withings-id',
      WITHINGS_CLIENT_SECRET: 'withings-secret',
      GOOGLE_HEALTH_CLIENT_ID: 'google-id',
      GOOGLE_HEALTH_CLIENT_SECRET: 'google-secret',
      GARMIN_CLIENT_ID: 'garmin-id',
      GARMIN_CLIENT_SECRET: 'garmin-secret',
      STRAVA_CLIENT_ID: 'strava-id',
      STRAVA_CLIENT_SECRET: 'strava-secret',
    });
    const registry = createDefaultProviderAdapterRegistry(config, {
      OURA_WEBHOOK_VERIFICATION_TOKEN: 'oura-verify',
      POLAR_WEBHOOK_SECRET: 'polar-webhook-secret',
      GARMIN_WEBHOOK_TOKEN: 'garmin-webhook-token',
      STRAVA_VERIFY_TOKEN: 'strava-verify-token',
    });
    expect(registry.has('oura')).toBe(true);
    expect(registry.get('oura')?.id).toBe('oura');
    expect(registry.get('polar')?.id).toBe('polar');
    expect(registry.get('garmin')?.id).toBe('garmin');
    expect(registry.get('strava')?.id).toBe('strava');
    expect(registry.get('nope' as ProviderId)).toBeNull();

    const blankEnv = createDefaultProviderAdapterRegistry(
      loadConfig({ ...BASE_TEST_ENV, OURA_CLIENT_ID: 'id', OURA_CLIENT_SECRET: 'secret' }),
      {},
    );
    expect(blankEnv.has('oura')).toBe(true);
    expect(blankEnv.has('whoop')).toBe(false);

    const empty = createDefaultProviderAdapterRegistry(loadConfig(BASE_TEST_ENV), {});
    expect(empty.has('oura')).toBe(false);
    expect(createProviderAdapterRegistry({}).has('oura')).toBe(false);
    expect(createProviderAdapterRegistry({ oura: createFakeAdapter('oura') }).has('oura')).toBe(
      true,
    );
    expect(isProviderId('oura')).toBe(true);
    expect(isProviderId('apple_health')).toBe(false);
    expect(providerIdFor('oura')).toBe('oura');
    expect(providerIdFor('manual')).toBeNull();
    expect(policyNoteFor('strava', null)).toBe(STRAVA_POLICY_NOTE);
    expect(policyNoteFor('garmin', null)).toContain('Garmin');
    expect(policyNoteFor('oura', null)).toBe('Not sent to AI unless you allow it.');
    expect(policyNoteFor('google_health', null)).toContain('operator');
    expect(policyNoteFor('apple_health', null)).toBe('Not sent to AI unless you allow it.');
    expect(policyNoteFor('manual', null)).toBe('Not sent to AI unless you allow it.');
  });
});
