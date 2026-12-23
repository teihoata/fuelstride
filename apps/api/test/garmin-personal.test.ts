import { createGarminPersonalAdapter, type FetchLike } from '@fuelstride/connectors';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { loadConfig } from '../src/config.js';
import { connections, consents, jobs, sleepSessions, workouts } from '../src/db/schema.js';
import { JobRunner } from '../src/jobs/runner.js';
import { createSyncJobHandlers } from '../src/jobs/sync/index.js';
import { createDefaultProviderAdapterRegistry, keyProviders } from '../src/jobs/sync/providers.js';
import { enqueueDueSyncs, retryDelayMs, SYNC_INTERVAL_MS } from '../src/jobs/sync/schedule.js';
import {
  apiRequest,
  BASE_TEST_ENV,
  createHarness,
  MutableClock,
  readJson,
  signUp,
  type SignedUpUser,
  type TestHarness,
} from './harness.js';

const KEY = 'invented-garmin-key-secret-000';
const SECOND_KEY = 'invented-garmin-key-secret-111';
const HOUR = 3_600_000;

interface Garmin {
  fetch: FetchLike;
  paths: string[];
  /** Status for the key exchange. */
  exchange: number;
  /** Runs once, while the next key exchange is waiting for its answer. */
  duringExchange?: () => Promise<unknown>;
  /** Status for every data request. */
  data: number;
  activities: unknown[];
}

function fakeGarmin(clock: MutableClock): Garmin {
  const garmin: Garmin = {
    paths: [],
    exchange: 200,
    data: 200,
    activities: [
      {
        activityId: 1,
        startTimeGMT: '2026-12-19 18:00:00',
        duration: 1800,
        activityType: { typeKey: 'running' },
      },
    ],
    fetch: (input) => {
      const url = new URL(input instanceof Request ? input.url : input.toString());
      garmin.paths.push(url.pathname);
      const refused = (status: number) =>
        Promise.resolve(
          new Response(`${KEY} refused`, { status, headers: { 'retry-after': '7200' } }),
        );
      if (url.pathname.endsWith('/token')) {
        if (garmin.exchange !== 200) return refused(garmin.exchange);
        const exp = Math.floor(clock.now().getTime() / 1000) + 86_400;
        const claims = Buffer.from(JSON.stringify({ exp })).toString('base64url');
        const during = garmin.duringExchange;
        delete garmin.duringExchange;
        return Promise.resolve(during?.()).then(() => new Response(`header.${claims}.signature`));
      }
      if (garmin.data !== 200) return refused(garmin.data);
      if (url.pathname.includes('activitylist')) {
        return Promise.resolve(Response.json(garmin.activities));
      }
      if (url.pathname.includes('dailySleep')) return Promise.resolve(Response.json([]));
      if (url.pathname.includes('maxmet')) return Promise.resolve(Response.json([]));
      return Promise.resolve(Response.json({}));
    },
  };
  return garmin;
}

interface ConnectionBody {
  provider: string;
  status: string;
  available: boolean;
  connectMethod: string;
  policyNote: string | null;
}

