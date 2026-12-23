/** The same main reads for people with less, or narrower, data than the half-year runner. */
import type { DailySummary, NutritionTargets, Workout } from '@fuelstride/core';
import { afterAll, describe, expect, it } from 'vitest';

import { createCoachDataPort } from '../../src/ai/coachDataPort.js';
import { createWorld, TODAY, type World, type WorldOptions } from '../realistic/world.js';

const worlds: World[] = [];

async function world(options: WorldOptions): Promise<World> {
  const created = await createWorld(options);
  worlds.push(created);
  return created;
}

async function reads(current: World) {
  const workouts = await current.get<{ items: Workout[] }>('/v1/workouts?limit=100');
  const daily = await current.get<{ days: DailySummary[] }>(
    `/v1/daily?from=2026-12-01&to=${TODAY}`,
  );
  const insights = await current.get<{ averageWeeklyLoad: number; weeks: unknown[] }>(
    '/v1/insights/training',
  );
  const { targets } = await current.get<{ targets: NutritionTargets[] }>(
    `/v1/nutrition/targets?from=${TODAY}&to=${TODAY}`,
  );
  return { workouts: workouts.items, days: daily.days, insights, targets };
}

function sessionCount(current: World): number {
  return current.person.days.flatMap((day) => day.sessions).length;
}

afterAll(async () => {
  for (const current of worlds) await current.close();
});

describe('other people', () => {
  it('gives a new person empty lists, no scores and rest-day food', async () => {
    const seen = await reads(await world({ days: 0, garmin: false, appleHealth: false }));
    expect(seen.workouts).toEqual([]);
    expect(seen.days.filter((day) => day.readiness?.status === 'ok')).toEqual([]);
    expect(seen.insights).toMatchObject({ averageWeeklyLoad: 0, weeks: [] });
    expect(seen.targets[0]?.dayType).toBe('rest');
  }, 120_000);

  it('does not average two weeks of history over half weeks', async () => {
    const current = await world({ days: 14 });
    const seen = await reads(current);
    expect(seen.workouts).toHaveLength(sessionCount(current));
    // 14 days from a Thursday hold one whole week: Monday 14/12 to Sunday 20/12.
    const whole = seen.days.filter((day) => day.date >= '2026-12-14' && day.date <= '2026-12-20');
    expect(seen.insights.averageWeeklyLoad).toBeCloseTo(
      whole.reduce((total, day) => total + day.load, 0),
      6,
    );
  }, 120_000);

  it('works from Apple Health alone', async () => {
    const current = await world({ days: 60, garmin: false });
    const seen = await reads(current);
    expect(seen.workouts).toHaveLength(sessionCount(current));
    expect(seen.workouts.every((workout) => workout.source === 'apple_health')).toBe(true);
    expect(seen.days.at(-1)?.readiness?.status).toBe('ok');
    expect(seen.days.at(-1)?.sleepS).toBeGreaterThan(20_000);
  }, 120_000);

  it('keeps Garmin data from AI when it is not shared, and still shows it', async () => {
    const current = await world({ days: 60, aiSources: ['apple_health'] });
    const seen = await reads(current);
    expect(seen.workouts.every((workout) => workout.source === 'garmin')).toBe(true);
    const port = createCoachDataPort(current.harness.db, current.user.userId, current.clock.now);
    const shared = await port.listWorkouts({ from: '2026-12-01', to: TODAY });
    expect(shared.length).toBeGreaterThan(0);
    expect(shared.every((workout) => workout.source === 'apple_health')).toBe(true);
  }, 120_000);
});
