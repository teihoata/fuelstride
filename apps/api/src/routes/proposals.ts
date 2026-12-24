import {
  GroceryChangePayloadSchema,
  MealPlanSchema,
  MealSwapPayloadSchema,
  PlanAdjustmentPayloadSchema,
  ProposalListQuerySchema,
  ProposalParamsSchema,
  RejectProposalBodySchema,
  TrainingPlanSchema,
  addDays,
  localDateInTimeZone,
  numberPlanWeeksFromOne,
  unsuitableMeals,
  type MealPlan,
  Uuid,
  weeksOverlap,
} from '@fuelstride/core';
import { and, asc, desc, eq, inArray, lt } from 'drizzle-orm';
import type { Hono, MiddlewareHandler } from 'hono';
import type { z } from 'zod';

import { uuidv7 } from '../crypto.js';
import { profileTimeZone } from '../data/store.js';
import type { Database } from '../db/client.js';
import {
  goals,
  groceryItems,
  groceryLists,
  mealPlans,
  plannedWorkouts,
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
import { loadProfile, loadRecipes } from '../jobs/meals/data.js';
import { matchRecordedWorkouts } from '../jobs/plans/matching.js';
import { insertTrainingPlan } from '../jobs/plans/store.js';
import { toMealPlan, toProposal } from './mappers.js';

export type ProposalListQuery = z.infer<typeof ProposalListQuerySchema>;
export type ProposalParams = z.infer<typeof ProposalParamsSchema>;
export type RejectProposalBody = z.infer<typeof RejectProposalBodySchema>;

const DEFAULT_PAGE_SIZE = 50;

function hasKey(value: unknown, key: string): boolean {
  return typeof value === 'object' && value !== null && key in value;
}

function invalidCursor(message: string): ApiError {
  return new ApiError('validation_error', 'Invalid request', [
    { source: 'query', path: 'cursor', code: 'invalid_value', message },
  ]);
}

/** Preferences can change between a proposal and its acceptance, so they are checked here too. */
async function assertSuitableMeals(db: Database, userId: string, plan: MealPlan): Promise<void> {
  const profile = await loadProfile(db, userId);
  const problems = unsuitableMeals(plan, profile.dietary, await loadRecipes(db));
  if (problems.length > 0) {
    throw new ApiError(
      'validation_error',
      'These meals no longer fit your allergies, dislikes or dietary pattern.',
      problems,
    );
  }
}

/**
 * Accepting a week replaces the accepted plan for that week only. Weeks that are over are archived
 * with it, so what stays active is what is still to be eaten.
 */
async function archiveReplacedWeeks(
  db: Database,
  userId: string,
  weekStart: string,
  at: Date,
): Promise<void> {
  const active = await db
    .select({ id: mealPlans.id, weekStart: mealPlans.weekStart })
    .from(mealPlans)
    .where(and(eq(mealPlans.userId, userId), eq(mealPlans.status, 'active')));
  const today = localDateInTimeZone(at.toISOString(), await profileTimeZone(db, userId));
  const replaced = active
    .filter((row) => weeksOverlap(row.weekStart, weekStart) || addDays(row.weekStart, 6) < today)
    .map((row) => row.id);
  if (replaced.length === 0) return;
  await db
    .update(mealPlans)
    .set({ status: 'archived', updatedAt: at })
    .where(and(eq(mealPlans.userId, userId), inArray(mealPlans.id, replaced)));
}

export function registerProposalRoutes(
  app: Hono<AppEnv>,
  deps: AppDeps,
  guard: MiddlewareHandler<AppEnv>,
): void {
  const { db, now } = deps;

  app.get(
    '/v1/proposals',
    guard,
    defineRoute<undefined, ProposalListQuery>('list-proposals', async ({ c, query }) => {
      const user = sessionUser(c);
      if (query.cursor !== undefined && !Uuid.safeParse(query.cursor).success) {
        throw invalidCursor('Cursor must be a valid UUID');
      }
      const limit = query.limit ?? DEFAULT_PAGE_SIZE;
      const filters = [eq(proposals.userId, user.id)];
      if (query.kind !== undefined) filters.push(eq(proposals.kind, query.kind));
      if (query.status !== undefined) filters.push(eq(proposals.status, query.status));
      if (query.cursor !== undefined) filters.push(lt(proposals.id, query.cursor));
      const rows = await db
        .select()
        .from(proposals)
        .where(and(...filters))
        // Newest first: the apps show the first of the first page.
        .orderBy(desc(proposals.id))
        .limit(limit + 1);
      const hasMore = rows.length > limit;
      const items = rows.slice(0, limit).map(toProposal);
      const last = items[items.length - 1];
      return {
        status: 200,
        body: { items, nextCursor: hasMore && last !== undefined ? last.id : null },
      };
    }),
  );

  app.post(
    '/v1/proposals/:id/accept',
    guard,
    defineRoute<ProposalParams>('accept-proposal', async ({ c, params }) => {
      const user = sessionUser(c);
      const at = now();
      const accepted = await db.transaction(async (tx) => {
        // Serialize acceptance per user so two pending proposals accepted at once cannot both
        // insert an active plan and trip the one-active-per-user unique index.
        await tx.select({ id: users.id }).from(users).where(eq(users.id, user.id)).for('update');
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

        if (proposal.kind === 'training_plan') {
          const parsed = TrainingPlanSchema.safeParse(proposal.payload);
          if (!parsed.success) {
            throw new ApiError('validation_error', 'The proposed training plan is not valid.');
          }
          const plan = parsed.data;
          if (plan.userId !== user.id) {
            throw new ApiError('conflict', 'The proposed training plan belongs to another user.');
          }
          const goalRows = await tx
            .select({ id: goals.id })
            .from(goals)
            .where(and(eq(goals.id, plan.goalId), eq(goals.userId, user.id)))
            .limit(1);
          if (goalRows[0] === undefined) {
            throw new ApiError('conflict', 'The goal for this training plan no longer exists.');
          }
          const existingRows = await tx
            .select({ id: trainingPlans.id })
            .from(trainingPlans)
            .where(eq(trainingPlans.id, plan.id))
            .limit(1);
          if (existingRows[0] !== undefined) {
            throw new ApiError('conflict', 'That training plan already exists.');
          }
          await tx
            .update(trainingPlans)
            .set({ status: 'archived', updatedAt: at })
            .where(and(eq(trainingPlans.userId, user.id), eq(trainingPlans.status, 'active')));
          await insertTrainingPlan(
            tx,
            { ...plan, weeks: numberPlanWeeksFromOne(plan.weeks) },
            'active',
            at,
          );
          // What was already recorded from the start date on, such as this morning's run.
          await matchRecordedWorkouts(tx, user.id, plan.startDate, at);
        } else if (proposal.kind === 'meal_plan') {
          if (hasKey(proposal.payload, 'mealPlanId')) {
            const parsed = MealSwapPayloadSchema.safeParse(proposal.payload);
            if (!parsed.success) {
              throw new ApiError('validation_error', 'The proposed meal swap is not valid.');
            }
            const swap = parsed.data;
            const planRows = await tx
              .select()
              .from(mealPlans)
              .where(and(eq(mealPlans.id, swap.mealPlanId), eq(mealPlans.userId, user.id)))
              .limit(1)
              .for('update');
            const plan = planRows[0];
            if (plan === undefined) {
              throw new ApiError('conflict', 'The meal plan for this swap no longer exists.');
            }
            if (plan.status !== 'active') {
              throw new ApiError('conflict', 'Only the active meal plan can be swapped.');
            }
            const day = plan.days.find((entry) => entry.date === swap.date);
            const meal = day?.meals.find((entry) => entry.slot === swap.slot);
            if (day === undefined || meal === undefined) {
              throw new ApiError(
                'conflict',
                'The meal this swap was for is no longer in the meal plan.',
              );
            }
            const recipeRows = await tx
              .select({ id: recipes.id })
              .from(recipes)
              .where(eq(recipes.id, swap.recipeId))
              .limit(1);
            if (recipeRows[0] === undefined) {
              throw new ApiError('conflict', 'The recipe for this meal swap no longer exists.');
            }
            await assertSuitableMeals(tx, user.id, {
              ...toMealPlan(plan),
              days: [
                {
                  date: swap.date,
                  meals: [{ slot: swap.slot, recipeId: swap.recipeId, servings: 1 }],
                },
              ],
            });
            const days = plan.days.map((entry) =>
              entry.date === swap.date
                ? {
                    date: entry.date,
                    meals: entry.meals.map((existing) =>
                      existing.slot === swap.slot
                        ? {
                            slot: existing.slot,
                            recipeId: swap.recipeId,
                            servings: swap.servings ?? existing.servings,
                          }
                        : {
                            slot: existing.slot,
                            recipeId: existing.recipeId,
                            servings: existing.servings,
                          },
                    ),
                  }
                : {
                    date: entry.date,
                    meals: entry.meals.map((existing) => ({
                      slot: existing.slot,
                      recipeId: existing.recipeId,
                      servings: existing.servings,
                    })),
                  },
            );
            await tx
              .update(mealPlans)
              .set({ days, updatedAt: at })
              .where(and(eq(mealPlans.id, plan.id), eq(mealPlans.userId, user.id)));
          } else {
            const parsed = MealPlanSchema.safeParse(proposal.payload);
            if (!parsed.success) {
              throw new ApiError('validation_error', 'The proposed meal plan is not valid.');
            }
            const plan = parsed.data;
            if (plan.userId !== user.id) {
              throw new ApiError('conflict', 'The proposed meal plan belongs to another user.');
            }
            await assertSuitableMeals(tx, user.id, plan);
            await archiveReplacedWeeks(tx, user.id, plan.weekStart, at);
            await tx.insert(mealPlans).values({
              id: plan.id,
              userId: user.id,
              weekStart: plan.weekStart,
              status: 'active',
              days: plan.days,
              createdAt: at,
              updatedAt: at,
            });
          }
        } else if (proposal.kind === 'plan_adjustment') {
          const parsed = PlanAdjustmentPayloadSchema.safeParse(proposal.payload);
          if (!parsed.success) {
            throw new ApiError('validation_error', 'The proposed plan adjustment is not valid.');
          }
          const adjustment = parsed.data;
          const planRows = await tx
            .select()
            .from(trainingPlans)
            .where(and(eq(trainingPlans.id, adjustment.planId), eq(trainingPlans.userId, user.id)))
            .limit(1)
            .for('update');
          const plan = planRows[0];
          if (plan === undefined) {
            throw new ApiError(
              'conflict',
              'The training plan for this adjustment no longer exists.',
            );
          }
          if (plan.status !== 'active') {
            throw new ApiError('conflict', 'Only the active training plan can be adjusted.');
          }
          for (const change of adjustment.changes) {
            const workoutRows = await tx
              .select({ id: plannedWorkouts.id })
              .from(plannedWorkouts)
              .where(
                and(eq(plannedWorkouts.id, change.workoutId), eq(plannedWorkouts.planId, plan.id)),
              )
              .limit(1)
              .for('update');
            if (workoutRows[0] === undefined) {
              throw new ApiError(
                'conflict',
                'The proposed plan adjustment refers to a workout that is no longer in the plan.',
              );
            }
            const updates: Partial<typeof plannedWorkouts.$inferInsert> = { updatedAt: at };
            if (change.status !== undefined) updates.status = change.status;
            if (change.date !== undefined) updates.date = change.date;
            if (change.title !== undefined) updates.title = change.title;
            if (change.purpose !== undefined) updates.purpose = change.purpose;
            if (change.durationMin !== undefined) updates.durationMin = change.durationMin;
            if (change.intensity !== undefined) updates.intensity = change.intensity;
            if (change.steps !== undefined) updates.steps = change.steps;
            await tx
              .update(plannedWorkouts)
              .set(updates)
              .where(
                and(eq(plannedWorkouts.id, change.workoutId), eq(plannedWorkouts.planId, plan.id)),
              );
          }
          await tx
            .update(trainingPlans)
            .set({ updatedAt: at })
            .where(and(eq(trainingPlans.id, plan.id), eq(trainingPlans.userId, user.id)));
        } else {
          const parsed = GroceryChangePayloadSchema.safeParse(proposal.payload);
          if (!parsed.success) {
            throw new ApiError('validation_error', 'The proposed grocery change is not valid.');
          }
          const change = parsed.data;
          const listRows = await tx
            .select()
            .from(groceryLists)
            .where(and(eq(groceryLists.id, change.listId), eq(groceryLists.userId, user.id)))
            .limit(1)
            .for('update');
          const list = listRows[0];
          if (list === undefined) {
            throw new ApiError('conflict', 'The grocery list for this change no longer exists.');
          }
          const existingItems = await tx
            .select()
            .from(groceryItems)
            .where(eq(groceryItems.listId, list.id))
            .orderBy(asc(groceryItems.position), asc(groceryItems.id))
            .for('update');
          const itemsById = new Map(existingItems.map((item) => [item.id, item]));
          let nextPosition =
            existingItems.reduce((max, item) => Math.max(max, item.position), -1) + 1;
          for (const itemChange of change.changes) {
            if (itemChange.action === 'add') {
              await tx.insert(groceryItems).values({
                id: uuidv7(at.getTime()),
                listId: list.id,
                position: nextPosition,
                name: itemChange.name,
                quantity: itemChange.quantity,
                unit: itemChange.unit,
                grams: null,
                aisle: itemChange.aisle ?? 'other',
                checked: false,
                fromRecipeIds: [],
                version: 1,
                createdAt: at,
                updatedAt: at,
              });
              nextPosition += 1;
              continue;
            }
            const existing = itemsById.get(itemChange.itemId);
            if (existing === undefined) {
              throw new ApiError(
                'conflict',
                'The grocery item this change refers to is no longer on the list.',
              );
            }
            if (existing.version !== itemChange.version) {
              throw new ApiError(
                'conflict',
                'The grocery list changed since this proposal was made.',
              );
            }
            if (itemChange.action === 'remove') {
              const deleted = await tx
                .delete(groceryItems)
                .where(
                  and(
                    eq(groceryItems.id, itemChange.itemId),
                    eq(groceryItems.listId, list.id),
                    eq(groceryItems.version, itemChange.version),
                  ),
                )
                .returning({ id: groceryItems.id });
              if (deleted[0] === undefined) {
                throw new ApiError(
                  'conflict',
                  'The grocery list changed since this proposal was made.',
                );
              }
              itemsById.delete(itemChange.itemId);
              continue;
            }
            const updates: Partial<typeof groceryItems.$inferInsert> = {
              version: existing.version + 1,
              updatedAt: at,
            };
            if (itemChange.name !== undefined) updates.name = itemChange.name;
            if (itemChange.quantity !== undefined) updates.quantity = itemChange.quantity;
            if (itemChange.unit !== undefined) {
              updates.unit = itemChange.unit;
              if (itemChange.unit !== existing.unit) updates.grams = null;
            }
            const updatedRows = await tx
              .update(groceryItems)
              .set(updates)
              .where(
                and(
                  eq(groceryItems.id, itemChange.itemId),
                  eq(groceryItems.listId, list.id),
                  eq(groceryItems.version, itemChange.version),
                ),
              )
              .returning();
            const updated = updatedRows[0];
            if (updated === undefined) {
              throw new ApiError(
                'conflict',
                'The grocery list changed since this proposal was made.',
              );
            }
            itemsById.set(itemChange.itemId, updated);
          }
          await tx
            .update(groceryLists)
            .set({ updatedAt: at })
            .where(and(eq(groceryLists.id, list.id), eq(groceryLists.userId, user.id)));
        }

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

  app.post(
    '/v1/proposals/:id/reject',
    guard,
    defineRoute<ProposalParams, undefined, RejectProposalBody>(
      'reject-proposal',
      async ({ c, params }) => {
        const user = sessionUser(c);
        const at = now();
        const rejected = await db.transaction(async (tx) => {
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
          const updated = await tx
            .update(proposals)
            .set({ status: 'rejected', updatedAt: at })
            .where(and(eq(proposals.id, proposal.id), eq(proposals.userId, user.id)))
            .returning();
          const row = updated[0];
          if (row === undefined) throw new ApiError('not_found', 'Proposal not found.');
          return row;
        });
        return { status: 200, body: toProposal(rejected) };
      },
    ),
  );
}
