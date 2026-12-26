import {
  GeneratePlanBodySchema,
  PlannedWorkoutParamsSchema,
  TrainingPlanParamsSchema,
  UpdatePlannedWorkoutBodySchema,
  canUndoMove,
  localDateInTimeZone,
  moveOptions,
} from '@fuelstride/core';
import { and, eq, sql } from 'drizzle-orm';
import type { Hono, MiddlewareHandler } from 'hono';
import type { z } from 'zod';

import {
  consents,
  plannedWorkouts,
  profiles,
  proposals,
  trainingPlans,
  users,
  workouts,
  type PlannedWorkoutRow,
} from '../db/schema.js';
import type { Database } from '../db/client.js';
import { ApiError } from '../errors.js';
import type { AppEnv } from '../http/app-env.js';
import type { AppDeps } from '../http/deps.js';
import { defineRoute } from '../http/route.js';
import { sessionUser } from '../http/session.js';
import { TRAINING_PLAN_JOB_KIND, loadGoalForUser } from '../jobs/plans/index.js';
import { matchRecordedWorkouts } from '../jobs/plans/matching.js';
import { loadActiveTrainingPlan, loadTrainingPlan } from '../jobs/plans/store.js';
import { enqueueJob } from '../jobs/runner.js';
import { toPlannedWorkout } from './mappers.js';

export type GeneratePlanBody = z.infer<typeof GeneratePlanBodySchema>;
export type TrainingPlanParams = z.infer<typeof TrainingPlanParamsSchema>;
export type PlannedWorkoutParams = z.infer<typeof PlannedWorkoutParamsSchema>;
export type UpdatePlannedWorkoutBody = z.infer<typeof UpdatePlannedWorkoutBodySchema>;

const DEFAULT_TIME_ZONE = 'Pacific/Auckland';

/** Today in the person's time zone. */
async function todayFor(db: Database, userId: string, at: Date): Promise<string> {
  const rows = await db
    .select({ timeZone: profiles.timeZone })
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .limit(1);
  return localDateInTimeZone(at.toISOString(), rows[0]?.timeZone ?? DEFAULT_TIME_ZONE);
}

/** Refuse a move to a day `moveOptions` does not offer, unless it undoes the last move. */
async function assertCanMove(
  db: Database,
  userId: string,
  planId: string,
  existing: PlannedWorkoutRow,
  date: string,
  today: string,
): Promise<void> {
  const plan = await loadTrainingPlan(db, userId, planId);
  if (plan === null) throw new ApiError('not_found', 'Training plan not found.');
  const options = moveOptions(plan, existing.id, today);
  if (options.dates.includes(date)) return;
  if (date === existing.movedFrom) {
    const rows = await db
      .select({ id: plannedWorkouts.id, movedFrom: plannedWorkouts.movedFrom })
      .from(plannedWorkouts)
      .where(eq(plannedWorkouts.planId, planId));
    const moved = new Set(rows.filter((row) => row.movedFrom !== null).map((row) => row.id));
    if (canUndoMove(plan, existing.id, date, moved)) return;
  }
  throw new ApiError('conflict', options.message ?? 'This session cannot move to that day.');
}

