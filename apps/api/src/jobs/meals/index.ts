import {
  generateMealPlan,
  sanitiseGoal,
  sanitiseProfile,
  type MealPlanInput,
} from '@fuelstride/ai';
import { LocalDate, Uuid, addDays, formatDate, type NutritionTargets } from '@fuelstride/core';
import { eq } from 'drizzle-orm';
import { z } from 'zod';

import { uuidv7 } from '../../crypto.js';
import { selectForAi } from '../../data/policy.js';
import { consents, proposals } from '../../db/schema.js';
import { ApiError } from '../../errors.js';
import type { AppDeps } from '../../http/deps.js';
import {
  createJobHandlers,
  defineJobHandler,
  type JobHandler,
  type JobHandlers,
} from '../runner.js';
import {
  buildNutritionTargets,
  loadActiveGoalOrDefault,
  loadCompletedTraining,
  loadWeightedProfile,
  loadRecipes,
} from './data.js';

export const MEAL_PLAN_JOB_KIND = 'meal_plan_generation';

export const MealPlanJobPayloadSchema = z.strictObject({
  userId: Uuid,
  weekStart: LocalDate,
});

export type MealPlanJobPayload = z.infer<typeof MealPlanJobPayloadSchema>;

/**
 * Generate a seven-day meal plan for a queued request: read the user's profile, active goal,
 * active training plan targets and the recipe library; call the AI generator with its deterministic
 * guardrails; and store the result as a pending `meal_plan` proposal for the user to accept.
 */
export function createMealPlanJobHandler(deps: AppDeps): JobHandler {
  const { db, ai, readActivePlan } = deps;

  return defineJobHandler(MealPlanJobPayloadSchema, async (payload, context) => {
    if (!(await ai.hasClientForUser(payload.userId))) {
      throw new ApiError('feature_unavailable', 'Meal-plan generation is not configured.');
    }
    const consentRows = await db
      .select({ aiProcessing: consents.aiProcessing })
      .from(consents)
      .where(eq(consents.userId, payload.userId))
      .limit(1);
    if (consentRows[0]?.aiProcessing !== true) {
      throw new ApiError(
        'consent_required',
        'Turn on AI processing before generating a meal plan.',
      );
    }
    const aiClient = await ai.clientForUser(payload.userId);
    if (aiClient === null) {
      throw new ApiError('feature_unavailable', 'Meal-plan generation is not configured.');
    }

    const profile = await loadWeightedProfile(db, payload.userId, selectForAi, context.now);
    const goal = await loadActiveGoalOrDefault(db, payload.userId);
    const plan = await readActivePlan(payload.userId);
    const weekEnd = addDays(payload.weekStart, 6);
    const completed = await loadCompletedTraining(
      db,
      payload.userId,
      selectForAi,
      profile.timeZone,
      {
        from: payload.weekStart,
        to: weekEnd,
        now: context.now,
      },
    );
    let targets: NutritionTargets[];
    try {
      targets = buildNutritionTargets(profile, goal, plan, payload.weekStart, weekEnd, completed);
    } catch (error) {
      if (error instanceof RangeError) {
        throw new ApiError('validation_error', error.message);
      }
      throw error;
    }
    const recipeList = await loadRecipes(db);
    if (recipeList.length === 0) {
      throw new ApiError('feature_unavailable', 'The recipe library is not available yet.');
    }

    const input: MealPlanInput = {
      userId: payload.userId,
      weekStart: payload.weekStart,
      profile: sanitiseProfile(profile),
      goal: sanitiseGoal(goal),
      targets,
      hasActivePlan: plan !== null,
      recipes: recipeList,
    };
    const result = await generateMealPlan(aiClient, input, {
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
      kind: 'meal_plan',
      payload: result.value,
      summary: `Seven-day meal plan starting ${formatDate(payload.weekStart)}`,
      status: 'pending',
      createdBy: 'generator',
      createdAt: at,
      updatedAt: at,
    });
    return { proposalId };
  });
}

export function createMealJobHandlers(deps: AppDeps): JobHandlers {
  return createJobHandlers({
    [MEAL_PLAN_JOB_KIND]: createMealPlanJobHandler(deps),
  });
}
