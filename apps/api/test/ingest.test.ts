import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { metricSamples, sleepSessions, workouts } from '../src/db/schema.js';
import {
  apiRequest,
  createHarness,
  readJson,
  signUp,
  type SignedUpUser,
  type TestHarness,
} from './harness.js';
import { id, ingestOk, makeSample, makeSleep, makeWorkout, postBatch } from './health-fixtures.js';

interface ErrorBody {
  error: { code: string; message: string; details?: unknown };
}

interface WorkoutBody {
  id: string;
  source: string;
  sourceRecordId: string;
  distanceM?: number;
  notes?: string;
  avgHr?: number;
}

interface PageBody<T> {
  items: T[];
  nextCursor: string | null;
}

function workoutFixture(userId: string, n: number, sourceRecordId: string) {
  return makeWorkout(userId, {
    n,
    source: 'garmin',
    sourceRecordId,
    distanceM: 10000,
    avgHr: 150,
  });
}

describe('POST /v1/ingest/batch', () => {
  let harness: TestHarness;
  let user: SignedUpUser;

  beforeEach(async () => {
    harness = await createHarness();
    user = await signUp(harness);
  });

  afterEach(async () => {
    await harness.close();
  });

  it('upserts workouts, samples and sleep idempotently', async () => {
    const workout = workoutFixture(user.userId, 1, 'garmin-1');
    const sample = makeSample(user.userId, { n: 2 });
    const sleep = makeSleep(user.userId, { n: 3 });
    const batch = { workouts: [workout], samples: [sample], sleep: [sleep] };

    const first = await ingestOk(harness, user.accessToken, batch);
    expect(first).toEqual({ workouts: 1, samples: 1, sleep: 1 });
    const second = await ingestOk(harness, user.accessToken, batch);
    expect(second).toEqual({ workouts: 1, samples: 1, sleep: 1 });

    const workoutsInDb = await harness.db.select().from(workouts);
    const samplesInDb = await harness.db.select().from(metricSamples);
    const sleepInDb = await harness.db.select().from(sleepSessions);
    expect(workoutsInDb).toHaveLength(1);
    expect(samplesInDb).toHaveLength(1);
    expect(sleepInDb).toHaveLength(1);
    expect(workoutsInDb[0]).toMatchObject({
      id: workout.id,
      sourceRecordId: 'garmin-1',
      userId: user.userId,
    });

    const list = await apiRequest(harness.app, '/v1/workouts', { token: user.accessToken });
    const page = await readJson<PageBody<WorkoutBody>>(list);
    expect(page.items).toHaveLength(1);
    expect(page.items[0]).toMatchObject({ id: workout.id, source: 'garmin' });
  });

  it('updates an existing record on the same source key and keeps its original id', async () => {
    await ingestOk(harness, user.accessToken, {
      workouts: [workoutFixture(user.userId, 1, 'garmin-1')],
    });
    const updated = makeWorkout(user.userId, {
      n: 99,
      source: 'garmin',
      sourceRecordId: 'garmin-1',
      distanceM: 12000,
      notes: 'Felt good',
    });
    const counts = await ingestOk(harness, user.accessToken, { workouts: [updated] });
    expect(counts).toEqual({ workouts: 1, samples: 0, sleep: 0 });

    const rows = await harness.db.select().from(workouts);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.id).toBe(id(1));
    expect(rows[0]?.distanceM).toBe(12000);
    expect(rows[0]?.notes).toBe('Felt good');

    const cleared = makeWorkout(user.userId, {
      n: 100,
      source: 'garmin',
      sourceRecordId: 'garmin-1',
      distanceM: 12500,
    });
    await ingestOk(harness, user.accessToken, { workouts: [cleared] });
    const afterClear = await harness.db.select().from(workouts);
    expect(afterClear).toHaveLength(1);
    expect(afterClear[0]?.id).toBe(id(1));
    expect(afterClear[0]?.distanceM).toBe(12500);
    expect(afterClear[0]?.notes).toBeNull();
  });

  it('deduplicates repeated records within one batch and counts the stored records', async () => {
    const first = workoutFixture(user.userId, 1, 'garmin-1');
    const second = makeWorkout(user.userId, {
      n: 2,
      source: 'garmin',
      sourceRecordId: 'garmin-1',
      distanceM: 13000,
    });
    const counts = await ingestOk(harness, user.accessToken, { workouts: [first, second] });
    expect(counts.workouts).toBe(1);
    const rows = await harness.db.select().from(workouts);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.distanceM).toBe(13000);
  });

  it('honours deletions for workouts, samples and sleep for the signed-in user only', async () => {
    await ingestOk(harness, user.accessToken, {
      workouts: [
        workoutFixture(user.userId, 1, 'shared-record'),
        makeWorkout(user.userId, {
          n: 2,
          source: 'file_import',
          sourceRecordId: 'kept-record',
        }),
      ],
      samples: [
        makeSample(user.userId, { n: 3, source: 'oura', sourceRecordId: 'oura-1' }),
        makeSample(user.userId, {
          n: 4,
          source: 'apple_health',
          sourceRecordId: 'oura-1',
        }),
        makeSample(user.userId, { n: 7, source: 'oura', sourceRecordId: 'kept-sample' }),
      ],
      sleep: [
        makeSleep(user.userId, { n: 5, source: 'oura', sourceRecordId: 'sleep-1' }),
        makeSleep(user.userId, { n: 6, source: 'apple_health', sourceRecordId: 'sleep-1' }),
        makeSleep(user.userId, { n: 8, source: 'oura', sourceRecordId: 'kept-sleep' }),
      ],
    });
    const other = await signUp(harness, 'other@example.test');
    await ingestOk(harness, other.accessToken, {
      workouts: [workoutFixture(other.userId, 10, 'shared-record')],
    });

    const counts = await ingestOk(harness, user.accessToken, {
      deletions: [
        { kind: 'workout', sourceRecordId: 'shared-record' },
        { kind: 'sample', sourceRecordId: 'oura-1' },
        { kind: 'sleep', sourceRecordId: 'sleep-1' },
      ],
    });
    expect(counts).toEqual({ workouts: 0, samples: 0, sleep: 0 });

    const workoutRows = await harness.db.select().from(workouts);
    const sampleRows = await harness.db.select().from(metricSamples);
    const sleepRows = await harness.db.select().from(sleepSessions);
    expect(
      workoutRows.filter((row) => row.userId === user.userId).map((row) => row.sourceRecordId),
    ).toEqual(['kept-record']);
    expect(workoutRows.some((row) => row.userId === other.userId)).toBe(true);
    expect(sampleRows.map((row) => row.sourceRecordId)).toEqual(['kept-sample']);
    expect(sleepRows.map((row) => row.sourceRecordId)).toEqual(['kept-sleep']);

    const deletedAgain = await ingestOk(harness, user.accessToken, {
      deletions: [{ kind: 'workout', sourceRecordId: 'shared-record' }],
    });
    expect(deletedAgain).toEqual({ workouts: 0, samples: 0, sleep: 0 });
  });

  it('is idempotent with an Idempotency-Key and rejects reuse with a different body', async () => {
    const workout = workoutFixture(user.userId, 1, 'garmin-1');
    const headers = { 'idempotency-key': 'batch-0001' };
    const first = await postBatch(harness, user.accessToken, { workouts: [workout] }, headers);
    expect(first.status).toBe(200);
    const firstBody = await readJson<{ workouts: number }>(first);
    expect(firstBody).toEqual({ workouts: 1, samples: 0, sleep: 0 });

    const replay = await postBatch(harness, user.accessToken, { workouts: [workout] }, headers);
    expect(replay.status).toBe(200);
    await expect(readJson(replay)).resolves.toEqual({ workouts: 1, samples: 0, sleep: 0 });

    const different = await postBatch(
      harness,
      user.accessToken,
      { workouts: [workoutFixture(user.userId, 2, 'garmin-2')] },
      headers,
    );
    expect(different.status).toBe(400);
    const body = await readJson<ErrorBody>(different);
    expect(body.error.code).toBe('validation_error');
    expect(body.error.message).toContain('Idempotency-Key');

    const rows = await harness.db.select().from(workouts);
    expect(rows).toHaveLength(1);
  });

  it('keys idempotency per user and validates the header', async () => {
    const other = await signUp(harness, 'other@example.test');
    const headers = { 'idempotency-key': 'same-key' };
    const yours = await postBatch(
      harness,
      user.accessToken,
      { workouts: [workoutFixture(user.userId, 1, 'garmin-1')] },
      headers,
    );
    expect(yours.status).toBe(200);
    const theirs = await postBatch(
      harness,
      other.accessToken,
      { workouts: [workoutFixture(other.userId, 2, 'garmin-1')] },
      headers,
    );
    expect(theirs.status).toBe(200);

    const emptyKey = await postBatch(harness, user.accessToken, {
      workouts: [workoutFixture(user.userId, 3, 'garmin-3')],
    });
    expect(emptyKey.status).toBe(200);

    const blank = await postBatch(
      harness,
      user.accessToken,
      { workouts: [workoutFixture(user.userId, 4, 'garmin-4')] },
      { 'idempotency-key': '   ' },
    );
    expect(blank.status).toBe(400);
    const blankBody = await readJson<ErrorBody>(blank);
    expect(blankBody.error.code).toBe('validation_error');

    const tooLong = await postBatch(
      harness,
      user.accessToken,
      { workouts: [workoutFixture(user.userId, 5, 'garmin-5')] },
      { 'idempotency-key': 'k'.repeat(256) },
    );
    expect(tooLong.status).toBe(400);
  });

  it('rejects records that belong to another user', async () => {
    const other = await signUp(harness, 'other@example.test');
    const spoofed = await postBatch(harness, user.accessToken, {
      workouts: [workoutFixture(other.userId, 1, 'garmin-1')],
      samples: [makeSample(other.userId, { n: 2 })],
      sleep: [makeSleep(other.userId, { n: 3 })],
    });
    expect(spoofed.status).toBe(400);
    const body = await readJson<ErrorBody>(spoofed);
    expect(body.error.code).toBe('validation_error');
    expect(await harness.db.select().from(workouts)).toHaveLength(0);
    expect(await harness.db.select().from(metricSamples)).toHaveLength(0);
    expect(await harness.db.select().from(sleepSessions)).toHaveLength(0);
  });

  it('rejects empty, oversized and malformed batches', async () => {
    const empty = await postBatch(harness, user.accessToken, {});
    expect(empty.status).toBe(400);

    const tooMany = await postBatch(harness, user.accessToken, {
      workouts: Array.from({ length: 300 }, (_, index) =>
        workoutFixture(user.userId, index + 1, `garmin-${String(index)}`),
      ),
      samples: Array.from({ length: 201 }, (_, index) =>
        makeSample(user.userId, { n: index + 1000 }),
      ),
    });
    expect(tooMany.status).toBe(400);
    const body = await readJson<ErrorBody>(tooMany);
    expect(body.error.code).toBe('validation_error');

    const wrongType = await postBatch(harness, user.accessToken, {
      workouts: [{ ...workoutFixture(user.userId, 1, 'garmin-1'), sport: 'flying' as never }],
    });
    expect(wrongType.status).toBe(400);

    const invalidDeletion = await postBatch(harness, user.accessToken, {
      deletions: [{ kind: 'nap' as never, sourceRecordId: 'x' }],
    });
    expect(invalidDeletion.status).toBe(400);
  });

  it('requires auth and rate limits per user', async () => {
    const noAuth = await apiRequest(harness.app, '/v1/ingest/batch', {
      method: 'POST',
      body: { workouts: [workoutFixture(user.userId, 1, 'garmin-1')] },
    });
    expect(noAuth.status).toBe(401);

    const other = await createHarness({ rateLimits: { userMax: 1, ipMax: 100 } });
    try {
      const otherUser = await signUp(other);
      const first = await postBatch(other, otherUser.accessToken, {
        workouts: [workoutFixture(otherUser.userId, 1, 'garmin-1')],
      });
      expect(first.status).toBe(200);
      const second = await postBatch(other, otherUser.accessToken, {
        workouts: [workoutFixture(otherUser.userId, 2, 'garmin-2')],
      });
      expect(second.status).toBe(429);
    } finally {
      await other.close();
    }
  });
});
