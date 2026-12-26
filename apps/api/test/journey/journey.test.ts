import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {
  createFakeAiClient,
  createFakeCoachClient,
  type FakeAiClient,
  type FakeCoachClient,
} from '@fuelstride/ai/testing';
import type { MealPlanDraft, TrainingPlanDraft } from '@fuelstride/ai';
import type { ProviderAdapter, ProviderFetchResult, ProviderTokens } from '@fuelstride/connectors';
import {
  AccountExportResponseSchema,
  CoachStreamEventSchema,
  CoachThreadDetailSchema,
  CoachThreadSchema,
  GoalSchema,
  GroceryChangePayloadSchema,
  GroceryListEstimateResponseSchema,
  GroceryListSchema,
  MealPlanSchema,
  MealSwapPayloadSchema,
  PriceObservationSchema,
  ProposalSchema,
  RecipeSchema,
  TrainingPlanSchema,
  addDays,
  validateMealPlan,
  type CoachStreamEvent,
  type GroceryList,
  type NutritionTargets,
  type PriceObservation,
  type Proposal,
  type Recipe,
  type Workout,
} from '@fuelstride/core';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createCoachAgentFromModel } from '../../src/ai/index.js';
import {
  accessTokens,
  coachMessageUsage,
  coachMessages,
  coachThreads,
  connections,
  consents,
  goals,
  groceryLists,
  jobs,
  mealPlans,
  metricSamples,
  otpCodes,
  plannedWorkouts,
  priceObservations,
  profiles,
  proposals,
  receiptScans,
  refreshTokens,
  sleepSessions,
  trainingPlans,
  users,
  workouts,
} from '../../src/db/schema.js';
import { createMealJobHandlers } from '../../src/jobs/meals/index.js';
import { SEED_RECIPE_LIBRARY } from '../../src/jobs/meals/library.js';
import { seedRecipeLibrary } from '../../src/jobs/meals/seed.js';
import { createPlanJobHandlers } from '../../src/jobs/plans/index.js';
import { createJobHandlers, JobRunner, type JobHandlers } from '../../src/jobs/runner.js';
import { createSyncJobHandlers } from '../../src/jobs/sync/index.js';
import { createReceiptJobHandler, RECEIPT_JOB_KIND } from '../../src/routes/receipts.js';
import {
  apiRequest,
  createHarness,
  GOAL_BODY,
  readJson,
  signUp,
  type SignedUpUser,
  type TestHarness,
} from '../harness.js';
import { makeSample, makeSleep, makeWorkout } from '../health-fixtures.js';

interface ErrorBody {
  error: { code: string; message: string; details?: unknown };
}

interface JobBody {
  id: string;
  status: string;
  result?: { proposalId?: string };
  error?: { code: string; message: string };
}

interface ConnectionBody {
  provider: string;
  status: string;
  lastSyncedAt?: string;
}

interface AccessTokenCreateResponse {
  token: { id: string; name: string; scopes: string[]; createdAt: string };
  secret: string;
}

type ToolResult = Awaited<ReturnType<Client['callTool']>>;

const EMAIL = 'journey.runner@example.test';
const START_DATE = '2026-12-21';
const WEEK_START = '2026-12-21';
const DATA_START = '2026-11-23';
const DATA_END = '2026-12-20';
const DAYS_OF_DATA = 28;
const PNG_BASE64 = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).toString('base64');
const ALL_SCOPES = ['read:training', 'read:recovery', 'read:nutrition', 'read:grocery'];
const DEFAULT_DIETARY = {
  pattern: 'omnivore' as const,
  allergens: [],
  dislikes: [],
  cookingSkill: 'basic' as const,
  maxWeeknightMinutes: 30,
};

const PROVIDER_ACCESS_TOKEN = 'oura-journey-access-secret';
const PROVIDER_REFRESH_TOKEN = 'oura-journey-refresh-secret';
const AUTH_CODE = 'journey-authorization-code';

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

function buildValidMealDraft(
  targets: readonly NutritionTargets[],
  recipes: readonly Recipe[],
): MealPlanDraft {
  const days = targets.map((target) => {
    for (let i = 0; i < recipes.length; i += 1) {
      for (let j = i + 1; j < recipes.length; j += 1) {
        const a = recipes[i]!;
        const b = recipes[j]!;
        const det =
          a.perServing.energyKJ * b.perServing.proteinG -
          b.perServing.energyKJ * a.perServing.proteinG;
        if (Math.abs(det) < 1) continue;
        const s1 =
          (target.energyKJ * b.perServing.proteinG - target.proteinG * b.perServing.energyKJ) / det;
        const s2 =
          (a.perServing.energyKJ * target.proteinG - a.perServing.proteinG * target.energyKJ) / det;
        if (s1 > 0.1 && s2 > 0.1 && s1 < 12 && s2 < 12) {
          return {
            date: target.date,
            meals: [
              { slot: 'breakfast' as const, recipeId: a.id, servings: Math.round(s1 * 100) / 100 },
              { slot: 'lunch' as const, recipeId: b.id, servings: Math.round(s2 * 100) / 100 },
            ],
          };
        }
      }
    }
    throw new Error(`Could not build a scripted meal plan for ${target.date}`);
  });
  return { days };
}

function parseSse(text: string): CoachStreamEvent[] {
  const events: CoachStreamEvent[] = [];
  for (const frame of text.split('\n\n')) {
    const trimmed = frame.trim();
    if (trimmed.length === 0 || trimmed.startsWith(':')) continue;
    for (const line of trimmed.split('\n')) {
      if (line.startsWith('data: ')) {
        events.push(CoachStreamEventSchema.parse(JSON.parse(line.slice(6)) as unknown));
      }
    }
  }
  return events;
}

function appFetch(harness: TestHarness) {
  return async (url: string | URL, init?: RequestInit): Promise<Response> => {
    const request = new Request(url, init);
    return harness.app.fetch(request);
  };
}

function receiptLineFor(item: GroceryList['items'][number]) {
  if (item.unit === 'g') {
    return { name: item.name, packSize: 500, packUnit: 'g', priceCents: 249, isSpecial: false };
  }
  if (item.unit === 'ml') {
    return { name: item.name, packSize: 500, packUnit: 'ml', priceCents: 199, isSpecial: false };
  }
  return { name: item.name, packSize: 1, packUnit: 'each', priceCents: 120, isSpecial: false };
}

