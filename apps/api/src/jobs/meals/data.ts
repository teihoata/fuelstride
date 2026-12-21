import type { Goal, NutritionTargets, Profile, Recipe, TrainingPlan } from '@fuelstride/core';
import { eachLocalDate, nutritionTargets } from '@fuelstride/core';
import { and, asc, desc, eq } from 'drizzle-orm';

import type { Database } from '../../db/client.js';
import { goals, profiles, recipes } from '../../db/schema.js';
import { toGoal, toProfile, toRecipe } from '../../routes/mappers.js';

/** Load the signed-in user's profile from its row. */
export async function loadProfile(db: Database, userId: string): Promise<Profile> {
  const rows = await db.select().from(profiles).where(eq(profiles.userId, userId)).limit(1);
  const row = rows[0];
  if (row === undefined) throw new Error('Profile is missing for the user');
  return toProfile(row);
}

/** Load the user's most recently updated active goal, if they have one. */
export async function loadActiveGoal(db: Database, userId: string): Promise<Goal | null> {
  const rows = await db
    .select()
    .from(goals)
    .where(and(eq(goals.userId, userId), eq(goals.status, 'active')))
    .orderBy(desc(goals.updatedAt), desc(goals.id))
    .limit(1);
  const active = rows[0];
  return active === undefined ? null : toGoal(active);
}

/** A neutral general-fitness goal used when the user has not set an active goal. */
export function fallbackGoal(userId: string): Goal {
  return {
    id: userId,
    userId,
    kind: 'general_fitness',
    title: 'General fitness',
    availability: { daysPerWeek: 3, minutesPerDay: [30, 0, 30, 0, 30, 0, 0] },
    constraints: [],
    status: 'active',
  };
}

export async function loadActiveGoalOrDefault(db: Database, userId: string): Promise<Goal> {
  const goal = await loadActiveGoal(db, userId);
  return goal ?? fallbackGoal(userId);
}

/** All recipes in the shared library, ordered by id for stable pagination. */
export async function loadRecipes(db: Database): Promise<Recipe[]> {
  const rows = await db.select().from(recipes).orderBy(asc(recipes.id));
  return rows.map(toRecipe);
}

/**
 * Nutrition targets for each local date in `[from, to]` using the core engine and the planned
 * workouts of the user's active training plan.
 */
export function buildNutritionTargets(
  profile: Profile,
  goal: Goal,
  plan: TrainingPlan | null,
  from: string,
  to: string,
): NutritionTargets[] {
  const plannedByDate = new Map<string, TrainingPlan['weeks'][number]['days']>();
  if (plan !== null) {
    for (const week of plan.weeks) {
      for (const workout of week.days) {
        const list = plannedByDate.get(workout.date) ?? [];
        list.push(workout);
        plannedByDate.set(workout.date, list);
      }
    }
  }
  return eachLocalDate(from, to).map((date) => {
    const plannedWorkouts = plannedByDate.get(date);
    return nutritionTargets(profile, goal, {
      date,
      ...(plannedWorkouts === undefined ? {} : { plannedWorkouts }),
    });
  });
}
