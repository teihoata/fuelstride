import { TrainingPlanSchema, type TrainingPlan } from '@fuelstride/core';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { uuidv7 } from '../../src/crypto.js';
import { plannedWorkouts, proposals, trainingPlans } from '../../src/db/schema.js';
import { insertTrainingPlan } from '../../src/jobs/plans/store.js';
import {
  apiRequest,
  createHarness,
  GOAL_BODY,
  readJson,
  signUp,
  type SignedUpUser,
  type TestHarness,
} from '../harness.js';

interface ErrorBody {
  error: { code: string; message: string; details?: unknown };
}

function planFor(
  userId: string,
  goalId: string,
  planId: string,
  workoutId: string,
  status: TrainingPlan['status'] = 'proposed',
): TrainingPlan {
  return TrainingPlanSchema.parse({
    id: planId,
    userId,
    goalId,
    status,
    startDate: '2026-12-21',
    weeks: [
      {
        index: 0,
        focus: 'Build',
        plannedLoad: 80,
        days: [
          {
            id: workoutId,
            date: '2026-12-21',
            sport: 'run',
            title: 'Easy run',
            purpose: 'Aerobic base',
            durationMin: 40,
            intensity: 'easy',
            steps: [{ description: 'Easy running', durationMin: 40 }],
            status: 'planned',
          },
        ],
      },
    ],
    rationale: 'One week to start.',
    generatedBy: { model: 'test-model', at: '2026-12-21T00:00:00.000Z' },
  });
}

describe('plan adjustment proposal acceptance', () => {
  let harness: TestHarness;
  let user: SignedUpUser;
  let other: SignedUpUser;

  beforeEach(async () => {
    harness = await createHarness();
    user = await signUp(harness);
    other = await signUp(harness, 'other-journey-user@example.test');
  });

  afterEach(async () => {
    await harness.close();
  });

  async function createGoal(signedUp: SignedUpUser): Promise<string> {
    const response = await apiRequest(harness.app, '/v1/goals', {
      method: 'POST',
      token: signedUp.accessToken,
      body: GOAL_BODY,
    });
    expect(response.status).toBe(201);
    return (await readJson<{ id: string }>(response)).id;
  }

  async function createPlan(
    signedUp: SignedUpUser,
    goalId: string,
    status: 'active' | 'archived',
  ): Promise<{ plan: TrainingPlan; workoutId: string }> {
    const at = harness.clock.now();
    const plan = planFor(signedUp.userId, goalId, uuidv7(at.getTime()), uuidv7(at.getTime()));
    await insertTrainingPlan(harness.db, plan, status, at);
    return { plan, workoutId: plan.weeks[0]!.days[0]!.id };
  }

  async function insertAdjustment(payload: unknown): Promise<string> {
    const at = harness.clock.now();
    const id = uuidv7(at.getTime());
    await harness.db.insert(proposals).values({
      id,
      userId: user.userId,
      kind: 'plan_adjustment',
      payload,
      summary: 'Adjust the first run',
      status: 'pending',
      createdBy: 'coach',
      createdAt: at,
      updatedAt: at,
    });
    return id;
  }

  async function expectStillUntouched(planId: string, workoutId: string): Promise<void> {
    const planRows = await harness.db
      .select()
      .from(trainingPlans)
      .where(eq(trainingPlans.id, planId));
    expect(planRows).toHaveLength(1);
    const workoutRows = await harness.db
      .select()
      .from(plannedWorkouts)
      .where(eq(plannedWorkouts.id, workoutId));
    expect(workoutRows[0]).toMatchObject({
      title: 'Easy run',
      durationMin: 40,
      status: 'planned',
    });
  }

  async function accept(proposalId: string): Promise<Response> {
    return apiRequest(harness.app, `/v1/proposals/${proposalId}/accept`, {
      method: 'POST',
      token: user.accessToken,
    });
  }

  it('rejects an invalid plan adjustment payload without changing the plan', async () => {
    const goalId = await createGoal(user);
    const { plan, workoutId } = await createPlan(user, goalId, 'active');
    const proposalId = await insertAdjustment({ planId: plan.id, changes: [] });

    const response = await accept(proposalId);
    expect(response.status).toBe(400);
    expect((await readJson<ErrorBody>(response)).error.code).toBe('validation_error');

    const proposalRows = await harness.db
      .select()
      .from(proposals)
      .where(eq(proposals.id, proposalId));
    expect(proposalRows[0]?.status).toBe('pending');
    await expectStillUntouched(plan.id, workoutId);
  });

  it('refuses adjustments to a missing plan or another user plan', async () => {
    const goalId = await createGoal(user);
    const { plan, workoutId } = await createPlan(user, goalId, 'active');
    const missing = await insertAdjustment({
      planId: uuidv7(harness.clock.now().getTime()),
      rationale: 'Adjust a plan that does not exist',
      changes: [{ workoutId, title: 'Changed' }],
    });
    const missingResponse = await accept(missing);
    expect(missingResponse.status).toBe(409);
    expect((await readJson<ErrorBody>(missingResponse)).error.code).toBe('conflict');
    await expectStillUntouched(plan.id, workoutId);

    const otherGoalId = await createGoal(other);
    const otherPlan = await createPlan(other, otherGoalId, 'active');
    const foreign = await insertAdjustment({
      planId: otherPlan.plan.id,
      rationale: "Adjust someone else's plan",
      changes: [{ workoutId: otherPlan.workoutId, title: 'Changed by another user' }],
    });
    const foreignResponse = await accept(foreign);
    expect(foreignResponse.status).toBe(409);
    expect((await readJson<ErrorBody>(foreignResponse)).error.code).toBe('conflict');
    await expectStillUntouched(otherPlan.plan.id, otherPlan.workoutId);
  });

  it('refuses adjustments to an inactive plan', async () => {
    const goalId = await createGoal(user);
    const { plan, workoutId } = await createPlan(user, goalId, 'archived');
    const proposalId = await insertAdjustment({
      planId: plan.id,
      rationale: 'Adjust an archived plan',
      changes: [{ workoutId, title: 'Changed' }],
    });

    const response = await accept(proposalId);
    expect(response.status).toBe(409);
    expect((await readJson<ErrorBody>(response)).error.message).toContain('active');
    await expectStillUntouched(plan.id, workoutId);
  });

  it('rolls back every change when a workout is no longer in the plan', async () => {
    const goalId = await createGoal(user);
    const { plan, workoutId } = await createPlan(user, goalId, 'active');
    const proposalId = await insertAdjustment({
      planId: plan.id,
      rationale: 'Change one valid workout and one missing workout',
      changes: [
        { workoutId, title: 'Changed first' },
        { workoutId: uuidv7(harness.clock.now().getTime()), title: 'Changed second' },
      ],
    });

    const response = await accept(proposalId);
    expect(response.status).toBe(409);
    expect((await readJson<ErrorBody>(response)).error.message).toContain('no longer in the plan');

    const proposalRows = await harness.db
      .select()
      .from(proposals)
      .where(eq(proposals.id, proposalId));
    expect(proposalRows[0]?.status).toBe('pending');
    await expectStillUntouched(plan.id, workoutId);
  });
});
