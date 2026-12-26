import { TRAINING_PLAN_SYSTEM_PROMPT, type TrainingPlanDraft } from '@fuelstride/ai';
import { createFakeAiClient, type FakeAiClient } from '@fuelstride/ai/testing';
import {
  PlannedWorkoutSchema,
  ProposalSchema,
  TrainingPlanSchema,
  addDays,
  type Proposal,
  type TrainingPlan,
} from '@fuelstride/core';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { uuidv7 } from '../src/crypto.js';
import { jobs, plannedWorkouts, proposals, trainingPlans } from '../src/db/schema.js';
import { createPlanJobHandlers, TRAINING_PLAN_JOB_KIND } from '../src/jobs/plans/index.js';
import { enqueueJob, JobRunner } from '../src/jobs/runner.js';
import {
  apiRequest,
  createHarness,
  GOAL_BODY,
  readJson,
  signUp,
  type SignedUpUser,
  type TestHarness,
} from './harness.js';
import { ingestOk, makeWorkout } from './health-fixtures.js';

interface ErrorBody {
  error: { code: string; message: string; details?: unknown };
}

interface JobBody {
  id: string;
  status: string;
  result?: { proposalId?: string };
  error?: { code: string; message: string; details?: unknown };
}

interface ProposalPage {
  items: Proposal[];
  nextCursor: string | null;
}

const START_DATE = '2026-12-21';

function trainingDraft(): TrainingPlanDraft {
  const loads = [80, 84, 90, 95];
  return {
    weeks: loads.map((plannedLoad, week) => ({
      focus: `Week ${String(week + 1)} build`,
      plannedLoad,
      days: [
        {
          date: addDays(START_DATE, week * 7),
          sport: 'run' as const,
          title: 'Easy run',
          purpose: 'Build an aerobic base',
          durationMin: 40,
          intensity: 'easy' as const,
          steps: [{ description: 'Easy running', durationMin: 40 }],
        },
        {
          date: addDays(START_DATE, week * 7 + 2),
          sport: 'run' as const,
          title: 'Steady run',
          purpose: 'Aerobic endurance',
          durationMin: 40,
          intensity: 'steady' as const,
          steps: [{ description: 'Steady running', durationMin: 40 }],
        },
        {
          date: addDays(START_DATE, week * 7 + 5),
          sport: 'run' as const,
          title: 'Long run',
          purpose: 'Build endurance',
          durationMin: 80,
          intensity: 'steady' as const,
          steps: [{ description: 'Long steady run', durationMin: 80 }],
        },
      ],
    })),
    rationale: 'Four progressive weeks with rest days between sessions.',
  };
}

function violatingDraft(): TrainingPlanDraft {
  const draft = trainingDraft();
  const firstWeek = draft.weeks[0]!;
  return {
    ...draft,
    weeks: [
      {
        ...firstWeek,
        days: [
          {
            date: START_DATE,
            sport: 'run',
            title: 'Tempo run',
            purpose: 'Build threshold',
            durationMin: 40,
            intensity: 'tempo',
            steps: [{ description: 'Tempo intervals', durationMin: 30 }],
          },
          {
            date: addDays(START_DATE, 1),
            sport: 'run',
            title: 'Threshold run',
            purpose: 'Build threshold again',
            durationMin: 40,
            intensity: 'threshold',
            steps: [{ description: 'Threshold blocks', durationMin: 30 }],
          },
        ],
      },
      ...draft.weeks.slice(1),
    ],
  };
}

async function completeProfileAndConsent(
  harness: TestHarness,
  user: SignedUpUser,
  consent = true,
  aiSources: string[] = ['apple_health'],
): Promise<void> {
  const profile = await apiRequest(harness.app, '/v1/me', {
    method: 'PATCH',
    token: user.accessToken,
    body: {
      birthYear: 1990,
      sex: 'female',
      heightCm: 168,
      weightKg: 65,
    },
  });
  expect(profile.status).toBe(200);
  if (consent) {
    const response = await apiRequest(harness.app, '/v1/me/consent', {
      method: 'PUT',
      token: user.accessToken,
      body: { aiProcessing: true, aiSources },
    });
    expect(response.status).toBe(200);
  }
}

async function createGoal(harness: TestHarness, user: SignedUpUser): Promise<string> {
  const response = await apiRequest(harness.app, '/v1/goals', {
    method: 'POST',
    token: user.accessToken,
    body: GOAL_BODY,
  });
  expect(response.status).toBe(201);
  return (await readJson<{ id: string }>(response)).id;
}

function makeRunner(harness: TestHarness): JobRunner {
  return new JobRunner({
    db: harness.db,
    logger: harness.logger,
    handlers: createPlanJobHandlers(harness.deps),
    now: harness.clock.now,
  });
}

async function runNextJob(harness: TestHarness): Promise<JobBody> {
  const runner = makeRunner(harness);
  const row = await runner.processNext();
  if (row === null) throw new Error('No job was claimed');
  return {
    id: row.id,
    status: row.status,
    ...(row.result === null ? {} : { result: row.result as { proposalId?: string } }),
    ...(row.error === null ? {} : { error: row.error }),
  };
}

