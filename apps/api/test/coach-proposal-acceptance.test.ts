import {
  GroceryListSchema,
  MealPlanSchema,
  ProposalSchema,
  type GroceryItem,
  type MealPlan,
  type Recipe,
} from '@fuelstride/core';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { uuidv7 } from '../src/crypto.js';
import { groceryItems, groceryLists, mealPlans, proposals, recipes } from '../src/db/schema.js';
import {
  apiRequest,
  createHarness,
  readJson,
  signUp,
  type SignedUpUser,
  type TestHarness,
} from './harness.js';

interface ErrorBody {
  error: { code: string; message: string; details?: unknown };
}

const WEEK_START = '2026-12-21';
const DAY_ONE = '2026-12-21';
const DAY_TWO = '2026-12-22';

const recipeA: Recipe = {
  id: '01936c8e-1c2a-7000-8000-000000000501',
  title: 'Overnight oats',
  servings: 2,
  timeMin: 10,
  ingredients: [{ name: 'Rolled oats', quantity: 80, unit: 'g', grams: 80, category: 'pantry' }],
  steps: ['Mix and chill overnight.'],
  perServing: { energyKJ: 1200, proteinG: 12, carbsG: 40, fatG: 6, fibreG: 5 },
  tags: ['breakfast'],
  origin: 'library',
};

const recipeB: Recipe = {
  id: '01936c8e-1c2a-7000-8000-000000000502',
  title: 'Rice porridge',
  servings: 2,
  timeMin: 15,
  ingredients: [{ name: 'Rice', quantity: 100, unit: 'g', grams: 100, category: 'pantry' }],
  steps: ['Simmer until soft.'],
  perServing: { energyKJ: 1100, proteinG: 9, carbsG: 48, fatG: 3, fibreG: 3 },
  tags: ['breakfast'],
  origin: 'library',
};

