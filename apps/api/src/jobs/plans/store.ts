import type { TrainingPlan } from '@fuelstride/core';
import { and, asc, desc, eq } from 'drizzle-orm';

import type { Database } from '../../db/client.js';
import { plannedWorkouts, trainingPlans } from '../../db/schema.js';
import { toTrainingPlan } from '../../routes/mappers.js';

async function workoutsForPlan(db: Database, planId: string) {
  return db
    .select()
    .from(plannedWorkouts)
    .where(eq(plannedWorkouts.planId, planId))
    .orderBy(
      asc(plannedWorkouts.weekPosition),
      asc(plannedWorkouts.dayPosition),
      asc(plannedWorkouts.id),
    );
}

/** Load a user's active training plan from the training plan tables, or null when there is none. */
export async function loadActiveTrainingPlan(
  db: Database,
  userId: string,
): Promise<TrainingPlan | null> {
  const rows = await db
    .select()
    .from(trainingPlans)
    .where(and(eq(trainingPlans.userId, userId), eq(trainingPlans.status, 'active')))
    .orderBy(desc(trainingPlans.createdAt), desc(trainingPlans.id))
    .limit(1);
  const row = rows[0];
  if (row === undefined) return null;
  return toTrainingPlan(row, await workoutsForPlan(db, row.id));
}

/** Load one training plan owned by the user, in any status, or null when it does not exist. */
export async function loadTrainingPlan(
  db: Database,
  userId: string,
  planId: string,
): Promise<TrainingPlan | null> {
  const rows = await db
    .select()
    .from(trainingPlans)
    .where(and(eq(trainingPlans.id, planId), eq(trainingPlans.userId, userId)))
    .limit(1);
  const row = rows[0];
  if (row === undefined) return null;
  return toTrainingPlan(row, await workoutsForPlan(db, row.id));
}

/** Insert a plan and its planned workouts as one unit (call inside a transaction). */
export async function insertTrainingPlan(
  db: Database,
  plan: TrainingPlan,
  status: TrainingPlan['status'],
  at: Date,
): Promise<void> {
  await db.insert(trainingPlans).values({
    id: plan.id,
    userId: plan.userId,
    goalId: plan.goalId,
    status,
    startDate: plan.startDate,
    rationale: plan.rationale,
    generatedByModel: plan.generatedBy.model,
    generatedByAt: new Date(plan.generatedBy.at),
    weeks: plan.weeks.map((week) => ({
      index: week.index,
      focus: week.focus,
      plannedLoad: week.plannedLoad,
    })),
    createdAt: at,
    updatedAt: at,
  });

  const workoutRows = plan.weeks.flatMap((week, weekPosition) =>
    week.days.map((workout, dayPosition) => ({
      id: workout.id,
      planId: plan.id,
      weekPosition,
      dayPosition,
      date: workout.date,
      sport: workout.sport,
      title: workout.title,
      purpose: workout.purpose,
      durationMin: workout.durationMin,
      intensity: workout.intensity,
      steps: workout.steps,
      status: workout.status,
      completedWorkoutId: workout.completedWorkoutId ?? null,
      createdAt: at,
      updatedAt: at,
    })),
  );
  if (workoutRows.length > 0) {
    await db.insert(plannedWorkouts).values(workoutRows);
  }
}
