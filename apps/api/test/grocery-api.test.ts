import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import {
  GroceryListEstimateResponseSchema,
  GroceryListSchema,
  PantryItemSchema,
  PriceObservationSchema,
  RecipeSchema,
  RetailerListResponseSchema,
  type MealPlan,
  type Recipe,
} from '@fuelstride/core';
import { and, eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { createApp } from '../src/app.js';
import { uuidv7 } from '../src/crypto.js';
import {
  groceryItems,
  nationalAveragePrices,
  priceObservations,
  profiles,
} from '../src/db/schema.js';
import {
  importNationalAveragePrices,
  parseStatsNzPricesCsv,
} from '../scripts/import-stats-nz-prices.js';
import {
  apiRequest,
  createHarness,
  readJson,
  signUp,
  type SignedUpUser,
  type TestHarness,
} from './harness.js';

const RECIPE_A_ID = '01936c8e-1c2a-7000-8000-000000000401';
const RECIPE_B_ID = '01936c8e-1c2a-7000-8000-000000000402';
const MEAL_PLAN_ID = '01936c8e-1c2a-7000-8000-000000000403';

const recipeA: Recipe = {
  id: RECIPE_A_ID,
  title: 'Overnight oats',
  servings: 2,
  timeMin: 10,
  ingredients: [
    { name: 'Rolled oats', quantity: 80, unit: 'g', grams: 80, category: 'pantry' },
    { name: 'Milk', quantity: 250, unit: 'ml', grams: 250, category: 'dairy_eggs' },
  ],
  steps: ['Mix and chill overnight.'],
  perServing: { energyKJ: 1200, proteinG: 12, carbsG: 40, fatG: 6, fibreG: 5 },
  tags: ['breakfast'],
  origin: 'library',
};

const recipeB: Recipe = {
  id: RECIPE_B_ID,
  title: 'Banana snack',
  servings: 1,
  timeMin: 2,
  ingredients: [
    { name: 'Rolled oats', quantity: 100, unit: 'g', grams: 100, category: 'pantry' },
    { name: 'Banana', quantity: 2, unit: 'each', grams: 240, category: 'produce' },
  ],
  steps: ['Slice and serve.'],
  perServing: { energyKJ: 900, proteinG: 5, carbsG: 45, fatG: 2, fibreG: 6 },
  tags: ['snack'],
  origin: 'library',
};

const mealPlan: MealPlan = {
  id: MEAL_PLAN_ID,
  userId: '01936c8e-1c2a-7000-8000-000000000001',
  weekStart: '2026-12-21',
  status: 'active',
  days: [
    {
      date: '2026-12-21',
      meals: [
        { slot: 'breakfast', recipeId: RECIPE_A_ID, servings: 4 },
        { slot: 'snack', recipeId: RECIPE_B_ID, servings: 1 },
      ],
    },
  ],
};

interface ErrorBody {
  error: { code: string; message: string; details?: unknown };
}

interface GroceryListBody {
  id: string;
  userId: string;
  mealPlanId?: string;
  title: string;
  retailer?: string;
  items: {
    id: string;
    name: string;
    quantity: number;
    unit: string;
    grams?: number;
    aisle: string;
    checked: boolean;
    fromRecipeIds: string[];
    version: number;
    estimate?: { cents: number; basis: string; observedAt?: string; retailer?: string };
  }[];
}

interface EstimateBody {
  listId: string;
  totalCents: number;
  items: {
    itemId: string;
    estimate: { cents: number; basis: string; observedAt?: string; retailer?: string };
    ageDays?: number;
  }[];
  retailers: {
    retailer: string;
    totalCents: number;
    pricedCount: number;
    estimatedCount: number;
    noPriceCount: number;
    counts: { ownPrice: number; feed: number; nationalAverage: number; none: number };
    items: {
      itemId: string;
      estimate: { cents: number; basis: string; observedAt?: string; retailer?: string };
      ageDays?: number;
    }[];
  }[];
}

async function createListFromMealPlan(
  harness: TestHarness,
  user: SignedUpUser,
  title = 'Christmas week',
): Promise<GroceryListBody> {
  const response = await apiRequest(harness.app, '/v1/grocery-lists', {
    method: 'POST',
    token: user.accessToken,
    body: {
      title,
      mealPlanId: MEAL_PLAN_ID,
      retailer: 'paknsave',
      mealPlan,
      recipes: [recipeA, recipeB],
    },
  });
  if (response.status !== 201) {
    throw new Error(`create grocery list failed with ${String(response.status)}`);
  }
  return readJson<GroceryListBody>(response);
}

const PRICE_BODY = {
  name: 'Rolled oats',
  brand: 'Harraways',
  retailer: 'new_world',
  storeName: 'New World Test',
  packSize: 1,
  packUnit: 'kg',
  priceCents: 549,
  unitPriceCents: 549,
  unitPriceBasis: 'kg',
  isSpecial: false,
};

describe('grocery and prices API', () => {
  it('serves health checks through the standalone createApp entry', async () => {
    const harness = await createHarness();
    try {
      const app = createApp({
        config: harness.config,
        logger: harness.logger,
        db: harness.db,
      });
      const response = await apiRequest(app, '/healthz');
      expect(response.status).toBe(200);
    } finally {
      await harness.close();
    }
  });

  it('builds a grocery list from a meal plan with the kitchen engine', async () => {
    const harness = await createHarness();
    try {
      const user = await signUp(harness);
      expect(RecipeSchema.safeParse(recipeA).success).toBe(true);
      const list = await createListFromMealPlan(harness, user);
      expect(GroceryListSchema.safeParse(list).success).toBe(true);
      expect(list.title).toBe('Christmas week');
      expect(list.mealPlanId).toBe(MEAL_PLAN_ID);
      expect(list.retailer).toBe('paknsave');
      expect(
        list.items.map((item) => ({
          name: item.name,
          quantity: item.quantity,
          unit: item.unit,
          aisle: item.aisle,
          checked: item.checked,
          version: item.version,
          fromRecipeIds: [...item.fromRecipeIds].sort(),
        })),
      ).toEqual([
        {
          name: 'Banana',
          quantity: 2,
          unit: 'each',
          aisle: 'produce',
          checked: false,
          version: 1,
          fromRecipeIds: [RECIPE_B_ID],
        },
        {
          name: 'Milk',
          quantity: 500,
          unit: 'ml',
          aisle: 'dairy_eggs',
          checked: false,
          version: 1,
          fromRecipeIds: [RECIPE_A_ID],
        },
        {
          name: 'Rolled oats',
          quantity: 260,
          unit: 'g',
          aisle: 'pantry',
          checked: false,
          version: 1,
          fromRecipeIds: [RECIPE_A_ID, RECIPE_B_ID].sort(),
        },
      ]);

      const fetched = await apiRequest(harness.app, `/v1/grocery-lists/${list.id}`, {
        token: user.accessToken,
      });
      expect(fetched.status).toBe(200);
      await expect(readJson<GroceryListBody>(fetched)).resolves.toMatchObject({
        id: list.id,
        title: 'Christmas week',
        items: list.items,
      });

      const updated = await apiRequest(harness.app, `/v1/grocery-lists/${list.id}`, {
        method: 'PATCH',
        token: user.accessToken,
        body: { title: 'Updated week' },
      });
      expect(updated.status).toBe(200);
      await expect(readJson<GroceryListBody>(updated)).resolves.toMatchObject({
        title: 'Updated week',
        retailer: 'paknsave',
      });
      const retailerOnly = await apiRequest(harness.app, `/v1/grocery-lists/${list.id}`, {
        method: 'PATCH',
        token: user.accessToken,
        body: { retailer: 'new_world' },
      });
      expect(retailerOnly.status).toBe(200);
      await expect(readJson<GroceryListBody>(retailerOnly)).resolves.toMatchObject({
        title: 'Updated week',
        retailer: 'new_world',
      });
      const mealPlanIdOnly = await apiRequest(harness.app, '/v1/grocery-lists', {
        method: 'POST',
        token: user.accessToken,
        body: { title: 'Linked only', mealPlanId: MEAL_PLAN_ID },
      });
      expect(mealPlanIdOnly.status).toBe(201);
      await expect(readJson<GroceryListBody>(mealPlanIdOnly)).resolves.toMatchObject({
        mealPlanId: MEAL_PLAN_ID,
        items: [],
      });

      const withPantry = await apiRequest(harness.app, '/v1/pantry', {
        method: 'POST',
        token: user.accessToken,
        body: { name: 'Rolled oats', quantity: 10000, unit: 'g' },
      });
      expect(withPantry.status).toBe(201);
      const subtracted = await createListFromMealPlan(harness, user, 'After pantry update');
      expect(subtracted.items.map((item) => item.name)).toEqual(['Banana', 'Milk']);
      expect(subtracted.items.find((item) => item.name === 'Rolled oats')).toBeUndefined();

      const page = await apiRequest(harness.app, '/v1/grocery-lists?limit=1', {
        token: user.accessToken,
      });
      expect(page.status).toBe(200);
      const pageBody = await readJson<{ items: GroceryListBody[]; nextCursor: string | null }>(
        page,
      );
      expect(pageBody.items).toHaveLength(1);
      expect(pageBody.nextCursor).toBe(pageBody.items[0]?.id);
      const pageTwo = await apiRequest(
        harness.app,
        `/v1/grocery-lists?limit=2&cursor=${pageBody.nextCursor ?? ''}`,
        { token: user.accessToken },
      );
      expect(pageTwo.status).toBe(200);
      const pageTwoBody = await readJson<{ items: GroceryListBody[]; nextCursor: string | null }>(
        pageTwo,
      );
      expect(pageTwoBody.items).toHaveLength(2);
      expect(pageTwoBody.nextCursor).toBeNull();

      const emptyUser = await signUp(harness, 'empty@example.test');
      const emptyPage = await apiRequest(harness.app, '/v1/grocery-lists', {
        token: emptyUser.accessToken,
      });
      await expect(
        readJson<{ items: GroceryListBody[]; nextCursor: string | null }>(emptyPage),
      ).resolves.toEqual({ items: [], nextCursor: null });
      const emptyPantry = await apiRequest(harness.app, '/v1/pantry', {
        token: emptyUser.accessToken,
      });
      await expect(
        readJson<{ items: unknown[]; nextCursor: string | null }>(emptyPantry),
      ).resolves.toEqual({ items: [], nextCursor: null });
    } finally {
      await harness.close();
    }
  });

  it('buys for the household, and leaves a list alone when the household changes', async () => {
    const harness = await createHarness();
    try {
      const user = await signUp(harness);
      const household = async (householdSize: number) => {
        const response = await apiRequest(harness.app, '/v1/me', {
          method: 'PATCH',
          token: user.accessToken,
          body: { householdSize },
        });
        expect(response.status).toBe(200);
      };
      const amounts = (list: GroceryListBody) =>
        list.items.map((item) => [item.name, item.quantity, item.unit]);

      await household(1);
      const alone = await createListFromMealPlan(harness, user);
      await household(2);
      const two = await createListFromMealPlan(harness, user);
      await household(5);
      const five = await createListFromMealPlan(harness, user);
      const oats = (list: GroceryListBody) =>
        list.items.find((item) => item.name === 'Rolled oats')?.quantity ?? 0;
      expect(oats(two)).toBeGreaterThan(oats(alone));
      expect(oats(five)).toBeGreaterThan(oats(two));

      const [first] = two.items;
      if (first === undefined) throw new Error('The list is empty');
      const edited = await apiRequest(
        harness.app,
        `/v1/grocery-lists/${two.id}/items/${first.id}`,
        {
          method: 'PATCH',
          token: user.accessToken,
          body: { version: first.version, checked: true, quantity: 7 },
        },
      );
      expect(edited.status).toBe(200);
      await household(1);
      const after = await apiRequest(harness.app, `/v1/grocery-lists/${two.id}`, {
        token: user.accessToken,
      });
      const kept = await readJson<GroceryListBody>(after);
      expect(kept.items[0]).toMatchObject({ checked: true, quantity: 7 });
      expect(amounts(kept).slice(1)).toEqual(amounts(two).slice(1));
    } finally {
      await harness.close();
    }
  });

  it('rejects invalid meal plans, missing recipes and other users lists', async () => {
    const harness = await createHarness();
    try {
      const user = await signUp(harness);
      const missingRecipes = await apiRequest(harness.app, '/v1/grocery-lists', {
        method: 'POST',
        token: user.accessToken,
        body: { title: 'No recipes', mealPlan },
      });
      expect(missingRecipes.status).toBe(400);
      expect((await readJson<ErrorBody>(missingRecipes)).error.code).toBe('validation_error');

      const unknownRecipe = await apiRequest(harness.app, '/v1/grocery-lists', {
        method: 'POST',
        token: user.accessToken,
        body: {
          title: 'Unknown recipe',
          mealPlan,
          recipes: [recipeA],
        },
      });
      expect(unknownRecipe.status).toBe(400);

      const empty = await apiRequest(harness.app, '/v1/grocery-lists', {
        method: 'POST',
        token: user.accessToken,
        body: { title: 'Simple list' },
      });
      expect(empty.status).toBe(201);
      const list = await readJson<GroceryListBody>(empty);
      expect(list.items).toEqual([]);

      const other = await signUp(harness, 'other@example.test');
      const forbidden = await apiRequest(harness.app, `/v1/grocery-lists/${list.id}`, {
        token: other.accessToken,
      });
      expect(forbidden.status).toBe(404);
      const badCursor = await apiRequest(harness.app, '/v1/grocery-lists?cursor=not-a-uuid', {
        token: user.accessToken,
      });
      expect(badCursor.status).toBe(400);
      const noAuth = await apiRequest(harness.app, '/v1/grocery-lists');
      expect(noAuth.status).toBe(401);
    } finally {
      await harness.close();
    }
  });

  it('merges concurrent item updates with per-item version numbers', async () => {
    const harness = await createHarness();
    try {
      const user = await signUp(harness);
      const list = await createListFromMealPlan(harness, user);
      const item = list.items[0];
      if (item === undefined) throw new Error('expected an item');
      const path = `/v1/grocery-lists/${list.id}/items/${item.id}`;

      const first = await apiRequest(harness.app, path, {
        method: 'PATCH',
        token: user.accessToken,
        body: { checked: true, version: item.version },
      });
      expect(first.status).toBe(200);
      const firstBody = await readJson<GroceryListBody['items'][number]>(first);
      expect(firstBody).toMatchObject({ checked: true, version: 2 });

      const stale = await apiRequest(harness.app, path, {
        method: 'PATCH',
        token: user.accessToken,
        body: { checked: false, version: 1 },
      });
      expect(stale.status).toBe(409);
      const staleBody = await readJson<ErrorBody>(stale);
      expect(staleBody.error.code).toBe('conflict');
      expect(staleBody.error.details).toMatchObject({ currentVersion: 2 });

      const missingVersion = await apiRequest(harness.app, path, {
        method: 'PATCH',
        token: user.accessToken,
        body: { checked: false },
      });
      expect(missingVersion.status).toBe(400);

      const [left, right] = await Promise.all([
        apiRequest(harness.app, path, {
          method: 'PATCH',
          token: user.accessToken,
          body: { checked: false, version: 2 },
        }),
        apiRequest(harness.app, path, {
          method: 'PATCH',
          token: user.accessToken,
          body: { quantity: 6, version: 2 },
        }),
      ]);
      expect([left.status, right.status].sort()).toEqual([200, 409]);

      const current = await apiRequest(harness.app, `/v1/grocery-lists/${list.id}`, {
        token: user.accessToken,
      });
      const currentBody = await readJson<GroceryListBody>(current);
      expect(currentBody.items[0]?.version).toBe(3);

      const other = await signUp(harness, 'other@example.test');
      const forbidden = await apiRequest(harness.app, path, {
        method: 'PATCH',
        token: other.accessToken,
        body: { checked: true, version: 3 },
      });
      expect(forbidden.status).toBe(404);

      const quantityOnly = await apiRequest(harness.app, path, {
        method: 'PATCH',
        token: user.accessToken,
        body: { quantity: 5, version: 3 },
      });
      expect(quantityOnly.status).toBe(200);
      const missingItem = await apiRequest(
        harness.app,
        `/v1/grocery-lists/${list.id}/items/${uuidv7()}`,
        { method: 'PATCH', token: user.accessToken, body: { checked: true, version: 1 } },
      );
      expect(missingItem.status).toBe(404);
    } finally {
      await harness.close();
    }
  });

  it('estimates a list from each price basis with basis, age and per-retailer totals', async () => {
    const harness = await createHarness();
    try {
      const user = await signUp(harness);
      const created = await apiRequest(harness.app, '/v1/grocery-lists', {
        method: 'POST',
        token: user.accessToken,
        body: { title: 'Price check', retailer: 'new_world' },
      });
      expect(created.status).toBe(201);
      const list = await readJson<GroceryListBody>(created);

      // Own price through the API for Rolled oats (500 g needs one 1 kg pack).
      const price = await apiRequest(harness.app, '/v1/prices', {
        method: 'POST',
        token: user.accessToken,
        body: PRICE_BODY,
      });
      expect(price.status).toBe(201);
      const storedPrice = await readJson<{ id: string; origin: string; userId: string }>(price);
      expect(storedPrice).toMatchObject({ origin: 'manual', userId: user.userId });
      expect(PriceObservationSchema.safeParse(storedPrice).success).toBe(true);

      // Feed and national average rows as they would arrive from a feed importer / Stats NZ script.
      const feedId = uuidv7();
      const twoDaysAgo = new Date(Date.parse('2026-12-21T00:00:00.000Z') - 2 * 86_400_000);
      await harness.db.insert(priceObservations).values({
        id: feedId,
        userId: null,
        name: 'Banana',
        retailer: 'paknsave',
        packSize: 1,
        packUnit: 'each',
        priceCents: 150,
        unitPriceCents: 150,
        unitPriceBasis: 'each',
        isSpecial: false,
        observedAt: twoDaysAgo,
        origin: 'feed',
      });
      const sampleCsv = await readFile(
        fileURLToPath(new URL('./fixtures/stats-nz-prices.sample.csv', import.meta.url)),
        'utf8',
      );
      const parsed = parseStatsNzPricesCsv(sampleCsv);
      expect(parsed.map((row) => row.name)).toEqual([
        'Rolled oats',
        'Bananas',
        'Standard milk',
        'Brown eggs',
      ]);
      const averages = parseStatsNzPricesCsv(
        'Period,Series Title,Units,Data Value\n2026.11,"Milk, per litre","Dollars per litre",2.85\n',
      );
      expect(averages).toHaveLength(1);
      expect(averages[0]).toMatchObject({ name: 'Milk', unitPriceBasis: 'l' });
      expect(averages[0]?.unitPriceCents).toBe(285);
      expect(averages[0]?.observedAt?.toISOString()).toBe('2026-11-01T00:00:00.000Z');
      expect(await importNationalAveragePrices(harness.db, averages, harness.clock.now())).toBe(1);
      expect(await importNationalAveragePrices(harness.db, averages, harness.clock.now())).toBe(1);
      const averageRows = await harness.db.select().from(nationalAveragePrices);
      expect(averageRows).toHaveLength(1);
      expect(averageRows[0]).toMatchObject({ name: 'Milk', unitPriceCents: 285 });

      // Add items directly so the estimate sees the four bases on one list.
      const itemInputs = [
        { name: 'Rolled oats', quantity: 500, unit: 'g' as const, aisle: 'pantry' as const },
        { name: 'Banana', quantity: 1, unit: 'each' as const, aisle: 'produce' as const },
        { name: 'Milk', quantity: 1000, unit: 'ml' as const, aisle: 'dairy_eggs' as const },
        { name: 'Dragon fruit', quantity: 1, unit: 'each' as const, aisle: 'produce' as const },
      ];
      for (const [index, input] of itemInputs.entries()) {
        await harness.db.insert(groceryItems).values({
          id: uuidv7(),
          listId: list.id,
          position: index,
          name: input.name,
          quantity: input.quantity,
          unit: input.unit,
          grams: null,
          aisle: input.aisle,
          checked: false,
          fromRecipeIds: [],
          version: 1,
          createdAt: harness.clock.now(),
          updatedAt: harness.clock.now(),
        });
      }

      const response = await apiRequest(harness.app, `/v1/grocery-lists/${list.id}/estimate`, {
        token: user.accessToken,
      });
      expect(response.status).toBe(200);
      const estimate = await readJson<EstimateBody>(response);
      expect(GroceryListEstimateResponseSchema.safeParse(estimate).success).toBe(true);
      expect(estimate.listId).toBe(list.id);
      expect(estimate.items.map((item) => item.estimate.basis)).toEqual([
        'own_price',
        'feed',
        'national_average',
        'none',
      ]);
      expect(estimate.items.map((item) => item.estimate.cents)).toEqual([549, 150, 285, 0]);
      expect(estimate.items[0]?.estimate.retailer).toBe('new_world');
      expect(estimate.items[0]?.ageDays).toBe(0);
      expect(estimate.items[1]?.ageDays).toBe(2);
      expect(estimate.items[2]?.ageDays).toBe(50);
      expect(estimate.items[3]?.ageDays).toBeUndefined();
      expect(estimate.totalCents).toBe(984);
      expect(estimate.retailers).toHaveLength(9);
      const newWorld = estimate.retailers.find((entry) => entry.retailer === 'new_world');
      expect(newWorld).toMatchObject({
        pricedCount: 2,
        estimatedCount: 1,
        noPriceCount: 2,
        counts: { ownPrice: 1, feed: 0, nationalAverage: 1, none: 2 },
        totalCents: 834,
      });

      const perRetailer = await apiRequest(
        harness.app,
        `/v1/grocery-lists/${list.id}/estimate?retailer=paknsave`,
        { token: user.accessToken },
      );
      expect(perRetailer.status).toBe(200);
      const paknsave = await readJson<EstimateBody>(perRetailer);
      expect(paknsave.retailers.map((entry) => entry.retailer)).toEqual(['paknsave']);
      expect(paknsave.items.map((item) => item.estimate.basis)).toEqual([
        'none',
        'feed',
        'national_average',
        'none',
      ]);
      expect(paknsave.items[1]?.estimate.retailer).toBe('paknsave');

      const badRetailer = await apiRequest(
        harness.app,
        `/v1/grocery-lists/${list.id}/estimate?retailer=unknown`,
        { token: user.accessToken },
      );
      expect(badRetailer.status).toBe(400);

      await harness.db.insert(nationalAveragePrices).values({
        id: uuidv7(),
        name: 'Dragon fruit',
        unitPriceCents: 999,
        unitPriceBasis: 'each',
        observedAt: null,
        updatedAt: harness.clock.now(),
      });
      const undated = await apiRequest(harness.app, `/v1/grocery-lists/${list.id}/estimate`, {
        token: user.accessToken,
      });
      const undatedBody = await readJson<EstimateBody>(undated);
      expect(undatedBody.items[3]).toMatchObject({
        estimate: { cents: 999, basis: 'national_average' },
      });
      expect(undatedBody.items[3]?.ageDays).toBeUndefined();

      await harness.db.delete(profiles).where(eq(profiles.userId, user.userId));
      const defaultZone = await apiRequest(harness.app, `/v1/grocery-lists/${list.id}/estimate`, {
        token: user.accessToken,
      });
      expect(defaultZone.status).toBe(200);
      const listWithItems = await apiRequest(harness.app, `/v1/grocery-lists/${list.id}`, {
        token: user.accessToken,
      });
      expect(listWithItems.status).toBe(200);
    } finally {
      await harness.close();
    }
  });

  it('supports pantry CRUD, manual prices and retailer deep link templates', async () => {
    const harness = await createHarness();
    try {
      const user = await signUp(harness);
      const created = await apiRequest(harness.app, '/v1/pantry', {
        method: 'POST',
        token: user.accessToken,
        body: { name: 'Rolled oats', quantity: 750, unit: 'g', expiresOn: '2027-03-01' },
      });
      expect(created.status).toBe(201);
      const item = await readJson<{ id: string; name: string; quantity: number }>(created);
      expect(PantryItemSchema.safeParse(item).success).toBe(true);
      harness.clock.advance(10);
      const second = await apiRequest(harness.app, '/v1/pantry', {
        method: 'POST',
        token: user.accessToken,
        body: { name: 'Chia seeds', quantity: 250, unit: 'g' },
      });
      expect(second.status).toBe(201);

      const listed = await apiRequest(harness.app, '/v1/pantry?limit=1', {
        token: user.accessToken,
      });
      expect(listed.status).toBe(200);
      const page = await readJson<{ items: { id: string }[]; nextCursor: string | null }>(listed);
      expect(page.items.map((entry) => entry.id)).toEqual([item.id]);
      expect(page.nextCursor).toBe(item.id);
      const pantryNextPage = await apiRequest(
        harness.app,
        `/v1/pantry?cursor=${page.nextCursor ?? ''}`,
        { token: user.accessToken },
      );
      expect(pantryNextPage.status).toBe(200);
      const pantryNextBody = await readJson<{
        items: { id: string }[];
        nextCursor: string | null;
      }>(pantryNextPage);
      expect(pantryNextBody.items).toHaveLength(1);
      expect(pantryNextBody.nextCursor).toBeNull();
      const badCursor = await apiRequest(harness.app, '/v1/pantry?cursor=nope', {
        token: user.accessToken,
      });
      expect(badCursor.status).toBe(400);

      const updated = await apiRequest(harness.app, `/v1/pantry/${item.id}`, {
        method: 'PATCH',
        token: user.accessToken,
        body: { name: 'Oats', quantity: 500, unit: 'g', expiresOn: '2027-04-01' },
      });
      expect(updated.status).toBe(200);
      await expect(
        readJson<{ name: string; quantity: number; expiresOn: string }>(updated),
      ).resolves.toMatchObject({
        name: 'Oats',
        quantity: 500,
        expiresOn: '2027-04-01',
      });
      const quantityOnly = await apiRequest(harness.app, `/v1/pantry/${item.id}`, {
        method: 'PATCH',
        token: user.accessToken,
        body: { quantity: 400 },
      });
      expect(quantityOnly.status).toBe(200);
      const nameOnly = await apiRequest(harness.app, `/v1/pantry/${item.id}`, {
        method: 'PATCH',
        token: user.accessToken,
        body: { name: 'Oats only' },
      });
      expect(nameOnly.status).toBe(200);

      const other = await signUp(harness, 'other@example.test');
      const forbidden = await apiRequest(harness.app, `/v1/pantry/${item.id}`, {
        method: 'DELETE',
        token: other.accessToken,
      });
      expect(forbidden.status).toBe(404);

      const removed = await apiRequest(harness.app, `/v1/pantry/${item.id}`, {
        method: 'DELETE',
        token: user.accessToken,
      });
      expect(removed.status).toBe(204);
      const missing = await apiRequest(harness.app, `/v1/pantry/${item.id}`, {
        method: 'PATCH',
        token: user.accessToken,
        body: { quantity: 1 },
      });
      expect(missing.status).toBe(404);

      const retailers = await apiRequest(harness.app, '/v1/retailers', {
        token: user.accessToken,
      });
      expect(retailers.status).toBe(200);
      const retailerBody = await readJson<{
        items: {
          id: string;
          displayName: string;
          hasMemberPricing: boolean;
          searchUrlTemplate: string | null;
        }[];
        nextCursor: string | null;
      }>(retailers);
      expect(RetailerListResponseSchema.safeParse(retailerBody).success).toBe(true);
      expect(retailerBody.items).toHaveLength(9);
      expect(retailerBody.items.find((entry) => entry.id === 'woolworths_nz')).toMatchObject({
        displayName: 'Woolworths NZ',
        hasMemberPricing: true,
        searchUrlTemplate: 'https://www.woolworths.co.nz/shop/searchproducts?search={query}',
      });
      expect(retailerBody.items.find((entry) => entry.id === 'four_square')).toMatchObject({
        searchUrlTemplate: null,
      });
      const nextPage = await apiRequest(harness.app, '/v1/retailers?limit=2&cursor=woolworths_nz', {
        token: user.accessToken,
      });
      const nextBody = await readJson<{
        items: { id: string }[];
        nextCursor: string | null;
      }>(nextPage);
      expect(nextBody.items.map((entry) => entry.id)).toEqual(['new_world', 'paknsave']);
      expect(nextBody.nextCursor).toBe('paknsave');
      const badRetailerCursor = await apiRequest(harness.app, '/v1/retailers?cursor=nope', {
        token: user.accessToken,
      });
      expect(badRetailerCursor.status).toBe(400);
    } finally {
      await harness.close();
    }
  });

  it('updates and separates prices by user', async () => {
    const harness = await createHarness();
    try {
      const user = await signUp(harness);
      const other = await signUp(harness, 'other@example.test');
      const created = await apiRequest(harness.app, '/v1/prices', {
        method: 'POST',
        token: user.accessToken,
        body: PRICE_BODY,
      });
      expect(created.status).toBe(201);
      const ownRows = await harness.db
        .select()
        .from(priceObservations)
        .where(
          and(eq(priceObservations.userId, user.userId), eq(priceObservations.name, 'Rolled oats')),
        );
      expect(ownRows).toHaveLength(1);
      const full = await apiRequest(harness.app, '/v1/prices', {
        method: 'POST',
        token: user.accessToken,
        body: {
          ...PRICE_BODY,
          barcode: '9400000000012',
          memberPriceCents: 499,
          multiBuy: { quantity: 2, totalCents: 980 },
          isSpecial: true,
          validFrom: '2026-12-16',
          validTo: '2026-12-22',
          origin: 'receipt',
          observedAt: '2026-12-20T03:15:00Z',
        },
      });
      expect(full.status).toBe(201);
      await expect(readJson<Record<string, unknown>>(full)).resolves.toMatchObject({
        barcode: '9400000000012',
        memberPriceCents: 499,
        multiBuy: { quantity: 2, totalCents: 980 },
        origin: 'receipt',
        observedAt: '2026-12-20T03:15:00.000Z',
      });
      const minimalPrice = await apiRequest(harness.app, '/v1/prices', {
        method: 'POST',
        token: user.accessToken,
        body: {
          name: 'Bananas',
          retailer: 'paknsave',
          packSize: 1,
          packUnit: 'kg',
          priceCents: 299,
          unitPriceCents: 299,
          unitPriceBasis: 'kg',
          isSpecial: false,
        },
      });
      expect(minimalPrice.status).toBe(201);
      const otherEstimateResponse = await apiRequest(harness.app, '/v1/grocery-lists', {
        method: 'POST',
        token: other.accessToken,
        body: { title: 'Other list' },
      });
      const otherList = await readJson<GroceryListBody>(otherEstimateResponse);
      await harness.db.insert(groceryItems).values({
        id: uuidv7(),
        listId: otherList.id,
        position: 0,
        name: 'Rolled oats',
        quantity: 1000,
        unit: 'g',
        grams: 1000,
        aisle: 'pantry',
        checked: false,
        fromRecipeIds: [],
        version: 1,
        createdAt: harness.clock.now(),
        updatedAt: harness.clock.now(),
      });
      const otherEstimate = await apiRequest(
        harness.app,
        `/v1/grocery-lists/${otherList.id}/estimate`,
        { token: other.accessToken },
      );
      const otherEstimateBody = await readJson<EstimateBody>(otherEstimate);
      expect(otherEstimateBody.items[0]?.estimate.basis).toBe('none');
      const invalid = await apiRequest(harness.app, '/v1/prices', {
        method: 'POST',
        token: other.accessToken,
        body: { ...PRICE_BODY, validFrom: '2026-12-22', validTo: '2026-12-16' },
      });
      expect(invalid.status).toBe(400);
      const noAuth = await apiRequest(harness.app, '/v1/prices', {
        method: 'POST',
        body: PRICE_BODY,
      });
      expect(noAuth.status).toBe(401);
    } finally {
      await harness.close();
    }
  });
});
