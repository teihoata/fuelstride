import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { createCoachTools } from '@fuelstride/ai';
import { RefuelGuidanceSchema, type RefuelGuidance, type Workout } from '@fuelstride/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createCoachDataPort } from '../src/ai/coachDataPort.js';
import { uuidv7 } from '../src/crypto.js';
import { mealPlans } from '../src/db/schema.js';
import { SEED_RECIPE_LIBRARY } from '../src/jobs/meals/library.js';
import { seedRecipeLibrary } from '../src/jobs/meals/seed.js';
import {
  apiRequest,
  createHarness,
  MutableClock,
  readJson,
  signUp,
  type SignedUpUser,
  type TestHarness,
} from './harness.js';
import { makeWorkout } from './health-fixtures.js';

/** 5:10 pm on Wednesday 23/12/2026 in Auckland: ten minutes after the run below ends. */
const NOW = '2026-12-23T04:10:00.000Z';
const TODAY = '2026-12-23';
const RUN: Partial<Workout> = {
  source: 'apple_health',
  startTime: '2026-12-23T03:00:00Z',
  endTime: '2026-12-23T04:00:00Z',
  durationS: 3600,
  rpe: 8,
};

describe('refuel guidance', () => {
  let harness: TestHarness;
  let user: SignedUpUser;

  beforeEach(async () => {
    harness = await createHarness({ clock: new MutableClock(NOW) });
    user = await signUp(harness);
  });

  afterEach(async () => {
    await harness.close();
  });

  async function send(method: string, path: string, body?: unknown, status = 200) {
    const response = await apiRequest(harness.app, path, {
      method,
      token: user.accessToken,
      ...(body === undefined ? {} : { body }),
    });
    expect(response.status).toBe(status);
    return readJson(response);
  }

  async function completeProfile(birthYear = 1990) {
    await send('PATCH', '/v1/me', { birthYear, sex: 'male', heightCm: 180, weightKg: 70 });
  }

  async function record(overrides: Partial<Workout> = {}, n = 1) {
    const workout = makeWorkout(user.userId, {
      ...RUN,
      sourceRecordId: `w-${String(n)}`,
      ...overrides,
      n,
    });
    await send('POST', '/v1/ingest/batch', { workouts: [workout], samples: [], sleep: [] });
  }

  async function refuel(): Promise<RefuelGuidance | null> {
    const response = await apiRequest(harness.app, '/v1/nutrition/refuel', {
      token: user.accessToken,
    });
    if (response.status === 404) return null;
    expect(response.status).toBe(200);
    return RefuelGuidanceSchema.parse(await readJson(response));
  }

  async function planDinner(servings: number): Promise<string> {
    await seedRecipeLibrary(harness.db, harness.clock.now());
    const recipe = SEED_RECIPE_LIBRARY.toSorted(
      (a, b) => b.perServing.carbsG - a.perServing.carbsG,
    )[0];
    if (recipe === undefined) throw new Error('The recipe library is empty');
    const at = harness.clock.now();
    await harness.db.insert(mealPlans).values({
      id: uuidv7(at.getTime()),
      userId: user.userId,
      weekStart: '2026-12-21',
      status: 'active',
      days: [{ date: TODAY, meals: [{ slot: 'dinner', recipeId: recipe.id, servings }] }],
      createdAt: at,
      updatedAt: at,
    });
    return recipe.title;
  }

  async function coach(): Promise<unknown> {
    const tool = createCoachTools({
      port: createCoachDataPort(harness.db, user.userId, harness.clock.now),
      today: TODAY,
      timeZone: 'Pacific/Auckland',
      newId: () => 'unused',
      emit: () => undefined,
    }).find((item) => item.name === 'get_refuel');
    if (tool === undefined) throw new Error('No get_refuel tool');
    return (JSON.parse(await tool.run({})) as { refuel: unknown }).refuel;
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
    const result = await client.callTool({ name: 'get_refuel', arguments: {} });
    await client.close();
    const text = (result.content as { text: string }[])[0]?.text ?? '';
    return { isError: result.isError === true, text };
  }

  it('is not found with no workout, and again once the window has closed', async () => {
    await completeProfile();
    expect(await refuel()).toBeNull();
    // Finished 1 h 50 min ago.
    await record({ startTime: '2026-12-23T01:20:00Z', endTime: '2026-12-23T02:20:00Z' });
    expect(await refuel()).not.toBeNull();
    harness.clock.advance(10 * 60_000);
    expect(await refuel()).toBeNull();
  });

  it('gives amounts for an unplanned workout, with no plan and no meals', async () => {
    await completeProfile();
    await record();
    expect(await refuel()).toMatchObject({
      sport: 'run',
      durationMin: 60,
      effort: 'hard',
      eatBy: '2026-12-23T06:00:00.000Z',
      amounts: { carbsG: 70, proteinG: 20, fluidMl: 700 },
      weightKnown: true,
      nextMealCovers: false,
    });
  });

  it('works without a complete profile and says the weight is not known', async () => {
    await record();
    expect(await refuel()).toMatchObject({ weightKnown: false, amounts: { carbsG: 65 } });
  });

  it('gives nobody under 18 any guidance', async () => {
    await completeProfile(2010);
    await record();
    expect(await refuel()).toBeNull();
  });

  it('points at the planned dinner when it covers it, counting the servings', async () => {
    await completeProfile();
    await record();
    const title = await planDinner(3);
    expect(await refuel()).toMatchObject({
      nextMeal: { slot: 'dinner', title, servings: 3 },
      nextMealCovers: true,
    });
  });

  it('says when the planned dinner falls short', async () => {
    await completeProfile();
    await record();
    await planDinner(0.25);
    expect(await refuel()).toMatchObject({ nextMeal: { slot: 'dinner' }, nextMealCovers: false });
  });

  it('gives the coach and an agent the same numbers as the app', async () => {
    await completeProfile();
    await send('PUT', '/v1/me/consent', { aiProcessing: true, aiSources: ['apple_health'] });
    await record();
    const shown = await refuel();
    expect(await coach()).toMatchObject({ ...shown, eatByLocal: '19:00' });
    const agent = await mcp(['read:nutrition', 'read:training']);
    expect(JSON.parse(agent.text)).toMatchObject({ refuel: { ...shown, eatByLocal: '19:00' } });
  });

  it('needs both scopes, because it names the workout', async () => {
    for (const scope of ['read:nutrition', 'read:training']) {
      expect((await mcp([scope])).isError).toBe(true);
    }
  });

  it('never tells the coach or an agent about a Strava workout', async () => {
    await completeProfile();
    await send('PUT', '/v1/me/consent', { aiProcessing: true, aiSources: ['apple_health'] });
    await record({ source: 'strava' });
    expect(await refuel()).not.toBeNull();
    expect(await coach()).toBeNull();
    const agent = await mcp(['read:nutrition', 'read:training']);
    expect(JSON.parse(agent.text)).toMatchObject({ refuel: null });
  });
});
