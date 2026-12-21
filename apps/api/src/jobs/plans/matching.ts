import { localDateInTimeZone, sportFamily, type Sport } from '@fuelstride/core';
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';

import type { Database } from '../../db/client.js';
import { plannedWorkouts, profiles, trainingPlans } from '../../db/schema.js';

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

  let matched = 0;
  for (const workout of workouts) {
    const alreadyLinked = await db
      .select({ id: plannedWorkouts.id })
      .from(plannedWorkouts)
      .where(
        and(
          eq(plannedWorkouts.planId, plan.id),
          eq(plannedWorkouts.completedWorkoutId, workout.id),
        ),
      )
      .limit(1);
    if (alreadyLinked.length > 0) continue;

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
        matched += 1;
        break;
      }
    }
  }
  return matched;
}
