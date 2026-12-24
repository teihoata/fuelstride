import { describe, expect, it } from 'vitest';

import { estimateItem } from '../src/grocery/estimate.js';
import { buildGroceryList } from '../src/grocery/list.js';
import type { PantryItem, PriceObservation } from '../src/schemas/grocery.js';
import type { Ingredient, MealPlan, Recipe } from '../src/schemas/nutrition.js';

const USER_ID = '01936c8e-1c2a-7000-8000-000000000201';

function ingredient(
  name: string,
  quantity: number,
  unit: Ingredient['unit'],
  grams: number,
): Ingredient {
  return { name, quantity, unit, grams, category: 'pantry' };
}

function recipe(id: string, servings: number, ingredients: Ingredient[]): Recipe {
  return {
    id,
    title: 'Traybake',
    servings,
    timeMin: 20,
    ingredients,
    steps: ['Cook.'],
    perServing: { energyKJ: 1000, proteinG: 20, carbsG: 30, fatG: 10, fibreG: 5 },
    tags: [],
    origin: 'library',
  };
}

/** One person's portions of each recipe, one dinner a day. */
function plan(...meals: [Recipe, number][]): MealPlan {
  return {
    id: '01936c8e-1c2a-7000-8000-000000000202',
    userId: USER_ID,
    weekStart: '2026-12-21',
    status: 'active',
    days: meals.map(([used, servings], index) => ({
      date: `2026-12-${String(21 + index)}`,
      meals: [{ slot: 'dinner', recipeId: used.id, servings }],
    })),
  };
}

function pantry(name: string, quantity: number, unit: PantryItem['unit']): PantryItem {
  return {
    id: '01936c8e-1c2a-7000-8000-000000000203',
    userId: USER_ID,
    name,
    quantity,
    unit,
  };
}

function amounts(items: ReturnType<typeof buildGroceryList>) {
  return items.map((item) => [item.name, item.quantity, item.unit]);
}

const traybake = recipe('01936c8e-1c2a-7000-8000-000000000204', 4, [
  ingredient('Chicken', 600, 'g', 600),
  ingredient('Eggs', 4, 'each', 200),
  ingredient('Olive oil', 30, 'ml', 28),
  ingredient('Paprika', 4, 'tsp', 10),
]);

