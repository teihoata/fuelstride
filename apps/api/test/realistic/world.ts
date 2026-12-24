/**
 * The realistic person on a real app: signed up, with their data fed in through the Garmin adapter
 * and sync job and through `/v1/ingest/batch`. Used by the journey tests and the demo server.
 */
import { createGarminPersonalAdapter } from '@fuelstride/connectors';
import { localDateInTimeZone } from '@fuelstride/core';
import type { CoachAgent } from '@fuelstride/ai';
import { createFakeAiClient, type FakeAiClient } from '@fuelstride/ai/testing';

import type { AiKeyVerifier, AiProviderFactory } from '../../src/ai/service.js';
import { createMealJobHandlers } from '../../src/jobs/meals/index.js';
import { seedRecipeLibrary } from '../../src/jobs/meals/seed.js';
import { createPlanJobHandlers } from '../../src/jobs/plans/index.js';
import { JobRunner } from '../../src/jobs/runner.js';
import { createReceiptJobHandler, RECEIPT_JOB_KIND } from '../../src/routes/receipts.js';
import { createSyncJobHandlers } from '../../src/jobs/sync/index.js';
import { enqueueDueSyncs } from '../../src/jobs/sync/schedule.js';
import {
  apiRequest,
  createHarness,
  MutableClock,
  readJson,
  signUp,
  type SignedUpUser,
  type TestHarness,
} from '../harness.js';
import { buildPerson, PERSON_EMAIL, PERSON_PROFILE, type Person } from './person.js';
import { appleBatches, fakeGarmin, type FakeGarmin } from './providers.js';

/** The day the invented history ends: a Wednesday, three months after daylight saving began. */
export const TODAY = '2026-12-23';
/** 9 pm on that day in Auckland, after the day's sessions. */
export const NOW = '2026-12-23T08:00:00.000Z';

export interface WorldOptions {
  /** Days of history; 0 is a new person with none. */
  days?: number;
  garmin?: boolean;
  appleHealth?: boolean;
  /** The moment the history ends, as an instant. Defaults to {@link NOW}. */
  now?: string;
  /** Environment for the app. With it, AI calls go to the provider it names, not the fake. */
  aiEnv?: NodeJS.ProcessEnv;
  /** Sources the person shares with AI. */
  aiSources?: readonly string[];
  /** The coach; without one the coach is off unless `aiEnv` names a provider. */
  coachAgent?: CoachAgent;
  aiKeyVerifier?: AiKeyVerifier;
  aiFactory?: AiProviderFactory;
}

export interface World {
  harness: TestHarness;
  user: SignedUpUser;
  person: Person;
  clock: MutableClock;
  ai: FakeAiClient;
  garmin: FakeGarmin;
  adapter: ReturnType<typeof createGarminPersonalAdapter>;
  get: <T>(path: string, expected?: number) => Promise<T>;
  send: <T>(method: string, path: string, body?: unknown, expected?: number) => Promise<T>;
  runJobs: () => Promise<number>;
  close: () => Promise<void>;
}

export async function createWorld(options: WorldOptions = {}): Promise<World> {
  const now = options.now ?? NOW;
  const person = buildPerson({
    today: localDateInTimeZone(now, PERSON_PROFILE.timeZone),
    ...(options.days === undefined ? {} : { days: options.days }),
  });
  // A session later today has not happened yet.
  for (const day of person.days) {
    day.sessions = day.sessions.filter(
      (session) => Date.parse(session.start) + session.elapsedS * 1000 <= Date.parse(now),
    );
  }
  // Eight days ago, before last week's late uploads had reached Garmin.
  const clock = new MutableClock(Date.parse(now) - 8 * 86_400_000);
  const today = () => localDateInTimeZone(clock.now().toISOString(), PERSON_PROFILE.timeZone);
  const garmin = fakeGarmin(person, clock.now, today);
  const adapter = createGarminPersonalAdapter({
    fetch: garmin.fetch,
    sleep: () => Promise.resolve(),
    now: clock.now,
  });
  const ai = createFakeAiClient();
  const harness = await createHarness({
    adapters: { garmin: adapter },
    clock,
    ...(options.aiEnv === undefined ? { aiClient: ai } : { env: options.aiEnv }),
    rateLimits: { userMax: 100_000, ipMax: 100_000 },
    ...(options.coachAgent === undefined ? {} : { coachAgent: options.coachAgent }),
    ...(options.aiKeyVerifier === undefined ? {} : { aiKeyVerifier: options.aiKeyVerifier }),
    ...(options.aiFactory === undefined ? {} : { aiFactory: options.aiFactory }),
  });
  await seedRecipeLibrary(harness.db, clock.now());
  let user = await signUp(harness, PERSON_EMAIL);

  const send = async <T>(method: string, path: string, body?: unknown, expected?: number) => {
    const response = await apiRequest(harness.app, path, {
      method,
      token: user.accessToken,
      ...(body === undefined ? {} : { body }),
    });
    const ok = expected === undefined ? response.status < 300 : response.status === expected;
    if (!ok) {
      throw new Error(`${method} ${path}: ${String(response.status)} ${await response.text()}`);
    }
    return response.status === 204 ? (undefined as T) : await readJson<T>(response);
  };
  const runJobs = async () => {
    const runner = new JobRunner({
      db: harness.db,
      logger: harness.logger,
      handlers: new Map([
        ...createSyncJobHandlers(harness.deps),
        ...createPlanJobHandlers(harness.deps),
        ...createMealJobHandlers(harness.deps),
        [
          RECEIPT_JOB_KIND,
          createReceiptJobHandler(harness.db, (userId) => harness.deps.ai.clientForUser(userId)),
        ],
      ]),
      now: clock.now,
    });
    let ran = 0;
    while ((await runner.processNext()) !== null) ran += 1;
    return ran;
  };
  const sync = async () => {
    await enqueueDueSyncs(harness.db, ['garmin'], clock.now());
    return runJobs();
  };

  await send('PATCH', '/v1/me', PERSON_PROFILE);
  await send('PUT', '/v1/me/consent', {
    aiProcessing: true,
    aiSources: options.aiSources ?? ['garmin', 'apple_health'],
  });

  if (options.garmin !== false) {
    await send('PUT', '/v1/connections/garmin/key', { apiKey: 'invented-garmin-key-000' });
    // The history backfill: one 28-day slice a minute until there is nothing older.
    await runJobs();
    for (let slice = 0; slice < 8; slice += 1) {
      clock.advance(60_000);
      await sync();
    }
  }
  clock.set(now);
  // The access token has long expired.
  user = await signUpAgain(harness, user);
  if (options.garmin !== false) {
    for (let slice = 0; slice < 3; slice += 1) {
      await sync();
      clock.advance(60_000);
    }
    clock.set(now);
  }
  if (options.appleHealth !== false) {
    for (const batch of appleBatches(person, user.userId, { garminWorkouts: true })) {
      await send('POST', '/v1/ingest/batch', batch);
    }
  }

  return {
    harness,
    user,
    person,
    clock,
    ai,
    garmin,
    adapter,
    get: (path, expected) => send('GET', path, undefined, expected),
    send,
    runJobs,
    close: harness.close,
  };
}

async function signUpAgain(harness: TestHarness, user: SignedUpUser): Promise<SignedUpUser> {
  const response = await apiRequest(harness.app, '/v1/auth/refresh', {
    method: 'POST',
    body: { refreshToken: user.refreshToken },
  });
  const body = await readJson<{ accessToken: string; refreshToken: string }>(response);
  return { ...user, accessToken: body.accessToken, refreshToken: body.refreshToken };
}
