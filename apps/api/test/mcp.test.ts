import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import type { TrainingPlan } from '@fuelstride/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { groceryItems, groceryLists, mealPlans, recipes } from '../src/db/schema.js';
import { insertTrainingPlan } from '../src/jobs/plans/store.js';
import {
  apiRequest,
  createHarness,
  GOAL_BODY,
  readJson,
  signUp,
  type SignedUpUser,
  type TestHarness,
} from './harness.js';
import { id, ingestOk, makeSample, makeSleep, makeWorkout } from './health-fixtures.js';

interface ErrorBody {
  error: { code: string; message: string; details?: unknown };
}

interface AccessTokenCreateResponse {
  token: { id: string; name: string; scopes: string[]; createdAt: string };
  secret: string;
}

type ToolResult = Awaited<ReturnType<Client['callTool']>>;

const ALL_SCOPES = ['read:training', 'read:recovery', 'read:nutrition', 'read:grocery'] as const;

const TODAY = '2026-12-21';

function appFetch(harness: TestHarness) {
  return async (url: string | URL, init?: RequestInit): Promise<Response> => {
    const request = new Request(url, init);
    return harness.app.fetch(request);
  };
}

async function connectMcp(
  harness: TestHarness,
  secret: string,
): Promise<{ client: Client; transport: StreamableHTTPClientTransport }> {
  const client = new Client({ name: 'fuelstride-test-agent', version: '1.0.0' });
  const transport = new StreamableHTTPClientTransport(new URL('http://api.test/mcp'), {
    fetch: appFetch(harness),
    requestInit: { headers: { Authorization: `Bearer ${secret}` } },
  });
  await client.connect(transport);
  return { client, transport };
}

async function createToken(
  harness: TestHarness,
  user: SignedUpUser,
  scopes: readonly string[] = ALL_SCOPES,
): Promise<AccessTokenCreateResponse> {
  const response = await apiRequest(harness.app, '/v1/access-tokens', {
    method: 'POST',
    token: user.accessToken,
    body: { name: 'Test agent', scopes },
  });
  expect(response.status).toBe(201);
  return readJson<AccessTokenCreateResponse>(response);
}

function toolText(result: ToolResult): string {
  const content = result.content as { type: string; text?: string }[];
  const first = content[0];
  if (first?.type !== 'text' || first.text === undefined) {
    throw new Error('Tool result had no text content');
  }
  return first.text;
}

function toolJson(result: ToolResult): Record<string, unknown> {
  return JSON.parse(toolText(result)) as Record<string, unknown>;
}

async function callJson(
  client: Client,
  name: string,
  args: Record<string, unknown> = {},
): Promise<Record<string, unknown>> {
  const result = await client.callTool({ name, arguments: args });
  expect(result.isError).not.toBe(true);
  return toolJson(result);
}