describe('coach meal swap acceptance', () => {
  let harness: TestHarness;
  let user: SignedUpUser;
  let other: SignedUpUser;

  beforeEach(async () => {
    harness = await createHarness();
    user = await signUp(harness);
    other = await signUp(harness, 'other-meal-swap@example.test');
  });

  afterEach(async () => {
    await harness.close();
  });

  async function insertRecipe(recipe: Recipe): Promise<void> {
    const at = harness.clock.now();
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
  }

  async function insertMealPlan(
    owner: SignedUpUser,
    status: MealPlan['status'] = 'active',
  ): Promise<MealPlan> {
    const at = harness.clock.now();
    const plan: MealPlan = {
      id: uuidv7(at.getTime()),
      userId: owner.userId,
      weekStart: WEEK_START,
      status,
      days: [
        {
          date: DAY_ONE,
          meals: [
            { slot: 'breakfast', recipeId: recipeA.id, servings: 1 },
            { slot: 'dinner', recipeId: recipeA.id, servings: 2 },
          ],
        },
        {
          date: DAY_TWO,
          meals: [{ slot: 'lunch', recipeId: recipeA.id, servings: 1 }],
        },
      ],
    };
    await harness.db.insert(mealPlans).values({
      id: plan.id,
      userId: plan.userId,
      weekStart: plan.weekStart,
      status: plan.status,
      days: plan.days,
      createdAt: at,
      updatedAt: at,
    });
    return plan;
  }

  async function insertProposal(
    owner: SignedUpUser,
    payload: unknown,
    createdAt: Date = harness.clock.now(),
  ): Promise<string> {
    const id = uuidv7(createdAt.getTime());
    await harness.db.insert(proposals).values({
      id,
      userId: owner.userId,
      kind: 'meal_plan',
      payload,
      summary: 'Swap breakfast for rice porridge',
      status: 'pending',
      createdBy: 'coach',
      createdAt,
      updatedAt: createdAt,
    });
    return id;
  }

  async function accept(proposalId: string, signedUp: SignedUpUser = user): Promise<Response> {
    return apiRequest(harness.app, `/v1/proposals/${proposalId}/accept`, {
      method: 'POST',
      token: signedUp.accessToken,
    });
  }

  async function currentPlan(signedUp: SignedUpUser = user): Promise<MealPlan> {
    const response = await apiRequest(harness.app, '/v1/meal-plans/current', {
      token: signedUp.accessToken,
    });
    expect(response.status).toBe(200);
    return MealPlanSchema.parse(await readJson(response));
  }

  async function expectPlanUnchanged(
    planId: string,
    expectedDays: MealPlan['days'],
  ): Promise<void> {
    const rows = await harness.db.select().from(mealPlans).where(eq(mealPlans.id, planId));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.days).toEqual(expectedDays);
  }

  async function proposalStatus(proposalId: string): Promise<string | undefined> {
    const rows = await harness.db
      .select({ status: proposals.status })
      .from(proposals)
      .where(eq(proposals.id, proposalId));
    return rows[0]?.status;
  }

  it('replaces only the chosen meal in the active meal plan and returns the accepted proposal', async () => {
    await insertRecipe(recipeA);
    await insertRecipe(recipeB);
    const plan = await insertMealPlan(user);
    const proposalId = await insertProposal(user, {
      mealPlanId: plan.id,
      date: DAY_ONE,
      slot: 'breakfast',
      recipeId: recipeB.id,
      servings: 2,
    });

    const response = await accept(proposalId);
    expect(response.status).toBe(200);
    const accepted = ProposalSchema.parse(await readJson(response));
    expect(accepted).toMatchObject({ id: proposalId, status: 'accepted' });

    const updated = await currentPlan();
    expect(updated).toEqual({
      ...plan,
      days: [
        {
          date: DAY_ONE,
          meals: [
            { slot: 'breakfast', recipeId: recipeB.id, servings: 2 },
            { slot: 'dinner', recipeId: recipeA.id, servings: 2 },
          ],
        },
        {
          date: DAY_TWO,
          meals: [{ slot: 'lunch', recipeId: recipeA.id, servings: 1 }],
        },
      ],
    });
  });

  it('keeps the existing servings when the swap does not set them', async () => {
    await insertRecipe(recipeA);
    await insertRecipe(recipeB);
    const plan = await insertMealPlan(user);
    const proposalId = await insertProposal(user, {
      mealPlanId: plan.id,
      date: DAY_ONE,
      slot: 'dinner',
      recipeId: recipeB.id,
    });

    const response = await accept(proposalId);
    expect(response.status).toBe(200);
    const updated = await currentPlan();
    expect(updated.days[0]?.meals[1]).toEqual({
      slot: 'dinner',
      recipeId: recipeB.id,
      servings: 2,
    });
  });

  it('rejects an invalid meal swap payload without changing the active plan', async () => {
    await insertRecipe(recipeA);
    const plan = await insertMealPlan(user);
    const proposalId = await insertProposal(user, {
      mealPlanId: plan.id,
      date: DAY_ONE,
      slot: 'breakfast',
      recipeId: recipeA.id,
      extra: true,
    });

    const response = await accept(proposalId);
    expect(response.status).toBe(400);
    expect((await readJson<ErrorBody>(response)).error.code).toBe('validation_error');
    expect(await proposalStatus(proposalId)).toBe('pending');
    await expectPlanUnchanged(plan.id, plan.days);
  });

  it('refuses missing, other-user, inactive and changed meal plans with 409 conflict', async () => {
    await insertRecipe(recipeA);
    await insertRecipe(recipeB);
    const plan = await insertMealPlan(user);
    const otherPlan = await insertMealPlan(other);
    const archived = await insertMealPlan(user, 'archived');

    const missingPlan = await insertProposal(user, {
      mealPlanId: uuidv7(harness.clock.now().getTime()),
      date: DAY_ONE,
      slot: 'breakfast',
      recipeId: recipeB.id,
    });
    const missingResponse = await accept(missingPlan);
    expect(missingResponse.status).toBe(409);
    expect((await readJson<ErrorBody>(missingResponse)).error.code).toBe('conflict');

    const foreignTarget = await insertProposal(user, {
      mealPlanId: otherPlan.id,
      date: DAY_ONE,
      slot: 'breakfast',
      recipeId: recipeB.id,
    });
    const otherResponse = await accept(foreignTarget);
    expect(otherResponse.status).toBe(409);
    expect((await readJson<ErrorBody>(otherResponse)).error.code).toBe('conflict');
    await expectPlanUnchanged(otherPlan.id, otherPlan.days);

    const inactive = await insertProposal(user, {
      mealPlanId: archived.id,
      date: DAY_ONE,
      slot: 'breakfast',
      recipeId: recipeB.id,
    });
    const inactiveResponse = await accept(inactive);
    expect(inactiveResponse.status).toBe(409);
    expect((await readJson<ErrorBody>(inactiveResponse)).error.message).toContain('active');
    await expectPlanUnchanged(archived.id, archived.days);

    const missingDay = await insertProposal(user, {
      mealPlanId: plan.id,
      date: '2026-12-23',
      slot: 'breakfast',
      recipeId: recipeB.id,
    });
    const missingDayResponse = await accept(missingDay);
    expect(missingDayResponse.status).toBe(409);
    expect((await readJson<ErrorBody>(missingDayResponse)).error.message).toContain('no longer');

    const missingSlot = await insertProposal(user, {
      mealPlanId: plan.id,
      date: DAY_ONE,
      slot: 'lunch',
      recipeId: recipeB.id,
    });
    const missingSlotResponse = await accept(missingSlot);
    expect(missingSlotResponse.status).toBe(409);
    expect((await readJson<ErrorBody>(missingSlotResponse)).error.message).toContain('no longer');
    await expectPlanUnchanged(plan.id, plan.days);

    const foreignProposal = await insertProposal(user, {
      mealPlanId: plan.id,
      date: DAY_ONE,
      slot: 'breakfast',
      recipeId: recipeB.id,
    });
    const foreignResponse = await accept(foreignProposal, other);
    expect(foreignResponse.status).toBe(404);
    expect(await proposalStatus(foreignProposal)).toBe('pending');
  });

  it('returns conflict when the recipe in a meal swap no longer exists', async () => {
    await insertRecipe(recipeA);
    const plan = await insertMealPlan(user);
    const proposalId = await insertProposal(user, {
      mealPlanId: plan.id,
      date: DAY_ONE,
      slot: 'breakfast',
      recipeId: recipeB.id,
    });

    const response = await accept(proposalId);
    expect(response.status).toBe(409);
    expect((await readJson<ErrorBody>(response)).error.message).toContain('no longer');
    expect(await proposalStatus(proposalId)).toBe('pending');
    await expectPlanUnchanged(plan.id, plan.days);
  });

  it('refuses a second accept, supports reject and keeps old pending proposals acceptable', async () => {
    await insertRecipe(recipeA);
    await insertRecipe(recipeB);
    const plan = await insertMealPlan(user);
    const proposalId = await insertProposal(user, {
      mealPlanId: plan.id,
      date: DAY_ONE,
      slot: 'breakfast',
      recipeId: recipeB.id,
    });
    expect((await accept(proposalId)).status).toBe(200);

    const second = await accept(proposalId);
    expect(second.status).toBe(409);
    expect((await readJson<ErrorBody>(second)).error.code).toBe('conflict');

    const rejectId = await insertProposal(user, {
      mealPlanId: plan.id,
      date: DAY_ONE,
      slot: 'dinner',
      recipeId: recipeB.id,
    });
    const rejected = await apiRequest(harness.app, `/v1/proposals/${rejectId}/reject`, {
      method: 'POST',
      token: user.accessToken,
      body: {},
    });
    expect(rejected.status).toBe(200);
    expect(ProposalSchema.parse(await readJson(rejected)).status).toBe('rejected');
    expect((await currentPlan()).days[0]?.meals[1]?.recipeId).toBe(recipeA.id);

    const oldDate = new Date('2025-01-01T00:00:00.000Z');
    const oldId = await insertProposal(
      user,
      {
        mealPlanId: plan.id,
        date: DAY_TWO,
        slot: 'lunch',
        recipeId: recipeB.id,
      },
      oldDate,
    );
    const oldResponse = await accept(oldId);
    expect(oldResponse.status).toBe(200);
    expect((await currentPlan()).days[1]?.meals[0]?.recipeId).toBe(recipeB.id);
  });
});

