import {
  NutritionTargetsResponseSchema,
  TrainingPlanSchema,
  type NutritionTargets,
  type TrainingPlan,
} from '@fuelstride/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { uuidv7 } from '../src/crypto.js';
import { proposals } from '../src/db/schema.js';
import {
  apiRequest,
  createHarness,
  readJson,
  signUp,
  type SignedUpUser,
  type TestHarness,
} from './harness.js';

interface ErrorBody {
  error: { code: string; message: string; details?: unknown };
}

interface TargetsBody {
  from: string;
  to: string;
  targets: NutritionTargets[];
}

async function completeProfile(harness: TestHarness, user: SignedUpUser): Promise<void> {
  const response = await apiRequest(harness.app, '/v1/me', {
    method: 'PATCH',
    token: user.accessToken,
    body: { birthYear: 1990, sex: 'female', heightCm: 168, weightKg: 65 },
  });
  expect(response.status).toBe(200);
}

function samplePlan(userId: string, goalId: string): TrainingPlan {
  const plan: TrainingPlan = {
    id: uuidv7(),
    userId,
    goalId,
    status: 'active',
    startDate: '2026-12-21',
    weeks: [
      {
        index: 0,
        focus: 'Build',
        plannedLoad: 300,
        days: [
          {
            id: uuidv7(),
            date: '2026-12-22',
            sport: 'run',
            title: 'Threshold intervals',
            purpose: 'Build threshold fitness',
            durationMin: 60,
            intensity: 'threshold',
            steps: [],
            status: 'planned',
          },
          {
            id: uuidv7(),
            date: '2026-12-23',
            sport: 'run',
            title: 'Easy jog',
            purpose: 'Recover',
            durationMin: 30,
            intensity: 'easy',
            steps: [],
            status: 'planned',
          },
          {
            id: uuidv7(),
            date: '2026-12-24',
            sport: 'run',
            title: 'Long run',
            purpose: 'Aerobic base',
            durationMin: 100,
            intensity: 'steady',
            steps: [],
            status: 'planned',
          },
        ],
      },
    ],
    rationale: 'Build week',
    generatedBy: { model: 'test-model', at: '2026-12-20T00:00:00.000Z' },
  };
  return TrainingPlanSchema.parse(plan);
}

async function acceptTrainingPlan(
  harness: TestHarness,
  userId: string,
  plan: TrainingPlan,
): Promise<void> {
  const now = harness.clock.now();
  await harness.db.insert(proposals).values({
    id: uuidv7(now.getTime()),
    userId,
    kind: 'training_plan',
    payload: plan,
    summary: 'Training plan',
    status: 'accepted',
    createdBy: 'generator',
    createdAt: now,
    updatedAt: now,
  });
}

