import {
  GenerateMealPlanBodySchema,
  MealPlanParamsSchema,
  MealPlanSchema,
  ProposalParamsSchema,
  UpdateMealPlanBodySchema,
  validateMealPlan,
  type MealPlan,
  type NutritionTargets,
} from '@fuelstride/core';
import { and, desc, eq } from 'drizzle-orm';
import type { Hono, MiddlewareHandler } from 'hono';
import type { z } from 'zod';

import { consents, mealPlans, proposals, recipes } from '../db/schema.js';
import { ApiError } from '../errors.js';
import type { AppEnv } from '../http/app-env.js';
import type { AppDeps } from '../http/deps.js';
import { defineRoute } from '../http/route.js';
import { sessionUser } from '../http/session.js';
import { loadProfile, loadRecipes } from '../jobs/meals/data.js';
import { MEAL_PLAN_JOB_KIND } from '../jobs/meals/index.js';
import { enqueueJob } from '../jobs/runner.js';
import { toMealPlan, toProposal } from './mappers.js';

export type GenerateMealPlanBody = z.infer<typeof GenerateMealPlanBodySchema>;
export type UpdateMealPlanBody = z.infer<typeof UpdateMealPlanBodySchema>;
export type MealPlanParams = z.infer<typeof MealPlanParamsSchema>;
export type ProposalParams = z.infer<typeof ProposalParamsSchema>;

function bodyValidation(path: string, message: string): ApiError {
  return new ApiError('validation_error', 'Invalid request', [
    { source: 'body', path, code: 'invalid_value', message },
  ]);
}

