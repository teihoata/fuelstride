import {
  generateTrainingPlan,
  sanitiseGoal,
  sanitiseProfile,
  type TrainingPlanInput,
} from '@fuelstride/ai';
import {
  Uuid,
  addDays,
  buildDailySummaries,
  dailyLoadSeries,
  formatDate,
  localDateInTimeZone,
  type Goal,
  type Profile,
  type Readiness,
} from '@fuelstride/core';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';

import { uuidv7 } from '../../crypto.js';
import { selectForAi } from '../../data/policy.js';
import type { Database } from '../../db/client.js';
import { consents, goals, profiles, proposals } from '../../db/schema.js';
import { ApiError } from '../../errors.js';
import type { AppDeps } from '../../http/deps.js';
import { toGoal, toProfile } from '../../routes/mappers.js';
import {
  createJobHandlers,
  defineJobHandler,
  type JobHandler,
  type JobHandlers,
} from '../runner.js';

export const TRAINING_PLAN_JOB_KIND = 'training_plan_generation';

const PLAN_WEEKS = 4;
const HISTORY_DAYS = 42;

export const TrainingPlanJobPayloadSchema = z.strictObject({
  userId: Uuid,
  goalId: Uuid,
});

export type TrainingPlanJobPayload = z.infer<typeof TrainingPlanJobPayloadSchema>;

/** Load a goal only when it belongs to the signed-in user. */
export async function loadGoalForUser(
  db: Database,
  userId: string,
  goalId: string,
): Promise<Goal | null> {
  const rows = await db
    .select()
    .from(goals)
    .where(and(eq(goals.id, goalId), eq(goals.userId, userId)))
    .limit(1);
  const row = rows[0];
  return row === undefined ? null : toGoal(row);
}

async function loadProfile(db: Database, userId: string): Promise<Profile> {
  const rows = await db.select().from(profiles).where(eq(profiles.userId, userId)).limit(1);
  const row = rows[0];
  if (row === undefined) throw new ApiError('validation_error', 'Complete your profile first.');
  return toProfile(row);
}

/**
 * Build the generator input from policy-filtered health data: everything sent to the model comes
 * from `selectForAi`, so unconsented sources and Strava are never included.
 */
export async function buildPlanInput(
  db: Database,
  userId: string,
  goal: Goal,
  now: Date,
): Promise<TrainingPlanInput> {
  const profile = await loadProfile(db, userId);
  const today = localDateInTimeZone(now.toISOString(), profile.timeZone);
  const historyFrom = addDays(today, -HISTORY_DAYS);
  const historyTo = addDays(today, -1);
  const data = await selectForAi(db, userId, {
    now,
    timeZone: profile.timeZone,
    from: historyFrom,
    to: historyTo,
  });
  const dailyLoads = dailyLoadSeries(data.workouts, {
    timeZone: profile.timeZone,
    from: historyFrom,
    to: historyTo,
  });
  const summaries = buildDailySummaries({
    workouts: data.workouts,
    samples: data.samples,
    sleep: data.sleepSessions,
    timeZone: profile.timeZone,
    from: historyFrom,
    to: historyTo,
  });
  const readiness: Readiness = summaries[summaries.length - 1]?.readiness ?? {
    status: 'insufficient_data',
  };
  return {
    userId,
    goalId: goal.id,
    today,
    startDate: today,
    weeks: PLAN_WEEKS,
    profile: sanitiseProfile(profile),
    goal: sanitiseGoal(goal),
    history: dailyLoads.map((day) => ({ date: day.date, load: day.load })),
    readiness,
  };
}

/**
 * Generate a training plan for a queued request through `selectForAi` and the AI generator, then
 * store the validated plan as a pending `training_plan` proposal for the user to accept.
 */
export function createTrainingPlanJobHandler(deps: AppDeps): JobHandler {
  const { db, ai } = deps;

  return defineJobHandler(TrainingPlanJobPayloadSchema, async (payload, context) => {
    if (!(await ai.hasClientForUser(payload.userId))) {
      throw new ApiError('feature_unavailable', 'Training-plan generation is not configured.');
    }
    const consentRows = await db
      .select({ aiProcessing: consents.aiProcessing })
      .from(consents)
      .where(eq(consents.userId, payload.userId))
      .limit(1);
    if (consentRows[0]?.aiProcessing !== true) {
      throw new ApiError(
        'consent_required',
        'Turn on AI processing before generating a training plan.',
      );
    }
    const aiClient = await ai.clientForUser(payload.userId);
    if (aiClient === null) {
      throw new ApiError('feature_unavailable', 'Training-plan generation is not configured.');
    }

    const goal = await loadGoalForUser(db, payload.userId, payload.goalId);
    if (goal === null) {
      throw new ApiError('not_found', 'Goal not found.');
    }

    const input = await buildPlanInput(db, payload.userId, goal, context.now);
    const result = await generateTrainingPlan(aiClient, input, {
      now: context.now,
      newId: () => uuidv7(context.now.getTime()),
    });
    if (!result.ok) {
      throw new ApiError(
        result.code,
        result.message,
        'violations' in result ? result.violations : undefined,
      );
    }

    const at = context.now;
    const proposalId = uuidv7(at.getTime());
    await db.insert(proposals).values({
      id: proposalId,
      userId: payload.userId,
      kind: 'training_plan',
      payload: result.value,
      summary: `${String(input.weeks)}-week training plan starting ${formatDate(input.startDate)}`,
      status: 'pending',
      createdBy: 'generator',
      createdAt: at,
      updatedAt: at,
    });
    return { proposalId };
  });
}

export function createPlanJobHandlers(deps: AppDeps): JobHandlers {
  return createJobHandlers({
    [TRAINING_PLAN_JOB_KIND]: createTrainingPlanJobHandler(deps),
  });
}
