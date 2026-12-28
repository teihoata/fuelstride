import { Uuid, WorkoutSchema } from '@fuelstride/core';
import { and, eq, gte, or } from 'drizzle-orm';
import type { Logger } from 'pino';
import { z } from 'zod';

import { deleteExpiredAttempts } from '../auth/googleAttempts.js';
import type { Database } from '../db/client.js';
import { jobs } from '../db/schema.js';
import { errorName } from '../errors.js';
import { defineJobHandler, enqueueJob, type JobHandlers } from '../jobs/runner.js';
import { upsertWorkouts } from './ingest.js';
import { purgeExpiredRecords } from './purge.js';

export const IMPORT_FILE_JOB = 'import_file';
export const PURGE_EXPIRED_RECORDS_JOB = 'purge_expired_records';
export const DAY_MS = 86_400_000;

export const ImportFileJobPayloadSchema = z.strictObject({
  userId: Uuid,
  workouts: z.array(WorkoutSchema).min(1),
});

const EmptyJobPayloadSchema = z.strictObject({});

/** Job handlers owned by the data layer: workout file imports and source retention purges. */
export function createDataJobHandlers(db: Database): JobHandlers {
  return new Map<string, ReturnType<typeof defineJobHandler>>([
    [
      IMPORT_FILE_JOB,
      defineJobHandler(ImportFileJobPayloadSchema, async (payload, context) => {
        const workouts = await upsertWorkouts(db, payload.userId, payload.workouts, context.now);
        return { workouts };
      }),
    ],
    [
      PURGE_EXPIRED_RECORDS_JOB,
      defineJobHandler(EmptyJobPayloadSchema, async (_payload, context) => {
        await deleteExpiredAttempts(db, context.now);
        return purgeExpiredRecords(db, context.now);
      }),
    ],
  ]);
}

/** How soon after the server starts the first purge is queued. */
export const PURGE_START_DELAY_MS = 30_000;
/** A purge queued this recently covers a server that has just restarted. */
const PURGE_RECENT_MS = 3_600_000;

/** Queues a purge unless one is already waiting or was queued within the last hour. */
async function enqueueStartupPurge(db: Database, now: Date): Promise<void> {
  const recent = new Date(now.getTime() - PURGE_RECENT_MS);
  const covering = await db
    .select({ id: jobs.id })
    .from(jobs)
    .where(
      and(
        eq(jobs.kind, PURGE_EXPIRED_RECORDS_JOB),
        or(eq(jobs.status, 'queued'), gte(jobs.createdAt, recent)),
      ),
    )
    .limit(1);
  if (covering.length === 0) {
    await enqueueJob(db, { kind: PURGE_EXPIRED_RECORDS_JOB, payload: {} }, now);
  }
}

/**
 * Queues a retention purge soon after start, then every `intervalMs` (default: daily), so a server
 * that restarts more often than that still cleans up.
 */
export function scheduleDailyPurge(options: {
  db: Database;
  logger: Logger;
  intervalMs?: number;
  startDelayMs?: number;
}): () => void {
  const intervalMs = options.intervalMs ?? DAY_MS;
  const failed = (error: unknown): void => {
    options.logger.error({ errorName: errorName(error) }, 'failed to enqueue retention purge');
  };
  const first = setTimeout(() => {
    enqueueStartupPurge(options.db, new Date()).catch(failed);
  }, options.startDelayMs ?? PURGE_START_DELAY_MS);
  first.unref();
  const timer = setInterval(() => {
    enqueueJob(options.db, { kind: PURGE_EXPIRED_RECORDS_JOB, payload: {} }, new Date()).catch(
      failed,
    );
  }, intervalMs);
  timer.unref();
  return () => {
    clearTimeout(first);
    clearInterval(timer);
  };
}
