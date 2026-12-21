import { RecipeListResponseSchema, RecipeSchema, recipeNutrition } from '@fuelstride/core';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { recipes } from '../src/db/schema.js';
import { SEED_FOODS } from '../src/jobs/meals/foods.js';
import {
  SEED_RECIPE_LIBRARY,
  buildSeedRecipes,
  roundNutrition,
} from '../src/jobs/meals/library.js';
import { seedRecipeLibrary } from '../src/jobs/meals/seed.js';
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

interface RecipePage {
  items: { id: string; title: string; tags: string[] }[];
  nextCursor: string | null;
}

describe('seed recipe library', () => {
  it('has at least 40 original recipes with valid schemas and computed nutrition', () => {
    expect(SEED_RECIPE_LIBRARY.length).toBeGreaterThanOrEqual(40);
    const ids = new Set(SEED_RECIPE_LIBRARY.map((recipe) => recipe.id));
    const titles = new Set(SEED_RECIPE_LIBRARY.map((recipe) => recipe.title));
    expect(ids.size).toBe(SEED_RECIPE_LIBRARY.length);
    expect(titles.size).toBe(SEED_RECIPE_LIBRARY.length);

    const foods = new Map(SEED_FOODS.map((food) => [food.foodId, food]));
    for (const recipe of SEED_RECIPE_LIBRARY) {
      expect(RecipeSchema.safeParse(recipe).success, recipe.title).toBe(true);
      expect(recipe.origin).toBe('library');
      expect(recipe.perServing).toEqual(roundNutrition(recipeNutrition(recipe, SEED_FOODS)));
      expect(recipe.steps.length).toBeGreaterThan(0);
      expect(recipe.tags.length).toBeGreaterThan(0);
      for (const ingredient of recipe.ingredients) {
        expect(ingredient.grams, `${recipe.title}: ${ingredient.name}`).toBeGreaterThan(0);
        expect(ingredient.foodId).toBeDefined();
        const food = ingredient.foodId === undefined ? undefined : foods.get(ingredient.foodId);
        expect(food, `${recipe.title}: ${ingredient.name}`).toBeDefined();
        expect(ingredient.name).toBe(food?.name);
      }
    }

    const allTags = new Set(SEED_RECIPE_LIBRARY.flatMap((recipe) => recipe.tags));
    for (const tag of [
      'breakfast',
      'lunch',
      'dinner',
      'snack',
      'vegetarian',
      'vegan',
      'pescatarian',
      'seasonal-autumn',
      'seasonal-winter',
      'seasonal-spring',
      'seasonal-summer',
    ]) {
      expect(allTags.has(tag), tag).toBe(true);
    }
    expect(buildSeedRecipes()).toEqual(SEED_RECIPE_LIBRARY);
  });

  it('seeds idempotently and updates existing rows in place', async () => {
    const harness = await createHarness();
    try {
      const now = harness.clock.now();
      await expect(seedRecipeLibrary(harness.db, now)).resolves.toBe(SEED_RECIPE_LIBRARY.length);
      await expect(seedRecipeLibrary(harness.db, now)).resolves.toBe(SEED_RECIPE_LIBRARY.length);
      const rows = await harness.db.select().from(recipes);
      expect(rows).toHaveLength(SEED_RECIPE_LIBRARY.length);

      const first = SEED_RECIPE_LIBRARY[0]!;
      await harness.db
        .update(recipes)
        .set({ title: 'Stale title' })
        .where(eq(recipes.id, first.id));
      await seedRecipeLibrary(harness.db, now);
      const restored = await harness.db.select().from(recipes).where(eq(recipes.id, first.id));
      expect(restored[0]?.title).toBe(first.title);
    } finally {
      await harness.close();
    }
  }, 60_000);

  it('references only foods present in the seed composition table', () => {
    const foodIds = new Set(SEED_FOODS.map((food) => food.foodId));
    for (const recipe of SEED_RECIPE_LIBRARY) {
      for (const ingredient of recipe.ingredients) {
        expect(foodIds.has(ingredient.foodId ?? '')).toBe(true);
      }
    }
  });
});

