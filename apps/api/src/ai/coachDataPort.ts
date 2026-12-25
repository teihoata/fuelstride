import type {
  CoachDataPort,
  CoachDataRange,
  CoachProposalDraft,
  CoachTrainingSummary,
  CoachWorkoutQuery,
} from '@fuelstride/ai';
import {
  buildDailySummaries,
  dailyLoadSeries,
  dedupeWorkouts,
  sessionLoad,
  type Goal,
  type GroceryList,
  type MealPlan,
  type NutritionTargets,
  type PantryItem,
  type Profile,
  type Proposal,
  type Recipe,
  type TrainingPlan,
  type WeeklyReview,
  type Workout,
} from '@fuelstride/core';
import { asc, desc, eq } from 'drizzle-orm';

import { uuidv7 } from '../crypto.js';
import { loadContextFor } from '../data/loadContext.js';
import { selectForAi } from '../data/policy.js';
import { loadMealWeeks } from '../data/mealPlans.js';
import { loadWeeklyReview } from '../data/weeklyReview.js';
import { profileTimeZone } from '../data/store.js';
import type { Database } from '../db/client.js';
import { groceryItems, groceryLists, pantryItems, profiles, proposals } from '../db/schema.js';
import {
  buildNutritionTargets,
  loadActiveGoal,
  loadActiveGoalOrDefault,
  loadCompletedTraining,
  loadRecipes,
  loadWeightedProfile,
} from '../jobs/meals/data.js';
import { loadRefuel } from '../jobs/meals/refuel.js';
import { loadActiveTrainingPlan } from '../jobs/plans/store.js';
import { toGroceryList, toMealPlan, toPantryItem, toProposal } from '../routes/mappers.js';

/**
 * The API's `CoachDataPort`: health reads go through `selectForAi` (so only consented, AI-allowed
 * sources are included) and profile, plan, meal and grocery reads come from their own stores.
 * Proposal tools write a pending `Proposal` row created by the coach.
 */
