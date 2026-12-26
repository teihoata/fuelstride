import { createCoachAgentFromModel, createCoachDataPort } from '../src/ai/index.js';
import type { CoachAgent, CoachContentBlock, CoachConversation } from '@fuelstride/ai';
import { createFakeCoachClient } from '@fuelstride/ai/testing';
import {
  CoachMessageSchema,
  CoachStreamEventSchema,
  CoachThreadDetailSchema,
  CoachThreadSchema,
  ProposalSchema,
  type CoachStreamEvent,
  type GroceryList,
  type MealPlan,
  type Recipe,
  type TrainingPlan,
} from '@fuelstride/core';
import { asc, eq } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';

import { uuidv7 } from '../src/crypto.js';
import {
  coachMessages,
  coachThreads,
  groceryItems,
  groceryLists,
  mealPlans,
  proposals,
  recipes,
} from '../src/db/schema.js';
import { insertTrainingPlan } from '../src/jobs/plans/store.js';
import {
  MutableClock,
  apiRequest,
  createHarness,
  GOAL_BODY,
  readJson,
  signUp,
  type SignedUpUser,
  type TestHarness,
} from './harness.js';
import { ingestOk, makeSample, makeSleep, makeWorkout } from './health-fixtures.js';

interface ErrorBody {
  error: { code: string; message: string; details?: unknown };
}

interface ThreadPage {
  items: ReturnType<typeof CoachThreadSchema.parse>[];
  nextCursor: string | null;
}

const THREAD_TITLE = 'Half marathon block';

