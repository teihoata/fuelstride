import { Uuid, WorkoutSchema } from '@fuelstride/core';
import type { Logger } from 'pino';
import { z } from 'zod';

import { deleteExpiredAttempts } from '../auth/googleAttempts.js';
import type { Database } from '../db/client.js';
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

/** Keeps at least one retention purge queued every `intervalMs` (default: daily). */
export function scheduleDailyPurge(options: {
  db: Database;
  logger: Logger;
  intervalMs?: number;
}): () => void {
  const intervalMs = options.intervalMs ?? DAY_MS;
  const timer = setInterval(() => {
    enqueueJob(options.db, { kind: PURGE_EXPIRED_RECORDS_JOB, payload: {} }, new Date()).catch(
      (error: unknown) => {
        options.logger.error({ errorName: errorName(error) }, 'failed to enqueue retention purge');
      },
    );
  }, intervalMs);
  timer.unref();
  return () => {
    clearInterval(timer);
  };
}
