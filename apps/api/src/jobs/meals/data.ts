import type {
  Goal,
  NutritionTargets,
  Profile,
  Recipe,
  TrainingPlan,
  Workout,
} from '@fuelstride/core';
import {
  SYNCED_WEIGHT_MAX_AGE_DAYS,
  addDays,
  dedupeWorkouts,
  eachLocalDate,
  effectiveWeight,
  localDateInTimeZone,
  nutritionTargets,
} from '@fuelstride/core';
import { and, asc, desc, eq } from 'drizzle-orm';

import type { selectForDisplay } from '../../data/policy.js';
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

/**
 * The profile as nutrition and AI see it: its weight is the recent synced one where there is a
 * believable one, else the typed one. The one place that choice is made. The caller passes its
 * policy selector, so a weight from a withheld source never reaches AI or an external agent. The
 * stored profile is not changed.
 */
export async function loadWeightedProfile(
  db: Database,
  userId: string,
  select: typeof selectForDisplay,
  now: Date,
): Promise<Profile> {
  const profile = await loadProfile(db, userId);
  const { timeZone } = profile;
  const today = localDateInTimeZone(now.toISOString(), timeZone);
  const data = await select(db, userId, {
    now,
    timeZone,
    from: addDays(today, -SYNCED_WEIGHT_MAX_AGE_DAYS),
    to: today,
    sampleTypes: ['weight_kg'],
  });
  const { weightKg } = effectiveWeight({
    samples: data.samples,
    profileWeightKg: profile.weightKg,
    timeZone,
    now,
  });
  return weightKg === undefined ? profile : { ...profile, weightKg };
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

/** The training already recorded, which counts towards the targets of its day. */
export interface CompletedTraining {
  /** Today in the person's time zone. */
  today: string;
  byDate: ReadonlyMap<string, Workout[]>;
}

/**
 * The person's recorded workouts from `from` to `to`, read with the caller's policy selector so
 * that figures for AI or external agents never come from a withheld source.
 */
export async function loadCompletedTraining(
  db: Database,
  userId: string,
  select: typeof selectForDisplay,
  timeZone: string,
  range: { from: string; to: string; now: Date },
): Promise<CompletedTraining> {
  const { from, to, now } = range;
  const byDate = new Map<string, Workout[]>();
  const data = await select(db, userId, { now, timeZone, from, to });
  for (const workout of dedupeWorkouts(data.workouts)) {
    const date = localDateInTimeZone(workout.startTime, timeZone);
    byDate.set(date, [...(byDate.get(date) ?? []), workout]);
  }
  return { today: localDateInTimeZone(now.toISOString(), timeZone), byDate };
}

/**
 * Nutrition targets for each local date in `[from, to]` using the core engine, the planned
 * workouts of the user's active training plan and the workouts recorded. On a past day with
 * recorded training, a planned session that was not done does not count.
 */
export function buildNutritionTargets(
  profile: Profile,
  goal: Goal,
  plan: TrainingPlan | null,
  from: string,
  to: string,
  completed: CompletedTraining,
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
    const completedWorkouts = completed.byDate.get(date) ?? [];
    const missed = date < completed.today && completedWorkouts.length > 0;
    const plannedWorkouts = (plannedByDate.get(date) ?? []).filter(
      (workout) => !missed || workout.status === 'done',
    );
    return nutritionTargets(profile, goal, { date, plannedWorkouts, completedWorkouts });
  });
}