export function registerPlanRoutes(
  app: Hono<AppEnv>,
  deps: AppDeps,
  guard: MiddlewareHandler<AppEnv>,
): void {
  const { db, now, ai } = deps;

  app.post(
    '/v1/plans/generate',
    guard,
    defineRoute<undefined, undefined, GeneratePlanBody>(
      'generate-training-plan',
      async ({ c, body }) => {
        const user = sessionUser(c);
        if (!(await ai.hasClientForUser(user.id))) {
          throw new ApiError(
            'feature_unavailable',
            'Training-plan generation is not configured on this server.',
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
            'Turn on AI processing before generating a training plan.',
          );
        }
        const goal = await loadGoalForUser(db, user.id, body.goalId);
        if (goal === null) {
          throw new ApiError('not_found', 'Goal not found.');
        }
        const jobId = await enqueueJob(
          db,
          {
            kind: TRAINING_PLAN_JOB_KIND,
            payload: { userId: user.id, goalId: body.goalId },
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
    '/v1/plans/active',
    guard,
    defineRoute('get-active-plan', async ({ c }) => {
      const user = sessionUser(c);
      const plan = await loadActiveTrainingPlan(db, user.id);
      if (plan === null) throw new ApiError('not_found', 'No active training plan yet.');
      return { status: 200, body: plan };
    }),
  );

  app.get(
    '/v1/plans/:id',
    guard,
    defineRoute<TrainingPlanParams>('get-training-plan', async ({ c, params }) => {
      const user = sessionUser(c);
      const plan = await loadTrainingPlan(db, user.id, params.id);
      if (plan === null) throw new ApiError('not_found', 'Training plan not found.');
      return { status: 200, body: plan };
    }),
  );

  app.post(
    '/v1/plans/:id/stop',
    guard,
    defineRoute<TrainingPlanParams>('stop-training-plan', async ({ c, params }) => {
      const user = sessionUser(c);
      const at = now();
      await db.transaction(async (tx) => {
        // The same lock as accepting a proposal, so the two cannot interleave.
        await tx.select({ id: users.id }).from(users).where(eq(users.id, user.id)).for('update');
        const rows = await tx
          .select({ status: trainingPlans.status })
          .from(trainingPlans)
          .where(and(eq(trainingPlans.id, params.id), eq(trainingPlans.userId, user.id)))
          .limit(1)
          .for('update');
        const plan = rows[0];
        if (plan === undefined) throw new ApiError('not_found', 'Training plan not found.');
        if (plan.status !== 'active') return;
        await tx
          .update(trainingPlans)
          .set({ status: 'archived', updatedAt: at })
          .where(and(eq(trainingPlans.id, params.id), eq(trainingPlans.userId, user.id)));
        // Changes suggested for this plan can no longer be applied, so they stop being offered.
        await tx
          .update(proposals)
          .set({ status: 'rejected', updatedAt: at })
          .where(
            and(
              eq(proposals.userId, user.id),
              eq(proposals.kind, 'plan_adjustment'),
              eq(proposals.status, 'pending'),
              sql`${proposals.payload} ->> 'planId' = ${params.id}`,
            ),
          );
      });
      return { status: 200, body: { ok: true as const } };
    }),
  );

  app.get(
    '/v1/plans/:id/workouts/:workoutId/move-options',
    guard,
    defineRoute<PlannedWorkoutParams>('get-planned-workout-move-options', async ({ c, params }) => {
      const user = sessionUser(c);
      const plan = await loadTrainingPlan(db, user.id, params.id);
      const workout = plan?.weeks
        .flatMap((week) => week.days)
        .find((day) => day.id === params.workoutId);
      if (plan === null || workout === undefined) {
        throw new ApiError('not_found', 'Planned workout not found.');
      }
      if (plan.status !== 'active') {
        throw new ApiError('conflict', 'Only the active training plan can be changed.');
      }
      const today = await todayFor(db, user.id, now());
      return {
        status: 200,
        body: {
          workoutId: workout.id,
          date: workout.date,
          ...moveOptions(plan, workout.id, today),
        },
      };
    }),
  );

  app.patch(
    '/v1/plans/:id/workouts/:workoutId',
    guard,
    defineRoute<PlannedWorkoutParams, undefined, UpdatePlannedWorkoutBody>(
      'update-planned-workout',
      async ({ c, params, body }) => {
        const user = sessionUser(c);
        const updated = await db.transaction(async (tx) => {
          const planRows = await tx
            .select()
            .from(trainingPlans)
            .where(and(eq(trainingPlans.id, params.id), eq(trainingPlans.userId, user.id)))
            .limit(1)
            .for('update');
          const plan = planRows[0];
          if (plan === undefined) throw new ApiError('not_found', 'Training plan not found.');
          if (plan.status !== 'active') {
            throw new ApiError('conflict', 'Only the active training plan can be changed.');
          }

          const workoutRows = await tx
            .select()
            .from(plannedWorkouts)
            .where(
              and(eq(plannedWorkouts.id, params.workoutId), eq(plannedWorkouts.planId, plan.id)),
            )
            .limit(1)
            .for('update');
          const existing = workoutRows[0];
          if (existing === undefined) {
            throw new ApiError('not_found', 'Planned workout not found.');
          }

          if (body.completedWorkoutId !== undefined) {
            const completedRows = await tx
              .select({ id: workouts.id })
              .from(workouts)
              .where(and(eq(workouts.id, body.completedWorkoutId), eq(workouts.userId, user.id)))
              .limit(1);
            if (completedRows[0] === undefined) {
              throw new ApiError('validation_error', 'Invalid request', [
                {
                  source: 'body',
                  path: 'completedWorkoutId',
                  code: 'invalid_value',
                  message: 'Workout not found.',
                },
              ]);
            }
          }

          const at = now();
          const updates: Partial<typeof plannedWorkouts.$inferInsert> = { updatedAt: at };
          if (body.status !== undefined) updates.status = body.status;
          // The day it lands on, when this is a move and that day is today.
          let movedToToday: string | undefined;
          if (body.date !== undefined && body.date !== existing.date) {
            const today = await todayFor(tx, user.id, at);
            await assertCanMove(tx, user.id, plan.id, existing, body.date, today);
            updates.date = body.date;
            updates.movedFrom = existing.date;
            if (body.date === today) movedToToday = today;
          }
          if (body.completedWorkoutId !== undefined) {
            updates.completedWorkoutId = body.completedWorkoutId;
          }
          const rows = await tx
            .update(plannedWorkouts)
            .set(updates)
            .where(
              and(eq(plannedWorkouts.id, params.workoutId), eq(plannedWorkouts.planId, plan.id)),
            )
            .returning();
          const row = rows[0];
          if (row === undefined) throw new ApiError('not_found', 'Planned workout not found.');
          if (movedToToday === undefined) return row;
          // Training already recorded today may be this session.
          await matchRecordedWorkouts(tx, user.id, movedToToday, at);
          const matched = await tx
            .select()
            .from(plannedWorkouts)
            .where(eq(plannedWorkouts.id, row.id));
          return matched[0] ?? row;
        });
        return { status: 200, body: toPlannedWorkout(updated) };
      },
    ),
  );
}
