import { SOURCE_IDS, policyFor } from '@fuelstride/core';
import { and, eq, lt } from 'drizzle-orm';

import type { Database } from '../db/client.js';
import { metricSamples, sleepSessions, workouts } from '../db/schema.js';

const DAY_MS = 86_400_000;

export interface PurgeResult {
  workouts: number;
  samples: number;
  sleep: number;
  total: number;
}

/**
 * Deletes records whose source policy sets a retention limit (`maxRetentionDays`, currently 7 days
 * for Strava) and whose start time is older than that limit relative to `now`.
 */
export async function purgeExpiredRecords(db: Database, now: Date): Promise<PurgeResult> {
  let deletedWorkouts = 0;
  let deletedSamples = 0;
  let deletedSleep = 0;

  for (const source of SOURCE_IDS) {
    const maxDays = policyFor(source).maxRetentionDays;
    if (maxDays === null) continue;
    const cutoff = new Date(now.getTime() - maxDays * DAY_MS);
    const removedWorkouts = await db
      .delete(workouts)
      .where(and(eq(workouts.source, source), lt(workouts.startTime, cutoff)))
      .returning({ id: workouts.id });
    const removedSamples = await db
      .delete(metricSamples)
      .where(and(eq(metricSamples.source, source), lt(metricSamples.startTime, cutoff)))
      .returning({ id: metricSamples.id });
    const removedSleep = await db
      .delete(sleepSessions)
      .where(and(eq(sleepSessions.source, source), lt(sleepSessions.startTime, cutoff)))
      .returning({ id: sleepSessions.id });
    deletedWorkouts += removedWorkouts.length;
    deletedSamples += removedSamples.length;
    deletedSleep += removedSleep.length;
  }

  return {
    workouts: deletedWorkouts,
    samples: deletedSamples,
    sleep: deletedSleep,
    total: deletedWorkouts + deletedSamples + deletedSleep,
  };
}
