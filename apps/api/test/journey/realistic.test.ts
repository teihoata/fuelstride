/**
 * Every main job, start to finish, for an invented runner with half a year of data. Expected values
 * are worked out here from the person, not read back from the code under test.
 */
import {
  addDays,
  eachLocalDate,
  localDateInTimeZone,
  weekdayMondayZero,
  type DailySummary,
  type Goal,
  type GroceryList,
  type MealPlan,
  type NutritionTargets,
  type Proposal,
  type Recipe,
  type TrainingPlan,
  type Workout,
} from '@fuelstride/core';
import type { MealPlanDraft, TrainingPlanDraft } from '@fuelstride/ai';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createCoachDataPort } from '../../src/ai/coachDataPort.js';
import { PERSON_TIME_ZONE, STORY, type Session } from '../realistic/person.js';
import { createWorld, TODAY, type World } from '../realistic/world.js';

/** Monday of the week that holds `date`. */
const monday = (date: string) => addDays(date, -weekdayMondayZero(date));
const localDate = (instant: string) => localDateInTimeZone(instant, PERSON_TIME_ZONE);
const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

/** Resting energy by Mifflin-St Jeor (168 cm, 37 years, female) plus 30% for daily life. */
const baseKJ = (kg: number) => (10 * kg + 6.25 * 168 - 5 * 37 - 161) * 4.184 * 1.3;

/** Their scales, not their typed 63 kg: the middle one of the last seven weigh-ins. */
function syncedWeightKg(world: World): number {
  const last = world.person.days.flatMap((day) => day.weightKg ?? []).slice(-7);
  return last.sort((a, b) => a - b)[3] ?? Number.NaN;
}

interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

async function allWorkouts(world: World): Promise<Workout[]> {
  const items: Workout[] = [];
  let cursor: string | null = null;
  do {
    const page: Page<Workout> = await world.get(
      `/v1/workouts${cursor === null ? '' : `?cursor=${cursor}`}`,
    );
    items.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor !== null);
  return items;
}

function sessions(world: World): Session[] {
  return world.person.days.flatMap((day) => day.sessions);
}

