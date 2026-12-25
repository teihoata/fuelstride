import {
  AccountExportResponseSchema,
  MealPlanSchema,
  ProposalSchema,
  type MealPlan,
} from '@fuelstride/core';
import { eq } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';

import { createCoachDataPort } from '../src/ai/coachDataPort.js';
import { uuidv7 } from '../src/crypto.js';
import { mealPlans, proposals } from '../src/db/schema.js';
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

const THIS_WEEK = '2026-12-21';
const NEXT_WEEK = '2026-12-28';
/** Thursday 24/12/2026, 10 am in Auckland. */
const THURSDAY = '2026-12-23T21:00:00.000Z';
const MINUTE = 60_000;

function recipe(title: string): string {
  const found = SEED_RECIPE_LIBRARY.find((item) => item.title === title);
  if (found === undefined) throw new Error(`No seed recipe titled ${title}`);
  return found.id;
}

const oats = () => recipe('Overnight oats with berries');
const salad = () => recipe('Tuna and bean salad');

function plan(userId: string, weekStart: string, at: Date): MealPlan {
  return {
    id: uuidv7(at.getTime()),
    userId,
    weekStart,
    status: 'proposed',
    days: [{ date: weekStart, meals: [{ slot: 'breakfast', recipeId: oats(), servings: 1 }] }],
  };
}

