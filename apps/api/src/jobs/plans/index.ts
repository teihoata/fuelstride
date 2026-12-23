import {
  generateTrainingPlan,
  sanitiseGoal,
  sanitiseProfile,
  type TrainingPlanInput,
} from '@fuelstride/ai';
import {
  SOURCE_IDS,
  Uuid,
  addDays,
  buildDailySummaries,
  dailyLoadSeries,
  dedupeWorkouts,
  formatDate,
  localDateInTimeZone,
  summariseRecentWeeks,
  type Goal,
  type Profile,
  type Readiness,
  type SourceId,
  type Workout,
} from '@fuelstride/core';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';

import { uuidv7 } from '../../crypto.js';
import { loadContextFor } from '../../data/loadContext.js';
import { selectForAi, selectForDisplay } from '../../data/policy.js';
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

const SOURCE_NAMES: Record<SourceId, string> = {
  apple_health: 'Apple Health',
  health_connect: 'Health Connect',
  strava: 'Strava',
  garmin: 'Garmin',
  oura: 'Oura',
  whoop: 'WHOOP',
  polar: 'Polar',
  withings: 'Withings',
  google_health: 'Google Health',
  file_import: 'Imported files',
  manual: 'Manual entries',
};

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

/** Sources holding sessions the model is not shown: named to it, with nothing else from them. */
function withheldSources(shown: readonly Workout[], all: readonly Workout[]): string[] {
  const shownIds = new Set(shown.map((workout) => workout.id));
  const hidden = all.filter((workout) => !shownIds.has(workout.id));
  const sessions = dedupeWorkouts(shown).length;
  return SOURCE_IDS.filter((source) => {
    const own = hidden.filter((workout) => workout.source === source);
    // A copy of a session the model already sees is not a hidden session.
    return dedupeWorkouts([...shown, ...own]).length > sessions;
  }).map((source) => SOURCE_NAMES[source]);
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
  const loadContext = await loadContextFor(db, userId, selectForAi, now);
  // Readiness is today's, from last night's sleep and everything before it, as the app shows it.
  const everything = await selectForAi(db, userId, { now, timeZone: profile.timeZone });
  const dailyLoads = dailyLoadSeries(data.workouts, {
    ...loadContext,
    timeZone: profile.timeZone,
    from: historyFrom,
    to: historyTo,
  });
  const summaries = buildDailySummaries({
    workouts: everything.workouts,
    samples: everything.samples,
    sleep: everything.sleepSessions,
    timeZone: profile.timeZone,
    from: today,
    to: today,
    loadContext,
  });
  // Only the names of withheld sources go any further than this function.
  const all = await selectForDisplay(db, userId, {
    now,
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
    recentWeeks: summariseRecentWeeks(data.workouts, {
      timeZone: profile.timeZone,
      today,
      weeks: HISTORY_DAYS / 7,
    }),
    withheldSources: withheldSources(data.workouts, all.workouts),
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
