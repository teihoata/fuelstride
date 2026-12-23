import {
  areDuplicateWorkouts,
  localDateInTimeZone,
  sportFamily,
  type Sport,
  type Workout,
} from '@fuelstride/core';
import { and, asc, eq, gte, inArray, isNull } from 'drizzle-orm';

import { toWorkout, utcBoundsForLocalDates } from '../../data/store.js';
import type { Database } from '../../db/client.js';
import {
  plannedWorkouts,
  profiles,
  trainingPlans,
  workouts as recordedWorkouts,
} from '../../db/schema.js';

export interface CompletedWorkoutRef {
  id: string;
  sport: Sport;
  startTime: Date;
}

/**
 * Match ingested workouts to the planned workouts of the user's active training plan. A planned
 * workout matches when it falls on the same local day in the user's time zone, is in the same sport
 * family, and has not been completed yet. Matching marks the planned workout `done` and records
 * the completed workout id. Returns how many planned workouts were matched.
 */
export async function matchWorkoutsToPlanned(
  db: Database,
  userId: string,
  workouts: readonly CompletedWorkoutRef[],
  now: Date,
): Promise<number> {
  if (workouts.length === 0) return 0;

  const profileRows = await db
    .select({ timeZone: profiles.timeZone })
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .limit(1);
  const timeZone = profileRows[0]?.timeZone;
  if (timeZone === undefined) return 0;

  const planRows = await db
    .select({ id: trainingPlans.id })
    .from(trainingPlans)
    .where(and(eq(trainingPlans.userId, userId), eq(trainingPlans.status, 'active')))
    .limit(1);
  const plan = planRows[0];
  if (plan === undefined) return 0;

  // One session often arrives from two sources. Only one copy may complete a planned workout.
  const linked = await db
    .select({ recorded: recordedWorkouts })
    .from(plannedWorkouts)
    .innerJoin(recordedWorkouts, eq(recordedWorkouts.id, plannedWorkouts.completedWorkoutId))
    .where(eq(plannedWorkouts.planId, plan.id));
  const used: Workout[] = linked.map((row) => toWorkout(row.recorded));
  const incoming =
    workouts.length === 0
      ? []
      : await db
          .select()
          .from(recordedWorkouts)
          .where(
            and(
              eq(recordedWorkouts.userId, userId),
              inArray(
                recordedWorkouts.id,
                workouts.map((workout) => workout.id),
              ),
            ),
          );
  const records = new Map(incoming.map((row) => [row.id, toWorkout(row)]));

  let matched = 0;
  for (const workout of workouts) {
    const record = records.get(workout.id);
    if (record === undefined || used.some((other) => areDuplicateWorkouts(other, record))) continue;

    const date = localDateInTimeZone(workout.startTime.toISOString(), timeZone);
    const family = sportFamily(workout.sport);
    const candidates = await db
      .select()
      .from(plannedWorkouts)
      .where(
        and(
          eq(plannedWorkouts.planId, plan.id),
          eq(plannedWorkouts.date, date),
          inArray(plannedWorkouts.status, ['planned', 'moved']),
          isNull(plannedWorkouts.completedWorkoutId),
        ),
      )
      .orderBy(
        asc(plannedWorkouts.weekPosition),
        asc(plannedWorkouts.dayPosition),
        asc(plannedWorkouts.id),
      );
    for (const candidate of candidates) {
      if (sportFamily(candidate.sport) !== family) continue;
      const claimed = await db
        .update(plannedWorkouts)
        .set({ status: 'done', completedWorkoutId: workout.id, updatedAt: now })
        .where(
          and(
            eq(plannedWorkouts.id, candidate.id),
            eq(plannedWorkouts.planId, plan.id),
            inArray(plannedWorkouts.status, ['planned', 'moved']),
            isNull(plannedWorkouts.completedWorkoutId),
          ),
        )
        .returning({ id: plannedWorkouts.id });
      if (claimed.length > 0) {
        used.push(record);
        matched += 1;
        break;
      }
    }
  }
  return matched;
}

/** Match what was already recorded from `from` on, for a plan that starts after it arrived. */
export async function matchRecordedWorkouts(
  db: Database,
  userId: string,
  from: string,
  now: Date,
): Promise<number> {
  const rows = await db
    .select({
      id: recordedWorkouts.id,
      sport: recordedWorkouts.sport,
      startTime: recordedWorkouts.startTime,
    })
    .from(recordedWorkouts)
    .where(
      and(
        eq(recordedWorkouts.userId, userId),
        gte(recordedWorkouts.startTime, utcBoundsForLocalDates(from, from).start),
      ),
    )
    .orderBy(asc(recordedWorkouts.startTime), asc(recordedWorkouts.id));
  return matchWorkoutsToPlanned(db, userId, rows, now);
}