describe('two weeks of meals', () => {
  let harness: TestHarness;
  let user: SignedUpUser;

  async function start(at: string = THURSDAY): Promise<void> {
    harness = await createHarness({ clock: new MutableClock(at) });
    user = await signUp(harness);
    await seedRecipeLibrary(harness.db, harness.clock.now());
  }

  afterEach(async () => {
    await harness.close();
  });

  async function request(path: string, method = 'GET', body?: unknown): Promise<Response> {
    return apiRequest(harness.app, path, { method, token: user.accessToken, body });
  }

  async function propose(payload: unknown): Promise<string> {
    harness.clock.advance(1);
    const at = harness.clock.now();
    const id = uuidv7(at.getTime());
    await harness.db.insert(proposals).values({
      id,
      userId: user.userId,
      kind: 'meal_plan',
      payload,
      summary: 'Meals',
      status: 'pending',
      createdBy: 'generator',
      createdAt: at,
      updatedAt: at,
    });
    return id;
  }

  async function acceptWeek(weekStart: string): Promise<MealPlan> {
    const proposed = plan(user.userId, weekStart, harness.clock.now());
    const id = await propose(proposed);
    const response = await request(`/v1/proposals/${id}/accept`, 'POST');
    expect(response.status).toBe(200);
    expect(ProposalSchema.parse(await readJson(response)).status).toBe('accepted');
    return { ...proposed, status: 'active' };
  }

  async function read(which: 'current' | 'next'): Promise<MealPlan | null> {
    const response = await request(`/v1/meal-plans/${which}`);
    if (response.status === 404) return null;
    expect(response.status).toBe(200);
    return MealPlanSchema.parse(await readJson(response));
  }

  async function statuses(): Promise<Record<string, string>> {
    const rows = await harness.db.select().from(mealPlans).where(eq(mealPlans.userId, user.userId));
    return Object.fromEntries(rows.map((row) => [row.id, row.status]));
  }

  it('keeps this week when next week is accepted', async () => {
    await start();
    const thisWeek = await acceptWeek(THIS_WEEK);
    const nextWeek = await acceptWeek(NEXT_WEEK);
    expect(await read('current')).toEqual(thisWeek);
    expect(await read('next')).toEqual(nextWeek);
  });

  it('replaces only the plan for the same week when a week is accepted again', async () => {
    await start();
    const first = await acceptWeek(THIS_WEEK);
    const nextWeek = await acceptWeek(NEXT_WEEK);
    const again = await acceptWeek(THIS_WEEK);
    expect(await read('current')).toEqual(again);
    expect(await read('next')).toEqual(nextWeek);
    const againNext = await acceptWeek(NEXT_WEEK);
    expect(await read('next')).toEqual(againNext);
    expect(await statuses()).toEqual({
      [first.id]: 'archived',
      [nextWeek.id]: 'archived',
      [again.id]: 'active',
      [againNext.id]: 'active',
    });
  });

  it('keeps the rest of a week that started mid-week when next week is accepted', async () => {
    await start();
    const midweek = await acceptWeek('2026-12-24');
    const nextWeek = await acceptWeek(NEXT_WEEK);
    expect(await read('current')).toEqual(midweek);
    expect(await read('next')).toEqual(nextWeek);
  });

  it('serves next week as current when it is the only one', async () => {
    await start();
    const nextWeek = await acceptWeek(NEXT_WEEK);
    expect(await read('current')).toEqual(nextWeek);
    expect(await read('next')).toBeNull();
  });

  it('keeps an old plan until a newer one is accepted, then archives it', async () => {
    await start();
    const old = await acceptWeek('2026-12-07');
    expect(await read('current')).toEqual(old);
    expect(await read('next')).toBeNull();
    const nextWeek = await acceptWeek(NEXT_WEEK);
    expect(await read('current')).toEqual(nextWeek);
    expect((await statuses())[old.id]).toBe('archived');
  });

  it.each([
    // Sunday to Monday in summer time, the week daylight saving ends, and the week it starts.
    ['2026-12-21', '2026-12-28', '2026-12-27T11:00:00.000Z'],
    ['2027-03-29', '2027-04-05', '2027-04-04T12:00:00.000Z'],
    ['2026-09-21', '2026-09-28', '2026-09-27T11:00:00.000Z'],
  ])('moves from the week of %s on Monday at midnight', async (before, after, midnight) => {
    await start(new Date(Date.parse(midnight) - 5 * MINUTE).toISOString());
    const sunday = await acceptWeek(before);
    const monday = await acceptWeek(after);
    harness.clock.set(Date.parse(midnight) - 1);
    expect(await read('current')).toEqual(sunday);
    expect(await read('next')).toEqual(monday);
    harness.clock.set(midnight);
    expect(await read('current')).toEqual(monday);
    expect(await read('next')).toBeNull();
  });

  it("moves at midnight in the person's own time zone", async () => {
    // 11 pm on Sunday in London, long after Monday began in Auckland.
    await start('2026-12-27T23:00:00.000Z');
    const profile = await request('/v1/me', 'PATCH', { timeZone: 'Europe/London' });
    expect(profile.status).toBe(200);
    const sunday = await acceptWeek(THIS_WEEK);
    await acceptWeek(NEXT_WEEK);
    expect(await read('current')).toEqual(sunday);
  });

  it('changes and swaps meals in either week, and lists groceries for the one named', async () => {
    await start();
    const thisWeek = await acceptWeek(THIS_WEEK);
    const nextWeek = await acceptWeek(NEXT_WEEK);
    for (const week of [thisWeek, nextWeek]) {
      const changed = await request(`/v1/meal-plans/${week.id}/meals`, 'PATCH', {
        date: week.weekStart,
        slot: 'breakfast',
        servings: 2,
      });
      expect(changed.status).toBe(200);
      const swap = await propose({
        mealPlanId: week.id,
        date: week.weekStart,
        slot: 'breakfast',
        recipeId: salad(),
      });
      expect((await request(`/v1/proposals/${swap}/accept`, 'POST')).status).toBe(200);
    }
    expect((await read('next'))?.days[0]?.meals[0]).toEqual({
      slot: 'breakfast',
      recipeId: salad(),
      servings: 2,
    });
    const list = await request('/v1/grocery-lists', 'POST', {
      title: 'Next week',
      mealPlanId: nextWeek.id,
    });
    expect(list.status).toBe(201);
    expect((await readJson<{ mealPlanId: string }>(list)).mealPlanId).toBe(nextWeek.id);
  });

  it('gives the coach both weeks and exports every plan', async () => {
    await start();
    const thisWeek = await acceptWeek(THIS_WEEK);
    const nextWeek = await acceptWeek(NEXT_WEEK);
    const port = createCoachDataPort(harness.db, user.userId, harness.clock.now);
    expect((await port.getMealPlan())?.id).toBe(thisWeek.id);
    expect((await port.getNextMealPlan())?.id).toBe(nextWeek.id);
    const exported = AccountExportResponseSchema.parse(
      await readJson(await request('/v1/me/export')),
    );
    expect(exported.mealPlans.map((entry) => entry.id).sort()).toEqual(
      [thisWeek.id, nextWeek.id].sort(),
    );
  });
});