export function registerMealPlanRoutes(
  app: Hono<AppEnv>,
  deps: AppDeps,
  guard: MiddlewareHandler<AppEnv>,
): void {
  const { db, now, aiClient } = deps;

  app.post(
    '/v1/meal-plans/generate',
    guard,
    defineRoute<undefined, undefined, GenerateMealPlanBody>(
      'generate-meal-plan',
      async ({ c, body }) => {
        const user = sessionUser(c);
        if (aiClient === null) {
          throw new ApiError(
            'feature_unavailable',
            'Meal-plan generation is not configured on this server.',
          );
        }
        const consentRows = await db
          .select({ aiProcessing: consents.aiProcessing })
          .from(consents)
          .where(eq(consents.userId, user.id))
          .limit(1);
        if (consentRows[0]?.aiProcessing !== true) {
          throw new ApiError(
            'consent_required',
            'Turn on AI processing before generating a meal plan.',
          );
        }
        const jobId = await enqueueJob(
          db,
          {
            kind: MEAL_PLAN_JOB_KIND,
            payload: { userId: user.id, weekStart: body.weekStart },
            userId: user.id,
            maxAttempts: 1,
          },
          now(),
        );
        return { status: 202, body: { jobId } };
      },
    ),
  );

  app.get(
    '/v1/meal-plans/current',
    guard,
    defineRoute('get-current-meal-plan', async ({ c }) => {
      const user = sessionUser(c);
      const rows = await db
        .select()
        .from(mealPlans)
        .where(and(eq(mealPlans.userId, user.id), eq(mealPlans.status, 'active')))
        .orderBy(desc(mealPlans.createdAt), desc(mealPlans.id))
        .limit(1);
      const row = rows[0];
      if (row === undefined) throw new ApiError('not_found', 'No active meal plan yet.');
      return { status: 200, body: toMealPlan(row) };
    }),
  );

  app.patch(
    '/v1/meal-plans/:id/meals',
    guard,
    defineRoute<MealPlanParams, undefined, UpdateMealPlanBody>(
      'update-meal-plan',
      async ({ c, params, body }) => {
        const user = sessionUser(c);
        const updatedRow = await db.transaction(async (tx) => {
          // Lock the plan row for the whole read/validate/write so two devices swapping different
          // slots cannot overwrite each other's change with a stale days snapshot.
          const planRows = await tx
            .select()
            .from(mealPlans)
            .where(and(eq(mealPlans.id, params.id), eq(mealPlans.userId, user.id)))
            .limit(1)
            .for('update');
          const plan = planRows[0];
          if (plan === undefined) throw new ApiError('not_found', 'Meal plan not found.');
          if (plan.status !== 'active') {
            throw new ApiError('conflict', 'Only the active meal plan can be changed.');
          }

          const day = plan.days.find((candidate) => candidate.date === body.date);
          if (day === undefined) {
            throw bodyValidation('date', 'That date is not part of this meal plan.');
          }
          const existingMeal = day.meals.find((meal) => meal.slot === body.slot);
          if (existingMeal === undefined && body.recipeId === undefined) {
            throw bodyValidation('recipeId', 'Provide a recipeId for a new meal.');
          }
          if (body.recipeId !== undefined) {
            const recipeRows = await tx
              .select()
              .from(recipes)
              .where(eq(recipes.id, body.recipeId))
              .limit(1);
            if (recipeRows[0] === undefined) {
              throw bodyValidation('recipeId', 'Recipe not found.');
            }
          }

          let updatedMeals: MealPlan['days'][number]['meals'];
          if (existingMeal === undefined) {
            const recipeId = body.recipeId;
            if (recipeId === undefined) throw bodyValidation('recipeId', 'Provide a recipeId.');
            updatedMeals = [
              ...day.meals.map((meal) => ({ ...meal })),
              { slot: body.slot, recipeId, servings: body.servings ?? 1 },
            ];
          } else {
            updatedMeals = day.meals.map((meal) =>
              meal.slot === body.slot
                ? {
                    slot: meal.slot,
                    recipeId: body.recipeId ?? meal.recipeId,
                    servings: body.servings ?? meal.servings,
                  }
                : { ...meal },
            );
          }
          const updatedDays: MealPlan['days'] = plan.days.map((entry) =>
            entry.date === body.date
              ? { date: entry.date, meals: updatedMeals }
              : { date: entry.date, meals: entry.meals.map((meal) => ({ ...meal })) },
          );

          if (body.recipeId !== undefined) {
            const newRecipeId = body.recipeId;
            if (body.slot === 'dinner') {
              const otherDay = plan.days.find(
                (entry) =>
                  entry.date !== body.date &&
                  entry.meals.some(
                    (meal) => meal.slot === 'dinner' && meal.recipeId === newRecipeId,
                  ),
              );
              if (otherDay !== undefined) {
                throw new ApiError(
                  'validation_error',
                  'That dinner recipe is already planned this week.',
                  [
                    {
                      type: 'duplicate_dinner',
                      date: body.date,
                      recipeId: newRecipeId,
                      previousDate: otherDay.date,
                    },
                  ],
                );
              }
            }
            const profile = await loadProfile(tx, user.id);
            const recipeList = await loadRecipes(tx);
            const updatedPlan: MealPlan = { ...toMealPlan(plan), days: updatedDays };
            const placeholderTarget: NutritionTargets = {
              date: body.date,
              dayType: 'rest',
              energyKJ: 0,
              proteinG: 0,
              carbsG: 0,
              fatG: 0,
              fibreG: 0,
              fluidMl: 0,
            };
            const violations = validateMealPlan(
              updatedPlan,
              placeholderTarget,
              profile.dietary,
              recipeList,
            ).filter((violation) => {
              switch (violation.type) {
                case 'allergen':
                case 'excluded_food':
                case 'dietary_pattern':
                case 'weeknight_time_limit':
                  return violation.date === body.date && violation.slot === body.slot;
                default:
                  return false;
              }
            });
            if (violations.length > 0) {
              throw new ApiError(
                'validation_error',
                'That recipe does not fit your dietary preferences.',
                violations,
              );
            }
          }

          const at = now();
          const rows = await tx
            .update(mealPlans)
            .set({ days: updatedDays, updatedAt: at })
            .where(and(eq(mealPlans.id, params.id), eq(mealPlans.userId, user.id)))
            .returning();
          const row = rows[0];
          if (row === undefined) throw new ApiError('not_found', 'Meal plan not found.');
          return row;
        });
        return {
          status: 200,
          body: toMealPlan(updatedRow),
        };
      },
    ),
  );

  // Proposal acceptance is scoped here for meal plans until the shared proposals API lands with
  // the training plan task. Accepting archives the previous active plan and activates this one in
  // a single transaction; other proposal kinds are left to that shared route.
  app.post(
    '/v1/proposals/:id/accept',
    guard,
    defineRoute<ProposalParams>('accept-proposal', async ({ c, params }) => {
      const user = sessionUser(c);
      const at = now();
      const accepted = await db.transaction(async (tx) => {
        const proposalRows = await tx
          .select()
          .from(proposals)
          .where(and(eq(proposals.id, params.id), eq(proposals.userId, user.id)))
          .limit(1)
          .for('update');
        const proposal = proposalRows[0];
        if (proposal === undefined) throw new ApiError('not_found', 'Proposal not found.');
        if (proposal.status !== 'pending') {
          throw new ApiError('conflict', 'That proposal has already been decided.');
        }
        if (proposal.kind !== 'meal_plan') {
          throw new ApiError('conflict', 'Only meal plan proposals can be accepted here.');
        }
        const parsed = MealPlanSchema.safeParse(proposal.payload);
        if (!parsed.success) {
          throw new ApiError('validation_error', 'The proposed meal plan is not valid.');
        }
        const plan = parsed.data;
        if (plan.userId !== user.id) {
          throw new ApiError('conflict', 'The proposed meal plan belongs to another user.');
        }
        await tx
          .update(mealPlans)
          .set({ status: 'archived', updatedAt: at })
          .where(and(eq(mealPlans.userId, user.id), eq(mealPlans.status, 'active')));
        await tx.insert(mealPlans).values({
          id: plan.id,
          userId: user.id,
          weekStart: plan.weekStart,
          status: 'active',
          days: plan.days,
          createdAt: at,
          updatedAt: at,
        });
        const updated = await tx
          .update(proposals)
          .set({ status: 'accepted', updatedAt: at })
          .where(and(eq(proposals.id, proposal.id), eq(proposals.userId, user.id)))
          .returning();
        const row = updated[0];
        if (row === undefined) throw new ApiError('not_found', 'Proposal not found.');
        return row;
      });
      return { status: 200, body: toProposal(accepted) };
    }),
  );
}
