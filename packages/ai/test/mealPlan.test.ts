import { MealPlanSchema } from '@fuelstride/core';
import { describe, expect, it } from 'vitest';

import {
  buildMealPlanInput,
  generateMealPlan,
  MEAL_PLAN_MAX_TOKENS,
  MEAL_PLAN_SYSTEM_PROMPT,
} from '../src/index.js';
import { createFakeAiClient } from '../src/testing/index.js';
import {
  fakePort,
  incompleteMealDraft,
  RECIPE_ID,
  unknownRecipeMealDraft,
  USER_ID,
  validMealDraft,
} from './fixtures.js';

const NOW = new Date('2026-12-20T09:00:00Z');

async function input() {
  return buildMealPlanInput(fakePort(), { weekStart: '2026-12-21' });
}

describe('generateMealPlan', () => {
  it('returns a valid generated meal plan using the stable system prompt and user context', async () => {
    const mealInput = await input();
    const client = createFakeAiClient({
      responses: [{ type: 'output', output: validMealDraft }],
    });
    const result = await generateMealPlan(client, mealInput, { now: NOW });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.repaired).toBe(false);
    expect(result.model).toBe('claude-opus-5-5');
    const plan = result.value;
    expect(MealPlanSchema.safeParse(plan).success).toBe(true);
    expect(plan).toMatchObject({
      userId: USER_ID,
      weekStart: '2026-12-21',
      status: 'proposed',
    });
    expect(plan.days).toHaveLength(7);
    expect(plan.days[0]).toEqual({
      date: '2026-12-21',
      meals: [{ slot: 'breakfast', recipeId: RECIPE_ID, servings: 1 }],
    });
    expect(plan.days[6]!.date).toBe('2026-12-27');
    expect(client.requests).toHaveLength(1);
    const request = client.requests[0]!;
    expect(request.system).toBe(MEAL_PLAN_SYSTEM_PROMPT);
    expect(request.maxTokens).toBe(MEAL_PLAN_MAX_TOKENS);
    expect(request.system).not.toContain('2026-12-21');
    expect(request.system).not.toContain('Alex Tane');
    const message = request.messages[0]!;
    expect(message.role).toBe('user');
    const text = typeof message.content === 'string' ? message.content : '';
    expect(text).toContain('2026-12-21');
    expect(text).toContain(RECIPE_ID);
    expect(text).toContain('peanuts');
    expect(text).not.toContain('Alex Tane');
    expect(text).not.toContain('alex.tane@example.test');
  });

  it('uses the default id generator and keeps the plan valid', async () => {
    const client = createFakeAiClient({
      responses: [{ type: 'output', output: validMealDraft }],
    });
    const result = await generateMealPlan(client, await input());
    expect(result.ok).toBe(true);
  });

  it('sends violations back once for a repair and returns the repaired plan', async () => {
    const client = createFakeAiClient({
      responses: [
        { type: 'output', output: unknownRecipeMealDraft },
        { type: 'output', output: validMealDraft },
      ],
    });
    const result = await generateMealPlan(client, await input(), { now: NOW });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.repaired).toBe(true);
    expect(client.requests).toHaveLength(2);
    const repair = client.requests[1]!;
    expect(repair.system).toBe(MEAL_PLAN_SYSTEM_PROMPT);
    expect(repair.messages).toHaveLength(3);
    expect(repair.messages[1]).toEqual({
      role: 'assistant',
      content: JSON.stringify(unknownRecipeMealDraft),
    });
    const repairText = repair.messages[2]!;
    expect(repairText.role).toBe('user');
    expect(typeof repairText.content === 'string' && repairText.content).toContain(
      'unknown_recipe',
    );
  });

  it('returns a typed failure with violations when the repair still fails', async () => {
    const client = createFakeAiClient({
      responses: [
        { type: 'output', output: unknownRecipeMealDraft },
        { type: 'output', output: unknownRecipeMealDraft },
      ],
    });
    const result = await generateMealPlan(client, await input(), { now: NOW });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result).toMatchObject({
      reason: 'guardrail_violations',
      code: 'validation_error',
    });
    if (result.reason !== 'guardrail_violations') return;
    expect(result.violations.map((violation) => violation.type)).toContain('unknown_recipe');
    expect(client.requests).toHaveLength(2);
  });

  it('returns a refusal failure without attempting a repair', async () => {
    const client = createFakeAiClient({ responses: [{ type: 'refusal' }] });
    const result = await generateMealPlan(client, await input());
    expect(result).toMatchObject({
      ok: false,
      reason: 'refusal',
      code: 'upstream_error',
    });
    expect(client.requests).toHaveLength(1);
  });

  it('returns a max_tokens failure for a truncated response', async () => {
    const client = createFakeAiClient({ responses: [{ type: 'max_tokens' }] });
    const result = await generateMealPlan(client, await input());
    expect(result).toMatchObject({
      ok: false,
      reason: 'max_tokens',
      code: 'upstream_error',
    });
  });

  it('returns an API error failure with its mapped code and status', async () => {
    const client = createFakeAiClient({
      responses: [{ type: 'error', code: 'validation_error', message: 'Bad request', status: 400 }],
    });
    const result = await generateMealPlan(client, await input());
    expect(result).toEqual({
      ok: false,
      reason: 'api_error',
      code: 'validation_error',
      message: 'Bad request',
      status: 400,
    });
  });

  it('keeps an API error without a status when the call failed before a response', async () => {
    const client = createFakeAiClient({
      responses: [{ type: 'error', code: 'upstream_error', message: 'Connection reset' }],
    });
    const result = await generateMealPlan(client, await input());
    expect(result).toEqual({
      ok: false,
      reason: 'api_error',
      code: 'upstream_error',
      message: 'Connection reset',
    });
  });

  it('sends missing, duplicate and extra days back for a repair', async () => {
    const client = createFakeAiClient({
      responses: [
        { type: 'output', output: incompleteMealDraft },
        { type: 'output', output: validMealDraft },
      ],
    });
    const result = await generateMealPlan(client, await input(), { now: NOW });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.repaired).toBe(true);
    expect(client.requests).toHaveLength(2);
    const repair = client.requests[1]!;
    const repairText = repair.messages[2]!;
    const content = typeof repairText.content === 'string' ? repairText.content : '';
    expect(content).toContain('missing_day');
    expect(content).toContain('duplicate_day');
    expect(content).toContain('unexpected_day');
  });

  it('returns the repair call failure when the repair call itself fails', async () => {
    const client = createFakeAiClient({
      responses: [{ type: 'output', output: unknownRecipeMealDraft }, { type: 'refusal' }],
    });
    const result = await generateMealPlan(client, await input());
    expect(result).toMatchObject({ ok: false, reason: 'refusal', code: 'upstream_error' });
    expect(client.requests).toHaveLength(2);
  });

  it('returns an invalid_output failure when the model returns unparseable output', async () => {
    const client = createFakeAiClient({ responses: [{ type: 'invalid_output' }] });
    const result = await generateMealPlan(client, await input());
    expect(result).toMatchObject({
      ok: false,
      reason: 'invalid_output',
      code: 'upstream_error',
    });
  });
});
