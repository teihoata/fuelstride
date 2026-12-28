import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';

import {
  createDataJobHandlers,
  PURGE_EXPIRED_RECORDS_JOB,
  scheduleDailyPurge,
} from '../src/data/jobs.js';
import { purgeExpiredRecords } from '../src/data/purge.js';
import { jobs, metricSamples, sleepSessions, workouts } from '../src/db/schema.js';
import { JobRunner, enqueueJob } from '../src/jobs/runner.js';
import { createHarness, signUp, type SignedUpUser, type TestHarness } from './harness.js';
import { ingestOk, makeSample, makeSleep, makeWorkout } from './health-fixtures.js';

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

describe('source retention purge', () => {
  let harness: TestHarness;
  let user: SignedUpUser;

  beforeEach(async () => {
    harness = await createHarness();
    user = await signUp(harness);
    await ingestOk(harness, user.accessToken, {
      workouts: [
        makeWorkout(user.userId, {
          n: 1,
          source: 'strava',
          sourceRecordId: 'strava-old',
          startTime: '2026-12-10T06:00:00Z',
          endTime: '2026-12-10T06:45:00Z',
        }),
        makeWorkout(user.userId, {
          n: 2,
          source: 'strava',
          sourceRecordId: 'strava-recent',
          startTime: '2026-12-20T06:00:00Z',
          endTime: '2026-12-20T06:45:00Z',
        }),
        makeWorkout(user.userId, {
          n: 3,
          source: 'garmin',
          sourceRecordId: 'garmin-old',
          startTime: '2026-12-01T06:00:00Z',
          endTime: '2026-12-01T06:45:00Z',
        }),
      ],
      samples: [
        makeSample(user.userId, {
          n: 4,
          source: 'strava',
          sourceRecordId: 'strava-sample-old',
          startTime: '2026-12-10T06:00:00Z',
          endTime: '2026-12-10T07:00:00Z',
        }),
        makeSample(user.userId, {
          n: 5,
          source: 'garmin',
          sourceRecordId: 'garmin-sample-old',
          startTime: '2026-12-10T06:00:00Z',
          endTime: '2026-12-10T07:00:00Z',
        }),
      ],
      sleep: [
        makeSleep(user.userId, {
          n: 6,
          source: 'strava',
          sourceRecordId: 'strava-sleep-old',
          startTime: '2026-12-10T12:00:00Z',
          endTime: '2026-12-10T20:00:00Z',
        }),
        makeSleep(user.userId, {
          n: 7,
          source: 'strava',
          sourceRecordId: 'strava-sleep-recent',
          startTime: '2026-12-20T12:00:00Z',
          endTime: '2026-12-20T20:00:00Z',
        }),
      ],
    });
  });

  afterEach(async () => {
    await harness.close();
  });

  it('deletes only Strava rows older than seven days', async () => {
    const result = await purgeExpiredRecords(harness.db, new Date('2026-12-21T00:00:00Z'));
    expect(result).toEqual({ workouts: 1, samples: 1, sleep: 1, total: 3 });

    const remainingWorkouts = await harness.db
      .select({ id: workouts.id, sourceRecordId: workouts.sourceRecordId })
      .from(workouts);
    expect(remainingWorkouts.map((row) => row.sourceRecordId).sort()).toEqual([
      'garmin-old',
      'strava-recent',
    ]);
    const remainingSamples = await harness.db.select().from(metricSamples);
    expect(remainingSamples.map((row) => row.sourceRecordId)).toEqual(['garmin-sample-old']);
    const remainingSleep = await harness.db.select().from(sleepSessions);
    expect(remainingSleep.map((row) => row.sourceRecordId)).toEqual(['strava-sleep-recent']);

    const again = await purgeExpiredRecords(harness.db, new Date('2026-12-21T00:00:00Z'));
    expect(again).toEqual({ workouts: 0, samples: 0, sleep: 0, total: 0 });
  });

  it('runs as a typed background job through the job runner', async () => {
    const runner = new JobRunner({
      db: harness.db,
      logger: harness.logger,
      handlers: createDataJobHandlers(harness.db),
      now: harness.clock.now,
    });
    const jobId = await enqueueJob(
      harness.db,
      { kind: PURGE_EXPIRED_RECORDS_JOB, payload: {} },
      new Date('2026-12-21T00:00:00Z'),
    );
    harness.clock.set('2026-12-21T00:00:00Z');
    const finished = await runner.processNext();
    expect(finished?.id).toBe(jobId);
    expect(finished?.status).toBe('succeeded');
    expect(finished?.result).toEqual({ workouts: 1, samples: 1, sleep: 1, total: 3 });
  });

  it('queues one purge soon after start, however often the server restarts', async () => {
    const purgeJobs = () =>
      harness.db.select().from(jobs).where(eq(jobs.kind, PURGE_EXPIRED_RECORDS_JOB));
    const start = async (): Promise<void> => {
      const stop = scheduleDailyPurge({ db: harness.db, logger: harness.logger, startDelayMs: 1 });
      await wait(100);
      stop();
    };
    await start();
    expect(await purgeJobs()).toHaveLength(1);
    await start();
    // A finished purge from moments ago counts too.
    await harness.db.update(jobs).set({ status: 'succeeded' });
    await start();
    expect(await purgeJobs()).toHaveLength(1);
    // An old one does not.
    await harness.db.update(jobs).set({ createdAt: new Date(Date.now() - 2 * 3_600_000) });
    await start();
    expect(await purgeJobs()).toHaveLength(2);
  });

  it('schedules daily purge jobs and stops cleanly', async () => {
    const before = await harness.db
      .select()
      .from(jobs)
      .where(eq(jobs.kind, PURGE_EXPIRED_RECORDS_JOB));
    const stop = scheduleDailyPurge({
      db: harness.db,
      logger: harness.logger,
      intervalMs: 10,
    });
    await wait(35);
    stop();
    const after = await harness.db
      .select()
      .from(jobs)
      .where(eq(jobs.kind, PURGE_EXPIRED_RECORDS_JOB));
    expect(after.length).toBeGreaterThan(before.length);
    await wait(25);
    const afterStop = await harness.db
      .select()
      .from(jobs)
      .where(eq(jobs.kind, PURGE_EXPIRED_RECORDS_JOB));
    expect(afterStop.length).toBe(after.length);
  });
});