describe('Garmin personal key', () => {
  let harness: TestHarness;
  let user: SignedUpUser;
  let garmin: Garmin;
  let clock: MutableClock;

  beforeEach(async () => {
    clock = new MutableClock();
    garmin = fakeGarmin(clock);
    const adapter = createGarminPersonalAdapter({
      fetch: garmin.fetch,
      sleep: () => Promise.resolve(),
      now: clock.now,
    });
    harness = await createHarness({ adapters: { garmin: adapter }, clock });
    user = await signUp(harness);
  });

  afterEach(async () => {
    await harness.close();
  });

  async function putKey(apiKey: string, provider = 'garmin'): Promise<Response> {
    return apiRequest(harness.app, `/v1/connections/${provider}/key`, {
      method: 'PUT',
      token: user.accessToken,
      body: { apiKey },
    });
  }

  async function runJobs(): Promise<number> {
    const runner = new JobRunner({
      db: harness.db,
      logger: harness.logger,
      handlers: createSyncJobHandlers(harness.deps),
      now: clock.now,
    });
    let ran = 0;
    while ((await runner.processNext()) !== null) ran += 1;
    return ran;
  }

  async function sync(): Promise<number> {
    await enqueueDueSyncs(harness.db, ['garmin'], clock.now());
    return runJobs();
  }

  /** Syncs a minute apart until all history has been read. */
  async function readHistory(): Promise<number> {
    let slices = await runJobs();
    for (let minute = 0; minute < 10; minute += 1) {
      clock.advance(60_000);
      slices += await sync();
    }
    return slices;
  }

  async function row() {
    const [found] = await harness.db.select().from(connections);
    return found;
  }

  async function listed(): Promise<ConnectionBody | undefined> {
    const response = await apiRequest(harness.app, '/v1/connections', { token: user.accessToken });
    const body = await readJson<{ items: ConnectionBody[] }>(response);
    return body.items.find((item) => item.provider === 'garmin');
  }

  async function everythingStored(): Promise<string> {
    return JSON.stringify([
      await harness.db.select().from(connections),
      await harness.db.select().from(jobs),
      harness.logs,
    ]);
  }

  it('offers a key, checks it, stores it encrypted and never returns it', async () => {
    expect(await listed()).toMatchObject({ connectMethod: 'api_key', available: true });
    const response = await putKey(`  ${KEY}\n`);
    expect(response.status).toBe(200);
    const text = await response.text();
    expect(text).toContain('"status":"connected"');
    expect(text).not.toContain(KEY);
    expect(await everythingStored()).not.toContain(KEY);
    expect(await everythingStored()).not.toContain('header.');
    expect(await harness.db.select().from(consents)).toEqual(
      expect.not.arrayContaining([expect.objectContaining({ aiProcessing: true })]),
    );
    const exported = await apiRequest(harness.app, '/v1/me/export', { token: user.accessToken });
    expect(await exported.text()).not.toContain(KEY);
  });

  it.each([
    [401, 400, 'validation_error'],
    [429, 502, 'upstream_error'],
    [503, 502, 'upstream_error'],
  ])('saves nothing when Garmin answers the check with %i', async (answer, status, code) => {
    garmin.exchange = answer;
    const response = await putKey(KEY);
    expect(response.status).toBe(status);
    const text = await response.text();
    expect(text).toContain(code);
    expect(text).not.toContain(KEY);
    expect(await row()).toBeUndefined();
    expect(await everythingStored()).not.toContain(KEY);
  });

  it('refuses a key for a source that takes none, and the sign-in route for Garmin', async () => {
    for (const provider of ['oura', 'apple_health']) {
      expect((await putKey(KEY, provider)).status).toBe(503);
    }
    const start = await apiRequest(harness.app, '/v1/connections/garmin/start', {
      method: 'POST',
      token: user.accessToken,
    });
    expect(start.status).toBe(503);
  });

  it('reads all history a slice at a time, then syncs every three hours', async () => {
    await putKey(KEY);
    expect(await readHistory()).toBe(7);
    expect(await harness.db.select().from(workouts)).toHaveLength(1);
    expect((await row())?.lastSyncedAt).not.toBeNull();
    clock.advance(SYNC_INTERVAL_MS);
    expect(await sync()).toBe(1);
  });

  it('removes a workout that was deleted on Garmin', async () => {
    await putKey(KEY);
    await readHistory();
    garmin.activities = [];
    clock.advance(SYNC_INTERVAL_MS);
    await sync();
    expect(await harness.db.select().from(workouts)).toHaveLength(0);
  });

  it('waits as long as Garmin asks, and keeps its place', async () => {
    await putKey(KEY);
    garmin.data = 429;
    await runJobs();
    const failed = await row();
    expect(failed).toMatchObject({ status: 'connected', cursor: null, syncFailures: 1 });
    expect(failed?.nextSyncAt?.getTime()).toBe(clock.now().getTime() + 2 * HOUR);
    clock.advance(HOUR);
    expect(await sync()).toBe(0);
    garmin.data = 200;
    clock.advance(HOUR);
    expect(await sync()).toBe(1);
    expect((await row())?.syncFailures).toBe(0);
    expect(await everythingStored()).not.toContain(KEY);
  });

  it('renews the token a day later without the person', async () => {
    await putKey(KEY);
    await runJobs();
    garmin.paths.length = 0;
    clock.advance(24 * HOUR);
    await sync();
    expect(garmin.paths.filter((path) => path.endsWith('/token'))).toHaveLength(1);
    expect((await row())?.status).toBe('connected');
  });

  it('keeps a new key saved while the old one was being renewed', async () => {
    await putKey(KEY);
    await runJobs();
    clock.advance(24 * HOUR);
    user = await signUp(harness);
    let saved: string | undefined;
    garmin.duringExchange = async () => {
      expect((await putKey(SECOND_KEY)).status).toBe(200);
      saved = (await row())?.encryptedTokens;
    };
    await sync();
    expect(saved).toBeDefined();
    expect((await row())?.encryptedTokens).toBe(saved);
    expect((await row())?.status).toBe('connected');
  });

  it('asks for a new key once it stops working, and keeps data and place with the new one', async () => {
    await putKey(KEY);
    await runJobs();
    const before = await row();
    garmin.data = 401;
    garmin.exchange = 401;
    clock.advance(SYNC_INTERVAL_MS);
    await sync();
    // The session that signed in has run out by now.
    user = await signUp(harness);
    expect(await listed()).toMatchObject({ status: 'needs_reauth' });
    expect(await sync()).toBe(0);
    garmin.data = 200;
    garmin.exchange = 200;
    expect((await putKey(SECOND_KEY)).status).toBe(200);
    expect((await row())?.cursor).toBe(before?.cursor);
    expect(await harness.db.select().from(workouts)).toHaveLength(1);
  });

  it('removes the key and the data on disconnect and on account deletion', async () => {
    await putKey(KEY);
    await runJobs();
    const gone = await apiRequest(harness.app, '/v1/connections/garmin', {
      method: 'DELETE',
      token: user.accessToken,
    });
    expect(gone.status).toBe(204);
    expect(await row()).toBeUndefined();
    expect(await harness.db.select().from(workouts)).toHaveLength(0);
    expect(await harness.db.select().from(sleepSessions)).toHaveLength(0);

    await putKey(KEY);
    await apiRequest(harness.app, '/v1/me', { method: 'DELETE', token: user.accessToken });
    expect(
      await harness.db.select().from(connections).where(eq(connections.userId, user.userId)),
    ).toHaveLength(0);
  });
});

describe('Garmin personal key switch', () => {
  const env = { ...BASE_TEST_ENV };

  it('is off by default and empty counts as off', () => {
    for (const value of [undefined, '', 'false']) {
      const config = loadConfig({ ...env, GARMIN_PERSONAL_API_ENABLED: value });
      expect(config.garminPersonalApi).toBe(false);
      expect(keyProviders(createDefaultProviderAdapterRegistry(config, {}))).toEqual([]);
    }
  });

  it('connects Garmin by key when on, over business credentials', () => {
    const config = loadConfig({
      ...env,
      GARMIN_PERSONAL_API_ENABLED: 'true',
      GARMIN_CLIENT_ID: 'id',
      GARMIN_CLIENT_SECRET: 'secret',
    });
    expect(keyProviders(createDefaultProviderAdapterRegistry(config, {}))).toEqual(['garmin']);
  });

  it('backs off from a quarter hour to six hours', () => {
    expect(retryDelayMs(1, undefined)).toBe(HOUR / 4);
    expect(retryDelayMs(3, undefined)).toBe(HOUR);
    expect(retryDelayMs(20, undefined)).toBe(6 * HOUR);
    expect(retryDelayMs(1, 86_400)).toBe(24 * HOUR);
  });
});