export function createCoachDataPort(db: Database, userId: string, now: () => Date): CoachDataPort {
  async function getProfileAndGoal(): Promise<{ profile: Profile | null; goal: Goal | null }> {
    const [row] = await db
      .select({ userId: profiles.userId })
      .from(profiles)
      .where(eq(profiles.userId, userId))
      .limit(1);
    const profile =
      row === undefined ? null : await loadWeightedProfile(db, userId, selectForAi, now());
    const goal = await loadActiveGoal(db, userId);
    return { profile, goal };
  }

  async function getTrainingSummary(range: CoachDataRange): Promise<CoachTrainingSummary> {
    const at = now();
    const timeZone = await profileTimeZone(db, userId);
    // All history: readiness on any day is judged against the weeks before it.
    const data = await selectForAi(db, userId, { now: at, timeZone });
    const loadContext = await loadContextFor(db, userId, selectForAi, at);
    const dailyLoads = dailyLoadSeries(data.workouts, {
      ...loadContext,
      timeZone,
      from: range.from,
      to: range.to,
    }).map((day) => ({ date: day.date, load: day.load }));
    const summaries = buildDailySummaries({
      workouts: data.workouts,
      samples: data.samples,
      sleep: data.sleepSessions,
      timeZone,
      from: range.from,
      to: range.to,
      loadContext,
    });
    const readiness = summaries[summaries.length - 1]?.readiness ?? {
      status: 'insufficient_data' as const,
    };
    return { from: range.from, to: range.to, dailyLoads, readiness };
  }

  async function listWorkouts(query: CoachWorkoutQuery = {}): Promise<readonly Workout[]> {
    const timeZone = await profileTimeZone(db, userId);
    const data = await selectForAi(db, userId, {
      now: now(),
      timeZone,
      ...(query.from === undefined ? {} : { from: query.from }),
      ...(query.to === undefined ? {} : { to: query.to }),
    });
    const sorted = dedupeWorkouts(data.workouts).sort(
      (a, b) => b.startTime.localeCompare(a.startTime) || b.id.localeCompare(a.id),
    );
    const listed = query.limit === undefined ? sorted : sorted.slice(0, query.limit);
    const loadContext = await loadContextFor(db, userId, selectForAi, now());
    return listed.map((workout) => ({ ...workout, load: sessionLoad(workout, loadContext).load }));
  }

  async function getRecoveryTrend(range: CoachDataRange) {
    const timeZone = await profileTimeZone(db, userId);
    const data = await selectForAi(db, userId, { now: now(), timeZone });
    return buildDailySummaries({
      workouts: data.workouts,
      samples: data.samples,
      sleep: data.sleepSessions,
      timeZone,
      from: range.from,
      to: range.to,
      loadContext: await loadContextFor(db, userId, selectForAi, now()),
    });
  }

  async function getActivePlan(): Promise<TrainingPlan | null> {
    return loadActiveTrainingPlan(db, userId);
  }

  async function getNutritionTargets(range: CoachDataRange): Promise<readonly NutritionTargets[]> {
    const profile = await loadWeightedProfile(db, userId, selectForAi, now());
    const goal = await loadActiveGoalOrDefault(db, userId);
    const plan = await loadActiveTrainingPlan(db, userId);
    const completed = await loadCompletedTraining(db, userId, selectForAi, profile.timeZone, {
      ...range,
      now: now(),
    });
    return buildNutritionTargets(profile, goal, plan, range.from, range.to, completed);
  }

  async function getRefuel() {
    return loadRefuel(db, userId, selectForAi, () => loadActiveTrainingPlan(db, userId), now());
  }

  async function getWeeklyReview(weekStart?: string): Promise<WeeklyReview | null> {
    return loadWeeklyReview(db, userId, selectForAi, now(), weekStart);
  }

  async function getMealPlan(): Promise<MealPlan | null> {
    const { current } = await loadMealWeeks(db, userId, now());
    return current === null ? null : toMealPlan(current);
  }

  async function getNextMealPlan(): Promise<MealPlan | null> {
    const { next } = await loadMealWeeks(db, userId, now());
    return next === null ? null : toMealPlan(next);
  }

  async function getGroceryList(): Promise<GroceryList | null> {
    const rows = await db
      .select()
      .from(groceryLists)
      .where(eq(groceryLists.userId, userId))
      .orderBy(desc(groceryLists.updatedAt), desc(groceryLists.id))
      .limit(1);
    const row = rows[0];
    if (row === undefined) return null;
    const items = await db
      .select()
      .from(groceryItems)
      .where(eq(groceryItems.listId, row.id))
      .orderBy(asc(groceryItems.position), asc(groceryItems.id));
    return toGroceryList(row, items);
  }

  async function getPantry(): Promise<readonly PantryItem[]> {
    const rows = await db
      .select()
      .from(pantryItems)
      .where(eq(pantryItems.userId, userId))
      .orderBy(asc(pantryItems.name), asc(pantryItems.id));
    return rows.map(toPantryItem);
  }

  async function listRecipes(): Promise<readonly Recipe[]> {
    return loadRecipes(db);
  }

  async function createProposal(draft: CoachProposalDraft): Promise<Proposal> {
    const at = now();
    const rows = await db
      .insert(proposals)
      .values({
        id: uuidv7(at.getTime()),
        userId,
        kind: draft.kind,
        payload: draft.payload,
        summary: draft.summary,
        status: 'pending',
        createdBy: 'coach',
        createdAt: at,
        updatedAt: at,
      })
      .returning();
    const row = rows[0];
    if (row === undefined) throw new Error('The proposal could not be stored');
    return toProposal(row);
  }

  return {
    getProfileAndGoal,
    getTrainingSummary,
    listWorkouts,
    getRecoveryTrend,
    getActivePlan,
    getNutritionTargets,
    getRefuel,
    getWeeklyReview,
    getMealPlan,
    getNextMealPlan,
    getGroceryList,
    getPantry,
    listRecipes,
    createProposal,
  };
}