async function seedActivity(harness: TestHarness, user: SignedUpUser): Promise<void> {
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
  const consent = await apiRequest(harness.app, '/v1/me/consent', {
    method: 'PUT',
    token: user.accessToken,
    body: {
      aiProcessing: true,
      aiSources: ['apple_health', 'oura', 'file_import', 'health_connect', 'strava', 'garmin'],
    },
  });
  expect(consent.status).toBe(200);

  await ingestOk(harness, user.accessToken, {
    workouts: [
      makeWorkout(user.userId, {
        n: 1,
        source: 'apple_health',
        sourceRecordId: 'apple-workout-1',
        startTime: '2026-12-20T06:00:00Z',
        endTime: '2026-12-20T06:45:00Z',
        durationS: 2700,
        distanceM: 10000,
        energyKJ: 2600,
        avgHr: 150,
        maxHr: 170,
        load: 85,
        notes: 'Apple easy run',
      }),
      makeWorkout(user.userId, {
        n: 2,
        source: 'oura',
        sourceRecordId: 'oura-workout-1',
        sport: 'ride',
        startTime: '2026-12-19T06:00:00Z',
        endTime: '2026-12-19T07:00:00Z',
        durationS: 3600,
        load: 50,
      }),
      makeWorkout(user.userId, {
        n: 3,
        source: 'file_import',
        sourceRecordId: 'import-workout-1',
        sport: 'swim',
        startTime: '2026-12-18T06:00:00Z',
        endTime: '2026-12-18T06:30:00Z',
        durationS: 1800,
        load: 30,
      }),
      makeWorkout(user.userId, {
        n: 4,
        source: 'strava',
        sourceRecordId: 'strava-workout-secret',
        startTime: '2026-12-20T07:00:00Z',
        endTime: '2026-12-20T08:00:00Z',
        durationS: 3600,
        load: 999,
        notes: 'STRAVA_SECRET_NOTE',
      }),
      makeWorkout(user.userId, {
        n: 5,
        source: 'garmin',
        sourceRecordId: 'garmin-workout-secret',
        startTime: '2026-12-20T08:00:00Z',
        endTime: '2026-12-20T09:00:00Z',
        durationS: 3600,
        load: 888,
        notes: 'GARMIN_SECRET_NOTE',
      }),
    ],
    samples: [
      makeSample(user.userId, {
        n: 101,
        source: 'oura',
        sourceRecordId: 'oura-steps-1',
        type: 'steps',
        value: 5000,
        startTime: '2026-12-19T11:00:00Z',
        endTime: '2026-12-19T12:00:00Z',
      }),
      makeSample(user.userId, {
        n: 102,
        source: 'oura',
        sourceRecordId: 'oura-resting-hr-1',
        type: 'resting_hr',
        value: 48,
        startTime: '2026-12-19T20:00:00Z',
        endTime: '2026-12-19T21:00:00Z',
      }),
      makeSample(user.userId, {
        n: 103,
        source: 'oura',
        sourceRecordId: 'oura-hrv-1',
        type: 'hrv_rmssd_ms',
        value: 60,
        startTime: '2026-12-19T20:00:00Z',
        endTime: '2026-12-19T21:00:00Z',
      }),
      makeSample(user.userId, {
        n: 110,
        source: 'strava',
        sourceRecordId: 'strava-sample-secret',
        type: 'steps',
        value: 99999,
        startTime: '2026-12-19T11:00:00Z',
        endTime: '2026-12-19T12:00:00Z',
      }),
      makeSample(user.userId, {
        n: 111,
        source: 'garmin',
        sourceRecordId: 'garmin-sample-secret',
        type: 'resting_hr',
        value: 39,
        startTime: '2026-12-19T20:00:00Z',
        endTime: '2026-12-19T21:00:00Z',
      }),
    ],
    sleep: [
      makeSleep(user.userId, {
        n: 201,
        source: 'oura',
        sourceRecordId: 'oura-sleep-1',
        startTime: '2026-12-19T12:00:00Z',
        endTime: '2026-12-19T20:00:00Z',
        stagesS: { awake: 1800, light: 14400, deep: 7200, rem: 7200 },
      }),
      makeSleep(user.userId, {
        n: 202,
        source: 'strava',
        sourceRecordId: 'strava-sleep-secret',
        startTime: '2026-12-19T12:00:00Z',
        endTime: '2026-12-19T20:00:00Z',
      }),
      makeSleep(user.userId, {
        n: 203,
        source: 'garmin',
        sourceRecordId: 'garmin-sleep-secret',
        startTime: '2026-12-19T12:00:00Z',
        endTime: '2026-12-19T20:00:00Z',
      }),
    ],
  });
}