async function completeProfileAndConsent(
  harness: TestHarness,
  user: SignedUpUser,
  options: { consent?: boolean; aiSources?: string[] } = {},
): Promise<void> {
  const profile = await apiRequest(harness.app, '/v1/me', {
    method: 'PATCH',
    token: user.accessToken,
    body: { birthYear: 1990, sex: 'female', heightCm: 168, weightKg: 65 },
  });
  expect(profile.status).toBe(200);
  if (options.consent !== false) {
    const consent = await apiRequest(harness.app, '/v1/me/consent', {
      method: 'PUT',
      token: user.accessToken,
      body: { aiProcessing: true, aiSources: options.aiSources ?? ['apple_health'] },
    });
    expect(consent.status).toBe(200);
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

async function createThread(
  harness: TestHarness,
  user: SignedUpUser,
  title?: string,
): Promise<ReturnType<typeof CoachThreadSchema.parse>> {
  const response = await apiRequest(harness.app, '/v1/coach/threads', {
    method: 'POST',
    token: user.accessToken,
    body: title === undefined ? {} : { title },
  });
  expect(response.status).toBe(201);
  return CoachThreadSchema.parse(await readJson(response));
}

function parseSse(text: string): { events: CoachStreamEvent[]; comments: string[] } {
  const events: CoachStreamEvent[] = [];
  const comments: string[] = [];
  for (const frame of text.split('\n\n')) {
    const trimmed = frame.trim();
    if (trimmed.length === 0) continue;
    if (trimmed.startsWith(':')) {
      comments.push(trimmed);
      continue;
    }
    for (const line of trimmed.split('\n')) {
      if (line.startsWith('data: ')) {
        events.push(CoachStreamEventSchema.parse(JSON.parse(line.slice(6))));
      }
    }
  }
  return { events, comments };
}

async function sendMessage(
  harness: TestHarness,
  token: string,
  threadId: string,
  content: string,
): Promise<Response> {
  return apiRequest(harness.app, `/v1/coach/threads/${threadId}/messages`, {
    method: 'POST',
    token,
    body: { content },
  });
}

async function sendAndCollect(
  harness: TestHarness,
  token: string,
  threadId: string,
  content: string,
): Promise<{
  events: CoachStreamEvent[];
  comments: string[];
  response: Response;
}> {
  const response = await sendMessage(harness, token, threadId, content);
  const text = await response.text();
  return { ...parseSse(text), response };
}

function toolResultById(blocks: readonly CoachContentBlock[]): Map<string, unknown> {
  const results = new Map<string, unknown>();
  for (const block of blocks) {
    if (block.type === 'tool_result') {
      results.set(block.tool_use_id, JSON.parse(block.content) as unknown);
    }
  }
  return results;
}

function toolUsesByName(
  blocks: readonly CoachContentBlock[],
): Map<string, { id: string; input: unknown }> {
  const uses = new Map<string, { id: string; input: unknown }>();
  for (const block of blocks) {
    if (block.type === 'tool_use') {
      uses.set(block.name, { id: block.id, input: block.input });
    }
  }
  return uses;
}

const recipe: Recipe = {
  id: '01936c8e-1c2a-7000-8000-000000000101',
  title: 'Oats with banana',
  servings: 1,
  timeMin: 10,
  ingredients: [
    { name: 'Rolled oats', quantity: 80, unit: 'g', grams: 80, category: 'pantry' },
    { name: 'Banana', quantity: 1, unit: 'each', grams: 120, category: 'produce' },
  ],
  steps: ['Cook the oats with water.', 'Top with sliced banana.'],
  perServing: { energyKJ: 1800, proteinG: 15, carbsG: 60, fatG: 8, fibreG: 9 },
  tags: ['breakfast'],
  origin: 'library',
};

describe('coach thread routes', () => {
  let harness: TestHarness | undefined;

  afterEach(async () => {
    await harness?.close().catch(() => undefined);
    harness = undefined;
  });

  it('creates, lists and gets owned threads with cursor pagination and isolation', async () => {
    harness = await createHarness();
    const user = await signUp(harness);
    const other = await signUp(harness, 'other-thread@example.test');

    expect((await apiRequest(harness.app, '/v1/coach/threads')).status).toBe(401);
    expect(
      (await apiRequest(harness.app, '/v1/coach/threads', { method: 'POST', body: {} })).status,
    ).toBe(401);

    const titles = ['One', 'Two', 'Three'];
    const created = [];
    for (const title of titles) {
      created.push(await createThread(harness, user, title));
    }
    const untitled = await createThread(harness, user);
    expect(untitled.title.length).toBeGreaterThan(0);
    expect(untitled.userId).toBe(user.userId);
    expect(untitled.createdAt).toBe(harness.clock.now().toISOString());

    const invalid = await apiRequest(harness.app, '/v1/coach/threads', {
      method: 'POST',
      token: user.accessToken,
      body: { title: '' },
    });
    expect(invalid.status).toBe(400);

    const firstPageResponse = await apiRequest(harness.app, '/v1/coach/threads?limit=2', {
      token: user.accessToken,
    });
    expect(firstPageResponse.status).toBe(200);
    const firstPage = await readJson<ThreadPage>(firstPageResponse);
    expect(firstPage.items).toHaveLength(2);
    expect(firstPage.nextCursor).toBe(firstPage.items[1]?.id);

    const secondPageResponse = await apiRequest(
      harness.app,
      `/v1/coach/threads?limit=2&cursor=${firstPage.nextCursor ?? ''}`,
      { token: user.accessToken },
    );
    const secondPage = await readJson<ThreadPage>(secondPageResponse);
    expect(secondPage.items).toHaveLength(2);
    expect(secondPage.nextCursor).toBeNull();
    const allIds = [...firstPage.items, ...secondPage.items].map((item) => item.id).sort();
    expect(allIds).toEqual([...created.map((thread) => thread.id), untitled.id].sort());

    const badCursor = await apiRequest(harness.app, '/v1/coach/threads?cursor=not-a-uuid', {
      token: user.accessToken,
    });
    expect(badCursor.status).toBe(400);
    expect((await readJson<ErrorBody>(badCursor)).error.code).toBe('validation_error');

    const otherList = await apiRequest(harness.app, '/v1/coach/threads', {
      token: other.accessToken,
    });
    expect((await readJson<ThreadPage>(otherList)).items).toEqual([]);

    const detailResponse = await apiRequest(harness.app, `/v1/coach/threads/${created[0]!.id}`, {
      token: user.accessToken,
    });
    expect(detailResponse.status).toBe(200);
    const detail = CoachThreadDetailSchema.parse(await readJson(detailResponse));
    expect(detail).toMatchObject({
      id: created[0]!.id,
      userId: user.userId,
      title: 'One',
      messages: [],
    });

    const forbidden = await apiRequest(harness.app, `/v1/coach/threads/${created[0]!.id}`, {
      token: other.accessToken,
    });
    expect(forbidden.status).toBe(404);
    expect((await readJson<ErrorBody>(forbidden)).error.code).toBe('not_found');
    expect(
      (await apiRequest(harness.app, `/v1/coach/threads/${uuidv7()}`, { token: user.accessToken }))
        .status,
    ).toBe(404);
    expect(
      (await apiRequest(harness.app, '/v1/coach/threads/not-a-uuid', { token: user.accessToken }))
        .status,
    ).toBe(400);
    expect((await apiRequest(harness.app, `/v1/coach/threads/${created[0]!.id}`)).status).toBe(401);
  });
});

describe('coach message stream', () => {
  let harness: TestHarness | undefined;

  afterEach(async () => {
    await harness?.close().catch(() => undefined);
    harness = undefined;
  });

  it('streams plain answers as SSE, stores the turn and replays history on the next turn', async () => {
    const model = createFakeCoachClient();
    harness = await createHarness({ coachAgent: createCoachAgentFromModel(model) });
    const user = await signUp(harness);
    await completeProfileAndConsent(harness, user);
    const thread = await createThread(harness, user, THREAD_TITLE);
    const createdUpdatedAt = thread.updatedAt;
    harness.clock.advance(5_000);

    model.push({
      type: 'text',
      text: 'Keep race week easy and short.',
      chunks: ['Keep race week ', 'easy and short.'],
    });
    const first = await sendAndCollect(harness, user.accessToken, thread.id, 'How should I taper?');
    expect(first.response.status).toBe(200);
    expect(first.response.headers.get('content-type')).toContain('text/event-stream');
    expect(first.events.map((event) => event.type)).toEqual(['text_delta', 'text_delta', 'done']);
    expect(first.events.slice(0, 2)).toEqual([
      { type: 'text_delta', delta: 'Keep race week ' },
      { type: 'text_delta', delta: 'easy and short.' },
    ]);
    const done = first.events[2];
    if (done?.type !== 'done') throw new Error('expected done event');

    const rows = await harness.db
      .select()
      .from(coachMessages)
      .where(eq(coachMessages.threadId, thread.id))
      .orderBy(asc(coachMessages.position));
    expect(rows.map((row) => [row.position, row.role, row.visible])).toEqual([
      [0, 'user', true],
      [1, 'assistant', true],
    ]);
    expect(rows[0]?.content).toBe('How should I taper?');
    expect(rows[0]?.createdAt.toISOString()).toBe(harness.clock.now().toISOString());
    expect(rows[1]?.id).toBe(done.messageId);
    expect(rows[1]?.content).toBe('Keep race week easy and short.');
    expect(rows.every((row) => row.userId === user.userId)).toBe(true);

    const detailResponse = await apiRequest(harness.app, `/v1/coach/threads/${thread.id}`, {
      token: user.accessToken,
    });
    const detail = CoachThreadDetailSchema.parse(await readJson(detailResponse));
    expect(detail.updatedAt).toBe(harness.clock.now().toISOString());
    expect(detail.updatedAt).not.toBe(createdUpdatedAt);
    expect(detail.messages).toHaveLength(2);
    expect(CoachMessageSchema.parse(detail.messages[0])).toMatchObject({
      threadId: thread.id,
      role: 'user',
      content: 'How should I taper?',
    });
    expect(detail.messages[1]).toMatchObject({
      id: done.messageId,
      role: 'assistant',
      content: 'Keep race week easy and short.',
    });

    expect(model.requests).toHaveLength(1);
    expect(model.requests[0]?.messages).toHaveLength(1);
    expect(model.requests[0]?.messages[0]?.content[0]).toMatchObject({ type: 'text' });
    const firstUserText = model.requests[0]?.messages[0]?.content[0];
    if (firstUserText?.type === 'text') {
      expect(firstUserText.text).toContain('2026-12-21');
      expect(firstUserText.text).toContain('Pacific/Auckland');
      expect(firstUserText.text).toContain('How should I taper?');
    }

    harness.clock.advance(5_000);
    model.push({ type: 'text', text: 'Then rest the day before.' });
    const second = await sendAndCollect(harness, user.accessToken, thread.id, 'And race day?');
    expect(second.events.map((event) => event.type)).toEqual(['text_delta', 'done']);
    expect(model.requests).toHaveLength(2);
    const secondRequest = model.requests[1]!;
    expect(secondRequest.messages).toHaveLength(3);
    expect(secondRequest.messages[0]?.role).toBe('user');
    expect(secondRequest.messages[1]?.role).toBe('assistant');
    const latestUser = secondRequest.messages[2]?.content[0];
    if (latestUser?.type === 'text') {
      expect(latestUser.text).toContain('2026-12-21');
      expect(latestUser.text).toContain('And race day?');
    }
    const secondDetail = CoachThreadDetailSchema.parse(
      await readJson(
        await apiRequest(harness.app, `/v1/coach/threads/${thread.id}`, {
          token: user.accessToken,
        }),
      ),
    );
    expect(secondDetail.messages.map((message) => message.role)).toEqual([
      'user',
      'assistant',
      'user',
      'assistant',
    ]);
  });

  it('runs every read tool against the database and excludes Strava and unconsented data', async () => {
    const model = createFakeCoachClient();
    harness = await createHarness({ coachAgent: createCoachAgentFromModel(model) });
    const user = await signUp(harness);
    await completeProfileAndConsent(harness, user, {
      aiSources: ['apple_health', 'strava'],
    });
    const goalId = await createGoal(harness, user);
    const at = harness.clock.now();
    const appleWorkout = makeWorkout(user.userId, {
      n: 701,
      source: 'apple_health',
      sourceRecordId: 'apple-run',
      sport: 'run',
      startTime: '2026-12-20T19:00:00Z',
      endTime: '2026-12-20T19:40:00Z',
      durationS: 2400,
      distanceM: 8000,
      energyKJ: 2400,
      avgHr: 150,
      load: 72,
      rpe: 6,
    });
    const stravaWorkout = makeWorkout(user.userId, {
      n: 702,
      source: 'strava',
      sourceRecordId: 'strava-run',
      sport: 'run',
      startTime: '2026-12-19T19:00:00Z',
      endTime: '2026-12-19T19:50:00Z',
      durationS: 3000,
      load: 95,
    });
    const steps = makeSample(user.userId, {
      n: 703,
      source: 'apple_health',
      sourceRecordId: 'apple-steps',
      type: 'steps',
      value: 8200,
      startTime: '2026-12-20T10:00:00Z',
      endTime: '2026-12-20T10:05:00Z',
    });
    const sleep = makeSleep(user.userId, {
      n: 704,
      source: 'apple_health',
      sourceRecordId: 'apple-sleep',
      startTime: '2026-12-20T10:00:00Z',
      endTime: '2026-12-20T18:00:00Z',
    });
    await ingestOk(harness, user.accessToken, {
      workouts: [appleWorkout, stravaWorkout],
      samples: [steps],
      sleep: [sleep],
    });

    const planId = uuidv7(at.getTime());
    const plannedWorkoutId = uuidv7(at.getTime());
    const plan: TrainingPlan = {
      id: planId,
      userId: user.userId,
      goalId,
      status: 'proposed',
      startDate: '2026-12-21',
      weeks: [
        {
          index: 0,
          focus: 'Aerobic base',
          plannedLoad: 80,
          days: [
            {
              id: plannedWorkoutId,
              date: '2026-12-21',
              sport: 'run',
              title: 'Easy run',
              purpose: 'Build an aerobic base',
              durationMin: 40,
              intensity: 'easy',
              steps: [{ description: 'Easy running', durationMin: 40 }],
              status: 'planned',
            },
          ],
        },
      ],
      rationale: 'One easy run to start the week.',
      generatedBy: { model: 'test-model', at: at.toISOString() },
    };
    await insertTrainingPlan(harness.db, plan, 'active', at);

    await harness.db.insert(recipes).values({
      id: recipe.id,
      title: recipe.title,
      servings: recipe.servings,
      timeMin: recipe.timeMin,
      ingredients: recipe.ingredients,
      steps: recipe.steps,
      perServing: recipe.perServing,
      tags: recipe.tags,
      origin: recipe.origin,
      createdAt: at,
      updatedAt: at,
    });
    const mealPlanId = uuidv7(at.getTime());
    const mealPlan: MealPlan = {
      id: mealPlanId,
      userId: user.userId,
      weekStart: '2026-12-21',
      status: 'active',
      days: [
        {
          date: '2026-12-21',
          meals: [{ slot: 'breakfast', recipeId: recipe.id, servings: 1 }],
        },
      ],
    };
    await harness.db.insert(mealPlans).values({
      id: mealPlanId,
      userId: user.userId,
      weekStart: mealPlan.weekStart,
      status: 'active',
      days: mealPlan.days,
      createdAt: at,
      updatedAt: at,
    });

    const listId = uuidv7(at.getTime());
    const itemId = uuidv7(at.getTime());
    const list: GroceryList = {
      id: listId,
      userId: user.userId,
      mealPlanId,
      title: 'Week of 21/12/2026',
      retailer: 'paknsave',
      items: [
        {
          id: itemId,
          name: 'Rolled oats',
          quantity: 500,
          unit: 'g',
          grams: 500,
          aisle: 'pantry',
          checked: false,
          fromRecipeIds: [recipe.id],
          version: 1,
        },
      ],
    };
    await harness.db.insert(groceryLists).values({
      id: list.id,
      userId: user.userId,
      mealPlanId: list.mealPlanId ?? null,
      title: list.title,
      retailer: list.retailer ?? null,
      createdAt: at,
      updatedAt: at,
    });
    await harness.db.insert(groceryItems).values({
      id: itemId,
      listId,
      position: 0,
      name: 'Rolled oats',
      quantity: 500,
      unit: 'g',
      grams: 500,
      aisle: 'pantry',
      checked: false,
      fromRecipeIds: [recipe.id],
      version: 1,
      createdAt: at,
      updatedAt: at,
    });

    const pantryResponse = await apiRequest(harness.app, '/v1/pantry', {
      method: 'POST',
      token: user.accessToken,
      body: { name: 'Rolled oats', quantity: 750, unit: 'g', expiresOn: '2027-03-01' },
    });
    expect(pantryResponse.status).toBe(201);

    const thread = await createThread(harness, user, 'Everything');
    model.push(
      {
        type: 'tool_use',
        calls: [
          { name: 'get_profile_and_goal', input: {} },
          { name: 'get_training_summary', input: { weeks: 2 } },
          { name: 'list_workouts', input: { from: '2026-12-14', to: '2026-12-21', limit: 5 } },
          { name: 'get_recovery_trend', input: { days: 14 } },
          { name: 'get_active_plan', input: {} },
          { name: 'get_nutrition_targets', input: { from: '2026-12-21', to: '2026-12-22' } },
          { name: 'get_weekly_review', input: {} },
          { name: 'get_refuel', input: {} },
          { name: 'get_meal_plan', input: {} },
          { name: 'get_grocery_list', input: {} },
          { name: 'get_pantry', input: {} },
        ],
      },
      { type: 'text', text: 'Everything is up to date.' },
    );

    const result = await sendAndCollect(harness, user.accessToken, thread.id, 'Catch me up');
    expect(result.response.status).toBe(200);
    expect(result.events.filter((event) => event.type === 'tool_activity')).toHaveLength(22);
    expect(result.events.at(-1)?.type).toBe('done');

    const rows = await harness.db
      .select()
      .from(coachMessages)
      .where(eq(coachMessages.threadId, thread.id))
      .orderBy(asc(coachMessages.position));
    expect(rows.map((row) => `${row.role}:${String(row.visible)}`)).toEqual([
      'user:true',
      'assistant:false',
      'user:false',
      'assistant:true',
    ]);
    const toolUseRow = rows[1]!;
    const toolResultRow = rows[2]!;
    expect(toolUseRow.content).toBe('');
    expect(toolResultRow.content).toBe('');
    const uses = toolUsesByName(toolUseRow.blocks);
    const resultsById = toolResultById(toolResultRow.blocks);
    const resultFor = (name: string): Record<string, unknown> => {
      const use = uses.get(name);
      if (use === undefined) throw new Error(`missing tool ${name}`);
      const value = resultsById.get(use.id);
      if (value === undefined) throw new Error(`missing result for ${name}`);
      return value as Record<string, unknown>;
    };

    const profileGoal = resultFor('get_profile_and_goal') as {
      profile: Record<string, unknown>;
      goal: Record<string, unknown>;
    };
    expect(profileGoal.profile).toMatchObject({
      timeZone: 'Pacific/Auckland',
      dietary: { pattern: 'omnivore' },
    });
    expect(profileGoal.profile).not.toHaveProperty('displayName');
    expect(profileGoal.goal).toMatchObject({ id: goalId, title: GOAL_BODY.title });

    const summary = resultFor('get_training_summary') as {
      from: string;
      to: string;
      weeks: { weekStart: string; load: number; daysTrained: number }[];
    };
    expect(summary.from).toBe('2026-12-07');
    expect(summary.to).toBe('2026-12-21');
    const currentWeek = summary.weeks.find((week) => week.weekStart === '2026-12-21');
    expect(currentWeek?.load).toBeGreaterThan(0);
    expect(currentWeek?.daysTrained).toBe(1);

    const listResult = resultFor('list_workouts') as {
      workouts: { id: string; source: string }[];
      count: number;
    };
    expect(listResult.count).toBe(1);
    expect(listResult.workouts[0]).toMatchObject({
      id: appleWorkout.id,
      source: 'apple_health',
    });

    const recovery = resultFor('get_recovery_trend') as {
      weeks: { weekStart: string; averageSleepHours?: number; averageLoad?: number }[];
    };
    const currentRecoveryWeek = recovery.weeks.find((week) => week.weekStart === '2026-12-21');
    expect(currentRecoveryWeek).toMatchObject({
      averageSleepHours: 7.5,
      averageLoad: 72,
    });

    const activePlan = resultFor('get_active_plan') as {
      activePlan: { id: string; weeks: { days: { id: string }[] }[] };
    };
    expect(activePlan.activePlan.id).toBe(planId);
    expect(activePlan.activePlan.weeks[0]?.days[0]?.id).toBe(plannedWorkoutId);

    const targets = resultFor('get_nutrition_targets') as {
      from: string;
      to: string;
      targets: { date: string; energyKJ: number }[];
    };
    expect(targets.from).toBe('2026-12-21');
    expect(targets.to).toBe('2026-12-22');
    expect(targets.targets).toHaveLength(2);
    expect(targets.targets[0]?.date).toBe('2026-12-21');

    const mealPlanResult = resultFor('get_meal_plan') as {
      mealPlan: { id: string; days: { meals: { recipeTitle?: string }[] }[] };
    };
    expect(mealPlanResult.mealPlan.id).toBe(mealPlanId);
    expect(mealPlanResult.mealPlan.days[0]?.meals[0]?.recipeTitle).toBe('Oats with banana');

    const groceryResult = resultFor('get_grocery_list') as {
      groceryList: { id: string; items: { id: string; name: string }[] };
    };
    expect(groceryResult.groceryList.id).toBe(listId);
    expect(groceryResult.groceryList.items[0]).toMatchObject({
      id: itemId,
      name: 'Rolled oats',
    });

    const pantry = resultFor('get_pantry') as { items: { name: string }[] };
    expect(pantry.items).toHaveLength(1);
    expect(pantry.items[0]?.name).toBe('Rolled oats');

    const allResults = JSON.stringify([...resultsById.values()]);
    expect(allResults).not.toContain('strava');
    expect(allResults).not.toContain(user.email);
    expect(allResults).not.toContain('Alex');
  });

  it('streams a tool use that writes a coach proposal and stores hidden tool messages', async () => {
    const model = createFakeCoachClient();
    harness = await createHarness({ coachAgent: createCoachAgentFromModel(model) });
    const user = await signUp(harness);
    await completeProfileAndConsent(harness, user);
    const listResponse = await apiRequest(harness.app, '/v1/grocery-lists', {
      method: 'POST',
      token: user.accessToken,
      body: { title: 'Week of 21/12/2026' },
    });
    expect(listResponse.status).toBe(201);
    const list = await readJson<{ id: string }>(listResponse);
    const thread = await createThread(harness, user);
    harness.clock.advance(1_000);

    model.push(
      {
        type: 'tool_use',
        calls: [
          {
            name: 'propose_grocery_change',
            input: {
              summary: 'Add kūmara to the list',
              changes: [
                { action: 'add', name: 'Kūmara', quantity: 2, unit: 'each', aisle: 'produce' },
              ],
            },
          },
        ],
      },
      { type: 'text', text: 'I prepared a proposal to add kūmara.' },
    );

    const result = await sendAndCollect(
      harness,
      user.accessToken,
      thread.id,
      'Please add kūmara to my list',
    );
    expect(result.response.status).toBe(200);
    expect(result.events.map((event) => event.type)).toEqual([
      'tool_activity',
      'tool_activity',
      'proposal',
      'text_delta',
      'done',
    ]);
    const proposalEvent = result.events[2];
    if (proposalEvent?.type !== 'proposal') throw new Error('expected proposal event');
    const proposal = ProposalSchema.parse(proposalEvent.proposal);
    expect(proposal).toMatchObject({
      userId: user.userId,
      kind: 'grocery_list',
      summary: 'Add kūmara to the list',
      status: 'pending',
      createdBy: 'coach',
    });
    const payload = proposal.payload as {
      listId: string;
      changes: { name: string; quantity: number; unit: string; aisle: string }[];
    };
    expect(payload.listId).toBe(list.id);
    expect(payload.changes).toEqual([
      expect.objectContaining({ name: 'Kūmara', quantity: 2, unit: 'each', aisle: 'produce' }),
    ]);

    const proposalRows = await harness.db.select().from(proposals);
    expect(proposalRows).toHaveLength(1);
    expect(proposalRows[0]).toMatchObject({
      id: proposal.id,
      userId: user.userId,
      kind: 'grocery_list',
      summary: 'Add kūmara to the list',
      status: 'pending',
      createdBy: 'coach',
    });

    const rows = await harness.db
      .select()
      .from(coachMessages)
      .where(eq(coachMessages.threadId, thread.id))
      .orderBy(asc(coachMessages.position));
    expect(rows).toHaveLength(4);
    expect(rows.map((row) => row.position)).toEqual([0, 1, 2, 3]);
    expect(rows[0]).toMatchObject({
      role: 'user',
      visible: true,
      content: 'Please add kūmara to my list',
    });
    expect(rows[1]).toMatchObject({ role: 'assistant', visible: false, content: '' });
    expect(rows[2]).toMatchObject({ role: 'user', visible: false, content: '' });
    expect(rows[3]).toMatchObject({
      role: 'assistant',
      visible: true,
      content: 'I prepared a proposal to add kūmara.',
    });
    const done = result.events.at(-1);
    if (done?.type !== 'done') throw new Error('expected done');
    expect(rows[3]?.id).toBe(done.messageId);
    expect(rows[1]?.blocks.map((block) => block.type)).toEqual(['tool_use']);
    expect(rows[2]?.blocks.map((block) => block.type)).toEqual(['tool_result']);

    const detail = CoachThreadDetailSchema.parse(
      await readJson(
        await apiRequest(harness.app, `/v1/coach/threads/${thread.id}`, {
          token: user.accessToken,
        }),
      ),
    );
    expect(detail.messages.map((message) => [message.role, message.content])).toEqual([
      ['user', 'Please add kūmara to my list'],
      ['assistant', 'I prepared a proposal to add kūmara.'],
    ]);
    expect(detail.updatedAt).toBe(harness.clock.now().toISOString());
  });

  it('forwards refusal and API errors without storing a turn and recovers on the next message', async () => {
    const model = createFakeCoachClient();
    harness = await createHarness({ coachAgent: createCoachAgentFromModel(model) });
    const user = await signUp(harness);
    await completeProfileAndConsent(harness, user);
    const thread = await createThread(harness, user);
    const threadUpdatedAt = thread.updatedAt;
    harness.clock.advance(1_000);

    model.push({ type: 'refusal' });
    const refused = await sendAndCollect(harness, user.accessToken, thread.id, 'Bad question');
    expect(refused.response.status).toBe(200);
    expect(refused.events).toEqual([
      {
        type: 'error',
        error: { code: 'upstream_error', message: 'The coach could not answer this request.' },
      },
    ]);
    expect(
      (await harness.db.select().from(coachMessages).where(eq(coachMessages.threadId, thread.id)))
        .length,
    ).toBe(0);

    model.push({ type: 'error', code: 'rate_limited', message: 'Too many requests', status: 429 });
    const failed = await sendAndCollect(harness, user.accessToken, thread.id, 'Another question');
    expect(failed.events).toEqual([
      { type: 'error', error: { code: 'rate_limited', message: 'Too many requests' } },
    ]);
    expect(
      (await harness.db.select().from(coachMessages).where(eq(coachMessages.threadId, thread.id)))
        .length,
    ).toBe(0);
    const threadRow = await harness.db
      .select()
      .from(coachThreads)
      .where(eq(coachThreads.id, thread.id));
    expect(threadRow[0]?.updatedAt.toISOString()).toBe(threadUpdatedAt);

    model.push({ type: 'text', text: 'Back again.' });
    const ok = await sendAndCollect(harness, user.accessToken, thread.id, 'Try now');
    expect(ok.events.map((event) => event.type)).toEqual(['text_delta', 'done']);
    const rows = await harness.db
      .select()
      .from(coachMessages)
      .where(eq(coachMessages.threadId, thread.id))
      .orderBy(asc(coachMessages.position));
    expect(rows).toHaveLength(2);
  });

  it('turns an unexpected stream failure into an SSE error event', async () => {
    const failingAgent: CoachAgent = {
      model: 'failing-model',
      effort: 'low',
      stream: () => ({
        events: {
          [Symbol.asyncIterator]: () => ({
            next: () => Promise.reject(new Error('boom')),
          }),
        },
        conversation: Promise.resolve({ messages: [] }),
      }),
    };
    harness = await createHarness({ coachAgent: failingAgent });
    const user = await signUp(harness);
    await completeProfileAndConsent(harness, user);
    const thread = await createThread(harness, user);
    const result = await sendAndCollect(harness, user.accessToken, thread.id, 'Hello');
    expect(result.events).toEqual([
      {
        type: 'error',
        error: { code: 'internal_error', message: 'Something went wrong.' },
      },
    ]);
    expect(harness.logs.some((entry) => entry.msg === 'coach stream failed')).toBe(true);
    expect(await harness.db.select().from(coachMessages)).toEqual([]);
  });

  it('streams heartbeats and stops cleanly when the client cancels the response', async () => {
    const control = createStallingAgent();
    harness = await createHarness({
      coachAgent: control.agent,
      env: { SSE_HEARTBEAT_MS: '10' },
    });
    const user = await signUp(harness);
    await completeProfileAndConsent(harness, user);
    const thread = await createThread(harness, user);

    const response = await sendMessage(harness, user.accessToken, thread.id, 'Hello');
    expect(response.status).toBe(200);
    if (response.body === null) throw new Error('expected a streaming body');
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let text = '';
    const deadline = Date.now() + 3_000;
    while (
      !(text.includes('"text_delta"') && text.includes(': heartbeat')) &&
      Date.now() < deadline
    ) {
      const chunk = await reader.read();
      if (chunk.done) break;
      const value: unknown = chunk.value;
      if (value instanceof Uint8Array) text += decoder.decode(value, { stream: true });
    }
    expect(text).toContain('"text_delta"');
    expect(text).toContain(': heartbeat');
    await reader.cancel();
    await control.cleaned;
    await new Promise((resolve) => setTimeout(resolve, 30));

    expect(control.aborted).toBe(true);
    expect(
      (await harness.db.select().from(coachMessages).where(eq(coachMessages.threadId, thread.id)))
        .length,
    ).toBe(0);

    harness.clock.advance(1_000);
    const followUp = await sendAndCollect(harness, user.accessToken, thread.id, 'Again');
    expect(followUp.events.map((event) => event.type)).toEqual(['text_delta', 'done']);
    expect(
      (await harness.db.select().from(coachMessages).where(eq(coachMessages.threadId, thread.id)))
        .length,
    ).toBe(2);
  });

  it('stops cleanly when the request signal aborts mid-stream', async () => {
    const control = createStallingAgent();
    harness = await createHarness({ coachAgent: control.agent });
    const user = await signUp(harness);
    await completeProfileAndConsent(harness, user);
    const thread = await createThread(harness, user);
    const controller = new AbortController();
    const response = await harness.app.request(
      `http://localhost/v1/coach/threads/${thread.id}/messages`,
      {
        method: 'POST',
        headers: {
          authorization: `Bearer ${user.accessToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ content: 'Hello' }),
        signal: controller.signal,
      },
    );
    expect(response.status).toBe(200);
    if (response.body === null) throw new Error('expected a streaming body');
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let text = '';
    const deadline = Date.now() + 3_000;
    while (!text.includes('"text_delta"') && Date.now() < deadline) {
      const chunk = await reader.read();
      if (chunk.done) break;
      const value: unknown = chunk.value;
      if (value instanceof Uint8Array) text += decoder.decode(value, { stream: true });
    }
    expect(text).toContain('"text_delta"');
    controller.abort();
    await control.cleaned;
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(control.aborted).toBe(true);
    expect(
      (await harness.db.select().from(coachMessages).where(eq(coachMessages.threadId, thread.id)))
        .length,
    ).toBe(0);
  });

  it('counts failed turns toward the daily message limit', async () => {
    const model = createFakeCoachClient();
    harness = await createHarness({
      coachAgent: createCoachAgentFromModel(model),
      env: { COACH_DAILY_MESSAGE_LIMIT: '1' },
    });
    const user = await signUp(harness);
    await completeProfileAndConsent(harness, user);
    const thread = await createThread(harness, user);

    model.push({ type: 'refusal' });
    const refused = await sendAndCollect(harness, user.accessToken, thread.id, 'First try');
    expect(refused.events[0]?.type).toBe('error');
    expect(await harness.db.select().from(coachMessages)).toEqual([]);

    const blocked = await sendMessage(harness, user.accessToken, thread.id, 'Second try');
    expect(blocked.status).toBe(429);
    expect((await readJson<ErrorBody>(blocked)).error.code).toBe('rate_limited');
    expect(model.requests).toHaveLength(1);
  });

  it('enforces a per-user daily message limit and resets it on the next local day', async () => {
    const model = createFakeCoachClient();
    harness = await createHarness({
      coachAgent: createCoachAgentFromModel(model),
      env: { COACH_DAILY_MESSAGE_LIMIT: '2' },
      // 10:55Z is 23:55 in Pacific/Auckland, so a short advance crosses local midnight.
      clock: new MutableClock('2026-12-21T10:55:00.000Z'),
    });
    const user = await signUp(harness);
    await completeProfileAndConsent(harness, user);
    const other = await signUp(harness, 'other-limit@example.test');
    await completeProfileAndConsent(harness, other);
    const thread = await createThread(harness, user);
    const otherThread = await createThread(harness, other);

    model.push(
      { type: 'text', text: 'One.' },
      { type: 'text', text: 'Two.' },
      { type: 'text', text: 'Three.' },
    );
    expect(
      (await sendAndCollect(harness, user.accessToken, thread.id, 'First')).events.at(-1)?.type,
    ).toBe('done');
    expect(
      (await sendAndCollect(harness, user.accessToken, thread.id, 'Second')).events.at(-1)?.type,
    ).toBe('done');
    const blocked = await sendMessage(harness, user.accessToken, thread.id, 'Third');
    expect(blocked.status).toBe(429);
    expect((await readJson<ErrorBody>(blocked)).error.code).toBe('rate_limited');
    expect(
      (await harness.db.select().from(coachMessages).where(eq(coachMessages.threadId, thread.id)))
        .length,
    ).toBe(4);
    expect(model.requests).toHaveLength(2);

    const otherResult = await sendAndCollect(harness, other.accessToken, otherThread.id, 'Hi');
    expect(otherResult.events.at(-1)?.type).toBe('done');

    // 10:55Z is 23:55 in Pacific/Auckland; ten minutes later it is the next local day.
    harness.clock.advance(10 * 60 * 1000);
    model.push({ type: 'text', text: 'New day.' });
    const nextDay = await sendAndCollect(harness, user.accessToken, thread.id, 'Next morning');
    expect(nextDay.response.status).toBe(200);
    expect(nextDay.events.at(-1)?.type).toBe('done');
  });
});

describe('coach feature and consent gating', () => {
  let harness: TestHarness | undefined;

  afterEach(async () => {
    await harness?.close().catch(() => undefined);
    harness = undefined;
  });

  it('returns 503 without an AI key, 403 without consent, and 404 for another user', async () => {
    harness = await createHarness();
    const noAiUser = await signUp(harness);
    const noAiThread = await createThread(harness, noAiUser);
    const unavailable = await sendMessage(harness, noAiUser.accessToken, noAiThread.id, 'Hello');
    expect(unavailable.status).toBe(503);
    expect((await readJson<ErrorBody>(unavailable)).error.code).toBe('feature_unavailable');
    await harness.close();

    const model = createFakeCoachClient();
    const withAgent = await createHarness({ coachAgent: createCoachAgentFromModel(model) });
    harness = withAgent;
    const noConsentUser = await signUp(withAgent);
    await completeProfileAndConsent(withAgent, noConsentUser, { consent: false });
    const noConsentThread = await createThread(withAgent, noConsentUser);
    const noConsent = await sendMessage(
      withAgent,
      noConsentUser.accessToken,
      noConsentThread.id,
      'Hello',
    );
    expect(noConsent.status).toBe(403);
    expect((await readJson<ErrorBody>(noConsent)).error.code).toBe('consent_required');
    expect(model.requests).toHaveLength(0);

    await completeProfileAndConsent(withAgent, noConsentUser);
    const invalidBody = await apiRequest(
      withAgent.app,
      `/v1/coach/threads/${noConsentThread.id}/messages`,
      {
        method: 'POST',
        token: noConsentUser.accessToken,
        body: { content: '' },
      },
    );
    expect(invalidBody.status).toBe(400);
    const invalidThread = await sendMessage(
      withAgent,
      noConsentUser.accessToken,
      'not-a-uuid',
      'Hello',
    );
    expect(invalidThread.status).toBe(400);
    const missingThread = await sendMessage(
      withAgent,
      noConsentUser.accessToken,
      uuidv7(),
      'Hello',
    );
    expect(missingThread.status).toBe(404);

    const other = await signUp(withAgent, 'other-gating@example.test');
    await completeProfileAndConsent(withAgent, other);
    const foreignThread = await sendMessage(
      withAgent,
      other.accessToken,
      noConsentThread.id,
      'Hello',
    );
    expect(foreignThread.status).toBe(404);
    const foreignRead = await apiRequest(withAgent.app, `/v1/coach/threads/${noConsentThread.id}`, {
      token: other.accessToken,
    });
    expect(foreignRead.status).toBe(404);
    expect(await withAgent.db.select().from(coachMessages)).toEqual([]);
  });

  it('enables the coach when an Anthropic key is configured', async () => {
    harness = await createHarness({ env: { ANTHROPIC_API_KEY: 'test-key' } });
    const user = await signUp(harness);
    const thread = await createThread(harness, user);
    const response = await sendMessage(harness, user.accessToken, thread.id, 'Hello');
    expect(response.status).toBe(403);
    expect((await readJson<ErrorBody>(response)).error.code).toBe('consent_required');
  });
});

describe('coach data port edge cases', () => {
  let harness: TestHarness | undefined;

  afterEach(async () => {
    await harness?.close().catch(() => undefined);
    harness = undefined;
  });

  it('returns empty reads for a user with no profile, consent, plan, meal plan or list', async () => {
    harness = await createHarness();
    const ghost = uuidv7(harness.clock.now().getTime());
    const ghostPort = createCoachDataPort(harness.db, ghost, harness.clock.now);
    await expect(ghostPort.getProfileAndGoal()).resolves.toEqual({ profile: null, goal: null });
    await expect(ghostPort.getActivePlan()).resolves.toBeNull();
    await expect(ghostPort.getMealPlan()).resolves.toBeNull();
    await expect(ghostPort.getGroceryList()).resolves.toBeNull();
    await expect(ghostPort.getPantry()).resolves.toEqual([]);
    await expect(
      ghostPort.getNutritionTargets({ from: '2026-12-21', to: '2026-12-21' }),
    ).rejects.toThrow('Profile is missing');

    const user = await signUp(harness);
    const profileResponse = await apiRequest(harness.app, '/v1/me', {
      method: 'PATCH',
      token: user.accessToken,
      body: { birthYear: 1990, sex: 'female', heightCm: 168, weightKg: 65 },
    });
    expect(profileResponse.status).toBe(200);
    const port = createCoachDataPort(harness.db, user.userId, harness.clock.now);
    const profileAndGoal = await port.getProfileAndGoal();
    expect(profileAndGoal.profile).not.toBeNull();
    expect(profileAndGoal.goal).toBeNull();
    await expect(port.listWorkouts()).resolves.toEqual([]);
    await expect(port.listWorkouts({ from: '2026-12-14', to: '2026-12-21' })).resolves.toEqual([]);
    await expect(port.listWorkouts({ limit: 3 })).resolves.toEqual([]);
    const summary = await port.getTrainingSummary({ from: '2026-12-20', to: '2026-12-21' });
    expect(summary).toMatchObject({
      from: '2026-12-20',
      to: '2026-12-21',
      dailyLoads: [
        { date: '2026-12-20', load: 0 },
        { date: '2026-12-21', load: 0 },
      ],
      readiness: { status: 'insufficient_data' },
    });
    const recovery = await port.getRecoveryTrend({ from: '2026-12-20', to: '2026-12-21' });
    expect(recovery.map((day) => day.date)).toEqual(['2026-12-20', '2026-12-21']);
    const targets = await port.getNutritionTargets({ from: '2026-12-21', to: '2026-12-21' });
    expect(targets).toHaveLength(1);
    expect(targets[0]?.date).toBe('2026-12-21');
    await expect(port.getActivePlan()).resolves.toBeNull();
    await expect(port.getMealPlan()).resolves.toBeNull();
    await expect(port.getGroceryList()).resolves.toBeNull();
    await expect(port.getPantry()).resolves.toEqual([]);
    await expect(port.listRecipes()).resolves.toBeInstanceOf(Array);
    const draft = {
      kind: 'grocery_list' as const,
      payload: { id: uuidv7(), userId: user.userId, title: 'List', items: [] },
      summary: 'A grocery list',
    };
    const proposal = await port.createProposal(draft);
    expect(proposal).toMatchObject({
      userId: user.userId,
      kind: 'grocery_list',
      summary: 'A grocery list',
      status: 'pending',
      createdBy: 'coach',
    });
  });
});

interface StallingControl {
  agent: CoachAgent;
  aborted: boolean;
  cleaned: Promise<void>;
}

/**
 * First turn yields one text delta and then waits for the abort signal without finishing; later
 * turns answer normally so a test can prove the disconnected turn stored nothing.
 */
function createStallingAgent(): StallingControl {
  let turns = 0;
  const control: StallingControl = {
    agent: {
      model: 'stalling-model',
      effort: 'low',
      stream(input) {
        turns += 1;
        const history = input.conversation?.messages ?? [];
        if (turns > 1) {
          return {
            events: (async function* () {
              await Promise.resolve();
              yield { type: 'text_delta', delta: 'Finished' };
              yield { type: 'done', messageId: uuidv7() };
            })(),
            conversation: Promise.resolve({
              messages: [
                ...history,
                { role: 'user', content: [{ type: 'text', text: input.message }] },
                { role: 'assistant', content: [{ type: 'text', text: 'Finished' }] },
              ],
            } satisfies CoachConversation),
          };
        }
        let resolveCleaned: () => void = () => undefined;
        control.cleaned = new Promise<void>((resolve) => {
          resolveCleaned = resolve;
        });
        return {
          events: (async function* () {
            try {
              yield { type: 'text_delta', delta: 'Starting' };
              await new Promise<void>((resolve) => {
                if (input.signal?.aborted === true) {
                  control.aborted = true;
                  resolve();
                  return;
                }
                input.signal?.addEventListener(
                  'abort',
                  () => {
                    control.aborted = true;
                    resolve();
                  },
                  { once: true },
                );
              });
            } finally {
              resolveCleaned();
            }
          })(),
          conversation: new Promise<CoachConversation>(() => undefined),
        };
      },
    },
    aborted: false,
    cleaned: Promise.resolve(),
  };
  return control;
}
