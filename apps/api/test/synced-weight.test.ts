import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { addDays, type NutritionTargets, type SourceId } from '@fuelstride/core';
import { createCoachTools } from '@fuelstride/ai';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createCoachDataPort } from '../src/ai/coachDataPort.js';
import { profiles } from '../src/db/schema.js';
import {
  apiRequest,
  createHarness,
  MutableClock,
  readJson,
  signUp,
  type SignedUpUser,
  type TestHarness,
} from './harness.js';
import { makeSample, makeWorkout } from './health-fixtures.js';

/** 9 pm on 23/12/2026 in Auckland. */
const NOW = '2026-12-23T08:00:00.000Z';
const TODAY = '2026-12-23';

describe('synced weight and days without a plan', () => {
  let harness: TestHarness;
  let user: SignedUpUser;
  let next = 0;

  beforeEach(async () => {
    harness = await createHarness({ clock: new MutableClock(Date.parse(NOW)) });
    user = await signUp(harness);
  });

  afterEach(async () => {
    await harness.close().catch(() => undefined);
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

  async function setUp(weightKg: number | undefined, aiSources: SourceId[] = ['apple_health']) {
    await send('PATCH', '/v1/me', {
      birthYear: 1990,
      sex: 'female',
      heightCm: 168,
      ...(weightKg === undefined ? {} : { weightKg }),
    });
    await send('PUT', '/v1/me/consent', { aiProcessing: true, aiSources });
  }

  async function weighIn(source: SourceId, daysAgo: number, kg: number) {
    next += 1;
    const at = `${addDays(TODAY, -daysAgo - 1)}T18:00:00.000Z`;
    const sample = makeSample(user.userId, {
      n: next,
      source,
      sourceRecordId: `weight-${String(next)}`,
      type: 'weight_kg',
      value: kg,
      startTime: at,
      endTime: at,
    });
    await send('POST', '/v1/ingest/batch', { workouts: [], samples: [sample], sleep: [] });
  }

  async function appTargets(from = TODAY, to = TODAY) {
    const body = (await send('GET', `/v1/nutrition/targets?from=${from}&to=${to}`)) as {
      targets: NutritionTargets[];
    };
    return body.targets;
  }

  /** Resting energy (Mifflin-St Jeor, female, 168 cm, 36 years) plus 30% for daily life. */
  const baseKJ = (kg: number) => (10 * kg + 6.25 * 168 - 5 * 36 - 161) * 4.184 * 1.3;

  async function mcp(name: string): Promise<Record<string, unknown>> {
    const token = (await send(
      'POST',
      '/v1/access-tokens',
      { name: 'Agent', scopes: ['read:training', 'read:nutrition'] },
      201,
    )) as { secret: string };
    const client = new Client({ name: 'test-agent', version: '1.0.0' });
    await client.connect(
      new StreamableHTTPClientTransport(new URL('http://api.test/mcp'), {
        fetch: (url, init) => Promise.resolve(harness.app.request(url.toString(), init)),
        requestInit: { headers: { Authorization: `Bearer ${token.secret}` } },
      }),
    );
    const result = await client.callTool({ name, arguments: {} });
    await client.close();
    const content = result.content as { text: string }[];
    return JSON.parse(content[0]?.text ?? '') as Record<string, unknown>;
  }

  async function coach(name: string): Promise<Record<string, unknown>> {
    const port = createCoachDataPort(harness.db, user.userId, harness.clock.now);
    const tools = createCoachTools({
      port,
      today: TODAY,
      timeZone: 'Pacific/Auckland',
      newId: () => 'unused',
      emit: () => undefined,
    });
    const tool = tools.find((item) => item.name === name);
    if (tool === undefined) throw new Error(`No tool ${name}`);
    const result = await tool.run({});
    return JSON.parse(result) as Record<string, unknown>;
  }

  const first = (value: unknown) => (value as NutritionTargets[])[0];

  it('asks for a weight when there is neither a reading nor a profile weight', async () => {
    await setUp(undefined);
    await send('GET', `/v1/nutrition/targets?from=${TODAY}&to=${TODAY}`, undefined, 400);
  });

  it('works out targets from a synced weight when the profile has none', async () => {
    await setUp(undefined);
    await weighIn('apple_health', 1, 70);
    expect((await appTargets())[0]?.energyKJ).toBeCloseTo(baseKJ(70), -1);
  });

  it('uses the profile weight with nothing synced, and with only an old reading', async () => {
    await setUp(70);
    expect((await appTargets())[0]?.energyKJ).toBeCloseTo(baseKJ(70), -1);
    await weighIn('apple_health', 45, 64);
    expect((await appTargets())[0]?.energyKJ).toBeCloseTo(baseKJ(70), -1);
  });

  it('gives the app, coach and MCP the synced weight, and leaves the profile alone', async () => {
    await setUp(70);
    await weighIn('apple_health', 1, 66);
    await weighIn('apple_health', 2, 66);
    await weighIn('apple_health', 3, 95);
    for (const target of [
      (await appTargets())[0],
      first((await coach('get_nutrition_targets')).targets),
      first((await mcp('get_nutrition_targets')).targets),
    ]) {
      expect(target?.energyKJ).toBeCloseTo(baseKJ(66), -1);
    }
    const { profile } = (await coach('get_profile_and_goal')) as { profile: { weightKg: number } };
    expect(profile.weightKg).toBe(66);
    const rows = await harness.db.select({ weightKg: profiles.weightKg }).from(profiles);
    expect(rows[0]?.weightKg).toBe(70);
  });

  it('never lets a source not shared with AI show through coach or MCP targets', async () => {
    await setUp(70, ['apple_health']);
    await weighIn('withings', 1, 64);
    expect((await appTargets())[0]?.energyKJ).toBeCloseTo(baseKJ(64), -1);
    const coached = first((await coach('get_nutrition_targets')).targets);
    expect(coached?.energyKJ).toBeCloseTo(baseKJ(70), -1);
    const agent = first((await mcp('get_nutrition_targets')).targets);
    expect(agent?.energyKJ).toBeCloseTo(baseKJ(70), -1);
    const { profile } = (await coach('get_profile_and_goal')) as { profile: { weightKg: number } };
    expect(profile.weightKg).toBe(70);
  });

  it('keeps Garmin weight out of MCP while the coach may use it', async () => {
    await setUp(70, ['garmin']);
    await weighIn('garmin', 1, 64);
    const coached = first((await coach('get_nutrition_targets')).targets);
    expect(coached?.energyKJ).toBeCloseTo(baseKJ(64), -1);
    const agent = first((await mcp('get_nutrition_targets')).targets);
    expect(agent?.energyKJ).toBeCloseTo(baseKJ(70), -1);
  });

  it('says "No plan" to the coach and MCP, never rest', async () => {
    await setUp(70);
    for (const answer of [
      await coach('get_nutrition_targets'),
      await mcp('get_nutrition_targets'),
    ]) {
      expect(first(answer.targets)?.dayType).toBe('no_plan');
      expect(JSON.stringify(answer)).not.toContain('"rest"');
      expect(answer.note).toMatch(/^No plan\b/);
    }
    for (const answer of [await coach('get_active_plan'), await mcp('get_active_plan')]) {
      expect(answer.activePlan).toBeNull();
      expect(answer.note).toMatch(/^No plan\b/);
    }
    // The contract the installed apps decode is unchanged.
    expect((await appTargets())[0]?.dayType).toBe('rest');
  });

  it('keeps the type of a day with a recorded workout when there is no plan', async () => {
    await setUp(70);
    const workout = makeWorkout(user.userId, {
      n: 1,
      source: 'apple_health',
      sourceRecordId: 'run-1',
      startTime: '2026-12-22T18:00:00.000Z',
      endTime: '2026-12-22T18:45:00.000Z',
    });
    await send('POST', '/v1/ingest/batch', { workouts: [workout], samples: [], sleep: [] });
    const coached = first((await coach('get_nutrition_targets')).targets);
    expect(coached?.dayType).not.toBe('no_plan');
    expect(coached?.dayType).not.toBe('rest');
  });
});