async function generatePlan(
  harness: TestHarness,
  user: SignedUpUser,
  goalId: string,
): Promise<{ jobId: string; finished: JobBody }> {
  const queued = await apiRequest(harness.app, '/v1/plans/generate', {
    method: 'POST',
    token: user.accessToken,
    body: { goalId },
  });
  expect(queued.status).toBe(202);
  const { jobId } = await readJson<{ jobId: string }>(queued);
  const finished = await runNextJob(harness);
  expect(finished.id).toBe(jobId);
  return { jobId, finished };
}

async function generateAndAccept(
  harness: TestHarness,
  ai: FakeAiClient,
  user: SignedUpUser,
): Promise<{ plan: TrainingPlan; proposalId: string }> {
  const goalId = await createGoal(harness, user);
  ai.push({ type: 'output', output: trainingDraft() });
  const { finished } = await generatePlan(harness, user, goalId);
  expect(finished.status).toBe('succeeded');
  const proposalId = finished.result?.proposalId;
  expect(typeof proposalId).toBe('string');
  if (proposalId === undefined) throw new Error('No proposal id');
  const accepted = await apiRequest(harness.app, `/v1/proposals/${proposalId}/accept`, {
    method: 'POST',
    token: user.accessToken,
  });
  expect(accepted.status).toBe(200);
  const proposal = ProposalSchema.parse(await readJson(accepted));
  return { plan: TrainingPlanSchema.parse(proposal.payload), proposalId };
}

