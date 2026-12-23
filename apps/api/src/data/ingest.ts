import { createHash } from 'node:crypto';

import type { IngestDeletion, MetricSample, SleepSession, Workout } from '@fuelstride/core';
import { and, eq, sql } from 'drizzle-orm';

import { uuidv7 } from '../crypto.js';
import type { Database } from '../db/client.js';
import { ingestIdempotencyKeys, metricSamples, sleepSessions, workouts } from '../db/schema.js';
import { ApiError } from '../errors.js';
import { matchWorkoutsToPlanned } from '../jobs/plans/matching.js';

export interface IngestBatchCounts {
  workouts: number;
  samples: number;
  sleep: number;
}

export interface IngestBatchInput {
  userId: string;
  body: {
    workouts?: readonly Workout[] | undefined;
    samples?: readonly MetricSample[] | undefined;
    sleep?: readonly SleepSession[] | undefined;
    deletions?: readonly IngestDeletion[] | undefined;
  };
  idempotencyKey?: string | undefined;
  now: Date;
}

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (typeof value !== 'object' || value === null) return value;
  const result: Record<string, unknown> = {};
  const entries = Object.entries(value).sort(([a], [b]) => a.localeCompare(b));
  for (const [key, child] of entries) {
    if (child !== undefined) result[key] = canonical(child);
  }
  return result;
}

/** Stable SHA-256 hash of a request body used to bind an idempotency key to its payload. */
export function hashIngestBody(body: unknown): string {
  return createHash('sha256')
    .update(JSON.stringify(canonical(body)))
    .digest('hex');
}

function assertOwnedByUser(
  records: readonly { userId: string }[],
  userId: string,
  kind: string,
): void {
  for (const record of records) {
    if (record.userId !== userId) {
      throw new ApiError('validation_error', `${kind} records must belong to the signed-in user.`, [
        { source: 'body', path: `${kind}.userId`, code: 'invalid_value', message: 'Wrong user' },
      ]);
    }
  }
}

function uniqueBySourceKey<T extends { source: string; sourceRecordId: string }>(
  records: readonly T[],
): T[] {
  const byKey = new Map<string, T>();
  for (const record of records) {
    byKey.set(`${record.source}\u0000${record.sourceRecordId}`, record);
  }
  return [...byKey.values()];
}

export async function upsertWorkouts(
  db: Database,
  userId: string,
  input: readonly Workout[],
  now: Date,
): Promise<number> {
  const records = uniqueBySourceKey(input);
  if (records.length === 0) return 0;
  assertOwnedByUser(records, userId, 'workouts');
  const stored = await db
    .insert(workouts)
    .values(
      records.map((workout) => ({
        id: workout.id,
        userId,
        source: workout.source,
        sourceRecordId: workout.sourceRecordId,
        originApp: workout.originApp ?? null,
        originDevice: workout.originDevice ?? null,
        sport: workout.sport,
        startTime: new Date(workout.startTime),
        endTime: new Date(workout.endTime),
        durationS: workout.durationS,
        movingS: workout.movingS ?? null,
        distanceM: workout.distanceM === 0 ? null : (workout.distanceM ?? null),
        elevationGainM: workout.elevationGainM ?? null,
        energyKJ: workout.energyKJ ?? null,
        avgHr: workout.avgHr ?? null,
        maxHr: workout.maxHr ?? null,
        avgPowerW: workout.avgPowerW ?? null,
        normPowerW: workout.normPowerW ?? null,
        avgCadence: workout.avgCadence ?? null,
        hrZoneSeconds: workout.hrZoneSeconds ?? null,
        rpe: workout.rpe ?? null,
        load: workout.load ?? null,
        notes: workout.notes ?? null,
        createdAt: now,
        updatedAt: now,
      })),
    )
    .onConflictDoUpdate({
      target: [workouts.userId, workouts.source, workouts.sourceRecordId],
      set: {
        originApp: sql`excluded.origin_app`,
        originDevice: sql`excluded.origin_device`,
        sport: sql`excluded.sport`,
        startTime: sql`excluded.start_time`,
        endTime: sql`excluded.end_time`,
        durationS: sql`excluded.duration_s`,
        movingS: sql`excluded.moving_s`,
        distanceM: sql`excluded.distance_m`,
        elevationGainM: sql`excluded.elevation_gain_m`,
        energyKJ: sql`excluded.energy_kj`,
        avgHr: sql`excluded.avg_hr`,
        maxHr: sql`excluded.max_hr`,
        avgPowerW: sql`excluded.avg_power_w`,
        normPowerW: sql`excluded.norm_power_w`,
        avgCadence: sql`excluded.avg_cadence`,
        hrZoneSeconds: sql`excluded.hr_zone_seconds`,
        rpe: sql`excluded.rpe`,
        load: sql`excluded.load`,
        notes: sql`excluded.notes`,
        updatedAt: now,
      },
    })
    .returning({ id: workouts.id, sport: workouts.sport, startTime: workouts.startTime });
  await matchWorkoutsToPlanned(db, userId, stored, now);
  return records.length;
}