describe('half a year from Garmin and Apple Health', () => {
  let world: World;

  beforeAll(async () => {
    world = await createWorld();
  }, 120_000);
  afterAll(async () => {
    await world.close();
  });

  it('lists each session once, newest first, however many sources sent it', async () => {
    const served = await allWorkouts(world);
    expect(served).toHaveLength(sessions(world).length);
    expect(served.every((workout) => workout.source === 'garmin')).toBe(true);
    const starts = served.map((workout) => workout.startTime);
    expect(starts).toEqual([...starts].sort().reverse());
    for (const workout of served) {
      expect(workout.distanceM === 0).toBe(false);
    }
  });

  it('keeps the weekly distance, through late uploads and daylight saving', async () => {
    const served = await allWorkouts(world);
    const weeks = (items: { date: string; metres: number }[]) => {
      const totals = new Map<string, number>();
      for (const item of items) {
        totals.set(monday(item.date), (totals.get(monday(item.date)) ?? 0) + item.metres);
      }
      return totals;
    };
    expect(
      weeks(served.map((w) => ({ date: localDate(w.startTime), metres: w.distanceM ?? 0 }))),
    ).toEqual(weeks(sessions(world).map((s) => ({ date: s.date, metres: s.distanceM }))));
  });

  it('gives each day its sleep, resting heart rate, HRV and steps once', async () => {
    const { days } = await world.get<{ days: DailySummary[] }>(
      `/v1/daily?from=${addDays(TODAY, -(STORY.watchOffFrom + 2))}&to=${TODAY}`,
    );
    for (const summary of days) {
      const day = world.person.days.find((item) => item.date === summary.date);
      const wellness = day?.wellness;
      if (wellness === undefined) {
        expect(summary.sleepS, summary.date).toBeUndefined();
        continue;
      }
      expect(summary.sleepS, summary.date).toBe(
        wellness.sleep.light + wellness.sleep.deep + wellness.sleep.rem,
      );
      expect(summary.restingHr, summary.date).toBe(wellness.restingHr);
      expect(summary.hrvMs, summary.date).toBe(wellness.hrvMs);
      expect(summary.steps, summary.date).toBe(wellness.steps);
    }
  });

  it('scores a sick week low and a normal week near the middle or better', async () => {
    const { days } = await world.get<{ days: DailySummary[] }>(
      `/v1/daily?from=${addDays(TODAY, -(STORY.sickFrom + 14))}&to=${addDays(TODAY, -STORY.sickTo)}`,
    );
    const scores = days.map((day) => (day.readiness?.status === 'ok' ? day.readiness.score : NaN));
    const well = scores.slice(0, 14);
    const sick = scores.slice(14);
    expect(sum(sick) / sick.length).toBeLessThan(45);
    expect(sum(well) / well.length).toBeGreaterThan(50);
  });

  it('averages whole weeks only, and runs the weeks up to this one', async () => {
    const insights = await world.get<{
      averageWeeklyLoad: number;
      weeks: { weekStart: string; load: number }[];
    }>('/v1/insights/training');
    const starts = insights.weeks.map((week) => week.weekStart);
    expect(starts.at(-1)).toBe(monday(TODAY));
    const first = world.person.days[0]?.date ?? TODAY;
    const whole = insights.weeks.filter(
      (week) => week.weekStart >= first && addDays(week.weekStart, 6) < TODAY,
    );
    expect(insights.averageWeeklyLoad).toBeCloseTo(
      sum(whole.map((week) => week.load)) / whole.length,
      6,
    );
  });

  it('feeds a day with training more than a rest day, from what was recorded', async () => {
    const from = addDays(TODAY, -9);
    const { targets } = await world.get<{ targets: NutritionTargets[] }>(
      `/v1/nutrition/targets?from=${from}&to=${TODAY}`,
    );
    for (const target of targets) {
      const done = sessions(world).filter((item) => item.date === target.date);
      const trainingKJ = sum(done.map((item) => item.activeKcal * 4.184));
      expect(
        Math.abs(target.energyKJ - (baseKJ(syncedWeightKg(world)) + trainingKJ)),
        target.date,
      ).toBeLessThan(3);
      expect(target.dayType === 'rest', target.date).toBe(done.length === 0);
    }
  });

  it('keeps nutrition targets working after a weight goal date has passed', async () => {
    const goal = await world.send<Goal>('POST', '/v1/goals', {
      kind: 'weight',
      title: 'Race weight',
      targetValue: 61,
      targetDate: addDays(TODAY, -5),
      availability: { daysPerWeek: 6, minutesPerDay: [60, 75, 60, 90, 90, 150, 0] },
      constraints: [],
    });
    const { targets } = await world.get<{ targets: NutritionTargets[] }>(
      `/v1/nutrition/targets?from=${TODAY}&to=${addDays(TODAY, 6)}`,
    );
    expect(targets).toHaveLength(7);
    await world.send('DELETE', `/v1/goals/${goal.id}`);
  });

  it('puts the newest goal, list, thread and proposal first, where the apps look', async () => {
    const body = (title: string) => ({
      kind: 'general_fitness',
      title,
      availability: { daysPerWeek: 5, minutesPerDay: [60, 60, 60, 60, 60, 120, 60] },
      constraints: [],
    });
    const oldGoal = await world.send<Goal>('POST', '/v1/goals', body('Older'));
    world.clock.advance(1000);
    const newGoal = await world.send<Goal>('POST', '/v1/goals', body('Newer'));
    await world.send('POST', '/v1/grocery-lists', { title: 'Last week' });
    await world.send('POST', '/v1/coach/threads', { title: 'Older' });
    world.clock.advance(1000);
    await world.send('POST', '/v1/grocery-lists', { title: 'This week' });
    await world.send('POST', '/v1/coach/threads', { title: 'Newer' });

    const goals = await world.get<Page<Goal>>('/v1/goals?limit=1');
    expect(goals.items[0]?.id).toBe(newGoal.id);
    const rest = await world.get<Page<Goal>>(`/v1/goals?cursor=${goals.nextCursor ?? ''}`);
    expect(rest.items.map((goal) => goal.id)).toEqual([oldGoal.id]);
    const lists = await world.get<Page<GroceryList>>('/v1/grocery-lists');
    expect(lists.items.map((list) => list.title)).toEqual(['This week', 'Last week']);
    const threads = await world.get<Page<{ title: string }>>('/v1/coach/threads');
    expect(threads.items.map((thread) => thread.title)).toEqual(['Newer', 'Older']);
  });

  it('plans from what was done, accepts, and marks what was already done today', async () => {
    const goal = await world.send<Goal>('POST', '/v1/goals', {
      kind: 'event',
      title: 'Auckland Marathon',
      sport: 'run',
      targetDate: addDays(TODAY, 120),
      availability: { daysPerWeek: 6, minutesPerDay: [75, 75, 75, 90, 90, 150, 0] },
      constraints: [],
    });
    const draft: TrainingPlanDraft = {
      rationale: 'Holds your current volume and builds gently.',
      weeks: [0, 1, 2, 3].map((week) => ({
        focus: 'Base',
        plannedLoad: 400,
        days: [0, 2, 3].map((offset) => ({
          date: addDays(TODAY, week * 7 + offset),
          sport: offset === 0 ? ('strength' as const) : ('run' as const),
          title: offset === 0 ? 'Strength' : 'Easy run',
          purpose: 'Base',
          durationMin: 60,
          intensity: offset === 0 ? ('strength' as const) : ('easy' as const),
          steps: [{ description: 'Steady', durationMin: 60 }],
        })),
      })),
    };
    world.ai.push({ type: 'output', output: draft });
    await world.send('POST', '/v1/plans/generate', { goalId: goal.id });
    await world.runJobs();

    // What the model is told: today's readiness, not yesterday's.
    const prompt = world.ai.requests.at(-1)?.messages[0]?.content;
    const text = typeof prompt === 'string' ? prompt : '';
    const context = JSON.parse(text.slice(text.indexOf('{'))) as {
      readiness: unknown;
      recentWeeks: { distanceKm: number; from: string; to: string }[];
    };
    const { days } = await world.get<{ days: DailySummary[] }>(
      `/v1/daily?from=${TODAY}&to=${TODAY}`,
    );
    expect(context.readiness).toEqual(days[0]?.readiness);
    const last = context.recentWeeks.at(-1);
    const metres = sum(
      sessions(world)
        .filter((item) => item.date >= (last?.from ?? '') && item.date <= (last?.to ?? ''))
        .map((item) => item.distanceM),
    );
    expect(last?.distanceKm).toBeCloseTo(metres / 1000, 1);

    const pending = await world.get<Page<Proposal>>('/v1/proposals?status=pending');
    await world.send('POST', `/v1/proposals/${pending.items[0]?.id ?? ''}/accept`);
    const plan = await world.get<TrainingPlan>('/v1/plans/active');
    expect(plan.weeks.map((week) => week.index)).toEqual([1, 2, 3, 4]);
    // Today's strength session was synced before the plan was accepted.
    const today = plan.weeks[0]?.days.find((day) => day.date === TODAY);
    const hasStrength = sessions(world).some((s) => s.date === TODAY && s.kind === 'strength');
    expect(today?.status).toBe(hasStrength ? 'done' : 'planned');
  });

  it('agrees with the app on readiness and load when the coach reads it', async () => {
    const port = createCoachDataPort(world.harness.db, world.user.userId, world.clock.now);
    const { days } = await world.get<{ days: DailySummary[] }>(
      `/v1/daily?from=${addDays(TODAY, -6)}&to=${TODAY}`,
    );
    const trend = await port.getRecoveryTrend({ from: addDays(TODAY, -6), to: TODAY });
    expect(trend.map((day) => day.readiness)).toEqual(days.map((day) => day.readiness));
    const summary = await port.getTrainingSummary({ from: addDays(TODAY, -6), to: TODAY });
    expect(summary.readiness).toEqual(days.at(-1)?.readiness);
    const workouts = await port.listWorkouts({ from: addDays(TODAY, -6), to: TODAY });
    for (const day of days) {
      const load = sum(
        workouts
          .filter((workout) => localDate(workout.startTime) === day.date)
          .map((workout) => workout.load ?? 0),
      );
      expect(load, day.date).toBeCloseTo(day.load, 6);
    }
  });

  it('makes a week of meals, shops for it, and never swaps in an allergen', async () => {
    const { items: recipes } = await world.get<Page<Recipe>>('/v1/recipes?limit=100');
    const byTitle = (title: string) => {
      const found = recipes.find((recipe) => recipe.title === title);
      if (found === undefined) throw new Error(`No recipe called ${title}`);
      return found;
    };
    const peanut = recipes.find((recipe) => recipe.tags.includes('contains:peanuts'));
    if (peanut === undefined) throw new Error('The library has no peanut recipe');
    const oats = byTitle('Overnight oats with berries');
    const draft: MealPlanDraft = {
      days: eachLocalDate(TODAY, addDays(TODAY, 6)).map((date) => ({
        date,
        meals: [{ slot: 'breakfast' as const, recipeId: oats.id, servings: 1 }],
      })),
    };
    const plan: MealPlan = {
      id: '01936c8e-1c2a-7000-8000-0000000000aa',
      userId: world.user.userId,
      weekStart: TODAY,
      status: 'active',
      days: draft.days,
    };
    const list = await world.send<GroceryList>('POST', '/v1/grocery-lists', {
      title: 'Oats week',
      mealPlan: plan,
      recipes: [oats],
    });
    // Seven single servings of a two-serving recipe: 3.5 times 80 g of oats.
    expect(list.items.find((item) => /oats/i.test(item.name))?.quantity).toBe(280);
    // And 3.5 times 200 ml of milk.
    expect(list.items.find((item) => /milk/i.test(item.name))?.quantity).toBe(700);

    // The same week for two: each person still eats one serving, and the list buys both.
    await world.send('PATCH', '/v1/me', { householdSize: 2 });
    const forTwo = await world.send<GroceryList>('POST', '/v1/grocery-lists', {
      title: 'Oats for two',
      mealPlan: plan,
      recipes: [oats],
    });
    expect(forTwo.items.find((item) => /oats/i.test(item.name))?.quantity).toBe(560);
    expect(forTwo.items.find((item) => /milk/i.test(item.name))?.quantity).toBe(1400);
    await world.send('PATCH', '/v1/me', { householdSize: 1 });

    // A meal plan proposed before the allergy was recorded must not be accepted as it is.
    await world.send('PATCH', '/v1/me', {
      dietary: { ...(await dietary(world)), allergens: ['peanuts', 'milk'] },
    });
    const port = createCoachDataPort(world.harness.db, world.user.userId, world.clock.now);
    const stale = await port.createProposal({
      kind: 'meal_plan',
      summary: 'A week of oats',
      payload: plan,
    });
    await world.send('POST', `/v1/proposals/${stale.id}/accept`, undefined, 400);
  });

  it('adjusts a session, replaces the plan and keeps one active', async () => {
    const before = await world.get<TrainingPlan>('/v1/plans/active');
    const session = before.weeks[1]?.days[0];
    const moved = addDays(session?.date ?? TODAY, 1);
    await world.send('PATCH', `/v1/plans/${before.id}/workouts/${session?.id ?? ''}`, {
      date: moved,
    });
    const adjusted = await world.get<TrainingPlan>('/v1/plans/active');
    expect(adjusted.weeks[1]?.days.find((day) => day.id === session?.id)?.date).toBe(moved);

    const port = createCoachDataPort(world.harness.db, world.user.userId, world.clock.now);
    const replacement = await port.createProposal({
      kind: 'training_plan',
      summary: 'A new plan',
      payload: {
        ...adjusted,
        id: '01936c8e-1c2a-7000-8000-0000000000bb',
        status: 'proposed',
        weeks: adjusted.weeks.map((week) => ({
          ...week,
          days: week.days.map((day, index) => ({
            ...day,
            id: `01936c8e-1c2a-7000-8001-${String(week.index * 100 + index).padStart(12, '0')}`,
            status: 'planned' as const,
          })),
        })),
      },
    });
    await world.send('POST', `/v1/proposals/${replacement.id}/accept`);
    const active = await world.get<TrainingPlan>('/v1/plans/active');
    expect(active.id).toBe('01936c8e-1c2a-7000-8000-0000000000bb');
    const old = await world.get<TrainingPlan>(`/v1/plans/${before.id}`);
    expect(old.status).not.toBe('active');
  });

  it('will not let an allergen be swapped in by hand', async () => {
    const { items: recipes } = await world.get<Page<Recipe>>('/v1/recipes?limit=100');
    const safe = recipes.filter(
      (recipe) => !recipe.tags.some((tag) => tag.startsWith('contains:')),
    );
    const peanut = recipes.find((recipe) => recipe.tags.includes('contains:peanuts'));
    const [first, second] = safe;
    const port = createCoachDataPort(world.harness.db, world.user.userId, world.clock.now);
    const week = await port.createProposal({
      kind: 'meal_plan',
      summary: 'A safe week',
      payload: {
        id: '01936c8e-1c2a-7000-8000-0000000000cc',
        userId: world.user.userId,
        weekStart: TODAY,
        status: 'active',
        days: [{ date: TODAY, meals: [{ slot: 'snack', recipeId: first?.id ?? '', servings: 1 }] }],
      },
    });
    await world.send('POST', `/v1/proposals/${week.id}/accept`);
    const path = '/v1/meal-plans/01936c8e-1c2a-7000-8000-0000000000cc/meals';
    const swap = (recipeId: string | undefined, expected?: number) =>
      world.send<MealPlan>('PATCH', path, { date: TODAY, slot: 'snack', recipeId }, expected);
    await swap(peanut?.id, 400);
    const swapped = await swap(second?.id);
    expect(swapped.days[0]?.meals[0]?.recipeId).toBe(second?.id);
  });

  it('prices the list from a scanned receipt', async () => {
    const { items: recipes } = await world.get<Page<Recipe>>('/v1/recipes?limit=100');
    const oats = recipes.find((recipe) => recipe.title === 'Overnight oats with berries');
    const days = eachLocalDate(TODAY, addDays(TODAY, 6)).map((date) => ({
      date,
      meals: [{ slot: 'breakfast', recipeId: oats?.id, servings: 1 }],
    }));
    const list = await world.send<GroceryList>('POST', '/v1/grocery-lists', {
      title: 'Oats again',
      mealPlan: {
        id: '01936c8e-1c2a-7000-8000-0000000000dd',
        userId: world.user.userId,
        weekStart: TODAY,
        status: 'active',
        days,
      },
      recipes: [oats],
    });
    const queued = await world.send<{ jobId: string }>('POST', '/v1/receipts', {
      imageBase64: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).toString('base64'),
      mediaType: 'image/png',
      retailer: 'new_world',
    });
    const line = {
      name: 'Rolled oats',
      packSize: 750,
      packUnit: 'g' as const,
      priceCents: 450,
      isSpecial: false,
    };
    world.ai.push({ type: 'output', output: { retailer: 'new_world', lines: [line] } });
    await world.runJobs();
    const job = await world.get<{ result: { lines: object[] } }>(`/v1/jobs/${queued.jobId}`);
    const read = job.result.lines[0] as Record<string, unknown>;
    // The server sets these itself when the person confirms the line.
    const confirmed = Object.fromEntries(
      Object.entries(read).filter(([key]) => !['id', 'userId', 'origin'].includes(key)),
    );
    await world.send('POST', '/v1/prices', confirmed);
    const estimate = await world.get<{
      items: { itemId: string; estimate: { cents: number; basis: string } }[];
    }>(`/v1/grocery-lists/${list.id}/estimate`);
    const item = list.items.find((entry) => /oats/i.test(entry.name));
    // The list's 280 g comes in the 750 g pack on the receipt, which is bought whole.
    expect(estimate.items.find((entry) => entry.itemId === item?.id)?.estimate).toMatchObject({
      cents: 450,
      basis: 'own_price',
    });
  });

  async function dietary(current: World) {
    const me = await current.get<{ profile: { dietary: object } }>('/v1/me');
    return me.profile.dietary;
  }

  it('exports everything and deletes it all', async () => {
    const exported = await world.get<{ workouts: unknown[]; goals: unknown[] }>('/v1/me/export');
    expect(exported.workouts.length).toBeGreaterThan(sessions(world).length);
    await world.send('DELETE', '/v1/me', undefined, 204);
    const tables = await world.harness.client.query<{ tablename: string }>(
      "SELECT tablename FROM pg_tables WHERE schemaname = 'public'",
    );
    // Shared reference data, not the person's.
    const shared = new Set(['recipes', 'national_average_prices']);
    for (const { tablename } of tables.rows) {
      if (shared.has(tablename)) continue;
      const left = await world.harness.client.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM "${tablename}"`,
      );
      expect(left.rows[0]?.n, tablename).toBe(0);
    }
  });
});
