import { validateMealPlan, type MealPlan, type MealPlanViolation } from '@fuelstride/core';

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

function userMessage(input: MealPlanInput): AiMessage {
  const context = {
    weekStart: input.weekStart,
    profile: input.profile,
    goal: input.goal,
    targets: input.targets,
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

/**
 * Generate a seven-day meal plan with one structured-output call, validate it with the core
 * `validateMealPlan`, and if it has violations send them back for one repair attempt.
 */
export async function generateMealPlan(
  client: AiClient,
  input: MealPlanInput,
  options: GeneratorRunOptions = {},
): Promise<GenerationResult<MealPlan, MealPlanViolation>> {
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
  const firstViolations = validateMealPlan(
    firstPlan,
    input.targets,
    input.profile.dietary,
    input.recipes,
  );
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
  const secondViolations = validateMealPlan(
    repairedPlan,
    input.targets,
    input.profile.dietary,
    input.recipes,
  );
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