describe('POST /v1/plans/generate and plan generation', () => {
  let harness: TestHarness | undefined;

  afterEach(async () => {
    await harness?.close().catch(() => undefined);
    harness = undefined;
  });

  it('requires auth, an AI key, consent and an owned goal', async () => {
    harness = await createHarness();
    const user = await signUp(harness);
    const goalId = await createGoal(harness, user);
    const noAuth = await apiRequest(harness.app, '/v1/plans/generate', {
      method: 'POST',
      body: { goalId },
    });
    expect(noAuth.status).toBe(401);

    const disabled = await apiRequest(harness.app, '/v1/plans/generate', {
      method: 'POST',
      token: user.accessToken,
      body: { goalId },
    });
    expect(disabled.status).toBe(503);
    expect((await readJson<ErrorBody>(disabled)).error.code).toBe('feature_unavailable');

    const ai = createFakeAiClient();
    const withAi = await createHarness({ aiClient: ai });
    harness = withAi;
    const aiUser = await signUp(withAi);
    const aiGoalId = await createGoal(withAi, aiUser);
    await completeProfileAndConsent(withAi, aiUser, false);

    const noConsent = await apiRequest(withAi.app, '/v1/plans/generate', {
      method: 'POST',
      token: aiUser.accessToken,
      body: { goalId: aiGoalId },
    });
    expect(noConsent.status).toBe(403);
    expect((await readJson<ErrorBody>(noConsent)).error.code).toBe('consent_required');

    await completeProfileAndConsent(withAi, aiUser);
    const badBody = await apiRequest(withAi.app, '/v1/plans/generate', {
      method: 'POST',
      token: aiUser.accessToken,
      body: { goalId: 'not-a-uuid' },
    });
    expect(badBody.status).toBe(400);

    const other = await signUp(withAi, 'other-goal@example.test');
    const otherGoalId = await createGoal(withAi, other);
    const foreignGoal = await apiRequest(withAi.app, '/v1/plans/generate', {
      method: 'POST',
      token: aiUser.accessToken,
      body: { goalId: otherGoalId },
    });
    expect(foreignGoal.status).toBe(404);
    expect((await readJson<ErrorBody>(foreignGoal)).error.code).toBe('not_found');

    const queued = await apiRequest(withAi.app, '/v1/plans/generate', {
      method: 'POST',
      token: aiUser.accessToken,
      body: { goalId: aiGoalId },
    });
    expect(queued.status).toBe(202);
    const body = await readJson<{ jobId: string }>(queued);
    const rows = await withAi.db.select().from(jobs).where(eq(jobs.id, body.jobId));
    expect(rows[0]?.kind).toBe(TRAINING_PLAN_JOB_KIND);
    expect(rows[0]?.userId).toBe(aiUser.userId);
    expect(rows[0]?.payload).toEqual({ userId: aiUser.userId, goalId: aiGoalId });
  }, 60_000);

  it('generates a validated plan into a pending proposal with the fake AI client', async () => {
    const ai = createFakeAiClient();
    const withAi = await createHarness({ aiClient: ai });
    harness = withAi;
    const user = await signUp(withAi);
    await completeProfileAndConsent(withAi, user);
    const goalId = await createGoal(withAi, user);
    ai.push({ type: 'output', output: trainingDraft() });

    const { jobId, finished } = await generatePlan(withAi, user, goalId);
    expect(finished.status).toBe('succeeded');
    const proposalId = finished.result?.proposalId;
    expect(typeof proposalId).toBe('string');

    const proposalRows = await withAi.db.select().from(proposals);
    expect(proposalRows).toHaveLength(1);
    const row = proposalRows[0]!;
    const proposal = ProposalSchema.parse({
      id: row.id,
      userId: row.userId,
      kind: row.kind,
      payload: row.payload,
      summary: row.summary,
      status: row.status,
      createdBy: row.createdBy,
    });
    expect(proposal.id).toBe(proposalId);
    expect(proposal.kind).toBe('training_plan');
    expect(proposal.status).toBe('pending');
    expect(proposal.createdBy).toBe('generator');
    expect(proposal.summary).toBe('4-week training plan starting 21/12/2026');
    const plan = TrainingPlanSchema.parse(proposal.payload);
    expect(plan.userId).toBe(user.userId);
    expect(plan.goalId).toBe(goalId);
    expect(plan.status).toBe('proposed');
    expect(plan.startDate).toBe(START_DATE);
    expect(plan.weeks).toHaveLength(4);
    expect(plan.weeks[0]?.days).toHaveLength(3);
    expect(plan.generatedBy).toEqual({
      model: ai.model,
      at: withAi.clock.now().toISOString(),
    });

    expect(ai.requests).toHaveLength(1);
    const request = ai.requests[0]!;
    expect(request.system).toBe(TRAINING_PLAN_SYSTEM_PROMPT);
    const content = request.messages[0]?.content;
    expect(typeof content).toBe('string');
    const messageText = typeof content === 'string' ? content : JSON.stringify(content);
    expect(messageText).toContain(START_DATE);
    expect(messageText).toContain(GOAL_BODY.title);
    expect(messageText).not.toContain(user.email);
    expect(messageText).not.toContain('displayName');

    const jobResponse = await apiRequest(withAi.app, `/v1/jobs/${jobId}`, {
      token: user.accessToken,
    });
    const jobBody = await readJson<JobBody>(jobResponse);
    expect(jobBody.status).toBe('succeeded');
    expect(jobBody.result?.proposalId).toBe(row.id);
  }, 60_000);

  it('sends only selectForAi history to the model (never Strava, even when opted in)', async () => {
    const ai = createFakeAiClient();
    const withAi = await createHarness({ aiClient: ai });
    harness = withAi;
    const user = await signUp(withAi);
    await completeProfileAndConsent(withAi, user, true, ['apple_health', 'strava']);
    const goalId = await createGoal(withAi, user);
    await ingestOk(withAi, user.accessToken, {
      workouts: [
        makeWorkout(user.userId, {
          n: 1,
          source: 'apple_health',
          sourceRecordId: 'apple-run',
          startTime: '2026-12-19T18:00:00Z',
          endTime: '2026-12-19T18:45:00Z',
          load: 70,
        }),
        makeWorkout(user.userId, {
          n: 2,
          source: 'strava',
          sourceRecordId: 'strava-run',
          startTime: '2026-12-18T18:00:00Z',
          endTime: '2026-12-18T18:45:00Z',
          load: 80,
        }),
      ],
    });
    ai.push({ type: 'output', output: trainingDraft() });
    const { finished } = await generatePlan(withAi, user, goalId);
    expect(finished.status).toBe('succeeded');
    const content = ai.requests[0]?.messages[0]?.content;
    const text = typeof content === 'string' ? content : JSON.stringify(content);
    const json = text.slice(text.indexOf('\n') + 1);
    const context = JSON.parse(json) as {
      history: { date: string; load: number }[];
    };
    const appleDay = context.history.find((day) => day.date === '2026-12-20');
    const stravaDay = context.history.find((day) => day.date === '2026-12-19');
    expect(appleDay?.load).toBeGreaterThan(0);
    expect(stravaDay?.load).toBe(0);
    expect(text).not.toContain('strava');
  }, 60_000);

  it('repairs once, and fails the job when validation still fails', async () => {
    const ai = createFakeAiClient();
    const withAi = await createHarness({ aiClient: ai });
    harness = withAi;
    const user = await signUp(withAi);
    await completeProfileAndConsent(withAi, user);
    const goalId = await createGoal(withAi, user);
    ai.push({ type: 'output', output: violatingDraft() });
    ai.push({ type: 'output', output: trainingDraft() });
    const repaired = await generatePlan(withAi, user, goalId);
    expect(repaired.finished.status).toBe('succeeded');
    expect(ai.requests).toHaveLength(2);
    const repairText = JSON.stringify(ai.requests[1]?.messages);
    expect(repairText).toContain('hard_sessions_back_to_back');

    const secondGoalId = await createGoal(withAi, user);
    ai.push({ type: 'output', output: violatingDraft() });
    ai.push({ type: 'output', output: violatingDraft() });
    const failed = await generatePlan(withAi, user, secondGoalId);
    expect(failed.finished.status).toBe('failed');
    expect(failed.finished.error?.code).toBe('validation_error');
    expect(failed.finished.error?.message).toContain('failed validation');
    expect(ai.requests).toHaveLength(4);
    const rows = await withAi.db.select().from(proposals);
    expect(rows).toHaveLength(1);
  }, 60_000);

  it('fails a queued job cleanly without consent, an AI key or a goal', async () => {
    harness = await createHarness();
    const user = await signUp(harness);
    await enqueueJob(
      harness.db,
      {
        kind: TRAINING_PLAN_JOB_KIND,
        payload: { userId: user.userId, goalId: uuidv7() },
        userId: user.userId,
        maxAttempts: 1,
      },
      harness.clock.now(),
    );
    const noAi = await runNextJob(harness);
    expect(noAi.status).toBe('failed');
    expect(noAi.error?.code).toBe('feature_unavailable');

    const ai = createFakeAiClient();
    const withAi = await createHarness({ aiClient: ai });
    harness = withAi;
    const aiUser = await signUp(withAi);
    await enqueueJob(
      withAi.db,
      {
        kind: TRAINING_PLAN_JOB_KIND,
        payload: { userId: aiUser.userId, goalId: uuidv7() },
        userId: aiUser.userId,
        maxAttempts: 1,
      },
      withAi.clock.now(),
    );
    const noConsent = await runNextJob(withAi);
    expect(noConsent.status).toBe('failed');
    expect(noConsent.error?.code).toBe('consent_required');

    await completeProfileAndConsent(withAi, aiUser);
    await enqueueJob(
      withAi.db,
      {
        kind: TRAINING_PLAN_JOB_KIND,
        payload: { userId: aiUser.userId, goalId: uuidv7() },
        userId: aiUser.userId,
        maxAttempts: 1,
      },
      withAi.clock.now(),
    );
    const missingGoal = await runNextJob(withAi);
    expect(missingGoal.status).toBe('failed');
    expect(missingGoal.error?.code).toBe('not_found');
  }, 60_000);
});

