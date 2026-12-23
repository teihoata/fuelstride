import { TrainingPlanSchema, Uuid } from '@fuelstride/core';
import { describe, expect, it } from 'vitest';

import {
  buildTrainingPlanInput,
  generateTrainingPlan,
  TRAINING_PLAN_MAX_TOKENS,
  TRAINING_PLAN_SYSTEM_PROMPT,
} from '../src/index.js';
import { createFakeAiClient } from '../src/testing/index.js';
import {
  fakePort,
  trainingSummary,
  USER_ID,
  validTrainingDraft,
  violatingTrainingDraft,
  wrongShapeTrainingDraft,
} from './fixtures.js';

const NOW = new Date('2026-12-20T09:00:00Z');

async function input() {
  return buildTrainingPlanInput(fakePort(), { today: '2026-12-21', weeks: 1 });
}

describe('generateTrainingPlan', () => {
  it('returns a valid generated plan using the stable system prompt and user context', async () => {
    const planInput = await input();
    const client = createFakeAiClient({
      responses: [{ type: 'output', output: validTrainingDraft }],
    });
    const result = await generateTrainingPlan(client, planInput, { now: NOW });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.repaired).toBe(false);
    expect(result.model).toBe('claude-opus-5-5');
    const plan = result.value;
    expect(TrainingPlanSchema.safeParse(plan).success).toBe(true);
    expect(plan).toMatchObject({
      userId: USER_ID,
      goalId: planInput.goalId,
      status: 'proposed',
      startDate: '2026-12-21',
      rationale: validTrainingDraft.rationale,
      generatedBy: { model: 'claude-opus-5-5', at: NOW.toISOString() },
    });
    expect(plan.weeks.map((week) => week.index)).toEqual([1]);
    expect(plan.weeks[0]!.days[0]!.status).toBe('planned');
    expect(client.requests).toHaveLength(1);
    const request = client.requests[0]!;
    expect(request.system).toBe(TRAINING_PLAN_SYSTEM_PROMPT);
    expect(request.maxTokens).toBe(TRAINING_PLAN_MAX_TOKENS);
    expect(request.system).not.toContain('2026-12-21');
    expect(request.system).not.toContain('Alex Tane');
    const message = request.messages[0]!;
    expect(message.role).toBe('user');
    const text = typeof message.content === 'string' ? message.content : '';
    expect(text).toContain('2026-12-21');
    expect(text).toContain('Get fitter for summer');
    expect(text).not.toContain('Alex Tane');
    expect(text).not.toContain('alex.tane@example.test');
  });

  it('uses the run clock and UUID v7 ids by default', async () => {
    const client = createFakeAiClient({
      responses: [{ type: 'output', output: validTrainingDraft }],
    });
    const result = await generateTrainingPlan(client, await input());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(Uuid.safeParse(result.value.id).success).toBe(true);
    expect(result.value.generatedBy.at).toMatch(/Z$/);
  });

  it('sends violations back once for a repair and returns the repaired plan', async () => {
    const client = createFakeAiClient({
      responses: [
        { type: 'output', output: violatingTrainingDraft },
        { type: 'output', output: validTrainingDraft },
      ],
    });
    const result = await generateTrainingPlan(client, await input(), { now: NOW });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.repaired).toBe(true);
    expect(client.requests).toHaveLength(2);
    const repair = client.requests[1]!;
    expect(repair.system).toBe(TRAINING_PLAN_SYSTEM_PROMPT);
    expect(repair.messages).toHaveLength(3);
    expect(repair.messages[1]).toEqual({
      role: 'assistant',
      content: JSON.stringify(violatingTrainingDraft),
    });
    const repairText = repair.messages[2]!;
    expect(repairText.role).toBe('user');
    expect(typeof repairText.content === 'string' && repairText.content).toContain(
      'hard_sessions_back_to_back',
    );
  });

  it('sends a wrong week count or date outside its week back for a repair', async () => {
    const client = createFakeAiClient({
      responses: [
        { type: 'output', output: wrongShapeTrainingDraft },
        { type: 'output', output: validTrainingDraft },
      ],
    });
    const result = await generateTrainingPlan(client, await input(), { now: NOW });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.repaired).toBe(true);
    expect(client.requests).toHaveLength(2);
    const repair = client.requests[1]!;
    const repairText = repair.messages[2]!;
    const content = typeof repairText.content === 'string' ? repairText.content : '';
    expect(content).toContain('week_count_mismatch');
    expect(content).toContain('workout_date_outside_week');
  });

  it('returns a typed failure with violations when the repair still fails', async () => {
    const client = createFakeAiClient({
      responses: [
        { type: 'output', output: violatingTrainingDraft },
        { type: 'output', output: violatingTrainingDraft },
      ],
    });
    const result = await generateTrainingPlan(client, await input(), { now: NOW });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result).toMatchObject({
      reason: 'guardrail_violations',
      code: 'validation_error',
    });
    if (result.reason !== 'guardrail_violations') return;
    expect(result.violations.map((violation) => violation.code)).toContain(
      'hard_sessions_back_to_back',
    );
    expect(client.requests).toHaveLength(2);
  });

  it('returns a refusal failure without attempting a repair', async () => {
    const client = createFakeAiClient({ responses: [{ type: 'refusal' }] });
    const result = await generateTrainingPlan(client, await input());
    expect(result).toMatchObject({
      ok: false,
      reason: 'refusal',
      code: 'upstream_error',
    });
    expect(client.requests).toHaveLength(1);
  });

  it('returns a max_tokens failure for a truncated response', async () => {
    const client = createFakeAiClient({ responses: [{ type: 'max_tokens' }] });
    const result = await generateTrainingPlan(client, await input());
    expect(result).toMatchObject({
      ok: false,
      reason: 'max_tokens',
      code: 'upstream_error',
    });
  });

  it('returns an API error failure with its mapped code and status', async () => {
    const client = createFakeAiClient({
      responses: [{ type: 'error', code: 'rate_limited', message: 'Slow down', status: 429 }],
    });
    const result = await generateTrainingPlan(client, await input());
    expect(result).toEqual({
      ok: false,
      reason: 'api_error',
      code: 'rate_limited',
      message: 'Slow down',
      status: 429,
    });
  });

  it('returns an invalid_output failure when the model returns unparseable output', async () => {
    const client = createFakeAiClient({ responses: [{ type: 'invalid_output' }] });
    const result = await generateTrainingPlan(client, await input());
    expect(result).toMatchObject({
      ok: false,
      reason: 'invalid_output',
      code: 'upstream_error',
    });
  });

  it('ignores an empty history window from the port', async () => {
    const port = fakePort({
      getTrainingSummary: () => Promise.resolve({ ...trainingSummary, dailyLoads: [] }),
    });
    const planInput = await buildTrainingPlanInput(port, { today: '2026-12-21', weeks: 1 });
    const client = createFakeAiClient({
      responses: [{ type: 'output', output: validTrainingDraft }],
    });
    const result = await generateTrainingPlan(client, planInput, { now: NOW });
    expect(result.ok).toBe(true);
  });
});

describe('training plan input for the model', () => {
  async function messageFor(planInput: Awaited<ReturnType<typeof input>>) {
    const client = createFakeAiClient({
      responses: [{ type: 'output', output: validTrainingDraft }],
    });
    await generateTrainingPlan(client, planInput, { now: NOW });
    const content = client.requests[0]?.messages[0]?.content;
    return typeof content === 'string' ? content : '';
  }

  it('sends the weekly summary and names what is not shared', async () => {
    const text = await messageFor({ ...(await input()), withheldSources: ['Garmin'] });
    expect(text).toContain('"recentWeeks"');
    expect(text).toContain('"longestRunKm"');
    expect(text).toMatch(/"withheldSources": \[\s+"Garmin"/);
  });

  it('leaves out a history of zeros rather than showing it as rest', async () => {
    const planInput = await input();
    const history = planInput.history.map((day) => ({ ...day, load: 0 }));
    expect(await messageFor({ ...planInput, history })).not.toContain('"history"');
  });

  it('tells the model not to claim there was no training', () => {
    expect(TRAINING_PLAN_SYSTEM_PROMPT).toContain('not that the person did no training');
    expect(TRAINING_PLAN_SYSTEM_PROMPT).toContain('withheldSources');
  });
});