describe('recipes routes', () => {
  let harness: TestHarness;
  let user: SignedUpUser;

  beforeEach(async () => {
    harness = await createHarness();
    user = await signUp(harness);
    await seedRecipeLibrary(harness.db, harness.clock.now());
  });

  afterEach(async () => {
    await harness.close().catch(() => undefined);
  });

  it('lists recipes with tag, search and cursor pagination', async () => {
    const first = SEED_RECIPE_LIBRARY[0]!;
    const response = await apiRequest(harness.app, '/v1/recipes?limit=2', {
      token: user.accessToken,
    });
    expect(response.status).toBe(200);
    const page = await readJson<RecipePage>(response);
    expect(page.items.map((item) => item.id)).toEqual(
      SEED_RECIPE_LIBRARY.slice(0, 2).map((recipe) => recipe.id),
    );
    expect(page.nextCursor).toBe(SEED_RECIPE_LIBRARY[1]!.id);

    const next = await apiRequest(
      harness.app,
      `/v1/recipes?limit=2&cursor=${page.nextCursor ?? ''}`,
      { token: user.accessToken },
    );
    const nextPage = await readJson<RecipePage>(next);
    expect(nextPage.items.map((item) => item.id)).toEqual(
      SEED_RECIPE_LIBRARY.slice(2, 4).map((recipe) => recipe.id),
    );

    const tagged = await apiRequest(harness.app, '/v1/recipes?tag=vegan', {
      token: user.accessToken,
    });
    expect(tagged.status).toBe(200);
    const taggedPage = await readJson<RecipePage>(tagged);
    expect(taggedPage.items.length).toBeGreaterThan(0);
    expect(taggedPage.items.every((item) => item.tags.includes('vegan'))).toBe(true);
    expect(taggedPage.nextCursor).toBeNull();

    const searched = await apiRequest(harness.app, '/v1/recipes?search=kumara', {
      token: user.accessToken,
    });
    const searchedPage = await readJson<RecipePage>(searched);
    expect(searchedPage.items.some((item) => item.id === first.id)).toBe(false);
    expect(searchedPage.items.length).toBeGreaterThan(0);

    const matching = await apiRequest(
      harness.app,
      `/v1/recipes?search=${encodeURIComponent(first.title.slice(0, 8))}`,
      { token: user.accessToken },
    );
    const matchingPage = await readJson<RecipePage>(matching);
    expect(matchingPage.items.some((item) => item.id === first.id)).toBe(true);
  });

  it('filters recipes by ingredient name search and rejects invalid cursors', async () => {
    const response = await apiRequest(harness.app, '/v1/recipes?search=feijoa', {
      token: user.accessToken,
    });
    expect(response.status).toBe(200);
    const page = await readJson<RecipePage>(response);
    expect(page.items.length).toBeGreaterThan(0);
    const invalid = await apiRequest(harness.app, '/v1/recipes?cursor=not-a-uuid', {
      token: user.accessToken,
    });
    expect(invalid.status).toBe(400);
    const body = await readJson<ErrorBody>(invalid);
    expect(body.error.code).toBe('validation_error');
  });

  it('returns one recipe and 404 for an unknown id', async () => {
    const recipe = SEED_RECIPE_LIBRARY[0]!;
    const response = await apiRequest(harness.app, `/v1/recipes/${recipe.id}`, {
      token: user.accessToken,
    });
    expect(response.status).toBe(200);
    const body = await readJson(response);
    expect(RecipeSchema.parse(body)).toEqual(recipe);
    expect(RecipeListResponseSchema.safeParse({ items: [body], nextCursor: null }).success).toBe(
      true,
    );

    const missing = await apiRequest(
      harness.app,
      '/v1/recipes/01936c8e-1c2a-7000-8000-000000000fff',
      { token: user.accessToken },
    );
    expect(missing.status).toBe(404);
    const missingBody = await readJson<ErrorBody>(missing);
    expect(missingBody.error.code).toBe('not_found');

    const invalid = await apiRequest(harness.app, '/v1/recipes/not-a-uuid', {
      token: user.accessToken,
    });
    expect(invalid.status).toBe(400);
  });

  it('requires auth and rate limits per user', async () => {
    const noAuth = await apiRequest(harness.app, '/v1/recipes');
    expect(noAuth.status).toBe(401);

    const limited = await createHarness({ rateLimits: { userMax: 1, ipMax: 100 } });
    try {
      const other = await signUp(limited);
      const first = await apiRequest(limited.app, '/v1/recipes', { token: other.accessToken });
      expect(first.status).toBe(200);
      const second = await apiRequest(limited.app, '/v1/recipes', { token: other.accessToken });
      expect(second.status).toBe(429);
    } finally {
      await limited.close();
    }
  });
});