async function seedPlanMealsAndGrocery(
  harness: TestHarness,
  user: SignedUpUser,
): Promise<{ planId: string; recipeId: string; mealPlanId: string; groceryListId: string }> {
  const goalResponse = await apiRequest(harness.app, '/v1/goals', {
    method: 'POST',
    token: user.accessToken,
    body: GOAL_BODY,
  });
  expect(goalResponse.status).toBe(201);
  const goal = await readJson<{ id: string }>(goalResponse);

  const planId = id(601);
  const plan: TrainingPlan = {
    id: planId,
    userId: user.userId,
    goalId: goal.id,
    status: 'active',
    startDate: '2026-12-21',
    weeks: [
      {
        index: 1,
        focus: 'Base building',
        plannedLoad: 320,
        days: [
          {
            id: id(607),
            date: '2026-12-22',
            sport: 'run',
            title: 'Easy aerobic run',
            purpose: 'Build an aerobic base',
            durationMin: 40,
            intensity: 'easy',
            steps: [{ description: 'Easy running', durationMin: 40 }],
            status: 'planned',
          },
        ],
      },
    ],
    rationale: 'A steady four-week base block with rest days.',
    generatedBy: { model: 'claude-opus-5-5', at: '2026-12-20T09:00:00.000Z' },
  };
  const at = harness.clock.now();
  await insertTrainingPlan(harness.db, plan, 'active', at);

  const recipeId = id(608);
  await harness.db.insert(recipes).values({
    id: recipeId,
    title: 'Test overnight oats',
    servings: 2,
    timeMin: 10,
    ingredients: [{ name: 'Rolled oats', quantity: 80, unit: 'g', grams: 80, category: 'pantry' }],
    steps: ['Mix oats and milk.', 'Chill overnight.'],
    perServing: { energyKJ: 1850, proteinG: 24, carbsG: 68, fatG: 18, fibreG: 9 },
    tags: ['breakfast'],
    origin: 'library',
    createdAt: at,
    updatedAt: at,
  });

  const mealPlanId = id(609);
  await harness.db.insert(mealPlans).values({
    id: mealPlanId,
    userId: user.userId,
    weekStart: '2026-12-21',
    status: 'active',
    days: [
      {
        date: '2026-12-21',
        meals: [{ slot: 'breakfast', recipeId, servings: 1 }],
      },
    ],
    createdAt: at,
    updatedAt: at,
  });

  const groceryListId = id(610);
  await harness.db.insert(groceryLists).values({
    id: groceryListId,
    userId: user.userId,
    mealPlanId,
    title: 'Week of 21/12/2026',
    retailer: 'paknsave',
    createdAt: at,
    updatedAt: at,
  });
  await harness.db.insert(groceryItems).values({
    id: id(611),
    listId: groceryListId,
    position: 0,
    name: 'Rolled oats',
    quantity: 500,
    unit: 'g',
    grams: 500,
    aisle: 'pantry',
    checked: false,
    fromRecipeIds: [recipeId],
    version: 1,
    createdAt: at,
    updatedAt: at,
  });

  return { planId, recipeId, mealPlanId, groceryListId };
}