describe('GET /v1/plans/active, GET /v1/plans/:id and PATCH planned workout', () => {
  let harness: TestHarness;
  let ai: FakeAiClient;
  let user: SignedUpUser;

  beforeEach(async () => {
    ai = createFakeAiClient();
    harness = await createHarness({ aiClient: ai });
    user = await signUp(harness);
    await completeProfileAndConsent(harness, user);
  });

  afterEach(async () => {
    await harness.close().catch(() => undefined);
  });

  it('accepts a plan, archives the previous active plan and serves both by id', async () => {
    const missing = await apiRequest(harness.app, '/v1/plans/active', {
      token: user.accessToken,
    });
    expect(missing.status).toBe(404);

    const first = await generateAndAccept(harness, ai, user);
    const activeFirst = await apiRequest(harness.app, '/v1/plans/active', {
      token: user.accessToken,
    });
    expect(activeFirst.status).toBe(200);
    const activeFirstBody = TrainingPlanSchema.parse(await readJson(activeFirst));
    expect(activeFirstBody.id).toBe(first.plan.id);
    expect(activeFirstBody.status).toBe('active');
    expect(activeFirstBody.weeks[0]?.days).toHaveLength(3);
    expect(activeFirstBody.generatedBy).toEqual(first.plan.generatedBy);

    const second = await generateAndAccept(harness, ai, user);
    const activeSecond = await apiRequest(harness.app, '/v1/plans/active', {
      token: user.accessToken,
    });
    const activeSecondBody = TrainingPlanSchema.parse(await readJson(activeSecond));
    expect(activeSecondBody.id).toBe(second.plan.id);

    const oldPlan = await apiRequest(harness.app, `/v1/plans/${first.plan.id}`, {
      token: user.accessToken,
    });
    expect(oldPlan.status).toBe(200);
    expect(TrainingPlanSchema.parse(await readJson(oldPlan)).status).toBe('archived');

    const planRows = await harness.db.select().from(trainingPlans);
    expect(planRows.map((row) => row.status).sort()).toEqual(['active', 'archived']);
    const workoutRows = await harness.db.select().from(plannedWorkouts);
    expect(workoutRows).toHaveLength(24);

    const other = await signUp(harness, 'other-plan@example.test');
    const forbidden = await apiRequest(harness.app, `/v1/plans/${second.plan.id}`, {
      token: other.accessToken,
    });
    expect(forbidden.status).toBe(404);
    const otherActive = await apiRequest(harness.app, '/v1/plans/active', {
      token: other.accessToken,
    });
    expect(otherActive.status).toBe(404);
    const noAuth = await apiRequest(harness.app, '/v1/plans/active');
    expect(noAuth.status).toBe(401);
  }, 60_000);

  it('updates a planned workout on the active plan and rejects invalid or inactive edits', async () => {
    const { plan } = await generateAndAccept(harness, ai, user);
    const workout = plan.weeks[0]!.days[0]!;
    const completed = makeWorkout(user.userId, {
      n: 501,
      startTime: '2026-12-21T00:00:00Z',
      endTime: '2026-12-21T00:40:00Z',
    });
    await ingestOk(harness, user.accessToken, { workouts: [completed] });

    const done = await apiRequest(harness.app, `/v1/plans/${plan.id}/workouts/${workout.id}`, {
      method: 'PATCH',
      token: user.accessToken,
      body: { status: 'done', completedWorkoutId: completed.id },
    });
    expect(done.status).toBe(200);
    const doneBody = PlannedWorkoutSchema.parse(await readJson(done));
    expect(doneBody).toMatchObject({
      id: workout.id,
      status: 'done',
      completedWorkoutId: completed.id,
      date: workout.date,
    });

    const skipped = await apiRequest(harness.app, `/v1/plans/${plan.id}/workouts/${workout.id}`, {
      method: 'PATCH',
      token: user.accessToken,
      body: { status: 'skipped' },
    });
    expect(skipped.status).toBe(200);
    expect(PlannedWorkoutSchema.parse(await readJson(skipped))).toMatchObject({
      status: 'skipped',
      completedWorkoutId: completed.id,
    });

    // A skipped session stays on its day (plan-moves.test.ts covers where the others may go).
    const refused = await apiRequest(harness.app, `/v1/plans/${plan.id}/workouts/${workout.id}`, {
      method: 'PATCH',
      token: user.accessToken,
      body: { date: addDays(workout.date, 1) },
    });
    expect(refused.status).toBe(409);
    const moved = await apiRequest(harness.app, `/v1/plans/${plan.id}/workouts/${workout.id}`, {
      method: 'PATCH',
      token: user.accessToken,
      body: { status: 'moved' },
    });
    expect(moved.status).toBe(200);
    expect(PlannedWorkoutSchema.parse(await readJson(moved))).toMatchObject({
      status: 'moved',
    });

    const active = await apiRequest(harness.app, '/v1/plans/active', {
      token: user.accessToken,
    });
    const activeBody = TrainingPlanSchema.parse(await readJson(active));
    expect(activeBody.weeks[0]?.days[0]).toMatchObject({ status: 'moved' });

    const badBody = await apiRequest(harness.app, `/v1/plans/${plan.id}/workouts/${workout.id}`, {
      method: 'PATCH',
      token: user.accessToken,
      body: {},
    });
    expect(badBody.status).toBe(400);

    const unknownWorkout = await apiRequest(
      harness.app,
      `/v1/plans/${plan.id}/workouts/${workout.id}`,
      {
        method: 'PATCH',
        token: user.accessToken,
        body: { completedWorkoutId: uuidv7() },
      },
    );
    expect(unknownWorkout.status).toBe(400);
    expect((await readJson<ErrorBody>(unknownWorkout)).error.code).toBe('validation_error');

    const missingWorkout = await apiRequest(
      harness.app,
      `/v1/plans/${plan.id}/workouts/${uuidv7()}`,
      {
        method: 'PATCH',
        token: user.accessToken,
        body: { status: 'done' },
      },
    );
    expect(missingWorkout.status).toBe(404);

    const missingPlan = await apiRequest(
      harness.app,
      `/v1/plans/${uuidv7()}/workouts/${workout.id}`,
      {
        method: 'PATCH',
        token: user.accessToken,
        body: { status: 'done' },
      },
    );
    expect(missingPlan.status).toBe(404);

    const other = await signUp(harness, 'other-edit@example.test');
    const forbidden = await apiRequest(harness.app, `/v1/plans/${plan.id}/workouts/${workout.id}`, {
      method: 'PATCH',
      token: other.accessToken,
      body: { status: 'done' },
    });
    expect(forbidden.status).toBe(404);

    const second = await generateAndAccept(harness, ai, user);
    const archived = await apiRequest(harness.app, `/v1/plans/${plan.id}/workouts/${workout.id}`, {
      method: 'PATCH',
      token: user.accessToken,
      body: { status: 'planned' },
    });
    expect(archived.status).toBe(409);
    expect((await readJson<ErrorBody>(archived)).error.code).toBe('conflict');

    const archivedPlanId = plan.id;
    expect(archivedPlanId).not.toBe(second.plan.id);
  }, 60_000);

  it('matches ingested workouts to planned workouts by local day and sport family', async () => {
    const { plan } = await generateAndAccept(harness, ai, user);
    const firstPlanned = plan.weeks[0]!.days[0]!;
    const secondPlanned = plan.weeks[0]!.days[1]!;
    expect(firstPlanned.date).toBe('2026-12-21');
    expect(secondPlanned.date).toBe('2026-12-23');

    const trailRun = makeWorkout(user.userId, {
      n: 601,
      source: 'apple_health',
      sourceRecordId: 'completed-trail-run',
      sport: 'trail_run',
      startTime: '2026-12-20T19:00:00Z',
      endTime: '2026-12-20T19:40:00Z',
    });
    const rideSameDay = makeWorkout(user.userId, {
      n: 602,
      source: 'apple_health',
      sourceRecordId: 'ride-same-day',
      sport: 'ride',
      startTime: '2026-12-20T21:00:00Z',
      endTime: '2026-12-20T22:00:00Z',
    });
    const runNextDay = makeWorkout(user.userId, {
      n: 603,
      source: 'apple_health',
      sourceRecordId: 'run-next-day',
      sport: 'run',
      startTime: '2026-12-21T19:00:00Z',
      endTime: '2026-12-21T19:40:00Z',
    });
    await ingestOk(harness, user.accessToken, {
      workouts: [trailRun, rideSameDay, runNextDay],
    });

    const active = await apiRequest(harness.app, '/v1/plans/active', {
      token: user.accessToken,
    });
    const activeBody = TrainingPlanSchema.parse(await readJson(active));
    const days = activeBody.weeks[0]!.days;
    expect(days[0]).toMatchObject({
      id: firstPlanned.id,
      status: 'done',
      completedWorkoutId: trailRun.id,
    });
    expect(days[1]?.status).toBe('planned');
    expect(days[1]?.completedWorkoutId).toBeUndefined();
    expect(days[2]?.status).toBe('planned');

    const row = await harness.db
      .select()
      .from(plannedWorkouts)
      .where(eq(plannedWorkouts.id, firstPlanned.id));
    expect(row[0]?.status).toBe('done');
  }, 60_000);
});