describe('a grocery list for a household', () => {
  it.each([
    [1, 150, 1, 10, 1, 'tsp', 2.5],
    [2, 300, 2, 15, 2, 'tsp', 5],
    [5, 750, 5, 40, 2, 'tbsp', 15],
  ])(
    'buys for %i from a recipe that serves 4',
    (householdSize, chicken, eggs, oil, paprika, measure, grams) => {
      const items = buildGroceryList(plan([traybake, 1]), [traybake], [], { householdSize });
      expect(amounts(items)).toEqual([
        ['Chicken', chicken, 'g'],
        ['Eggs', eggs, 'each'],
        ['Olive oil', oil, 'ml'],
        ['Paprika', paprika, measure],
      ]);
      expect(items.find((item) => item.name === 'Paprika')?.grams).toBe(grams);
    },
  );

  it('buys for one person when no household size is given', () => {
    expect(buildGroceryList(plan([traybake, 1]), [traybake], [])).toEqual(
      buildGroceryList(plan([traybake, 1]), [traybake], [], { householdSize: 1 }),
    );
  });

  it('halves a recipe that serves 4 for a household of 2', () => {
    const items = buildGroceryList(plan([traybake, 1]), [traybake], [], { householdSize: 2 });
    expect(items.find((item) => item.name === 'Chicken')?.quantity).toBe(300);
  });

  it('rejects a household size that is not a whole number of people', () => {
    for (const householdSize of [0, 1.5, -2]) {
      expect(() =>
        buildGroceryList(plan([traybake, 1]), [traybake], [], { householdSize }),
      ).toThrow(RangeError);
    }
  });

  it.each([
    [0.5, 'tsp', 2.5, 0.5, 'tsp'],
    [1, 'tsp', 5, 1, 'tsp'],
    [3, 'tsp', 15, 1, 'tbsp'],
    [2, 'tbsp', 30, 2, 'tbsp'],
    [1, 'cup', 250, 250, 'ml'],
    [15, 'ml', 14, 15, 'ml'],
    [3, 'g', 3, 3, 'g'],
    [81, 'g', 81, 85, 'g'],
  ] as const)('shows %d %s as a measure a person would use', (quantity, unit, grams, out, as) => {
    const one = recipe('01936c8e-1c2a-7000-8000-000000000205', 1, [
      ingredient('Cumin', quantity, unit, grams),
    ]);
    expect(amounts(buildGroceryList(plan([one, 1]), [one], []))).toEqual([['Cumin', out, as]]);
  });

  const spooned = recipe('01936c8e-1c2a-7000-8000-000000000206', 1, [
    ingredient('Paprika', 2, 'tsp', 5),
  ]);
  const weighed = recipe('01936c8e-1c2a-7000-8000-000000000207', 1, [
    ingredient('paprika', 10, 'g', 10),
  ]);
  const both = plan([spooned, 1], [weighed, 1]);

  it('adds the same ingredient in teaspoons and grams into one line', () => {
    expect(buildGroceryList(both, [spooned, weighed], [])).toEqual([
      {
        name: 'paprika',
        quantity: 15,
        unit: 'g',
        grams: 15,
        aisle: 'pantry',
        fromRecipeIds: [weighed.id, spooned.id],
      },
    ]);
  });

  it('takes the pantry off in either measure', () => {
    for (const held of [pantry('Paprika', 5, 'g'), pantry('Paprika', 2, 'tsp')]) {
      expect(amounts(buildGroceryList(both, [spooned, weighed], [held]))).toEqual([
        ['paprika', 10, 'g'],
      ]);
    }
    expect(
      amounts(buildGroceryList(plan([spooned, 1]), [spooned], [pantry('Paprika', 5, 'g')])),
    ).toEqual([]);
  });

  it('takes the pantry off the whole household amount', () => {
    const items = buildGroceryList(plan([traybake, 1]), [traybake], [pantry('Chicken', 200, 'g')], {
      householdSize: 5,
    });
    expect(items.find((item) => item.name === 'Chicken')?.quantity).toBe(550);
  });
});

describe('estimating a small amount', () => {
  const jar: PriceObservation = {
    id: '01936c8e-1c2a-7000-8000-000000000208',
    userId: USER_ID,
    name: 'Paprika',
    retailer: 'new_world',
    packSize: 35,
    packUnit: 'g',
    priceCents: 250,
    unitPriceCents: 714,
    unitPriceBasis: '100g',
    isSpecial: false,
    observedAt: '2026-12-20T00:00:00Z',
    origin: 'receipt',
  };
  const average = { name: 'Olive oil', unitPriceCents: 2000, unitPriceBasis: 'l' as const };

  it('buys a whole jar for a teaspoon, found by its weight', () => {
    const item = { name: 'Paprika', quantity: 1, unit: 'tsp' as const, grams: 2.5 };
    expect(estimateItem(item, [jar], [])).toMatchObject({ cents: 250, basis: 'own_price' });
  });

  it('buys more jars when the household needs more than one holds', () => {
    const item = { name: 'Paprika', quantity: 40, unit: 'g' as const };
    expect(estimateItem(item, [jar], [])).toMatchObject({ cents: 500 });
  });

  it('prefers the price you paid by weight to a national average by volume', () => {
    const item = { name: 'Paprika', quantity: 1, unit: 'tsp' as const, grams: 2.5 };
    const byVolume = { name: 'Paprika', unitPriceCents: 900, unitPriceBasis: 'l' as const };
    expect(estimateItem(item, [jar], [byVolume])).toMatchObject({
      cents: 250,
      basis: 'own_price',
    });
  });

  it('prices a national average by the amount bought, not the spoonful used', () => {
    const item = { name: 'Olive oil', quantity: 1, unit: 'tbsp' as const, grams: 14 };
    expect(estimateItem(item, [], [average])).toMatchObject({
      cents: 200,
      basis: 'national_average',
    });
  });
});
