import {
  REFUEL_WINDOW_MIN,
  addDays,
  localDateInTimeZone,
  refuelGuidance,
  type NutritionTargets,
  type Profile,
  type RefuelGuidance,
  type RefuelMeal,
  type TrainingPlan,
} from '@fuelstride/core';
import { inArray } from 'drizzle-orm';

import { loadContextFor } from '../../data/loadContext.js';
import { loadMealWeeks } from '../../data/mealPlans.js';
import type { selectForDisplay } from '../../data/policy.js';
import { profileTimeZone } from '../../data/store.js';
import type { Database } from '../../db/client.js';
import { recipes } from '../../db/schema.js';
import { toRecipe } from '../../routes/mappers.js';
import {
  buildNutritionTargets,
  loadActiveGoalOrDefault,
  loadCompletedTraining,
  loadWeightedProfile,
} from './data.js';

/** Today's planned meals as one person eats them, from whichever accepted week holds today. */
async function loadTodaysMeals(
  db: Database,
  userId: string,
  today: string,
  now: Date,
): Promise<RefuelMeal[]> {
  const { current, next } = await loadMealWeeks(db, userId, now);
  // Where two weeks share a day, the later one has taken over.
  const day = [next, current]
    .flatMap((plan) => plan?.days ?? [])
    .find((entry) => entry.date === today);
  if (day === undefined || day.meals.length === 0) return [];
  const rows = await db
    .select()
    .from(recipes)
    .where(
      inArray(
        recipes.id,
        day.meals.map((meal) => meal.recipeId),
      ),
    );
  const byId = new Map(rows.map((row) => [row.id, toRecipe(row)]));
  return day.meals.flatMap(({ slot, recipeId, servings }) => {
    const recipe = byId.get(recipeId);
    if (recipe === undefined) return [];
    return [
      {
        slot,
        recipeId,
        title: recipe.title,
        servings,
        carbsG: Math.round(recipe.perServing.carbsG * servings),
        proteinG: Math.round(recipe.perServing.proteinG * servings),
      },
    ];
  });
}

/** Today's targets, or none when the profile is not complete enough for them. */
function targetsOrNone(build: () => NutritionTargets[]): NutritionTargets | undefined {
  try {
    return build()[0];
  } catch (error) {
    if (error instanceof RangeError) return undefined;
    throw error;
  }
}

function ageOn(profile: Profile, date: string): number | undefined {
  return profile.birthYear === undefined ? undefined : Number(date.slice(0, 4)) - profile.birthYear;
}

/**
 * The refuel guidance the app, the coach and MCP all read. Workouts, weight and load come through
 * the caller's policy selector, so a withheld source never shapes what AI or an agent is told.
 */
export async function loadRefuel(
  db: Database,
  userId: string,
  select: typeof selectForDisplay,
  readPlan: () => Promise<TrainingPlan | null>,
  now: Date,
): Promise<{ guidance: RefuelGuidance | null; timeZone: string }> {
  const timeZone = await profileTimeZone(db, userId);
  const today = localDateInTimeZone(now.toISOString(), timeZone);
  // From yesterday, for a session that ran past midnight.
  const { workouts } = await select(db, userId, {
    now,
    timeZone,
    from: addDays(today, -1),
    to: today,
    sampleTypes: [],
  });
  const opened = now.getTime() - REFUEL_WINDOW_MIN * 60_000;
  // Most of the day there is nothing to refuel after, and nothing more to read.
  if (!workouts.some((workout) => Date.parse(workout.endTime) > opened)) {
    return { guidance: null, timeZone };
  }

  const profile = await loadWeightedProfile(db, userId, select, now);
  const goal = await loadActiveGoalOrDefault(db, userId);
  const plan = await readPlan();
  const completed = await loadCompletedTraining(db, userId, select, timeZone, {
    from: today,
    to: today,
    now,
  });
  const guidance = refuelGuidance({
    workouts,
    loadContext: await loadContextFor(db, userId, select, now),
    plannedToday: (plan?.weeks ?? [])
      .flatMap((week) => week.days)
      .filter((planned) => planned.date === today),
    weightKg: profile.weightKg,
    age: ageOn(profile, today),
    targets: targetsOrNone(() =>
      buildNutritionTargets(profile, goal, plan, today, today, completed),
    ),
    meals: await loadTodaysMeals(db, userId, today, now),
    timeZone,
    now,
  });
  return { guidance, timeZone };
}
