import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { createCoachTools } from '@fuelstride/ai';
import {
  WeeklyReviewSchema,
  addDays,
  trainingPlanExample,
  type PlannedWorkout,
  type TrainingPlan,
  type WeeklyReview,
} from '@fuelstride/core';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createCoachDataPort } from '../src/ai/coachDataPort.js';
import { uuidv7 } from '../src/crypto.js';
import { groceryItems, groceryLists, mealPlans, trainingPlans } from '../src/db/schema.js';
import { insertTrainingPlan } from '../src/jobs/plans/store.js';
import {
  apiRequest,
  createHarness,
  GOAL_BODY,
  MutableClock,
  readJson,
  signUp,
  type SignedUpUser,
  type TestHarness,
} from './harness.js';
import { ingestOk, makeSample, makeSleep, makeWorkout } from './health-fixtures.js';

/** 9 am on Monday 21/12/2026 in Auckland: the week of 14/12 has just ended. */
const MONDAY = '2026-12-20T20:00:00.000Z';
const WEEK = '2026-12-14';
const DAY_MS = 86_400_000;
const PATH = '/v1/insights/weekly-review';

describe('weekly review', () => {
  let harness: TestHarness;
  let user: SignedUpUser;
  let n = 0;

  beforeEach(async () => {
    n = 0;
    // The person joined on Wednesday 09/12, before the week reviewed.
    harness = await createHarness({
      clock: new MutableClock(Date.parse(MONDAY) - 12 * DAY_MS),
    });
    user = await signUp(harness);
    harness.clock.set(Date.parse(MONDAY));
    user = { ...user, ...(await freshToken()) };
  });

  afterEach(async () => {
    await harness.close();
  });

  /** The first access token has expired by the Monday. */
  async function freshToken(): Promise<{ accessToken: string }> {
    const response = await apiRequest(harness.app, '/v1/auth/refresh', {
      method: 'POST',
      body: { refreshToken: user.refreshToken },
    });
    expect(response.status).toBe(200);
    return readJson(response);
  }

  async function send(method: string, path: string, body?: unknown, status = 200) {
    const response = await apiRequest(harness.app, path, {
      method,
      token: user.accessToken,
      ...(body === undefined ? {} : { body }),
    });
    expect(response.status).toBe(status);
    return readJson(response);
  }

  async function review(weekStart?: string): Promise<WeeklyReview> {
    const query = weekStart === undefined ? '' : `?weekStart=${weekStart}`;
    return WeeklyReviewSchema.parse(await send('GET', `${PATH}${query}`));
  }

  /** An hour's run at 5 pm on each date. */
  async function run(dates: string[], source: 'apple_health' | 'strava' = 'apple_health') {
    await ingestOk(harness, user.accessToken, {
      workouts: dates.map((date) => {
        n += 1;
        return makeWorkout(user.userId, {
          n,
          source,
          sourceRecordId: `run-${String(n)}`,
          startTime: `${date}T04:00:00Z`,
          endTime: `${date}T05:00:00Z`,
          durationS: 3600,
          rpe: 5,
        });
      }),
    });
  }

  async function weigh(date: string, value: number) {
    n += 1;
    const at = `${date}T18:00:00Z`;
    await ingestOk(harness, user.accessToken, {
      samples: [
        makeSample(user.userId, {
          n,
          source: 'apple_health',
          sourceRecordId: `kg-${String(n)}`,
          type: 'weight_kg',
          value,
          startTime: at,
          endTime: at,
        }),
      ],
    });
  }

  async function plan(
    dates: string[],
    accepted: string,
    status: TrainingPlan['status'] = 'active',
  ) {
    const goal = (await send('POST', '/v1/goals', GOAL_BODY, 201)) as { id: string };
    const at = new Date(accepted);
    const id = uuidv7(at.getTime());
    const template = trainingPlanExample.weeks[0]?.days[0];
    if (template === undefined) throw new Error('The example plan has no session');
    const sessions = dates.map((date): PlannedWorkout => {
      return { ...template, id: uuidv7(at.getTime()), date, status: 'planned' };
    });
    await insertTrainingPlan(
      harness.db,
      {
        ...trainingPlanExample,
        id,
        userId: user.userId,
        goalId: goal.id,
        startDate: WEEK,
        weeks: [{ index: 1, focus: 'Base', plannedLoad: 200, days: sessions }],
      },
      status,
      at,
    );
    return { id, sessions };
  }

  async function meals(weekStart: string, status: 'active' | 'archived' = 'active') {
    const at = harness.clock.now();
    const id = uuidv7(at.getTime());
    await harness.db.insert(mealPlans).values({
      id,
      userId: user.userId,
      weekStart,
      status,
      days: Array.from({ length: 7 }, (_, index) => ({
        date: addDays(weekStart, index),
        meals: [{ slot: 'dinner' as const, recipeId: uuidv7(at.getTime()), servings: 1 }],
      })),
      createdAt: at,
      updatedAt: at,
    });
    return id;
  }

  it('reviews the week that has just ended, against the plan', async () => {
    await plan(['2026-12-15', '2026-12-17', '2026-12-22'], '2026-12-10T00:00:00Z');
    await run(['2026-12-15', '2026-12-17']);
    const result = await review();
    expect(result).toMatchObject({
      weekStart: WEEK,
      weekEnd: '2026-12-20',
      previousWeekStart: '2026-12-07',
      quiet: false,
      training: { plannedSessions: 2, doneSessions: 2, recordedSessions: 2, minutes: 120 },
      suggestion: { action: 'plan_meals', weekStart: '2026-12-21' },
    });
    expect(result.findings[0]?.rule).toBe('all_sessions_done');
    expect(result.nextWeekStart).toBeUndefined();
  });

  it('changes over at midnight on Sunday where the person is', async () => {
    harness.clock.set(Date.parse('2026-12-20T10:59:00Z'));
    expect((await review()).weekStart).toBe('2026-12-07');
    harness.clock.set(Date.parse('2026-12-20T11:01:00Z'));
    user = { ...user, ...(await freshToken()) };
    expect((await review()).weekStart).toBe(WEEK);
  });

  it('reaches past weeks, back to the first record or the account', async () => {
    expect((await review('2026-12-07')).previousWeekStart).toBeUndefined();
    await run(['2026-11-25']);
    const past = await review('2026-12-07');
    expect(past).toMatchObject({ previousWeekStart: '2026-11-30', nextWeekStart: WEEK });
    expect(past.suggestion).toBeUndefined();
    await send('GET', `${PATH}?weekStart=2026-11-23`);
    await send('GET', `${PATH}?weekStart=2026-11-16`, undefined, 404);
  });

  it('has none for a week still going, and refuses a day that is not a Monday', async () => {
    await send('GET', `${PATH}?weekStart=2026-12-21`, undefined, 404);
    await send('GET', `${PATH}?weekStart=2026-12-15`, undefined, 400);
  });

  it('has none for someone who joined this week', async () => {
    const response = await apiRequest(harness.app, PATH, {
      token: (await signUp(harness, 'new@example.test')).accessToken,
    });
    expect(response.status).toBe(404);
  });

  it('is quiet with no data', async () => {
    const result = await review();
    expect(result).toMatchObject({ quiet: true, loadWeeks: [], readinessDays: [] });
    expect(result.findings.map((finding) => finding.rule)).toEqual(['quiet_week']);
  });

  it('counts only sessions from the plan in force that day', async () => {
    // Stopped on Wednesday 16/12, so what it held for later was never asked for.
    const old = await plan(
      ['2026-12-14', '2026-12-15', '2026-12-18'],
      '2026-12-10T00:00:00Z',
      'archived',
    );
    await harness.db
      .update(trainingPlans)
      .set({ updatedAt: new Date('2026-12-16T00:00:00Z') })
      .where(eq(trainingPlans.id, old.id));
    // The new one was accepted that day, so its Monday had already gone.
    await plan(['2026-12-14', '2026-12-19'], '2026-12-16T00:00:00Z');
    expect((await review()).training.plannedSessions).toBe(3);
  });

  it('gives the weight trend only when both weeks were measured', async () => {
    await weigh('2026-12-16', 71.4);
    expect((await review()).weight).toBeUndefined();
    await weigh('2026-12-10', 72);
    expect((await review()).weight).toEqual({ weightKg: 71.4, changeKg: -0.6 });
  });

  it('averages readiness over the days that have a score', async () => {
    const nights = Array.from({ length: 24 }, (_, index) => addDays('2026-11-26', index));
    await ingestOk(harness, user.accessToken, {
      sleep: nights.map((date, index) =>
        makeSleep(user.userId, {
          n: 500 + index,
          sourceRecordId: `night-${String(index)}`,
          startTime: `${date}T10:00:00Z`,
          endTime: `${date}T18:00:00Z`,
        }),
      ),
    });
    const result = await review();
    expect(result.quiet).toBe(false);
    expect(result.readiness?.days).toBe(result.readinessDays.length);
    expect(result.readinessDays.length).toBeGreaterThanOrEqual(6);
  });

  it('counts archived meals of the week and prices its list, until a receipt says more', async () => {
    const mealPlanId = await meals(WEEK, 'archived');
    await meals('2026-12-21');
    const at = new Date('2026-12-12T00:00:00Z');
    const listId = uuidv7(at.getTime());
    await harness.db.insert(groceryLists).values({
      id: listId,
      userId: user.userId,
      mealPlanId,
      title: 'Week',
      createdAt: at,
      updatedAt: at,
    });
    await harness.db.insert(groceryItems).values(
      ['Rolled oats', 'Dragon fruit'].map((name, position) => ({
        id: uuidv7(at.getTime()),
        listId,
        position,
        name,
        quantity: 1000,
        unit: 'g' as const,
        grams: 1000,
        aisle: 'pantry' as const,
      })),
    );
    const price = {
      name: 'Rolled oats',
      retailer: 'new_world',
      packSize: 1000,
      packUnit: 'g',
      priceCents: 549,
      unitPriceCents: 549,
      unitPriceBasis: 'kg',
      isSpecial: false,
    };
    await send('POST', '/v1/prices', { ...price, observedAt: '2026-12-10T00:00:00Z' }, 201);
    const estimated = await review();
    expect(estimated.meals).toEqual({ plannedMeals: 7, plannedDays: 7 });
    expect(estimated.groceries).toEqual({ basis: 'estimate', cents: 549, unpricedItems: 1 });
    expect(estimated.suggestion?.action).toBe('ask_coach');

    await send('PATCH', '/v1/me', { weeklyGroceryBudgetCents: 18000 });
    const line = { ...price, origin: 'receipt', observedAt: '2026-12-19T00:00:00Z' };
    await send('POST', '/v1/prices', { ...line, priceCents: 700 }, 201);
    await send('POST', '/v1/prices', { ...line, name: 'Milk', priceCents: 450 }, 201);
    expect((await review()).groceries).toEqual({
      basis: 'receipts',
      cents: 1150,
      unpricedItems: 0,
      budgetCents: 18000,
    });
  });

  async function coach(): Promise<WeeklyReview | null> {
    const tool = createCoachTools({
      port: createCoachDataPort(harness.db, user.userId, harness.clock.now),
      today: '2026-12-21',
      timeZone: 'Pacific/Auckland',
      newId: () => 'unused',
      emit: () => undefined,
    }).find((item) => item.name === 'get_weekly_review');
    if (tool === undefined) throw new Error('No get_weekly_review tool');
    return (JSON.parse(await tool.run({})) as { review: WeeklyReview | null }).review;
  }

  async function mcp(scopes: string[]) {
    const token = (await send('POST', '/v1/access-tokens', { name: 'Agent', scopes }, 201)) as {
      secret: string;
    };
    const client = new Client({ name: 'test-agent', version: '1.0.0' });
    await client.connect(
      new StreamableHTTPClientTransport(new URL('http://api.test/mcp'), {
        fetch: (url, init) => Promise.resolve(harness.app.request(url.toString(), init)),
        requestInit: { headers: { Authorization: `Bearer ${token.secret}` } },
      }),
    );
    const result = await client.callTool({ name: 'get_weekly_review', arguments: {} });
    await client.close();
    const text = (result.content as { text: string }[])[0]?.text ?? '';
    return { isError: result.isError === true, text };
  }

  const ALL_SCOPES = ['read:training', 'read:recovery', 'read:nutrition', 'read:grocery'];

  it('gives the coach and an agent the same review as the app', async () => {
    await send('PUT', '/v1/me/consent', { aiProcessing: true, aiSources: ['apple_health'] });
    await run(['2026-12-15', '2026-12-17']);
    const shown = await review();
    expect(await coach()).toEqual(shown);
    expect(JSON.parse((await mcp(ALL_SCOPES)).text)).toMatchObject({ review: shown });
  });

  it('needs every scope it draws on', async () => {
    for (const left of ALL_SCOPES) {
      const scopes = ALL_SCOPES.filter((scope) => scope !== left);
      expect((await mcp(scopes)).isError).toBe(true);
    }
  });

  it('never counts a Strava workout for the coach or an agent', async () => {
    await send('PUT', '/v1/me/consent', { aiProcessing: true, aiSources: ['apple_health'] });
    await run(['2026-12-16'], 'strava');
    expect((await review()).training.recordedSessions).toBe(1);
    expect((await coach())?.training.recordedSessions).toBe(0);
    const agent = JSON.parse((await mcp(ALL_SCOPES)).text) as { review: WeeklyReview };
    expect(agent.review.training).toMatchObject({ recordedSessions: 0, load: 0 });
  });
});
