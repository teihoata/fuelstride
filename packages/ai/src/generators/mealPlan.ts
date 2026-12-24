import {
  addDays,
  eachLocalDate,
  nutritionDayKind,
  validateMealPlan,
  type MealPlan,
  type MealPlanViolation,
} from '@fuelstride/core';

import type { AiClient, AiMessage } from '../client.js';
import { MealPlanDraftSchema, type MealPlanDraft } from '../drafts.js';
import type { MealPlanInput } from '../inputs.js';
import { MEAL_PLAN_SYSTEM_PROMPT } from '../prompts/mealPlan.js';
import {
  failureFromCall,
  repairRequestMessages,
  resolveRunContext,
  type GenerationResult,
  type GeneratorRunOptions,
} from './result.js';

/** Enough for a seven-day plan with adaptive thinking, streamed to avoid long-request limits. */
export const MEAL_PLAN_MAX_TOKENS = 24_000;

export type MealPlanGuardrailViolation =
  | MealPlanViolation
  | { type: 'missing_day'; date: string }
  | { type: 'duplicate_day'; date: string }
  | { type: 'unexpected_day'; date: string };

function userMessage(input: MealPlanInput): AiMessage {
  const context = {
    weekStart: input.weekStart,
    profile: input.profile,
    goal: input.goal,
    targets: input.targets.map((target) => ({
      ...target,
      dayType: nutritionDayKind(target.dayType, input.hasActivePlan),
    })),
    recipes: input.recipes.map((recipe) => ({
      id: recipe.id,
      title: recipe.title,
      servings: recipe.servings,
      timeMin: recipe.timeMin,
      perServing: recipe.perServing,
      tags: recipe.tags,
      ingredients: recipe.ingredients.map((ingredient) => ingredient.name),
    })),
  };
  return {
    role: 'user',
    content: `Build a seven-day meal plan from this context:\n${JSON.stringify(context, null, 2)}`,
  };
}

function buildPlan(draft: MealPlanDraft, input: MealPlanInput, newId: () => string): MealPlan {
  return {
    id: newId(),
    userId: input.userId,
    weekStart: input.weekStart,
    status: 'proposed',
    days: draft.days.map((day) => ({
      date: day.date,
      meals: day.meals.map((meal) => ({
        slot: meal.slot,
        recipeId: meal.recipeId,
        servings: meal.servings,
      })),
    })),
  };
}

function mealPlanWeekViolations(
  plan: MealPlan,
  input: MealPlanInput,
): MealPlanGuardrailViolation[] {
  const expectedDates = eachLocalDate(input.weekStart, addDays(input.weekStart, 6));
  const expectedSet = new Set(expectedDates);
  const counts = new Map<string, number>();
  for (const day of plan.days) {
    counts.set(day.date, (counts.get(day.date) ?? 0) + 1);
  }
  const violations: MealPlanGuardrailViolation[] = [];
  for (const date of expectedDates) {
    const count = counts.get(date) ?? 0;
    if (count === 0) {
      violations.push({ type: 'missing_day', date });
    } else if (count > 1) {
      violations.push({ type: 'duplicate_day', date });
    }
  }
  for (const date of counts.keys()) {
    if (!expectedSet.has(date)) {
      violations.push({ type: 'unexpected_day', date });
    }
  }
  return violations;
}

function mealPlanViolations(plan: MealPlan, input: MealPlanInput): MealPlanGuardrailViolation[] {
  return [
    ...validateMealPlan(plan, input.targets, input.profile.dietary, input.recipes),
    ...mealPlanWeekViolations(plan, input),
  ];
}

/**
 * Generate a seven-day meal plan with one structured-output call, validate it with the core
 * `validateMealPlan` plus the rule that the plan covers each date of the requested week exactly
 * once, and if it has violations send them back for one repair attempt.
 */
export async function generateMealPlan(
  client: AiClient,
  input: MealPlanInput,
  options: GeneratorRunOptions = {},
): Promise<GenerationResult<MealPlan, MealPlanGuardrailViolation>> {
  const context = resolveRunContext(options);
  const system = MEAL_PLAN_SYSTEM_PROMPT;
  const schema = MealPlanDraftSchema;
  const maxTokens = MEAL_PLAN_MAX_TOKENS;
  const prompt = userMessage(input);

  const firstCall = await client.completeStructured({
    system,
    messages: [prompt],
    schema,
    maxTokens,
  });
  if (!firstCall.ok) {
    return failureFromCall(firstCall);
  }
  const firstPlan = buildPlan(firstCall.value, input, context.newId);
  const firstViolations = mealPlanViolations(firstPlan, input);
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
  const repairedPlan = buildPlan(repairCall.value, input, context.newId);
  const secondViolations = mealPlanViolations(repairedPlan, input);
  if (secondViolations.length === 0) {
    return { ok: true, value: repairedPlan, model: client.model, repaired: true };
  }
  return {
    ok: false,
    reason: 'guardrail_violations',
    code: 'validation_error',
    message: 'The generated meal plan still failed validation after one repair.',
    violations: secondViolations,
  };
}
