import {
  addDays,
  validateTrainingPlan,
  type Goal,
  type PlannedWorkout,
  type TrainingPlan,
  type TrainingPlanViolation,
} from '@fuelstride/core';

import type { AiClient, AiMessage } from '../client.js';
import { TrainingPlanDraftSchema, type TrainingPlanDraft } from '../drafts.js';
import type { TrainingPlanInput } from '../inputs.js';
import { TRAINING_PLAN_SYSTEM_PROMPT } from '../prompts/trainingPlan.js';
import {
  failureFromCall,
  repairRequestMessages,
  resolveRunContext,
  type GenerationResult,
  type GeneratorRunOptions,
} from './result.js';

/** Enough for a multi-week plan with adaptive thinking, streamed to avoid long-request limits. */
export const TRAINING_PLAN_MAX_TOKENS = 32_000;

export type TrainingPlanGuardrailViolation =
  | TrainingPlanViolation
  | { code: 'week_count_mismatch'; expectedWeeks: number; actualWeeks: number }
  | {
      code: 'workout_date_outside_week';
      week: number;
      date: string;
      weekStart: string;
      weekEnd: string;
    };

function userMessage(input: TrainingPlanInput): AiMessage {
  const context = {
    today: input.today,
    startDate: input.startDate,
    weeks: input.weeks,
    profile: {
      ...input.profile,
      dietary: {
        pattern: input.profile.dietary.pattern,
        allergens: input.profile.dietary.allergens,
        dislikes: input.profile.dietary.dislikes,
        cookingSkill: input.profile.dietary.cookingSkill,
        maxWeeknightMinutes: input.profile.dietary.maxWeeknightMinutes,
      },
    },
    goal: input.goal,
    // A column of zeros would read as rest; with nothing to see, say nothing.
    ...(input.history.some((day) => day.load > 0) ? { history: input.history } : {}),
    recentWeeks: input.recentWeeks,
    withheldSources: input.withheldSources,
    readiness: input.readiness,
  };
  return {
    role: 'user',
    content: `Build a ${String(input.weeks)}-week training plan from this context:\n${JSON.stringify(
      context,
      null,
      2,
    )}`,
  };
}

function goalFromInput(input: TrainingPlanInput): Goal {
  return {
    id: input.goalId,
    userId: input.userId,
    kind: input.goal.kind,
    title: input.goal.title,
    ...(input.goal.sport === undefined ? {} : { sport: input.goal.sport }),
    ...(input.goal.targetDate === undefined ? {} : { targetDate: input.goal.targetDate }),
    ...(input.goal.targetValue === undefined ? {} : { targetValue: input.goal.targetValue }),
    availability: {
      daysPerWeek: input.goal.availability.daysPerWeek,
      minutesPerDay: input.goal.availability.minutesPerDay,
    },
    constraints: input.goal.constraints,
    status: input.goal.status,
  };
}

function buildPlan(
  draft: TrainingPlanDraft,
  input: TrainingPlanInput,
  model: string,
  generatedAt: string,
  newId: () => string,
): TrainingPlan {
  return {
    id: newId(),
    userId: input.userId,
    goalId: input.goalId,
    status: 'proposed',
    startDate: input.startDate,
    weeks: draft.weeks.map((week, index) => ({
      index: index + 1,
      focus: week.focus,
      plannedLoad: week.plannedLoad,
      days: week.days.map((day): PlannedWorkout => ({
        id: newId(),
        date: day.date,
        sport: day.sport,
        title: day.title,
        purpose: day.purpose,
        durationMin: day.durationMin,
        intensity: day.intensity,
        steps: day.steps,
        status: 'planned',
      })),
    })),
    rationale: draft.rationale,
    generatedBy: { model, at: generatedAt },
  };
}

function trainingPlanStructureViolations(
  plan: TrainingPlan,
  input: TrainingPlanInput,
): TrainingPlanGuardrailViolation[] {
  const violations: TrainingPlanGuardrailViolation[] = [];
  if (plan.weeks.length !== input.weeks) {
    violations.push({
      code: 'week_count_mismatch',
      expectedWeeks: input.weeks,
      actualWeeks: plan.weeks.length,
    });
  }
  plan.weeks.forEach((week, index) => {
    const weekStart = addDays(input.startDate, index * 7);
    const weekEnd = addDays(weekStart, 6);
    for (const workout of week.days) {
      if (workout.date < weekStart || workout.date > weekEnd) {
        violations.push({
          code: 'workout_date_outside_week',
          week: index,
          date: workout.date,
          weekStart,
          weekEnd,
        });
      }
    }
  });
  return violations;
}

function trainingPlanViolations(
  plan: TrainingPlan,
  input: TrainingPlanInput,
  goal: Goal,
): TrainingPlanGuardrailViolation[] {
  return [
    ...validateTrainingPlan(plan, goal, input.history),
    ...trainingPlanStructureViolations(plan, input),
  ];
}

/**
 * Generate a training plan with one structured-output call, validate it with the core
 * `validateTrainingPlan` plus the plan-shape checks (requested week count and workout dates
 * within their week), and if it has violations send them back for one repair attempt. A plan
 * that still fails returns a typed `guardrail_violations` failure; the plan is never accepted as
 * a proposal until it passes.
 */
export async function generateTrainingPlan(
  client: AiClient,
  input: TrainingPlanInput,
  options: GeneratorRunOptions = {},
): Promise<GenerationResult<TrainingPlan, TrainingPlanGuardrailViolation>> {
  const context = resolveRunContext(options);
  const system = TRAINING_PLAN_SYSTEM_PROMPT;
  const schema = TrainingPlanDraftSchema;
  const maxTokens = TRAINING_PLAN_MAX_TOKENS;
  const prompt: AiMessage = userMessage(input);
  const goal = goalFromInput(input);

  const firstCall = await client.completeStructured({
    system,
    messages: [prompt],
    schema,
    maxTokens,
  });
  if (!firstCall.ok) {
    return failureFromCall(firstCall);
  }
  const firstPlan = buildPlan(firstCall.value, input, client.model, context.nowIso, context.newId);
  const firstViolations = trainingPlanViolations(firstPlan, input, goal);
  if (firstViolations.length === 0) {
    return { ok: true, value: firstPlan, model: client.model, repaired: false };
  }

  const repairCall = await client.completeStructured({
    system,
    messages: repairRequestMessages(prompt, firstCall.value, firstViolations),
    schema,
    maxTokens,
  });
  if (!repairCall.ok) {
    return failureFromCall(repairCall);
  }
  const repairedPlan = buildPlan(
    repairCall.value,
    input,
    client.model,
    context.nowIso,
    context.newId,
  );
  const secondViolations = trainingPlanViolations(repairedPlan, input, goal);
  if (secondViolations.length === 0) {
    return { ok: true, value: repairedPlan, model: client.model, repaired: true };
  }
  return {
    ok: false,
    reason: 'guardrail_violations',
    code: 'validation_error',
    message: 'The generated training plan still failed validation after one repair.',
    violations: secondViolations,
  };
}