describe('GET /v1/proposals, reject and accept validation', () => {
  let harness: TestHarness;
  let user: SignedUpUser;

  beforeEach(async () => {
    harness = await createHarness();
    user = await signUp(harness);
  });

  afterEach(async () => {
    await harness.close().catch(() => undefined);
  });

  async function insertProposal(
    kind: Proposal['kind'],
    payload: unknown,
    status: Proposal['status'] = 'pending',
  ): Promise<string> {
    const now = harness.clock.now();
    const id = uuidv7(now.getTime());
    await harness.db.insert(proposals).values({
      id,
      userId: user.userId,
      kind,
      payload,
      summary: `${kind} proposal`,
      status,
      createdBy: 'generator',
      createdAt: now,
      updatedAt: now,
    });
    return id;
  }

  it('lists proposals with filters and cursor pagination, isolated per user', async () => {
    const first = await insertProposal('training_plan', { pending: true });
    const second = await insertProposal('meal_plan', { pending: true });
    const third = await insertProposal('training_plan', { pending: true }, 'rejected');
    harness.clock.advance(10);

    const all = await apiRequest(harness.app, '/v1/proposals', { token: user.accessToken });
    expect(all.status).toBe(200);
    const allBody = ProposalSchema.array().parse((await readJson<ProposalPage>(all)).items);
    expect(allBody.map((item) => item.id).sort()).toEqual([first, second, third].sort());

    const page = await apiRequest(harness.app, '/v1/proposals?limit=2', {
      token: user.accessToken,
    });
    expect(page.status).toBe(200);
    const pageBody = await readJson<ProposalPage>(page);
    expect(pageBody.items).toHaveLength(2);
    expect(pageBody.nextCursor).toBe(pageBody.items[1]?.id);
    const next = await apiRequest(
      harness.app,
      `/v1/proposals?limit=2&cursor=${pageBody.nextCursor ?? ''}`,
      { token: user.accessToken },
    );
    expect(next.status).toBe(200);
    const nextBody = await readJson<ProposalPage>(next);
    expect(nextBody.items).toHaveLength(1);
    expect(nextBody.nextCursor).toBeNull();

    const filtered = await apiRequest(
      harness.app,
      '/v1/proposals?kind=training_plan&status=pending',
      { token: user.accessToken },
    );
    const filteredBody = await readJson<ProposalPage>(filtered);
    expect(filteredBody.items.map((item) => item.id)).toEqual([first]);

    const badCursor = await apiRequest(harness.app, '/v1/proposals?cursor=not-a-uuid', {
      token: user.accessToken,
    });
    expect(badCursor.status).toBe(400);

    const other = await signUp(harness, 'other-proposals@example.test');
    const otherList = await apiRequest(harness.app, '/v1/proposals', {
      token: other.accessToken,
    });
    expect((await readJson<ProposalPage>(otherList)).items).toEqual([]);

    const noAuth = await apiRequest(harness.app, '/v1/proposals');
    expect(noAuth.status).toBe(401);

    const trainingRows = await harness.db.select().from(trainingPlans);
    expect(trainingRows).toHaveLength(0);
  });

  it('rejects a pending proposal and refuses a second decision or another user', async () => {
    const proposalId = await insertProposal('training_plan', { pending: true });
    const rejected = await apiRequest(harness.app, `/v1/proposals/${proposalId}/reject`, {
      method: 'POST',
      token: user.accessToken,
      body: { reason: 'Too much volume next week' },
    });
    expect(rejected.status).toBe(200);
    const body = ProposalSchema.parse(await readJson(rejected));
    expect(body.status).toBe('rejected');

    const again = await apiRequest(harness.app, `/v1/proposals/${proposalId}/reject`, {
      method: 'POST',
      token: user.accessToken,
      body: {},
    });
    expect(again.status).toBe(409);

    const acceptRejected = await apiRequest(harness.app, `/v1/proposals/${proposalId}/accept`, {
      method: 'POST',
      token: user.accessToken,
    });
    expect(acceptRejected.status).toBe(409);

    const secondId = await insertProposal('training_plan', { pending: true });
    const other = await signUp(harness, 'other-reject@example.test');
    const forbidden = await apiRequest(harness.app, `/v1/proposals/${secondId}/reject`, {
      method: 'POST',
      token: other.accessToken,
      body: {},
    });
    expect(forbidden.status).toBe(404);
    const missing = await apiRequest(harness.app, `/v1/proposals/${uuidv7()}/reject`, {
      method: 'POST',
      token: user.accessToken,
      body: {},
    });
    expect(missing.status).toBe(404);
    const noAuth = await apiRequest(harness.app, `/v1/proposals/${secondId}/reject`, {
      method: 'POST',
      body: {},
    });
    expect(noAuth.status).toBe(401);
  });

  it('serves and accepts a plan stored with weeks numbered from 0 as numbered from 1', async () => {
    const now = harness.clock.now();
    const goalId = await createGoal(harness, user);
    const stored = TrainingPlanSchema.parse({
      id: uuidv7(now.getTime()),
      userId: user.userId,
      goalId,
      status: 'proposed',
      startDate: START_DATE,
      weeks: [
        { index: 0, focus: 'Base', plannedLoad: 80, days: [] },
        { index: 1, focus: 'Build', plannedLoad: 90, days: [] },
      ],
      rationale: 'Two weeks to start.',
      generatedBy: { model: 'test-model', at: now.toISOString() },
    });
    const proposalId = await insertProposal('training_plan', stored);
    const numbers = (plan: unknown) =>
      TrainingPlanSchema.parse(plan).weeks.map((week) => week.index);

    const listed = await apiRequest(harness.app, '/v1/proposals', { token: user.accessToken });
    const list = await readJson<{ items: { payload: unknown }[] }>(listed);
    expect(numbers(list.items[0]?.payload)).toEqual([1, 2]);

    const accepted = await apiRequest(harness.app, `/v1/proposals/${proposalId}/accept`, {
      method: 'POST',
      token: user.accessToken,
    });
    expect(accepted.status).toBe(200);
    expect(numbers(ProposalSchema.parse(await readJson(accepted)).payload)).toEqual([1, 2]);
    const [row] = await harness.db.select().from(trainingPlans);
    expect(row?.weeks.map((week) => week.index)).toEqual([1, 2]);

    // A plan accepted before the change still has 0-based weeks in its row.
    await harness.db.update(trainingPlans).set({
      weeks: stored.weeks.map(({ index, focus, plannedLoad }) => ({ index, focus, plannedLoad })),
    });
    const active = await apiRequest(harness.app, '/v1/plans/active', { token: user.accessToken });
    expect(numbers(await readJson(active))).toEqual([1, 2]);
  }, 60_000);

  it('accepts only pending, valid, owned training plans and rejects invalid payloads', async () => {
    const now = harness.clock.now();
    const goalId = await createGoal(harness, user);
    const other = await signUp(harness, 'other-accept@example.test');
    const validPlan = TrainingPlanSchema.parse({
      id: uuidv7(now.getTime()),
      userId: user.userId,
      goalId,
      status: 'proposed',
      startDate: START_DATE,
      weeks: [
        {
          index: 0,
          focus: 'Build',
          plannedLoad: 80,
          days: [
            {
              id: uuidv7(now.getTime()),
              date: START_DATE,
              sport: 'run',
              title: 'Easy run',
              purpose: 'Aerobic base',
              durationMin: 40,
              intensity: 'easy',
              steps: [],
              status: 'planned',
            },
          ],
        },
      ],
      rationale: 'One week to start.',
      generatedBy: { model: 'test-model', at: now.toISOString() },
    });
    const ids = {
      invalid: await insertProposal('training_plan', { not: 'a plan' }),
      wrongUser: await insertProposal('training_plan', {
        ...validPlan,
        userId: other.userId,
      }),
      grocery: await insertProposal('grocery_list', { items: [] }),
      valid: await insertProposal('training_plan', validPlan),
    };

    const invalid = await apiRequest(harness.app, `/v1/proposals/${ids.invalid}/accept`, {
      method: 'POST',
      token: user.accessToken,
    });
    expect(invalid.status).toBe(400);
    expect((await readJson<ErrorBody>(invalid)).error.code).toBe('validation_error');

    const wrongUser = await apiRequest(harness.app, `/v1/proposals/${ids.wrongUser}/accept`, {
      method: 'POST',
      token: user.accessToken,
    });
    expect(wrongUser.status).toBe(409);

    const grocery = await apiRequest(harness.app, `/v1/proposals/${ids.grocery}/accept`, {
      method: 'POST',
      token: user.accessToken,
    });
    expect(grocery.status).toBe(400);
    expect((await readJson<ErrorBody>(grocery)).error.code).toBe('validation_error');

    const otherCannotAccept = await apiRequest(harness.app, `/v1/proposals/${ids.valid}/accept`, {
      method: 'POST',
      token: other.accessToken,
    });
    expect(otherCannotAccept.status).toBe(404);

    const accepted = await apiRequest(harness.app, `/v1/proposals/${ids.valid}/accept`, {
      method: 'POST',
      token: user.accessToken,
    });
    expect(accepted.status).toBe(200);
    expect(ProposalSchema.parse(await readJson(accepted)).status).toBe('accepted');

    const active = await apiRequest(harness.app, '/v1/plans/active', {
      token: user.accessToken,
    });
    const activeBody = TrainingPlanSchema.parse(await readJson(active));
    expect(activeBody.id).toBe(validPlan.id);
    expect(activeBody.status).toBe('active');

    const again = await apiRequest(harness.app, `/v1/proposals/${ids.valid}/accept`, {
      method: 'POST',
      token: user.accessToken,
    });
    expect(again.status).toBe(409);

    // The plan row is marked active even though the proposal payload keeps its proposed status.
    const planRows = await harness.db
      .select()
      .from(trainingPlans)
      .where(eq(trainingPlans.id, validPlan.id));
    expect(planRows[0]?.status).toBe('active');
  }, 60_000);
});