describe('MCP server', () => {
  let harness: TestHarness;
  let user: SignedUpUser;

  beforeEach(async () => {
    harness = await createHarness();
    user = await signUp(harness);
  });

  afterEach(async () => {
    await harness.close();
  });

  it('lists and runs every read tool with the SDK client', async () => {
    await seedActivity(harness, user);
    const seeded = await seedPlanMealsAndGrocery(harness, user);
    const created = await createToken(harness, user);
    const { client, transport } = await connectMcp(harness, created.secret);
    try {
      const listed = await client.listTools();
      expect(listed.tools.map((tool) => tool.name).sort()).toEqual(
        [
          'get_training_summary',
          'list_workouts',
          'get_recovery_trend',
          'get_active_plan',
          'get_nutrition_targets',
          'get_refuel',
          'get_weekly_review',
          'get_meal_plan',
          'get_grocery_list',
        ].sort(),
      );

      const summary = await callJson(client, 'get_training_summary', {});
      expect(summary.from).toBe('2026-11-23');
      expect(summary.to).toBe(TODAY);
      const summaryWeeks = summary.weeks as { weekStart: string; load: number }[];
      expect(summaryWeeks.length).toBeGreaterThan(0);
      expect(summaryWeeks.reduce((total, week) => total + week.load, 0)).toBeGreaterThan(0);
      expect(
        toolText(await client.callTool({ name: 'get_training_summary', arguments: {} })),
      ).not.toContain('garmin');

      const workouts = await callJson(client, 'list_workouts', {});
      expect(workouts.from).toBe('2026-11-24');
      expect(workouts.to).toBe(TODAY);
      expect(workouts.count).toBe(3);
      const workoutItems = workouts.workouts as {
        id: string;
        date: string;
        durationMin: number;
        source: string;
      }[];
      expect(workoutItems.map((item) => item.id)).toEqual([id(1), id(2), id(3)]);
      expect(workoutItems[0]).toMatchObject({
        date: '2026-12-20',
        durationMin: 45,
        source: 'apple_health',
      });

      const oneDay = await callJson(client, 'list_workouts', {
        from: '2026-12-20',
        to: '2026-12-20',
      });
      expect(oneDay.count).toBe(1);
      const limited = await callJson(client, 'list_workouts', { limit: 1 });
      expect(limited.count).toBe(1);

      const recovery = await callJson(client, 'get_recovery_trend', {});
      expect(recovery.from).toBe('2026-12-08');
      expect(recovery.to).toBe(TODAY);
      const recoveryWeeks = recovery.weeks as {
        weekStart: string;
        averageSteps?: number;
        averageRestingHr?: number;
        averageHrvMs?: number;
        averageSleepHours?: number;
      }[];
      expect(recoveryWeeks.length).toBeGreaterThan(0);
      const activeWeek = recoveryWeeks.find((week) => week.weekStart === '2026-12-14');
      expect(activeWeek?.averageSteps).toBe(5000);
      expect(activeWeek?.averageRestingHr).toBe(48);
      expect(activeWeek?.averageHrvMs).toBe(60);
      expect(activeWeek?.averageSleepHours).toBe(8);

      const planResult = await callJson(client, 'get_active_plan');
      const activePlan = planResult.activePlan as {
        id: string;
        weeks: { days: { id: string; title: string }[] }[];
      };
      expect(activePlan.id).toBe(seeded.planId);
      expect(activePlan.weeks[0]?.days[0]?.title).toBe('Easy aerobic run');

      const targets = await callJson(client, 'get_nutrition_targets');
      expect(targets.from).toBe(TODAY);
      expect(targets.to).toBe('2026-12-27');
      const targetItems = targets.targets as { date: string; energyKJ: number; proteinG: number }[];
      expect(targetItems).toHaveLength(7);
      expect(targetItems[0]?.date).toBe(TODAY);
      expect(targetItems[0]?.energyKJ).toBeGreaterThan(0);
      expect(targetItems[0]?.proteinG).toBeGreaterThan(0);

      const oneTarget = await callJson(client, 'get_nutrition_targets', {
        from: TODAY,
        to: TODAY,
      });
      expect((oneTarget.targets as unknown[]).length).toBe(1);

      const mealPlan = await callJson(client, 'get_meal_plan');
      const mealPlanBody = mealPlan.mealPlan as {
        id: string;
        days: { meals: { recipeTitle?: string }[] }[];
      };
      expect(mealPlanBody.id).toBe(seeded.mealPlanId);
      expect(mealPlanBody.days[0]?.meals[0]?.recipeTitle).toBe('Test overnight oats');
      expect(mealPlan).not.toHaveProperty('nextMealPlan');

      await harness.db.insert(mealPlans).values({
        id: id(611),
        userId: user.userId,
        weekStart: '2026-12-28',
        status: 'active',
        days: [{ date: '2026-12-28', meals: [] }],
        createdAt: harness.clock.now(),
        updatedAt: harness.clock.now(),
      });
      const both = await callJson(client, 'get_meal_plan');
      expect(both.mealPlan).toMatchObject({ id: seeded.mealPlanId });
      expect(both.nextMealPlan).toMatchObject({ id: id(611) });

      const groceryList = await callJson(client, 'get_grocery_list');
      const groceryListBody = groceryList.groceryList as {
        id: string;
        title: string;
        items: { name: string; checked: boolean }[];
      };
      expect(groceryListBody.id).toBe(seeded.groceryListId);
      expect(groceryListBody.title).toBe('Week of 21/12/2026');
      expect(groceryListBody.items[0]).toMatchObject({ name: 'Rolled oats', checked: false });
    } finally {
      await client.close();
      await transport.close();
    }
  });

  it('returns nulls and empty lists when the account has no data yet', async () => {
    const created = await createToken(harness, user);
    const { client } = await connectMcp(harness, created.secret);
    try {
      await expect(callJson(client, 'get_active_plan')).resolves.toMatchObject({
        activePlan: null,
        note: expect.stringMatching(/^No plan/) as string,
      });
      await expect(callJson(client, 'get_meal_plan')).resolves.toEqual({ mealPlan: null });
      await expect(callJson(client, 'get_grocery_list')).resolves.toEqual({ groceryList: null });

      const workouts = await callJson(client, 'list_workouts');
      expect(workouts.count).toBe(0);
      expect(workouts.workouts).toEqual([]);

      const summary = await callJson(client, 'get_training_summary', { weeks: 1 });
      const weeks = summary.weeks as { load: number }[];
      expect(weeks.every((week) => week.load === 0)).toBe(true);

      const recovery = await callJson(client, 'get_recovery_trend', { days: 2 });
      expect(Array.isArray(recovery.weeks)).toBe(true);
    } finally {
      await client.close();
    }
  });

  it('never serves Strava or Garmin data over MCP and requires AI consent', async () => {
    await seedActivity(harness, user);
    const created = await createToken(harness, user);
    const { client } = await connectMcp(harness, created.secret);
    try {
      const summaryResult = await client.callTool({
        name: 'get_training_summary',
        arguments: {},
      });
      const workoutsResult = await client.callTool({ name: 'list_workouts', arguments: {} });
      const recoveryResult = await client.callTool({
        name: 'get_recovery_trend',
        arguments: {},
      });
      for (const result of [summaryResult, workoutsResult, recoveryResult]) {
        const text = toolText(result);
        expect(text).not.toContain('strava');
        expect(text).not.toContain('garmin');
        expect(text).not.toContain('STRAVA_SECRET_NOTE');
        expect(text).not.toContain('GARMIN_SECRET_NOTE');
        expect(text).not.toContain('secret');
      }
      const workouts = toolJson(workoutsResult);
      expect(workouts.count).toBe(3);
      const recovery = toolJson(recoveryResult);
      const recoveryWeeks = recovery.weeks as {
        weekStart?: string;
        averageSteps?: number;
        averageRestingHr?: number;
      }[];
      const activeWeek = recoveryWeeks.find((week) => week.weekStart === '2026-12-14');
      expect(activeWeek?.averageSteps).toBe(5000);
      expect(activeWeek?.averageRestingHr).toBe(48);

      const consent = await apiRequest(harness.app, '/v1/me/consent', {
        method: 'PUT',
        token: user.accessToken,
        body: { aiProcessing: false, aiSources: [] },
      });
      expect(consent.status).toBe(200);

      const noConsentWorkouts = await client.callTool({
        name: 'list_workouts',
        arguments: {},
      });
      expect(toolJson(noConsentWorkouts).count).toBe(0);
      const noConsentSummary = toolJson(
        await client.callTool({ name: 'get_training_summary', arguments: { weeks: 2 } }),
      );
      const noConsentWeeks = noConsentSummary.weeks as { load: number }[];
      expect(noConsentWeeks.every((week) => week.load === 0)).toBe(true);
      const noConsentRecovery = toolJson(
        await client.callTool({ name: 'get_recovery_trend', arguments: { days: 7 } }),
      );
      const noConsentRecoveryWeeks = noConsentRecovery.weeks as { averageSteps?: number }[];
      expect(noConsentRecoveryWeeks.every((week) => week.averageSteps === undefined)).toBe(true);
    } finally {
      await client.close();
    }
  });

  it('enforces each token scope per tool', async () => {
    await seedActivity(harness, user);
    await seedPlanMealsAndGrocery(harness, user);
    const toolScopes: Record<string, string> = {
      get_training_summary: 'read:training',
      list_workouts: 'read:training',
      get_active_plan: 'read:training',
      get_recovery_trend: 'read:recovery',
      get_nutrition_targets: 'read:nutrition',
      get_meal_plan: 'read:nutrition',
      get_grocery_list: 'read:grocery',
    };

    for (const scope of ALL_SCOPES) {
      const created = await createToken(harness, user, [scope]);
      const { client } = await connectMcp(harness, created.secret);
      try {
        for (const [tool, requiredScope] of Object.entries(toolScopes)) {
          const result = await client.callTool({ name: tool, arguments: {} });
          if (requiredScope === scope) {
            expect(result.isError).not.toBe(true);
          } else {
            expect(result.isError).toBe(true);
            expect(toolText(result)).toContain(requiredScope);
          }
        }
      } finally {
        await client.close();
      }
    }
  });

  it('returns tool errors for invalid tool arguments', async () => {
    await seedActivity(harness, user);
    const created = await createToken(harness, user);
    const { client } = await connectMcp(harness, created.secret);
    try {
      const badRange = await client.callTool({
        name: 'list_workouts',
        arguments: { from: '2026-12-21', to: '2026-12-20' },
      });
      expect(badRange.isError).toBe(true);

      const tooManyTargets = await client.callTool({
        name: 'get_nutrition_targets',
        arguments: { from: '2026-12-21', to: '2027-02-01' },
      });
      expect(tooManyTargets.isError).toBe(true);

      const badSchema = await client.callTool({
        name: 'get_training_summary',
        arguments: { weeks: 13 },
      });
      expect(badSchema.isError).toBe(true);

      const badTrend = await client.callTool({
        name: 'get_recovery_trend',
        arguments: { days: 99 },
      });
      expect(badTrend.isError).toBe(true);
    } finally {
      await client.close();
    }
  });

  it('authenticates personal access tokens, records last use and rejects revoked or invalid ones', async () => {
    const created = await createToken(harness, user);
    const listedBefore = await apiRequest(harness.app, '/v1/access-tokens', {
      token: user.accessToken,
    });
    const beforeBody = await readJson<{ items: { lastUsedAt?: string }[] }>(listedBefore);
    expect(beforeBody.items[0]?.lastUsedAt).toBeUndefined();

    harness.clock.advance(60_000);
    const { client } = await connectMcp(harness, created.secret);
    await client.listTools();
    await client.close();

    const listedAfter = await apiRequest(harness.app, '/v1/access-tokens', {
      token: user.accessToken,
    });
    const afterBody = await readJson<{ items: { lastUsedAt?: string }[] }>(listedAfter);
    expect(afterBody.items[0]?.lastUsedAt).toBe('2026-12-21T00:01:00.000Z');

    const noAuth = await apiRequest(harness.app, '/mcp', {
      method: 'POST',
      body: { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} },
    });
    expect(noAuth.status).toBe(401);
    expect((await readJson<ErrorBody>(noAuth)).error.code).toBe('unauthorized');

    const sessionToken = await apiRequest(harness.app, '/mcp', {
      method: 'POST',
      token: user.accessToken,
      headers: { accept: 'application/json, text/event-stream' },
      body: { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} },
    });
    expect(sessionToken.status).toBe(401);
    expect((await readJson<ErrorBody>(sessionToken)).error.code).toBe('unauthorized');

    const badSecret = await apiRequest(harness.app, '/mcp', {
      method: 'POST',
      token: 'fsk_not-a-real-token',
      headers: { accept: 'application/json, text/event-stream' },
      body: { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} },
    });
    expect(badSecret.status).toBe(401);

    const badClient = new Client({ name: 'bad-agent', version: '1.0.0' });
    const badTransport = new StreamableHTTPClientTransport(new URL('http://api.test/mcp'), {
      fetch: appFetch(harness),
      requestInit: { headers: { Authorization: 'Bearer fsk_wrong-secret' } },
    });
    await expect(badClient.connect(badTransport)).rejects.toThrow();
    await badClient.close();

    const getMcp = await apiRequest(harness.app, '/mcp', { token: created.secret });
    expect(getMcp.status).toBe(405);
    expect(getMcp.headers.get('allow')).toBe('POST');
    expect(
      (await readJson<{ error: { code: number; message: string }; id: null }>(getMcp)).error.code,
    ).toBe(-32000);
    const getUnauth = await apiRequest(harness.app, '/mcp');
    expect(getUnauth.status).toBe(401);
    const deleteMcp = await apiRequest(harness.app, '/mcp', {
      method: 'DELETE',
      token: created.secret,
    });
    expect(deleteMcp.status).toBe(405);
    const deleteUnauth = await apiRequest(harness.app, '/mcp', { method: 'DELETE' });
    expect(deleteUnauth.status).toBe(401);

    const revoked = await apiRequest(harness.app, `/v1/access-tokens/${created.token.id}`, {
      method: 'DELETE',
      token: user.accessToken,
    });
    expect(revoked.status).toBe(204);

    const revokedClient = new Client({ name: 'revoked-agent', version: '1.0.0' });
    const revokedTransport = new StreamableHTTPClientTransport(new URL('http://api.test/mcp'), {
      fetch: appFetch(harness),
      requestInit: { headers: { Authorization: `Bearer ${created.secret}` } },
    });
    await expect(revokedClient.connect(revokedTransport)).rejects.toThrow();
    await revokedClient.close();
  });

  it('does not log personal access token secrets', async () => {
    const created = await createToken(harness, user);
    harness.logs.length = 0;
    const { client } = await connectMcp(harness, created.secret);
    await client.listTools();
    await client.close();
    expect(JSON.stringify(harness.logs)).not.toContain(created.secret);
  });
});