export async function upsertSamples(
  db: Database,
  userId: string,
  input: readonly MetricSample[],
  now: Date,
): Promise<number> {
  const records = uniqueBySourceKey(input);
  if (records.length === 0) return 0;
  assertOwnedByUser(records, userId, 'samples');
  await db
    .insert(metricSamples)
    .values(
      records.map((sample) => ({
        id: sample.id,
        userId,
        source: sample.source,
        sourceRecordId: sample.sourceRecordId,
        type: sample.type,
        value: sample.value,
        startTime: new Date(sample.startTime),
        endTime: new Date(sample.endTime),
        createdAt: now,
        updatedAt: now,
      })),
    )
    .onConflictDoUpdate({
      target: [metricSamples.userId, metricSamples.source, metricSamples.sourceRecordId],
      set: {
        type: sql`excluded.type`,
        value: sql`excluded.value`,
        startTime: sql`excluded.start_time`,
        endTime: sql`excluded.end_time`,
        updatedAt: now,
      },
    });
  return records.length;
}

export async function upsertSleepSessions(
  db: Database,
  userId: string,
  input: readonly SleepSession[],
  now: Date,
): Promise<number> {
  const records = uniqueBySourceKey(input);
  if (records.length === 0) return 0;
  assertOwnedByUser(records, userId, 'sleep');
  await db
    .insert(sleepSessions)
    .values(
      records.map((session) => ({
        id: session.id,
        userId,
        source: session.source,
        sourceRecordId: session.sourceRecordId,
        startTime: new Date(session.startTime),
        endTime: new Date(session.endTime),
        stagesS: session.stagesS ?? null,
        efficiencyPct: session.efficiencyPct ?? null,
        createdAt: now,
        updatedAt: now,
      })),
    )
    .onConflictDoUpdate({
      target: [sleepSessions.userId, sleepSessions.source, sleepSessions.sourceRecordId],
      set: {
        startTime: sql`excluded.start_time`,
        endTime: sql`excluded.end_time`,
        stagesS: sql`excluded.stages_s`,
        efficiencyPct: sql`excluded.efficiency_pct`,
        updatedAt: now,
      },
    });
  return records.length;
}

async function applyDeletions(
  db: Database,
  userId: string,
  deletions: readonly IngestDeletion[],
): Promise<void> {
  for (const deletion of deletions) {
    if (deletion.kind === 'workout') {
      await db
        .delete(workouts)
        .where(
          and(eq(workouts.userId, userId), eq(workouts.sourceRecordId, deletion.sourceRecordId)),
        );
    } else if (deletion.kind === 'sample') {
      await db
        .delete(metricSamples)
        .where(
          and(
            eq(metricSamples.userId, userId),
            eq(metricSamples.sourceRecordId, deletion.sourceRecordId),
          ),
        );
    } else {
      await db
        .delete(sleepSessions)
        .where(
          and(
            eq(sleepSessions.userId, userId),
            eq(sleepSessions.sourceRecordId, deletion.sourceRecordId),
          ),
        );
    }
  }
}

/**
 * Applies one ingest batch in a transaction: idempotent upserts on
 * `(user_id, source, source_record_id)`, then any deletions. When an `Idempotency-Key` is given,
 * the first response is stored and replays return it without touching the rows; reusing a key
 * with a different body is rejected.
 */
export async function ingestBatch(
  db: Database,
  input: IngestBatchInput,
): Promise<IngestBatchCounts> {
  const { userId, body, idempotencyKey, now } = input;
  assertOwnedByUser(body.workouts ?? [], userId, 'workouts');
  assertOwnedByUser(body.samples ?? [], userId, 'samples');
  assertOwnedByUser(body.sleep ?? [], userId, 'sleep');

  const requestHash = hashIngestBody(body);
  return db.transaction(async (tx) => {
    const executor = tx as unknown as Database;
    if (idempotencyKey !== undefined) {
      const existing = await executor
        .select()
        .from(ingestIdempotencyKeys)
        .where(
          and(
            eq(ingestIdempotencyKeys.userId, userId),
            eq(ingestIdempotencyKeys.idempotencyKey, idempotencyKey),
          ),
        )
        .limit(1);
      const previous = existing[0];
      if (previous !== undefined) {
        if (previous.requestHash !== requestHash) {
          throw new ApiError(
            'validation_error',
            'This Idempotency-Key was already used for a different batch.',
          );
        }
        return previous.response;
      }
    }

    const counts: IngestBatchCounts = {
      workouts: await upsertWorkouts(executor, userId, body.workouts ?? [], now),
      samples: await upsertSamples(executor, userId, body.samples ?? [], now),
      sleep: await upsertSleepSessions(executor, userId, body.sleep ?? [], now),
    };
    if ((body.deletions?.length ?? 0) > 0) {
      await applyDeletions(executor, userId, body.deletions ?? []);
    }

    if (idempotencyKey !== undefined) {
      const inserted = await executor
        .insert(ingestIdempotencyKeys)
        .values({
          id: uuidv7(now.getTime()),
          userId,
          idempotencyKey,
          requestHash,
          response: counts,
          createdAt: now,
        })
        .onConflictDoNothing({
          target: [ingestIdempotencyKeys.userId, ingestIdempotencyKeys.idempotencyKey],
        })
        .returning({ id: ingestIdempotencyKeys.id });
      if (inserted.length === 0) {
        const winner = await executor
          .select()
          .from(ingestIdempotencyKeys)
          .where(
            and(
              eq(ingestIdempotencyKeys.userId, userId),
              eq(ingestIdempotencyKeys.idempotencyKey, idempotencyKey),
            ),
          )
          .limit(1);
        const existing = winner[0];
        if (existing?.requestHash !== requestHash) {
          throw new ApiError(
            'validation_error',
            'This Idempotency-Key was already used for a different batch.',
          );
        }
        return existing.response;
      }
    }
    return counts;
  });
}