function toolText(result: ToolResult): string {
  const content = result.content as { type: string; text?: string }[];
  const first = content[0];
  if (first?.type !== 'text' || first.text === undefined) {
    throw new Error('Tool result had no text content');
  }
  return first.text;
}

async function callJson(
  client: Client,
  name: string,
  args: Record<string, unknown> = {},
): Promise<Record<string, unknown>> {
  const result = await client.callTool({ name, arguments: args });
  expect(result.isError).not.toBe(true);
  return JSON.parse(toolText(result)) as Record<string, unknown>;
}

describe('API journey test', () => {
  let harness: TestHarness;
  let runner: JobRunner;
  let ai: FakeAiClient;
  let coachModel: FakeCoachClient;
  let fetchResult: ProviderFetchResult;
  let fetchCursors: (string | null)[];

  beforeEach(async () => {
    fetchResult = { workouts: [], samples: [], sleepSessions: [], nextCursor: 'journey-cursor-1' };
    fetchCursors = [];
    const adapter: ProviderAdapter = {
      id: 'oura',
      displayName: 'Oura',
      authorizeUrl(params) {
        const url = new URL('https://provider.example.test/oauth/authorize');
        url.searchParams.set('state', params.state);
        if (params.codeChallenge !== undefined) {
          url.searchParams.set('code_challenge', params.codeChallenge);
          url.searchParams.set('code_challenge_method', 'S256');
        }
        return url.toString();
      },
      exchangeCode() {
        return Promise.resolve({
          accessToken: PROVIDER_ACCESS_TOKEN,
          refreshToken: PROVIDER_REFRESH_TOKEN,
          providerUserId: 'oura-journey-user',
          tokenType: 'Bearer',
          expiresAt: '2026-12-21T01:00:00.000Z',
          scope: 'daily heartrate workout',
        });
      },
      refreshTokens(tokens: ProviderTokens) {
        return Promise.resolve(tokens);
      },
      revoke() {
        return Promise.resolve();
      },
      fetchSince(_tokens, cursor) {
        fetchCursors.push(cursor);
        return Promise.resolve(fetchResult);
      },
    };
    ai = createFakeAiClient();
    coachModel = createFakeCoachClient();
    harness = await createHarness({
      aiClient: ai,
      coachAgent: createCoachAgentFromModel(coachModel),
      adapters: { oura: adapter },
    });
    const handlers: JobHandlers = new Map([
      ...createPlanJobHandlers(harness.deps),
      ...createMealJobHandlers(harness.deps),
      ...createSyncJobHandlers(harness.deps),
      ...createJobHandlers({
        [RECEIPT_JOB_KIND]: createReceiptJobHandler(harness.db, ai),
      }),
    ]);
    runner = new JobRunner({
      db: harness.db,
      logger: harness.logger,
      handlers,
      now: harness.clock.now,
    });
  });

  afterEach(async () => {
    await harness.close();
  });

  it('runs the full person journey and asserts the state after each step', async () => {
    await seedRecipeLibrary(harness.db, harness.clock.now());

    // 1. Sign up.
    const user: SignedUpUser = await signUp(harness, EMAIL);
    expect(user.email).toBe(EMAIL);
    const meResponse = await apiRequest(harness.app, '/v1/me', { token: user.accessToken });
    expect(meResponse.status).toBe(200);
    const me = await readJson<{
      user: { id: string; email: string };
      profile: { timeZone: string; locale: string };
    }>(meResponse);
    expect(me.user).toMatchObject({ id: user.userId, email: EMAIL });
    expect(me.profile).toMatchObject({ timeZone: 'Pacific/Auckland', locale: 'en-NZ' });

    const profileResponse = await apiRequest(harness.app, '/v1/me', {
      method: 'PATCH',
      token: user.accessToken,
      body: {
        displayName: 'Alex Tane',
        birthYear: 1991,
        sex: 'female',
        heightCm: 168,
        weightKg: 65,
        dietary: DEFAULT_DIETARY,
      },
    });
    expect(profileResponse.status).toBe(200);

    // 2. Set a goal.
    const goalResponse = await apiRequest(harness.app, '/v1/goals', {
      method: 'POST',
      token: user.accessToken,
      body: GOAL_BODY,
    });
    expect(goalResponse.status).toBe(201);
    const goal = GoalSchema.parse(await readJson(goalResponse));
    expect(goal).toMatchObject({
      userId: user.userId,
      title: GOAL_BODY.title,
      status: 'active',
    });
    const goalsResponse = await apiRequest(harness.app, '/v1/goals', { token: user.accessToken });
    expect(goalsResponse.status).toBe(200);
    const goalsBody = await readJson<{ items: { id: string }[]; nextCursor: string | null }>(
      goalsResponse,
    );
    expect(goalsBody.items.map((item) => item.id)).toEqual([goal.id]);

    // 3. Give AI and source consent.
    const consentResponse = await apiRequest(harness.app, '/v1/me/consent', {
      method: 'PUT',
      token: user.accessToken,
      body: { aiProcessing: true, aiSources: ['apple_health', 'oura'] },
    });
    expect(consentResponse.status).toBe(200);
    await expect(
      readJson<{ aiProcessing: boolean; aiSources: string[]; userId: string }>(consentResponse),
    ).resolves.toMatchObject({
      userId: user.userId,
      aiProcessing: true,
      aiSources: ['apple_health', 'oura'],
    });

    // 4. Ingest four weeks of invented health data from the phone health store.
    const appleWorkouts: Workout[] = [];
    for (let i = 0; i < DAYS_OF_DATA; i += 1) {
      if (i % 3 !== 0) continue;
      const date = addDays(DATA_START, i);
      appleWorkouts.push(
        makeWorkout(user.userId, {
          n: 100 + i,
          source: 'apple_health',
          sourceRecordId: `apple-journey-workout-${String(i)}`,
          sport: 'run',
          startTime: `${date}T00:00:00Z`,
          endTime: `${date}T00:45:00Z`,
          durationS: 2700,
          distanceM: 7000 + i * 50,
          energyKJ: 2200,
          avgHr: 145,
          load: 30,
        }),
      );
    }
    const samples = Array.from({ length: DAYS_OF_DATA }, (_, i) => {
      const date = addDays(DATA_START, i);
      return [
        makeSample(user.userId, {
          n: 1000 + i * 3,
          source: 'apple_health',
          sourceRecordId: `apple-journey-steps-${String(i)}`,
          type: 'steps',
          value: 8000 + i * 100,
          startTime: `${date}T01:00:00Z`,
          endTime: `${date}T01:30:00Z`,
        }),
        makeSample(user.userId, {
          n: 1001 + i * 3,
          source: 'apple_health',
          sourceRecordId: `apple-journey-resting-hr-${String(i)}`,
          type: 'resting_hr',
          value: 52,
          startTime: `${date}T02:00:00Z`,
          endTime: `${date}T02:30:00Z`,
        }),
        makeSample(user.userId, {
          n: 1002 + i * 3,
          source: 'apple_health',
          sourceRecordId: `apple-journey-hrv-${String(i)}`,
          type: 'hrv_rmssd_ms',
          value: 58,
          startTime: `${date}T02:00:00Z`,
          endTime: `${date}T02:30:00Z`,
        }),
      ];
    }).flat();
    const appleSleepSessions = Array.from({ length: DAYS_OF_DATA }, (_, i) => {
      const date = addDays(DATA_START, i);
      return makeSleep(user.userId, {
        n: 2000 + i,
        source: 'apple_health',
        sourceRecordId: `apple-journey-sleep-${String(i)}`,
        startTime: `${date}T12:00:00Z`,
        endTime: `${date}T20:00:00Z`,
      });
    });
    const ingestResponse = await apiRequest(harness.app, '/v1/ingest/batch', {
      method: 'POST',
      token: user.accessToken,
      body: { workouts: appleWorkouts, samples, sleep: appleSleepSessions },
      headers: { 'Idempotency-Key': 'journey-ingest-four-weeks' },
    });
    expect(ingestResponse.status).toBe(200);
    await expect(readJson(ingestResponse)).resolves.toEqual({
      workouts: appleWorkouts.length,
      samples: samples.length,
      sleep: appleSleepSessions.length,
    });

    const workoutsResponse = await apiRequest(harness.app, '/v1/workouts', {
      token: user.accessToken,
    });
    expect(workoutsResponse.status).toBe(200);
    const workoutsBody = await readJson<{ items: Workout[]; nextCursor: string | null }>(
      workoutsResponse,
    );
    expect(workoutsBody.items).toHaveLength(appleWorkouts.length);
    expect(workoutsBody.items.every((workout) => workout.source === 'apple_health')).toBe(true);

    const dailyResponse = await apiRequest(
      harness.app,
      `/v1/daily?from=${DATA_START}&to=${DATA_END}`,
      { token: user.accessToken },
    );
    expect(dailyResponse.status).toBe(200);
    const dailyBody = await readJson<{
      days: { date: string; steps?: number; load: number }[];
    }>(dailyResponse);
    expect(dailyBody.days).toHaveLength(DAYS_OF_DATA);
    const lastDay = dailyBody.days.find((day) => day.date === DATA_END);
    expect(lastDay?.steps).toBe(8000 + (DAYS_OF_DATA - 1) * 100);
    expect(lastDay?.load).toBeGreaterThan(0);

    const insightsResponse = await apiRequest(harness.app, '/v1/insights/training', {
      token: user.accessToken,
    });
    expect(insightsResponse.status).toBe(200);
    const insights = await readJson<{
      averageWeeklyLoad: number;
      weeks: { weekStart: string; load: number }[];
    }>(insightsResponse);
    expect(insights.averageWeeklyLoad).toBeGreaterThan(0);
    expect(insights.weeks.length).toBeGreaterThan(0);

    // 5. Connect a fake Oura provider and sync its records.
    const ouraWorkout = makeWorkout(user.userId, {
      n: 3001,
      source: 'oura',
      sourceRecordId: 'oura-journey-workout-1',
      sport: 'ride',
      startTime: '2026-12-19T22:00:00Z',
      endTime: '2026-12-19T22:45:00Z',
      durationS: 2700,
      load: 20,
    });
    const ouraSample = makeSample(user.userId, {
      n: 3002,
      source: 'oura',
      sourceRecordId: 'oura-journey-sample-1',
      type: 'steps',
      value: 6000,
      startTime: '2026-12-19T22:00:00Z',
      endTime: '2026-12-19T22:30:00Z',
    });
    const ouraSleep = makeSleep(user.userId, {
      n: 3003,
      source: 'oura',
      sourceRecordId: 'oura-journey-sleep-1',
      startTime: '2026-12-19T12:00:00Z',
      endTime: '2026-12-19T20:00:00Z',
    });
    fetchResult = {
      workouts: [ouraWorkout],
      samples: [ouraSample],
      sleepSessions: [ouraSleep],
      nextCursor: 'journey-cursor-1',
    };
    const startResponse = await apiRequest(harness.app, '/v1/connections/oura/start', {
      method: 'POST',
      token: user.accessToken,
    });
    expect(startResponse.status).toBe(200);
    const started = await readJson<{ authorizationUrl: string; state: string }>(startResponse);
    expect(started.authorizationUrl).toContain(`state=${started.state}`);

    const callbackResponse = await apiRequest(
      harness.app,
      `/v1/connections/oura/callback?code=${AUTH_CODE}&state=${started.state}`,
    );
    expect(callbackResponse.status).toBe(200);
    const connection = await readJson<ConnectionBody>(callbackResponse);
    expect(connection).toMatchObject({ provider: 'oura', status: 'connected' });

    const syncJob = await runner.processNext();
    expect(syncJob?.status).toBe('succeeded');
    expect(syncJob?.result).toMatchObject({
      status: 'synced',
      workouts: 1,
      samples: 1,
      sleep: 1,
      nextCursor: 'journey-cursor-1',
    });
    expect(fetchCursors).toEqual([null]);

    const connectionsResponse = await apiRequest(harness.app, '/v1/connections', {
      token: user.accessToken,
    });
    expect(connectionsResponse.status).toBe(200);
    const connectionsBody = await readJson<{ items: ConnectionBody[] }>(connectionsResponse);
    expect(connectionsBody.items.find((item) => item.provider === 'oura')).toMatchObject({
      status: 'connected',
      lastSyncedAt: '2026-12-21T00:00:00.000Z',
    });
    const ouraWorkoutsResponse = await apiRequest(harness.app, '/v1/workouts?source=oura', {
      token: user.accessToken,
    });
    const ouraWorkoutsBody = await readJson<{ items: Workout[] }>(ouraWorkoutsResponse);
    expect(ouraWorkoutsBody.items.map((workout) => workout.id)).toEqual([ouraWorkout.id]);
    expect(JSON.stringify(connection)).not.toContain(PROVIDER_ACCESS_TOKEN);
    expect(JSON.stringify(connection)).not.toContain(PROVIDER_REFRESH_TOKEN);

    // 6. Generate and accept a training plan.
    ai.push({ type: 'output', output: trainingDraft() });
    const planQueued = await apiRequest(harness.app, '/v1/plans/generate', {
      method: 'POST',
      token: user.accessToken,
      body: { goalId: goal.id },
    });
    expect(planQueued.status).toBe(202);
    const { jobId: planJobId } = await readJson<{ jobId: string }>(planQueued);
    const planJob = await runner.processNext();
    expect(planJob?.id).toBe(planJobId);
    expect(planJob?.status).toBe('succeeded');
    const planProposalId = (planJob?.result as { proposalId?: string } | null)?.proposalId;
    expect(typeof planProposalId).toBe('string');
    if (planProposalId === undefined) throw new Error('No training plan proposal id');

    const planJobResponse = await apiRequest(harness.app, `/v1/jobs/${planJobId}`, {
      token: user.accessToken,
    });
    await expect(readJson<JobBody>(planJobResponse)).resolves.toMatchObject({
      status: 'succeeded',
      result: { proposalId: planProposalId },
    });
    const pendingPlansResponse = await apiRequest(
      harness.app,
      '/v1/proposals?kind=training_plan&status=pending',
      { token: user.accessToken },
    );
    const pendingPlans = await readJson<{ items: Proposal[] }>(pendingPlansResponse);
    expect(pendingPlans.items.map((item) => item.id)).toEqual([planProposalId]);
    const planProposal = ProposalSchema.parse(pendingPlans.items[0]);
    expect(planProposal).toMatchObject({
      kind: 'training_plan',
      status: 'pending',
      createdBy: 'generator',
      summary: '4-week training plan starting 21/12/2026',
    });
    const acceptedPlanResponse = await apiRequest(
      harness.app,
      `/v1/proposals/${planProposalId}/accept`,
      { method: 'POST', token: user.accessToken },
    );
    expect(acceptedPlanResponse.status).toBe(200);
    expect(ProposalSchema.parse(await readJson(acceptedPlanResponse)).status).toBe('accepted');

    const activePlanResponse = await apiRequest(harness.app, '/v1/plans/active', {
      token: user.accessToken,
    });
    expect(activePlanResponse.status).toBe(200);
    const activePlan = TrainingPlanSchema.parse(await readJson(activePlanResponse));
    expect(activePlan).toMatchObject({
      userId: user.userId,
      goalId: goal.id,
      status: 'active',
      startDate: START_DATE,
    });
    expect(activePlan.weeks).toHaveLength(4);
    expect(activePlan.weeks[0]?.days).toHaveLength(3);

    expect(ai.requests).toHaveLength(1);
    const planRequest = ai.requests[0];
    const planMessage = planRequest?.messages[0]?.content;
    const planText = typeof planMessage === 'string' ? planMessage : JSON.stringify(planMessage);
    expect(planText).toContain(GOAL_BODY.title);
    expect(planText).not.toContain(EMAIL);
    const historyJson = planText.slice(planText.indexOf('\n') + 1);
    const planContext = JSON.parse(historyJson) as {
      history: { date: string; load: number }[];
    };
    expect(planContext.history.some((day) => day.load > 0)).toBe(true);

    // 7. Generate and accept a meal plan.
    const targetsResponse = await apiRequest(
      harness.app,
      `/v1/nutrition/targets?from=${WEEK_START}&to=2026-12-27`,
      { token: user.accessToken },
    );
    expect(targetsResponse.status).toBe(200);
    const targetsBody = await readJson<{ targets: NutritionTargets[] }>(targetsResponse);
    expect(targetsBody.targets).toHaveLength(7);
    const mealDraft = buildValidMealDraft(targetsBody.targets, SEED_RECIPE_LIBRARY);
    ai.push({ type: 'output', output: mealDraft });
    const mealQueued = await apiRequest(harness.app, '/v1/meal-plans/generate', {
      method: 'POST',
      token: user.accessToken,
      body: { weekStart: WEEK_START },
    });
    expect(mealQueued.status).toBe(202);
    const { jobId: mealJobId } = await readJson<{ jobId: string }>(mealQueued);
    const mealJob = await runner.processNext();
    expect(mealJob?.id).toBe(mealJobId);
    expect(mealJob?.status).toBe('succeeded');
    const mealProposalId = (mealJob?.result as { proposalId?: string } | null)?.proposalId;
    expect(typeof mealProposalId).toBe('string');
    if (mealProposalId === undefined) throw new Error('No meal plan proposal id');

    const pendingMealsResponse = await apiRequest(
      harness.app,
      '/v1/proposals?kind=meal_plan&status=pending',
      { token: user.accessToken },
    );
    const pendingMeals = await readJson<{ items: Proposal[] }>(pendingMealsResponse);
    const mealProposal = ProposalSchema.parse(pendingMeals.items[0]);
    expect(mealProposal).toMatchObject({
      id: mealProposalId,
      kind: 'meal_plan',
      status: 'pending',
      createdBy: 'generator',
      summary: 'Seven-day meal plan starting 21/12/2026',
    });
    const draftedMealPlan = MealPlanSchema.parse(mealProposal.payload);
    expect(draftedMealPlan.days).toHaveLength(7);
    expect(
      validateMealPlan(draftedMealPlan, targetsBody.targets, DEFAULT_DIETARY, SEED_RECIPE_LIBRARY),
    ).toEqual([]);
    expect(ai.requests).toHaveLength(2);
    const mealMessage = ai.requests[1]?.messages[0]?.content;
    const mealText = typeof mealMessage === 'string' ? mealMessage : JSON.stringify(mealMessage);
    expect(mealText).toContain('Overnight oats with berries');
    expect(mealText).not.toContain(EMAIL);

    const acceptedMealResponse = await apiRequest(
      harness.app,
      `/v1/proposals/${mealProposalId}/accept`,
      { method: 'POST', token: user.accessToken },
    );
    expect(acceptedMealResponse.status).toBe(200);
    expect(ProposalSchema.parse(await readJson(acceptedMealResponse)).status).toBe('accepted');

    const currentMealResponse = await apiRequest(harness.app, '/v1/meal-plans/current', {
      token: user.accessToken,
    });
    expect(currentMealResponse.status).toBe(200);
    const currentMealPlan = MealPlanSchema.parse(await readJson(currentMealResponse));
    expect(currentMealPlan).toMatchObject({
      id: draftedMealPlan.id,
      userId: user.userId,
      weekStart: WEEK_START,
      status: 'active',
    });
    expect(currentMealPlan.days).toHaveLength(7);

    // 8. Build a grocery list from the active meal plan.
    const recipeIds = [
      ...new Set(currentMealPlan.days.flatMap((day) => day.meals.map((meal) => meal.recipeId))),
    ];
    const listRecipes: Recipe[] = [];
    for (const recipeId of recipeIds) {
      const recipeResponse = await apiRequest(harness.app, `/v1/recipes/${recipeId}`, {
        token: user.accessToken,
      });
      expect(recipeResponse.status).toBe(200);
      listRecipes.push(RecipeSchema.parse(await readJson(recipeResponse)));
    }
    expect(listRecipes).toHaveLength(recipeIds.length);
    const groceryResponse = await apiRequest(harness.app, '/v1/grocery-lists', {
      method: 'POST',
      token: user.accessToken,
      body: {
        title: 'Week of 21/12/2026',
        mealPlanId: currentMealPlan.id,
        retailer: 'paknsave',
        mealPlan: currentMealPlan,
        recipes: listRecipes,
      },
    });
    expect(groceryResponse.status).toBe(201);
    const groceryList = GroceryListSchema.parse(await readJson(groceryResponse));
    expect(groceryList).toMatchObject({
      userId: user.userId,
      mealPlanId: currentMealPlan.id,
      title: 'Week of 21/12/2026',
      retailer: 'paknsave',
    });
    expect(groceryList.items.length).toBeGreaterThan(0);
    expect(groceryList.items.every((item) => item.version === 1 && !item.checked)).toBe(true);
    const firstItem = groceryList.items[0]!;

    // 9. Scan a receipt, confirm its price and estimate the list.
    const receiptQueued = await apiRequest(harness.app, '/v1/receipts', {
      method: 'POST',
      token: user.accessToken,
      body: {
        imageBase64: PNG_BASE64,
        mediaType: 'image/png',
        retailer: 'new_world',
        storeName: 'New World Journey',
      },
    });
    expect(receiptQueued.status).toBe(202);
    const { jobId: receiptJobId } = await readJson<{ jobId: string }>(receiptQueued);
    ai.push({
      type: 'output',
      output: {
        retailer: 'new_world',
        storeName: 'New World Journey',
        lines: [receiptLineFor(firstItem)],
      },
    });
    const receiptJob = await runner.processNext();
    expect(receiptJob?.id).toBe(receiptJobId);
    expect(receiptJob?.status).toBe('succeeded');
    const receiptJobResponse = await apiRequest(harness.app, `/v1/jobs/${receiptJobId}`, {
      token: user.accessToken,
    });
    const receiptJobBody = await readJson<{
      status: string;
      result: { lines: PriceObservation[]; repaired: boolean };
    }>(receiptJobResponse);
    expect(receiptJobBody.status).toBe('succeeded');
    expect(receiptJobBody.result.repaired).toBe(false);
    const receiptLine = receiptJobBody.result.lines[0];
    if (receiptLine === undefined) throw new Error('No receipt line was read');
    expect(PriceObservationSchema.parse(receiptLine)).toMatchObject({
      userId: user.userId,
      name: firstItem.name,
      retailer: 'new_world',
      origin: 'receipt',
    });
    expect(await harness.db.select().from(receiptScans)).toHaveLength(0);
    expect(ai.requests).toHaveLength(3);

    const confirmedResponse = await apiRequest(harness.app, '/v1/prices', {
      method: 'POST',
      token: user.accessToken,
      body: {
        name: receiptLine.name,
        ...(receiptLine.brand === undefined ? {} : { brand: receiptLine.brand }),
        retailer: receiptLine.retailer,
        ...(receiptLine.storeName === undefined ? {} : { storeName: receiptLine.storeName }),
        packSize: receiptLine.packSize,
        packUnit: receiptLine.packUnit,
        priceCents: receiptLine.priceCents,
        unitPriceCents: receiptLine.unitPriceCents,
        unitPriceBasis: receiptLine.unitPriceBasis,
        isSpecial: receiptLine.isSpecial,
        origin: 'receipt',
        observedAt: receiptLine.observedAt,
      },
    });
    expect(confirmedResponse.status).toBe(201);
    const confirmedPrice = PriceObservationSchema.parse(await readJson(confirmedResponse));
    expect(confirmedPrice).toMatchObject({
      userId: user.userId,
      origin: 'receipt',
      name: firstItem.name,
    });

    const estimateResponse = await apiRequest(
      harness.app,
      `/v1/grocery-lists/${groceryList.id}/estimate`,
      { token: user.accessToken },
    );
    expect(estimateResponse.status).toBe(200);
    const estimate = GroceryListEstimateResponseSchema.parse(await readJson(estimateResponse));
    expect(estimate.listId).toBe(groceryList.id);
    expect(estimate.items).toHaveLength(groceryList.items.length);
    const firstEstimate = estimate.items.find((item) => item.itemId === firstItem.id);
    expect(firstEstimate?.estimate.basis).toBe('own_price');
    expect(firstEstimate?.estimate.cents).toBeGreaterThan(0);
    expect(estimate.totalCents).toBeGreaterThanOrEqual(firstEstimate?.estimate.cents ?? 0);

    // 10. Chat with the coach and accept its proposal.
    const threadResponse = await apiRequest(harness.app, '/v1/coach/threads', {
      method: 'POST',
      token: user.accessToken,
      body: { title: 'Ease into the first week' },
    });
    expect(threadResponse.status).toBe(201);
    const thread = CoachThreadSchema.parse(await readJson(threadResponse));
    const plannedWorkout = activePlan.weeks[0]!.days[0]!;
    expect(plannedWorkout.title).toBe('Easy run');
    const firstMealDay = currentMealPlan.days[0]!;
    const breakfastMeal = firstMealDay.meals.find((meal) => meal.slot === 'breakfast')!;
    const swapRecipe = SEED_RECIPE_LIBRARY.find((recipe) => recipe.id !== breakfastMeal.recipeId);
    if (swapRecipe === undefined) throw new Error('No second recipe in the library');
    const groceryRemoveItem = groceryList.items.find((item) => item.id !== firstItem.id);
    if (groceryRemoveItem === undefined) throw new Error('Need a second grocery item');
    const changedQuantity = firstItem.quantity + 1;
    const groceryChanges = [
      {
        action: 'add' as const,
        name: 'Kūmara',
        quantity: 2,
        unit: 'each' as const,
        aisle: 'produce' as const,
      },
      {
        action: 'update' as const,
        itemId: firstItem.id,
        version: firstItem.version,
        quantity: changedQuantity,
      },
      {
        action: 'remove' as const,
        itemId: groceryRemoveItem.id,
        version: groceryRemoveItem.version,
      },
    ];
    coachModel.push(
      {
        type: 'tool_use',
        calls: [
          {
            name: 'propose_plan_adjustment',
            input: {
              summary: 'Ease into the first run',
              rationale: 'Start the block gently.',
              changes: [
                {
                  workoutId: plannedWorkout.id,
                  title: 'Easy run (eased in)',
                  durationMin: 30,
                },
              ],
            },
          },
          {
            name: 'propose_meal_swap',
            input: {
              summary: 'Swap breakfast on 21/12',
              date: WEEK_START,
              slot: breakfastMeal.slot,
              recipeId: swapRecipe.id,
              servings: 1.5,
            },
          },
          {
            name: 'propose_grocery_change',
            input: {
              summary: 'Tidy the grocery list',
              changes: groceryChanges,
            },
          },
        ],
      },
      { type: 'text', text: 'I prepared proposals for your run, meal plan and grocery list.' },
    );
    const messageResponse = await apiRequest(
      harness.app,
      `/v1/coach/threads/${thread.id}/messages`,
      {
        method: 'POST',
        token: user.accessToken,
        body: { content: 'Please make my first run easier.' },
      },
    );
    expect(messageResponse.status).toBe(200);
    expect(messageResponse.headers.get('content-type')).toContain('text/event-stream');
    const events = parseSse(await messageResponse.text());
    expect(
      events
        .slice(0, -2)
        .every((event) => event.type === 'tool_activity' || event.type === 'proposal'),
    ).toBe(true);
    expect(events.filter((event) => event.type === 'tool_activity')).toHaveLength(6);
    expect(events.filter((event) => event.type === 'proposal')).toHaveLength(3);
    expect(events.slice(-2).map((event) => event.type)).toEqual(['text_delta', 'done']);
    const proposalsFromEvents = events
      .filter((event) => event.type === 'proposal')
      .map((event) => ProposalSchema.parse(event.proposal));
    expect(proposalsFromEvents).toHaveLength(3);
    // The tools run side by side, so the order they finish in means nothing.
    const [coachProposal, mealSwapProposal, groceryChangeProposal] = (
      ['plan_adjustment', 'meal_plan', 'grocery_list'] as const
    ).map((kind) => proposalsFromEvents.find((proposal) => proposal.kind === kind));
    if (
      coachProposal === undefined ||
      mealSwapProposal === undefined ||
      groceryChangeProposal === undefined
    ) {
      throw new Error('Missing coach proposal event');
    }
    expect(coachProposal).toMatchObject({
      userId: user.userId,
      kind: 'plan_adjustment',
      summary: 'Ease into the first run',
      status: 'pending',
      createdBy: 'coach',
    });
    expect(mealSwapProposal).toMatchObject({
      userId: user.userId,
      kind: 'meal_plan',
      summary: 'Swap breakfast on 21/12',
      status: 'pending',
      createdBy: 'coach',
    });
    expect(MealSwapPayloadSchema.parse(mealSwapProposal.payload)).toEqual({
      mealPlanId: currentMealPlan.id,
      date: WEEK_START,
      slot: breakfastMeal.slot,
      recipeId: swapRecipe.id,
      servings: 1.5,
    });
    expect(groceryChangeProposal).toMatchObject({
      userId: user.userId,
      kind: 'grocery_list',
      summary: 'Tidy the grocery list',
      status: 'pending',
      createdBy: 'coach',
    });
    expect(GroceryChangePayloadSchema.parse(groceryChangeProposal.payload)).toEqual({
      listId: groceryList.id,
      changes: groceryChanges,
    });
    expect(coachModel.requests).toHaveLength(1);
    const coachTools = coachModel.requests[0]?.tools.map((tool) => tool.name) ?? [];
    expect(coachTools).toContain('propose_plan_adjustment');
    expect(coachTools).toContain('propose_meal_swap');
    expect(coachTools).toContain('propose_grocery_change');

    const threadDetailResponse = await apiRequest(harness.app, `/v1/coach/threads/${thread.id}`, {
      token: user.accessToken,
    });
    expect(threadDetailResponse.status).toBe(200);
    const threadDetail = CoachThreadDetailSchema.parse(await readJson(threadDetailResponse));
    expect(threadDetail.messages.map((message) => message.role)).toEqual(['user', 'assistant']);
    expect(threadDetail.messages[1]?.content).toBe(
      'I prepared proposals for your run, meal plan and grocery list.',
    );

    for (const proposal of proposalsFromEvents) {
      const acceptCoachResponse = await apiRequest(
        harness.app,
        `/v1/proposals/${proposal.id}/accept`,
        { method: 'POST', token: user.accessToken },
      );
      expect(acceptCoachResponse.status).toBe(200);
      expect(ProposalSchema.parse(await readJson(acceptCoachResponse)).status).toBe('accepted');
    }

    const adjustedPlanResponse = await apiRequest(harness.app, '/v1/plans/active', {
      token: user.accessToken,
    });
    const adjustedPlan = TrainingPlanSchema.parse(await readJson(adjustedPlanResponse));
    expect(adjustedPlan.id).toBe(activePlan.id);
    expect(adjustedPlan.weeks[0]?.days[0]).toMatchObject({
      id: plannedWorkout.id,
      title: 'Easy run (eased in)',
      durationMin: 30,
      purpose: plannedWorkout.purpose,
      status: 'planned',
    });

    const swappedMealResponse = await apiRequest(harness.app, '/v1/meal-plans/current', {
      token: user.accessToken,
    });
    const swappedMealPlan = MealPlanSchema.parse(await readJson(swappedMealResponse));
    expect(swappedMealPlan.id).toBe(currentMealPlan.id);
    expect(swappedMealPlan.days).toHaveLength(7);
    const swappedDay = swappedMealPlan.days.find((day) => day.date === WEEK_START);
    expect(swappedDay?.meals.find((meal) => meal.slot === breakfastMeal.slot)).toEqual({
      slot: breakfastMeal.slot,
      recipeId: swapRecipe.id,
      servings: 1.5,
    });
    expect(swappedDay?.meals.filter((meal) => meal.slot !== breakfastMeal.slot)).toEqual(
      firstMealDay.meals.filter((meal) => meal.slot !== breakfastMeal.slot),
    );

    const updatedGroceryResponse = await apiRequest(
      harness.app,
      `/v1/grocery-lists/${groceryList.id}`,
      { token: user.accessToken },
    );
    expect(updatedGroceryResponse.status).toBe(200);
    const updatedGroceryList = GroceryListSchema.parse(await readJson(updatedGroceryResponse));
    expect(updatedGroceryList.items).toHaveLength(groceryList.items.length);
    expect(updatedGroceryList.items.find((item) => item.name === 'Kūmara')).toMatchObject({
      quantity: 2,
      unit: 'each',
      aisle: 'produce',
      checked: false,
      version: 1,
    });
    expect(updatedGroceryList.items.find((item) => item.id === firstItem.id)).toMatchObject({
      name: firstItem.name,
      quantity: changedQuantity,
      version: 2,
    });
    expect(
      updatedGroceryList.items.find((item) => item.id === groceryRemoveItem.id),
    ).toBeUndefined();
    const updatedEstimateResponse = await apiRequest(
      harness.app,
      `/v1/grocery-lists/${groceryList.id}/estimate`,
      { token: user.accessToken },
    );
    expect(updatedEstimateResponse.status).toBe(200);
    const updatedEstimate = GroceryListEstimateResponseSchema.parse(
      await readJson(updatedEstimateResponse),
    );
    expect(updatedEstimate.items).toHaveLength(updatedGroceryList.items.length);

    // 11. Read the data over MCP with a personal access token.
    const tokenResponse = await apiRequest(harness.app, '/v1/access-tokens', {
      method: 'POST',
      token: user.accessToken,
      body: { name: 'Journey agent', scopes: ALL_SCOPES },
    });
    expect(tokenResponse.status).toBe(201);
    const createdToken = await readJson<AccessTokenCreateResponse>(tokenResponse);
    expect(createdToken.token.scopes).toEqual(ALL_SCOPES);
    const client = new Client({ name: 'fuelstride-journey-agent', version: '1.0.0' });
    const transport = new StreamableHTTPClientTransport(new URL('http://api.test/mcp'), {
      fetch: appFetch(harness),
      requestInit: { headers: { Authorization: `Bearer ${createdToken.secret}` } },
    });
    try {
      await client.connect(transport);
      const listed = await client.listTools();
      expect(listed.tools.map((tool) => tool.name).sort()).toEqual(
        [
          'get_active_plan',
          'get_grocery_list',
          'get_meal_plan',
          'get_nutrition_targets',
          'get_recovery_trend',
          'get_refuel',
          'get_weekly_review',
          'get_training_summary',
          'list_workouts',
        ].sort(),
      );

      const summary = await callJson(client, 'get_training_summary', {});
      expect(summary.to).toBe('2026-12-21');
      const summaryWeeks = summary.weeks as { weekStart: string; load: number }[];
      expect(summaryWeeks.some((week) => week.load > 0)).toBe(true);

      const mcpWorkouts = await callJson(client, 'list_workouts', {});
      expect(mcpWorkouts.count).toBe(10);
      const allWorkouts = await callJson(client, 'list_workouts', {
        from: DATA_START,
        to: DATA_END,
      });
      expect(allWorkouts.count).toBe(appleWorkouts.length + 1);
      const workoutItems = allWorkouts.workouts as { source?: string; id?: string }[];
      expect(workoutItems.some((workout) => workout.id === ouraWorkout.id)).toBe(true);
      expect(workoutItems.every((workout) => workout.source !== 'strava')).toBe(true);

      const recovery = await callJson(client, 'get_recovery_trend', {});
      const recoveryWeeks = recovery.weeks as {
        averageSteps?: number;
        averageSleepHours?: number;
      }[];
      expect(recoveryWeeks.length).toBeGreaterThan(0);
      expect(recoveryWeeks.some((week) => (week.averageSteps ?? 0) > 0)).toBe(true);
      expect(recoveryWeeks.some((week) => (week.averageSleepHours ?? 0) > 0)).toBe(true);

      const activePlanResult = await callJson(client, 'get_active_plan');
      const mcpPlan = activePlanResult.activePlan as {
        id: string;
        weeks: { days: { title: string }[] }[];
      };
      expect(mcpPlan.id).toBe(activePlan.id);
      expect(mcpPlan.weeks[0]?.days[0]?.title).toBe('Easy run (eased in)');

      const targets = await callJson(client, 'get_nutrition_targets', {});
      const targetItems = targets.targets as { date: string; energyKJ: number }[];
      expect(targetItems).toHaveLength(7);
      expect(targetItems[0]?.date).toBe(WEEK_START);
      expect(targetItems[0]?.energyKJ).toBeGreaterThan(0);

      const mealPlanResult = await callJson(client, 'get_meal_plan');
      const mcpMealPlan = mealPlanResult.mealPlan as {
        id: string;
        days: { meals: { recipeTitle?: string }[] }[];
      };
      expect(mcpMealPlan.id).toBe(currentMealPlan.id);
      expect(mcpMealPlan.days).toHaveLength(7);
      expect(mcpMealPlan.days[0]?.meals[0]?.recipeTitle).toBe(swapRecipe.title);

      const groceryResult = await callJson(client, 'get_grocery_list');
      const mcpGroceryList = groceryResult.groceryList as {
        id: string;
        items: { id: string; name: string }[];
      };
      expect(mcpGroceryList.id).toBe(groceryList.id);
      expect(mcpGroceryList.items).toHaveLength(updatedGroceryList.items.length);
      expect(mcpGroceryList.items[0]?.name).toBe(firstItem.name);

      const toolOutput = JSON.stringify([
        summary,
        mcpWorkouts,
        allWorkouts,
        recovery,
        activePlanResult,
        targets,
        mealPlanResult,
        groceryResult,
      ]);
      expect(toolOutput).not.toContain(EMAIL);
      expect(toolOutput).not.toContain('Alex Tane');
    } finally {
      await client.close();
      await transport.close();
    }

    // 12. Export the whole account.
    const exportResponse = await apiRequest(harness.app, '/v1/me/export', {
      token: user.accessToken,
    });
    expect(exportResponse.status).toBe(200);
    const exported = AccountExportResponseSchema.parse(await readJson(exportResponse));
    expect(exported.exportedAt).toBe('2026-12-21T00:00:00.000Z');
    expect(exported.user).toMatchObject({ id: user.userId, email: EMAIL });
    expect(exported.profile).toMatchObject({
      displayName: 'Alex Tane',
      timeZone: 'Pacific/Auckland',
    });
    expect(exported.consent).toMatchObject({
      aiProcessing: true,
      aiSources: ['apple_health', 'oura'],
    });
    expect(exported.goals).toHaveLength(1);
    expect(exported.goals[0]).toMatchObject({ id: goal.id, title: GOAL_BODY.title });
    expect(exported.workouts).toHaveLength(appleWorkouts.length + 1);
    expect(exported.workouts.some((workout) => workout.source === 'oura')).toBe(true);
    expect(exported.samples).toHaveLength(samples.length + 1);
    expect(exported.sleepSessions).toHaveLength(appleSleepSessions.length + 1);
    expect(exported.dailySummaries.length).toBeGreaterThan(0);
    expect(exported.trainingPlans).toHaveLength(1);
    expect(exported.trainingPlans[0]).toMatchObject({ id: activePlan.id, status: 'active' });
    expect(exported.trainingPlans[0]?.weeks[0]?.days[0]?.title).toBe('Easy run (eased in)');
    expect(exported.mealPlans).toHaveLength(1);
    expect(exported.mealPlans[0]).toMatchObject({ id: currentMealPlan.id, status: 'active' });
    expect(exported.recipes).toHaveLength(listRecipes.length);
    expect(exported.groceryLists).toHaveLength(1);
    expect(exported.groceryLists[0]).toMatchObject({
      id: groceryList.id,
      mealPlanId: currentMealPlan.id,
    });
    expect(exported.groceryLists[0]?.items).toHaveLength(updatedGroceryList.items.length);
    expect(exported.priceObservations).toHaveLength(1);
    expect(exported.priceObservations[0]).toMatchObject({
      id: confirmedPrice.id,
      origin: 'receipt',
    });
    expect(exported.proposals).toHaveLength(5);
    expect(exported.proposals.map((proposal) => proposal.kind).sort()).toEqual([
      'grocery_list',
      'meal_plan',
      'meal_plan',
      'plan_adjustment',
      'training_plan',
    ]);
    expect(exported.proposals.every((proposal) => proposal.status === 'accepted')).toBe(true);
    const exportText = JSON.stringify(exported);
    for (const secret of [
      PROVIDER_ACCESS_TOKEN,
      PROVIDER_REFRESH_TOKEN,
      AUTH_CODE,
      createdToken.secret,
    ]) {
      expect(exportText).not.toContain(secret);
    }

    // 13. Delete the account and prove every piece of it is gone.
    const deleteResponse = await apiRequest(harness.app, '/v1/me', {
      method: 'DELETE',
      token: user.accessToken,
    });
    expect(deleteResponse.status).toBe(204);
    expect(await deleteResponse.text()).toBe('');

    const afterDeleteMe = await apiRequest(harness.app, '/v1/me', { token: user.accessToken });
    expect(afterDeleteMe.status).toBe(401);
    expect((await readJson<ErrorBody>(afterDeleteMe)).error.code).toBe('unauthorized');
    const afterDeleteRefresh = await apiRequest(harness.app, '/v1/auth/refresh', {
      method: 'POST',
      body: { refreshToken: user.refreshToken },
    });
    expect(afterDeleteRefresh.status).toBe(401);
    const afterDeleteMcp = await apiRequest(harness.app, '/mcp', {
      method: 'POST',
      token: createdToken.secret,
      headers: { accept: 'application/json, text/event-stream' },
      body: { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} },
    });
    expect(afterDeleteMcp.status).toBe(401);

    const expectGone = async (rows: Promise<unknown[]>): Promise<void> => {
      expect(await rows).toHaveLength(0);
    };
    const userId = user.userId;
    await expectGone(harness.db.select().from(users).where(eq(users.id, userId)));
    await expectGone(harness.db.select().from(profiles).where(eq(profiles.userId, userId)));
    await expectGone(harness.db.select().from(consents).where(eq(consents.userId, userId)));
    await expectGone(harness.db.select().from(goals).where(eq(goals.userId, userId)));
    await expectGone(harness.db.select().from(workouts).where(eq(workouts.userId, userId)));
    await expectGone(
      harness.db.select().from(metricSamples).where(eq(metricSamples.userId, userId)),
    );
    await expectGone(
      harness.db.select().from(sleepSessions).where(eq(sleepSessions.userId, userId)),
    );
    await expectGone(harness.db.select().from(connections).where(eq(connections.userId, userId)));
    await expectGone(
      harness.db.select().from(trainingPlans).where(eq(trainingPlans.userId, userId)),
    );
    await expectGone(
      harness.db.select().from(plannedWorkouts).where(eq(plannedWorkouts.planId, activePlan.id)),
    );
    await expectGone(harness.db.select().from(mealPlans).where(eq(mealPlans.userId, userId)));
    await expectGone(harness.db.select().from(proposals).where(eq(proposals.userId, userId)));
    await expectGone(harness.db.select().from(groceryLists).where(eq(groceryLists.userId, userId)));
    await expectGone(
      harness.db.select().from(priceObservations).where(eq(priceObservations.userId, userId)),
    );
    await expectGone(harness.db.select().from(jobs).where(eq(jobs.userId, userId)));
    await expectGone(harness.db.select().from(accessTokens).where(eq(accessTokens.userId, userId)));
    await expectGone(
      harness.db.select().from(refreshTokens).where(eq(refreshTokens.userId, userId)),
    );
    await expectGone(harness.db.select().from(coachThreads).where(eq(coachThreads.userId, userId)));
    await expectGone(
      harness.db.select().from(coachMessages).where(eq(coachMessages.userId, userId)),
    );
    await expectGone(
      harness.db.select().from(coachMessageUsage).where(eq(coachMessageUsage.userId, userId)),
    );
    await expectGone(harness.db.select().from(otpCodes).where(eq(otpCodes.email, EMAIL)));

    const logs = JSON.stringify(harness.logs);
    for (const secret of [
      PROVIDER_ACCESS_TOKEN,
      PROVIDER_REFRESH_TOKEN,
      AUTH_CODE,
      createdToken.secret,
    ]) {
      expect(logs).not.toContain(secret);
    }
  }, 60_000);
});