describe('coach grocery change acceptance', () => {
  let harness: TestHarness;
  let user: SignedUpUser;
  let other: SignedUpUser;

  beforeEach(async () => {
    harness = await createHarness();
    user = await signUp(harness);
    other = await signUp(harness, 'other-grocery-change@example.test');
  });

  afterEach(async () => {
    await harness.close();
  });

  interface ListFixture {
    listId: string;
    itemIds: { oats: string; bananas: string; milk: string };
  }

  async function insertList(owner: SignedUpUser): Promise<ListFixture> {
    const at = harness.clock.now();
    const listId = uuidv7(at.getTime());
    const itemIds = {
      oats: uuidv7(at.getTime()),
      bananas: uuidv7(at.getTime()),
      milk: uuidv7(at.getTime()),
    };
    await harness.db.insert(groceryLists).values({
      id: listId,
      userId: owner.userId,
      title: 'Week of 21/12/2026',
      retailer: 'paknsave',
      createdAt: at,
      updatedAt: at,
    });
    const items: (typeof groceryItems.$inferInsert)[] = [
      {
        id: itemIds.oats,
        listId,
        position: 0,
        name: 'Rolled oats',
        quantity: 500,
        unit: 'g',
        grams: 500,
        aisle: 'pantry',
        checked: false,
        fromRecipeIds: [recipeA.id],
        version: 1,
        createdAt: at,
        updatedAt: at,
      },
      {
        id: itemIds.bananas,
        listId,
        position: 1,
        name: 'Bananas',
        quantity: 4,
        unit: 'each',
        grams: null,
        aisle: 'produce',
        checked: true,
        fromRecipeIds: [],
        version: 1,
        createdAt: at,
        updatedAt: at,
      },
      {
        id: itemIds.milk,
        listId,
        position: 2,
        name: 'Milk',
        quantity: 1,
        unit: 'ml',
        grams: null,
        aisle: 'dairy_eggs',
        checked: false,
        fromRecipeIds: [],
        version: 1,
        createdAt: at,
        updatedAt: at,
      },
    ];
    await harness.db.insert(groceryItems).values(items);
    return { listId, itemIds };
  }

  async function insertProposal(
    owner: SignedUpUser,
    payload: unknown,
    createdAt: Date = harness.clock.now(),
  ): Promise<string> {
    const id = uuidv7(createdAt.getTime());
    await harness.db.insert(proposals).values({
      id,
      userId: owner.userId,
      kind: 'grocery_list',
      payload,
      summary: 'Adjust the grocery list',
      status: 'pending',
      createdBy: 'coach',
      createdAt,
      updatedAt: createdAt,
    });
    return id;
  }

  async function accept(proposalId: string, signedUp: SignedUpUser = user): Promise<Response> {
    return apiRequest(harness.app, `/v1/proposals/${proposalId}/accept`, {
      method: 'POST',
      token: signedUp.accessToken,
    });
  }

  async function getList(listId: string, signedUp: SignedUpUser = user) {
    const response = await apiRequest(harness.app, `/v1/grocery-lists/${listId}`, {
      token: signedUp.accessToken,
    });
    expect(response.status).toBe(200);
    return GroceryListSchema.parse(await readJson(response));
  }

  async function proposalStatus(proposalId: string): Promise<string | undefined> {
    const rows = await harness.db
      .select({ status: proposals.status })
      .from(proposals)
      .where(eq(proposals.id, proposalId));
    return rows[0]?.status;
  }

  it('applies additions, updates and removals to the named list', async () => {
    const { listId, itemIds } = await insertList(user);
    const proposalId = await insertProposal(user, {
      listId,
      changes: [
        {
          action: 'add',
          name: 'Kūmara',
          quantity: 2,
          unit: 'each',
          aisle: 'produce',
        },
        {
          action: 'update',
          itemId: itemIds.oats,
          version: 1,
          name: 'Rolled oats (large)',
          quantity: 750,
          unit: 'each',
        },
        {
          action: 'update',
          itemId: itemIds.bananas,
          version: 1,
          quantity: 6,
        },
        { action: 'remove', itemId: itemIds.milk, version: 1 },
      ],
    });

    const response = await accept(proposalId);
    expect(response.status).toBe(200);
    expect(ProposalSchema.parse(await readJson(response)).status).toBe('accepted');

    const list = await getList(listId);
    expect(list.title).toBe('Week of 21/12/2026');
    expect(list.retailer).toBe('paknsave');
    expect(list.items.map((item) => item.name)).toEqual([
      'Rolled oats (large)',
      'Bananas',
      'Kūmara',
    ]);
    const oats = list.items.find((item) => item.id === itemIds.oats);
    expect(oats).toMatchObject({
      name: 'Rolled oats (large)',
      quantity: 750,
      unit: 'each',
      aisle: 'pantry',
      checked: false,
      fromRecipeIds: [recipeA.id],
      version: 2,
    });
    expect(oats).not.toHaveProperty('grams');
    expect(list.items.find((item) => item.id === itemIds.bananas)).toMatchObject({
      name: 'Bananas',
      quantity: 6,
      unit: 'each',
      checked: true,
      version: 2,
    });
    expect(list.items.find((item) => item.id === itemIds.milk)).toBeUndefined();
    const added = list.items.find((item) => item.name === 'Kūmara');
    expect(added).toMatchObject({
      quantity: 2,
      unit: 'each',
      aisle: 'produce',
      checked: false,
      fromRecipeIds: [],
      version: 1,
    });
  });

  it('returns conflict for a stale item version and rolls back every change', async () => {
    const { listId, itemIds } = await insertList(user);
    const tick = await apiRequest(
      harness.app,
      `/v1/grocery-lists/${listId}/items/${itemIds.oats}`,
      {
        method: 'PATCH',
        token: user.accessToken,
        body: { checked: true, version: 1 },
      },
    );
    expect(tick.status).toBe(200);
    const proposalId = await insertProposal(user, {
      listId,
      changes: [
        { action: 'add', name: 'Kūmara', quantity: 2, unit: 'each', aisle: 'produce' },
        { action: 'update', itemId: itemIds.oats, version: 1, quantity: 750 },
        { action: 'remove', itemId: itemIds.milk, version: 1 },
      ],
    });

    const response = await accept(proposalId);
    expect(response.status).toBe(409);
    expect((await readJson<ErrorBody>(response)).error.code).toBe('conflict');
    expect(await proposalStatus(proposalId)).toBe('pending');

    const list = await getList(listId);
    expect(list.items.map((item) => item.name)).toEqual(['Rolled oats', 'Bananas', 'Milk']);
    expect(list.items.find((item) => item.id === itemIds.oats)).toMatchObject({
      quantity: 500,
      checked: true,
      version: 2,
    });
  });

  it('returns conflict for a missing list, another user list or a missing item', async () => {
    const { listId, itemIds } = await insertList(user);
    const otherList = await insertList(other);

    const missingList = await insertProposal(user, {
      listId: uuidv7(harness.clock.now().getTime()),
      changes: [{ action: 'add', name: 'Kūmara', quantity: 1, unit: 'each' }],
    });
    expect((await accept(missingList)).status).toBe(409);

    const foreignList = await insertProposal(user, {
      listId: otherList.listId,
      changes: [{ action: 'add', name: 'Kūmara', quantity: 1, unit: 'each' }],
    });
    expect((await accept(foreignList)).status).toBe(409);
    expect((await getList(otherList.listId, other)).items).toHaveLength(3);

    const foreignProposal = await insertProposal(user, {
      listId,
      changes: [{ action: 'add', name: 'Kūmara', quantity: 1, unit: 'each' }],
    });
    expect((await accept(foreignProposal, other)).status).toBe(404);
    expect(await proposalStatus(foreignProposal)).toBe('pending');

    await harness.db.delete(groceryItems).where(eq(groceryItems.id, itemIds.milk));
    const missingItem = await insertProposal(user, {
      listId,
      changes: [
        { action: 'add', name: 'Kūmara', quantity: 2, unit: 'each', aisle: 'produce' },
        { action: 'remove', itemId: itemIds.milk, version: 1 },
      ],
    });
    const missingItemResponse = await accept(missingItem);
    expect(missingItemResponse.status).toBe(409);
    expect((await readJson<ErrorBody>(missingItemResponse)).error.message).toContain('no longer');
    expect(await proposalStatus(missingItem)).toBe('pending');
    const list = await getList(listId);
    expect(list.items.map((item) => item.name)).toEqual(['Rolled oats', 'Bananas']);
    expect(list.items.find((item) => item.id === itemIds.oats)).toMatchObject({ version: 1 });
  });

  it('keeps offline tick-offs merging after a coach change', async () => {
    const { listId, itemIds } = await insertList(user);
    const proposalId = await insertProposal(user, {
      listId,
      changes: [{ action: 'update', itemId: itemIds.oats, version: 1, quantity: 600 }],
    });
    expect((await accept(proposalId)).status).toBe(200);
    expect((await getList(listId)).items.find((item) => item.id === itemIds.oats)).toMatchObject({
      quantity: 600,
      version: 2,
    });

    const staleTick = await apiRequest(
      harness.app,
      `/v1/grocery-lists/${listId}/items/${itemIds.oats}`,
      {
        method: 'PATCH',
        token: user.accessToken,
        body: { checked: true, version: 1 },
      },
    );
    expect(staleTick.status).toBe(409);
    expect((await readJson<ErrorBody>(staleTick)).error.details).toMatchObject({
      currentVersion: 2,
    });
    const mergedTick = await apiRequest(
      harness.app,
      `/v1/grocery-lists/${listId}/items/${itemIds.oats}`,
      {
        method: 'PATCH',
        token: user.accessToken,
        body: { checked: true, version: 2 },
      },
    );
    expect(mergedTick.status).toBe(200);
    expect(await readJson<GroceryItem>(mergedTick)).toMatchObject({
      checked: true,
      version: 3,
      quantity: 600,
    });
  });

  it('rejects invalid payloads, refuses double accepts, supports reject and accepts old proposals', async () => {
    const { listId, itemIds } = await insertList(user);
    const invalid = await insertProposal(user, {
      listId,
      changes: [{ action: 'update', itemId: itemIds.oats, version: 1 }],
    });
    const invalidResponse = await accept(invalid);
    expect(invalidResponse.status).toBe(400);
    expect((await readJson<ErrorBody>(invalidResponse)).error.code).toBe('validation_error');
    expect(await proposalStatus(invalid)).toBe('pending');
    expect((await getList(listId)).items.find((item) => item.id === itemIds.oats)).toMatchObject({
      version: 1,
    });

    const proposalId = await insertProposal(user, {
      listId,
      changes: [{ action: 'update', itemId: itemIds.oats, version: 1, quantity: 600 }],
    });
    expect((await accept(proposalId)).status).toBe(200);
    const second = await accept(proposalId);
    expect(second.status).toBe(409);
    expect((await readJson<ErrorBody>(second)).error.code).toBe('conflict');
    const items = (await getList(listId)).items;
    expect(items.find((item) => item.id === itemIds.oats)).toMatchObject({
      quantity: 600,
      version: 2,
    });

    const rejectId = await insertProposal(user, {
      listId,
      changes: [{ action: 'remove', itemId: itemIds.milk, version: 1 }],
    });
    const rejected = await apiRequest(harness.app, `/v1/proposals/${rejectId}/reject`, {
      method: 'POST',
      token: user.accessToken,
      body: {},
    });
    expect(rejected.status).toBe(200);
    expect(ProposalSchema.parse(await readJson(rejected)).status).toBe('rejected');
    expect((await getList(listId)).items.find((item) => item.id === itemIds.milk)).toBeDefined();

    const oldDate = new Date('2025-01-01T00:00:00.000Z');
    const oldId = await insertProposal(
      user,
      {
        listId,
        changes: [{ action: 'update', itemId: itemIds.bananas, version: 1, quantity: 8 }],
      },
      oldDate,
    );
    expect((await accept(oldId)).status).toBe(200);
    expect((await getList(listId)).items.find((item) => item.id === itemIds.bananas)).toMatchObject(
      { quantity: 8, version: 2 },
    );
  });
});
