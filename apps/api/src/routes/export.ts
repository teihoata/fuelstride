import { buildDailySummaries } from '@fuelstride/core';
import { asc, eq, inArray } from 'drizzle-orm';
import type { Hono, MiddlewareHandler } from 'hono';

import { loadContextFor } from '../data/loadContext.js';
import { selectForDisplay } from '../data/policy.js';
import {
  consents,
  goals,
  groceryItems,
  groceryLists,
  mealPlans,
  otpCodes,
  pantryItems,
  plannedWorkouts,
  priceObservations,
  profiles,
  proposals,
  recipes,
  trainingPlans,
  users,
} from '../db/schema.js';
import { ApiError } from '../errors.js';
import type { AppEnv } from '../http/app-env.js';
import type { AppDeps } from '../http/deps.js';
import { defineRoute } from '../http/route.js';
import { sessionUser } from '../http/session.js';
import {
  toConsent,
  toGoal,
  toGroceryList,
  toMealPlan,
  toPantryItem,
  toPriceObservation,
  toProfile,
  toProposal,
  toRecipe,
  toTrainingPlan,
  toUser,
} from './mappers.js';

function byId<T extends { id: string }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => a.id.localeCompare(b.id));
}

export function registerExportRoutes(
  app: Hono<AppEnv>,
  deps: AppDeps,
  guard: MiddlewareHandler<AppEnv>,
): void {
  const { db, now } = deps;

  app.get(
    '/v1/me/export',
    guard,
    defineRoute('export-account', async ({ c }) => {
      const user = sessionUser(c);
      const at = now();
      const [
        profileRows,
        consentRows,
        goalRows,
        health,
        planRows,
        mealPlanRows,
        groceryListRows,
        pantryRows,
        priceRows,
        proposalRows,
      ] = await Promise.all([
        db.select().from(profiles).where(eq(profiles.userId, user.id)).limit(1),
        db.select().from(consents).where(eq(consents.userId, user.id)).limit(1),
        db.select().from(goals).where(eq(goals.userId, user.id)).orderBy(asc(goals.id)),
        selectForDisplay(db, user.id, { now: at }),
        db
          .select()
          .from(trainingPlans)
          .where(eq(trainingPlans.userId, user.id))
          .orderBy(asc(trainingPlans.id)),
        db.select().from(mealPlans).where(eq(mealPlans.userId, user.id)).orderBy(asc(mealPlans.id)),
        db
          .select()
          .from(groceryLists)
          .where(eq(groceryLists.userId, user.id))
          .orderBy(asc(groceryLists.id)),
        db
          .select()
          .from(pantryItems)
          .where(eq(pantryItems.userId, user.id))
          .orderBy(asc(pantryItems.id)),
        db
          .select()
          .from(priceObservations)
          .where(eq(priceObservations.userId, user.id))
          .orderBy(asc(priceObservations.id)),
        db.select().from(proposals).where(eq(proposals.userId, user.id)).orderBy(asc(proposals.id)),
      ]);

      const profileRow = profileRows[0];
      if (profileRow === undefined) throw new Error('Profile is missing for the signed-in user');
      const consentRow = consentRows[0];
      if (consentRow === undefined) throw new Error('Consent is missing for the signed-in user');

      const loadContext = await loadContextFor(db, user.id, selectForDisplay, at);
      const planIds = planRows.map((row) => row.id);
      const planWorkoutRows =
        planIds.length === 0
          ? []
          : await db
              .select()
              .from(plannedWorkouts)
              .where(inArray(plannedWorkouts.planId, planIds))
              .orderBy(
                asc(plannedWorkouts.weekPosition),
                asc(plannedWorkouts.dayPosition),
                asc(plannedWorkouts.id),
              );
      const workoutsByPlan = new Map<string, typeof planWorkoutRows>();
      for (const row of planWorkoutRows) {
        const list = workoutsByPlan.get(row.planId) ?? [];
        list.push(row);
        workoutsByPlan.set(row.planId, list);
      }

      const listIds = groceryListRows.map((row) => row.id);
      const itemRows =
        listIds.length === 0
          ? []
          : await db
              .select()
              .from(groceryItems)
              .where(inArray(groceryItems.listId, listIds))
              .orderBy(asc(groceryItems.position), asc(groceryItems.id));
      const itemsByList = new Map<string, typeof itemRows>();
      for (const row of itemRows) {
        const list = itemsByList.get(row.listId) ?? [];
        list.push(row);
        itemsByList.set(row.listId, list);
      }

      const mealPlansOut = mealPlanRows.map(toMealPlan);
      const referencedRecipeIds = [
        ...new Set(
          mealPlansOut.flatMap((plan) =>
            plan.days.flatMap((day) => day.meals.map((meal) => meal.recipeId)),
          ),
        ),
      ];
      const recipeRows =
        referencedRecipeIds.length === 0
          ? []
          : await db
              .select()
              .from(recipes)
              .where(inArray(recipes.id, referencedRecipeIds))
              .orderBy(asc(recipes.id));

      const trainingPlansOut = planRows.map((row) =>
        toTrainingPlan(row, workoutsByPlan.get(row.id) ?? []),
      );
      const groceryListsOut = groceryListRows.map((row) =>
        toGroceryList(row, itemsByList.get(row.id) ?? []),
      );

      return {
        status: 200,
        body: {
          exportedAt: at.toISOString(),
          user: toUser(user),
          profile: toProfile(profileRow),
          consent: toConsent(consentRow),
          goals: goalRows.map(toGoal),
          workouts: health.workouts,
          samples: health.samples,
          sleepSessions: health.sleepSessions,
          dailySummaries: buildDailySummaries({
            workouts: health.workouts,
            samples: health.samples,
            sleep: health.sleepSessions,
            timeZone: profileRow.timeZone,
            loadContext,
          }),
          trainingPlans: trainingPlansOut,
          mealPlans: mealPlansOut,
          recipes: recipeRows.map(toRecipe),
          groceryLists: groceryListsOut,
          pantryItems: pantryRows.map(toPantryItem),
          priceObservations: byId(priceRows.map(toPriceObservation)),
          proposals: proposalRows.map(toProposal),
        },
      };
    }),
  );

  app.delete(
    '/v1/me',
    guard,
    defineRoute('delete-account', async ({ c }) => {
      const user = sessionUser(c);
      await db.transaction(async (tx) => {
        await tx.delete(otpCodes).where(eq(otpCodes.email, user.email));
        const removed = await tx
          .delete(users)
          .where(eq(users.id, user.id))
          .returning({ id: users.id });
        if (removed[0] === undefined) {
          throw new ApiError('unauthorized', 'Sign in to continue.');
        }
      });
      return { status: 204 };
    }),
  );
}