describe('POST /v1/plans/:id/stop', () => {
  let harness: TestHarness;
  let ai: FakeAiClient;
  let user: SignedUpUser;

  beforeEach(async () => {
    ai = createFakeAiClient();
    harness = await createHarness({ aiClient: ai });
    user = await signUp(harness);
    await completeProfileAndConsent(harness, user);
  });

  afterEach(async () => {
    await harness.close().catch(() => undefined);
  });

  const stop = (planId: string, token = user.accessToken) =>
    apiRequest(harness.app, `/v1/plans/${planId}/stop`, { method: 'POST', token });

  async function insertProposal(
    kind: 'plan_adjustment' | 'meal_plan',
    payload: unknown,
  ): Promise<string> {
    const id = uuidv7();
    await harness.db.insert(proposals).values({
      id,
      userId: user.userId,
      kind,
      payload,
      summary: 'A suggested change',
      status: 'pending',
      createdBy: 'coach',
      createdAt: harness.clock.now(),
      updatedAt: harness.clock.now(),
    });
    return id;
  }

  async function proposalStatus(id: string): Promise<string | undefined> {
    const rows = await harness.db.select().from(proposals).where(eq(proposals.id, id));
    return rows[0]?.status;
  }

  it('archives the active plan and keeps done, skipped and recorded training', async () => {
    const { plan } = await generateAndAccept(harness, ai, user);
    const [first, second] = plan.weeks[0]!.days;
    for (const [workout, status] of [
      [first!, 'done'],
      [second!, 'skipped'],
    ] as const) {
      const marked = await apiRequest(harness.app, `/v1/plans/${plan.id}/workouts/${workout.id}`, {
        method: 'PATCH',
        token: user.accessToken,
        body: { status },
      });
      expect(marked.status).toBe(200);
    }
    const recorded = makeWorkout(user.userId, {
      n: 701,
      startTime: '2026-12-20T00:00:00Z',
      endTime: '2026-12-20T00:40:00Z',
    });
    await ingestOk(harness, user.accessToken, { workouts: [recorded] });

    const response = await stop(plan.id);
    expect(response.status).toBe(200);
    expect(await readJson(response)).toEqual({ ok: true });

    const active = await apiRequest(harness.app, '/v1/plans/active', { token: user.accessToken });
    expect(active.status).toBe(404);
    const kept = await apiRequest(harness.app, `/v1/plans/${plan.id}`, {
      token: user.accessToken,
    });
    const keptPlan = TrainingPlanSchema.parse(await readJson(kept));
    expect(keptPlan.status).toBe('archived');
    expect(keptPlan.weeks[0]!.days.map((day) => day.status)).toEqual([
      'done',
      'skipped',
      'planned',
    ]);
    const workouts = await apiRequest(harness.app, '/v1/workouts', { token: user.accessToken });
    expect((await readJson<{ items: unknown[] }>(workouts)).items).toHaveLength(1);

    const edit = await apiRequest(harness.app, `/v1/plans/${plan.id}/workouts/${second!.id}`, {
      method: 'PATCH',
      token: user.accessToken,
      body: { status: 'done' },
    });
    expect(edit.status).toBe(409);
  }, 60_000);

  it('succeeds quietly when repeated and leaves a newer plan alone', async () => {
    const first = await generateAndAccept(harness, ai, user);
    const second = await generateAndAccept(harness, ai, user);

    expect((await stop(first.plan.id)).status).toBe(200);
    const active = await apiRequest(harness.app, '/v1/plans/active', { token: user.accessToken });
    expect(TrainingPlanSchema.parse(await readJson(active)).id).toBe(second.plan.id);

    expect((await stop(second.plan.id)).status).toBe(200);
    expect((await stop(second.plan.id)).status).toBe(200);
  }, 60_000);

  it('is not found for an unknown or another person’s plan', async () => {
    const { plan } = await generateAndAccept(harness, ai, user);
    const other = await signUp(harness, 'other-stop@example.test');

    expect((await stop(plan.id, other.accessToken)).status).toBe(404);
    expect((await stop(uuidv7())).status).toBe(404);
    expect((await stop(plan.id, 'not-a-token')).status).toBe(401);

    const rows = await harness.db.select().from(trainingPlans);
    expect(rows.map((row) => row.status)).toEqual(['active']);
  }, 60_000);

  it('rejects pending adjustments to the stopped plan and nothing else', async () => {
    const { plan } = await generateAndAccept(harness, ai, user);
    const adjustment = await insertProposal('plan_adjustment', {
      planId: plan.id,
      changes: [{ workoutId: plan.weeks[0]!.days[0]!.id, status: 'skipped' }],
    });
    const unrelated = await insertProposal('meal_plan', {});

    expect((await stop(plan.id)).status).toBe(200);
    expect(await proposalStatus(adjustment)).toBe('rejected');
    expect(await proposalStatus(unrelated)).toBe('pending');

    const accepted = await apiRequest(harness.app, `/v1/proposals/${adjustment}/accept`, {
      method: 'POST',
      token: user.accessToken,
    });
    expect(accepted.status).toBe(409);
    const active = await apiRequest(harness.app, '/v1/plans/active', { token: user.accessToken });
    expect(active.status).toBe(404);
  }, 60_000);

  it('leaves no plan behind for targets, meals or agents', async () => {
    const { plan } = await generateAndAccept(harness, ai, user);
    expect((await harness.deps.readActivePlan(user.userId))?.id).toBe(plan.id);

    expect((await stop(plan.id)).status).toBe(200);

    // The accepted proposal that made the plan must not stand in for it.
    expect(await harness.deps.readActivePlan(user.userId)).toBeNull();
    const targets = await apiRequest(
      harness.app,
      '/v1/nutrition/targets?from=2026-12-28&to=2026-12-28',
      { token: user.accessToken },
    );
    expect((await readJson<{ targets: { dayType: string }[] }>(targets)).targets[0]?.dayType).toBe(
      'rest',
    );
  }, 60_000);
});