describe('GET /v1/nutrition/targets', () => {
  let harness: TestHarness;
  let user: SignedUpUser;

  beforeEach(async () => {
    harness = await createHarness();
    user = await signUp(harness);
    await completeProfile(harness, user);
  });

  afterEach(async () => {
    await harness.close().catch(() => undefined);
  });

  it('returns rest, hard, easy and long day targets from the active training plan', async () => {
    const goalResponse = await apiRequest(harness.app, '/v1/goals', {
      method: 'POST',
      token: user.accessToken,
      body: {
        kind: 'strength',
        title: 'Get stronger',
        availability: { daysPerWeek: 3, minutesPerDay: [45, 0, 45, 0, 45, 0, 0] },
        constraints: [],
      },
    });
    expect(goalResponse.status).toBe(201);
    const goal = await readJson<{ id: string }>(goalResponse);
    await acceptTrainingPlan(harness, user.userId, samplePlan(user.userId, goal.id));

    const response = await apiRequest(
      harness.app,
      '/v1/nutrition/targets?from=2026-12-21&to=2026-12-24',
      { token: user.accessToken },
    );
    expect(response.status).toBe(200);
    const body = NutritionTargetsResponseSchema.parse(await readJson(response));
    expect(body.from).toBe('2026-12-21');
    expect(body.to).toBe('2026-12-24');
    expect(body.targets.map((target) => target.dayType)).toEqual(['rest', 'hard', 'easy', 'long']);
    const [rest, hard, easy, long] = body.targets;
    expect(rest).toBeDefined();
    expect(hard).toBeDefined();
    expect(easy).toBeDefined();
    expect(long).toBeDefined();
    if (rest === undefined || hard === undefined || easy === undefined || long === undefined) {
      return;
    }
    expect(hard.energyKJ).toBeGreaterThan(rest.energyKJ);
    expect(hard.carbsG).toBeGreaterThan(rest.carbsG);
    expect(hard.fluidMl).toBeGreaterThan(rest.fluidMl);
    expect(long.energyKJ).toBeGreaterThan(easy.energyKJ);
    expect(long.dayType).toBe('long');
    expect(rest.fibreG).toBe(25);
  });

  it('uses the active goal when present and falls back to general fitness without one', async () => {
    const before = await apiRequest(
      harness.app,
      '/v1/nutrition/targets?from=2026-12-21&to=2026-12-21',
      { token: user.accessToken },
    );
    expect(before.status).toBe(200);
    const beforeBody = await readJson<TargetsBody>(before);
    expect(beforeBody.targets[0]?.dayType).toBe('rest');

    const goalResponse = await apiRequest(harness.app, '/v1/goals', {
      method: 'POST',
      token: user.accessToken,
      body: {
        kind: 'strength',
        title: 'Strength block',
        availability: { daysPerWeek: 3, minutesPerDay: [45, 0, 45, 0, 45, 0, 0] },
        constraints: [],
      },
    });
    expect(goalResponse.status).toBe(201);
    const after = await apiRequest(
      harness.app,
      '/v1/nutrition/targets?from=2026-12-21&to=2026-12-21',
      { token: user.accessToken },
    );
    const afterBody = await readJson<TargetsBody>(after);
    expect(afterBody.targets[0]?.proteinG).toBeGreaterThan(beforeBody.targets[0]?.proteinG ?? 0);
  });

  it('ignores pending plans, rejected plans and malformed accepted payloads', async () => {
    const now = harness.clock.now();
    const plan = samplePlan(user.userId, user.userId);
    await harness.db.insert(proposals).values([
      {
        id: uuidv7(now.getTime()),
        userId: user.userId,
        kind: 'training_plan',
        payload: plan,
        summary: 'Pending plan',
        status: 'pending',
        createdBy: 'generator',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: uuidv7(now.getTime()),
        userId: user.userId,
        kind: 'training_plan',
        payload: plan,
        summary: 'Rejected plan',
        status: 'rejected',
        createdBy: 'generator',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: uuidv7(now.getTime()),
        userId: user.userId,
        kind: 'training_plan',
        payload: { not: 'a training plan' },
        summary: 'Malformed plan',
        status: 'accepted',
        createdBy: 'coach',
        createdAt: now,
        updatedAt: now,
      },
    ]);
    const response = await apiRequest(
      harness.app,
      '/v1/nutrition/targets?from=2026-12-22&to=2026-12-22',
      { token: user.accessToken },
    );
    expect(response.status).toBe(200);
    const body = await readJson<TargetsBody>(response);
    expect(body.targets[0]?.dayType).toBe('rest');
  });

  it('returns 400 when the profile lacks the fields targets require', async () => {
    const incomplete = await signUp(harness, 'incomplete@example.test');
    const response = await apiRequest(
      harness.app,
      '/v1/nutrition/targets?from=2026-12-21&to=2026-12-21',
      { token: incomplete.accessToken },
    );
    expect(response.status).toBe(400);
    const body = await readJson<ErrorBody>(response);
    expect(body.error.code).toBe('validation_error');
  });

  it('rejects invalid date ranges and requires auth', async () => {
    for (const query of [
      '?from=2026-12-22&to=2026-12-21',
      '?from=2026-12-21',
      '?from=not-a-date&to=2026-12-21',
      '?from=2026-12-21&to=2026-12-21&extra=1',
    ]) {
      const response = await apiRequest(harness.app, `/v1/nutrition/targets${query}`, {
        token: user.accessToken,
      });
      expect(response.status, query).toBe(400);
    }
    const noAuth = await apiRequest(
      harness.app,
      '/v1/nutrition/targets?from=2026-12-21&to=2026-12-21',
    );
    expect(noAuth.status).toBe(401);
  });
});
