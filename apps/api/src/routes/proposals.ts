import {
  LocalDate,
  MealPlanSchema,
  NonEmptyString,
  PositiveNumber,
  ProposalListQuerySchema,
  ProposalParamsSchema,
  RejectProposalBodySchema,
  TrainingPlanSchema,
  Uuid,
  WorkoutIntensitySchema,
  WorkoutStepSchema,
} from '@fuelstride/core';
import { and, asc, eq, gt } from 'drizzle-orm';
import type { Hono, MiddlewareHandler } from 'hono';
import { z } from 'zod';

import {
  goals,
  mealPlans,
  plannedWorkouts,
  proposals,
  trainingPlans,
  users,
} from '../db/schema.js';
import { ApiError } from '../errors.js';
import type { AppEnv } from '../http/app-env.js';
import type { AppDeps } from '../http/deps.js';
import { defineRoute } from '../http/route.js';
import { sessionUser } from '../http/session.js';
import { insertTrainingPlan } from '../jobs/plans/store.js';
import { toProposal } from './mappers.js';

export type ProposalListQuery = z.infer<typeof ProposalListQuerySchema>;
export type ProposalParams = z.infer<typeof ProposalParamsSchema>;
export type RejectProposalBody = z.infer<typeof RejectProposalBodySchema>;

const DEFAULT_PAGE_SIZE = 50;

const PlanAdjustmentChangeSchema = z
  .strictObject({
    workoutId: Uuid,
    status: z.enum(['planned', 'skipped', 'moved']).optional(),
    date: LocalDate.optional(),
    title: NonEmptyString.optional(),
    purpose: NonEmptyString.optional(),
    durationMin: PositiveNumber.optional(),
    intensity: WorkoutIntensitySchema.optional(),
    steps: z.array(WorkoutStepSchema).optional(),
  })
  .refine(
    (change) =>
      (['status', 'date', 'title', 'purpose', 'durationMin', 'intensity', 'steps'] as const).some(
        (field) => change[field] !== undefined,
      ),
    {
      error: 'Each change needs at least one field to change besides workoutId',
      path: ['workoutId'],
    },
  );

const PlanAdjustmentPayloadSchema = z.strictObject({
  planId: Uuid,
  goalId: Uuid.optional(),
  rationale: NonEmptyString.optional(),
  changes: z.array(PlanAdjustmentChangeSchema).min(1),
});

function invalidCursor(message: string): ApiError {
  return new ApiError('validation_error', 'Invalid request', [
    { source: 'query', path: 'cursor', code: 'invalid_value', message },
  ]);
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
      if (query.cursor !== undefined) filters.push(gt(proposals.id, query.cursor));
      const rows = await db
        .select()
        .from(proposals)
        .where(and(...filters))
        .orderBy(asc(proposals.id))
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
          await insertTrainingPlan(tx, plan, 'active', at);
        } else if (proposal.kind === 'meal_plan') {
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
          throw new ApiError(
            'conflict',
            'Only training plan and meal plan proposals can be accepted.',
          );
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
