import { describe, expect, it } from 'vitest';

import { buildGroceryList } from '../src/grocery/list.js';
import type { PantryItem } from '../src/schemas/grocery.js';
import type { Ingredient, MealPlan, Recipe } from '../src/schemas/nutrition.js';

const nutrition = { energyKJ: 1000, proteinG: 20, carbsG: 30, fatG: 10, fibreG: 5 };

function ingredient(
  name: string,
  quantity: number,
  unit: Ingredient['unit'],
  grams: number,
  category: Ingredient['category'],
): Ingredient {
  return { name, quantity, unit, grams, category };
}

const recipeA = {
  id: '01936c8e-1c2a-7000-8000-000000000101',
  title: 'Porridge',
  servings: 2,
  timeMin: 10,
  ingredients: [
    ingredient('Rolled oats', 80, 'g', 80, 'pantry'),
    ingredient('Milk', 250, 'ml', 250, 'dairy_eggs'),
    ingredient('Honey', 1, 'tbsp', 21, 'pantry'),
    ingredient('Banana', 2, 'each', 240, 'produce'),
  ],
  steps: ['Cook the oats.'],
  perServing: nutrition,
  tags: ['breakfast'],
  origin: 'library',
} satisfies Recipe;

const recipeB = {
  id: '01936c8e-1c2a-7000-8000-000000000102',
  title: 'Eggs and greens',
  servings: 4,
  timeMin: 15,
  ingredients: [
    ingredient('rolled oats', 120, 'g', 120, 'pantry'),
    ingredient('Eggs', 3, 'each', 150, 'dairy_eggs'),
    ingredient('Olive oil', 2, 'tsp', 9, 'pantry'),
    ingredient('Milk', 200, 'ml', 200, 'dairy_eggs'),
    ingredient('Spinach', 60, 'g', 60, 'produce'),
  ],
  steps: ['Cook the eggs.'],
  perServing: nutrition,
  tags: ['dinner'],
  origin: 'ai',
} satisfies Recipe;

const mealPlan = {
  id: '01936c8e-1c2a-7000-8000-000000000103',
  userId: '01936c8e-1c2a-7000-8000-000000000104',
  weekStart: '2026-12-21',
  status: 'active',
  days: [
    {
      date: '2026-12-21',
      meals: [
        { slot: 'breakfast', recipeId: recipeA.id, servings: 2 },
        { slot: 'dinner', recipeId: recipeB.id, servings: 2 },
      ],
    },
    {
      date: '2026-12-22',
      meals: [
        { slot: 'breakfast', recipeId: recipeA.id, servings: 4 },
        { slot: 'lunch', recipeId: recipeB.id, servings: 4 },
      ],
    },
  ],
} satisfies MealPlan;

function pantryItem(
  id: string,
  name: string,
  quantity: number,
  unit: PantryItem['unit'],
  expiresOn?: string,
): PantryItem {
  return {
    id,
    userId: mealPlan.userId,
    name,
    quantity,
    unit,
    ...(expiresOn === undefined ? {} : { expiresOn }),
  };
}

const pantry: PantryItem[] = [
  pantryItem('01936c8e-1c2a-7000-8000-000000000105', 'Rolled oats', 100, 'g', '2027-01-01'),
  pantryItem('01936c8e-1c2a-7000-8000-000000000106', 'Milk', 300, 'ml'),
  pantryItem('01936c8e-1c2a-7000-8000-000000000107', 'Eggs', 5, 'each', '2026-12-20'),
  pantryItem('01936c8e-1c2a-7000-8000-000000000108', 'Olive oil', 0, 'ml'),
  pantryItem('01936c8e-1c2a-7000-8000-000000000109', 'Butter', 500, 'g'),
];

describe('buildGroceryList', () => {
  it('scales, merges, converts, subtracts the pantry, rounds to measures and sorts by aisle', () => {
    expect(buildGroceryList(mealPlan, [recipeA, recipeB], pantry)).toEqual([
      {
        name: 'Banana',
        quantity: 6,
        unit: 'each',
        grams: 720,
        aisle: 'produce',
        fromRecipeIds: [recipeA.id],
      },
      {
        name: 'Spinach',
        quantity: 90,
        unit: 'g',
        grams: 90,
        aisle: 'produce',
        fromRecipeIds: [recipeB.id],
      },
      {
        name: 'Eggs',
        quantity: 5,
        unit: 'each',
        grams: 250,
        aisle: 'dairy_eggs',
        fromRecipeIds: [recipeB.id],
      },
      {
        name: 'Milk',
        quantity: 750,
        unit: 'ml',
        grams: 750,
        aisle: 'dairy_eggs',
        fromRecipeIds: [recipeA.id, recipeB.id],
      },
      {
        name: 'Honey',
        quantity: 3,
        unit: 'tbsp',
        grams: 63,
        aisle: 'pantry',
        fromRecipeIds: [recipeA.id],
      },
      {
        name: 'Olive oil',
        quantity: 1,
        unit: 'tbsp',
        grams: 13.5,
        aisle: 'pantry',
        fromRecipeIds: [recipeB.id],
      },
      {
        name: 'Rolled oats',
        quantity: 320,
        unit: 'g',
        grams: 320,
        aisle: 'pantry',
        fromRecipeIds: [recipeA.id, recipeB.id],
      },
    ]);
  });

  it('converts cup and millilitre pantry amounts, sums duplicate pantry items and omits unknown grams', () => {
    const recipeC = {
      id: '01936c8e-1c2a-7000-8000-000000000110',
      title: 'Stock and sugar',
      servings: 1,
      timeMin: 5,
      ingredients: [
        ingredient('Stock', 2, 'cup', 500, 'pantry'),
        ingredient('Water', 250, 'ml', 0, 'drinks'),
        ingredient('Sugar', 100, 'g', 100, 'pantry'),
      ],
      steps: ['Simmer.'],
      perServing: nutrition,
      tags: [],
      origin: 'user',
    } satisfies Recipe;
    const plan = {
      id: '01936c8e-1c2a-7000-8000-000000000111',
      userId: mealPlan.userId,
      weekStart: '2026-12-21',
      status: 'proposed',
      days: [
        {
          date: '2026-12-21',
          meals: [{ slot: 'dinner', recipeId: recipeC.id, servings: 1 }],
        },
      ],
    } satisfies MealPlan;
    const reducedPantry: PantryItem[] = [
      pantryItem('01936c8e-1c2a-7000-8000-000000000112', 'Stock', 1, 'cup'),
      pantryItem('01936c8e-1c2a-7000-8000-000000000113', 'stock', 100, 'ml'),
      pantryItem('01936c8e-1c2a-7000-8000-000000000114', 'Sugar', 200, 'g'),
    ];
    expect(buildGroceryList(plan, [recipeC], reducedPantry)).toEqual([
      {
        name: 'Stock',
        quantity: 150,
        unit: 'ml',
        grams: 150,
        aisle: 'pantry',
        fromRecipeIds: [recipeC.id],
      },
      {
        name: 'Water',
        quantity: 250,
        unit: 'ml',
        aisle: 'drinks',
        fromRecipeIds: [recipeC.id],
      },
    ]);
  });

  it('omits grams when merged ingredients mix known and unknown gram weights', () => {
    const recipeM = {
      id: '01936c8e-1c2a-7000-8000-000000000118',
      title: 'Milk blend',
      servings: 1,
      timeMin: 5,
      ingredients: [
        ingredient('Milk', 250, 'ml', 250, 'dairy_eggs'),
        ingredient('milk', 250, 'ml', 0, 'dairy_eggs'),
      ],
      steps: ['Mix.'],
      perServing: nutrition,
      tags: [],
      origin: 'user',
    } satisfies Recipe;
    const plan = {
      id: '01936c8e-1c2a-7000-8000-000000000119',
      userId: mealPlan.userId,
      weekStart: '2026-12-21',
      status: 'proposed',
      days: [
        {
          date: '2026-12-21',
          meals: [{ slot: 'breakfast', recipeId: recipeM.id, servings: 1 }],
        },
      ],
    } satisfies MealPlan;
    expect(buildGroceryList(plan, [recipeM], [])).toEqual([
      {
        name: 'Milk',
        quantity: 500,
        unit: 'ml',
        aisle: 'dairy_eggs',
        fromRecipeIds: [recipeM.id],
      },
    ]);
  });

  it('falls back to the raw name when an ingredient has no matchable tokens', () => {
    const recipeD = {
      id: '01936c8e-1c2a-7000-8000-000000000115',
      title: 'Odd name',
      servings: 1,
      timeMin: 5,
      ingredients: [ingredient('500g', 100, 'g', 100, 'other')],
      steps: ['Open.'],
      perServing: nutrition,
      tags: [],
      origin: 'user',
    } satisfies Recipe;
    const plan = {
      id: '01936c8e-1c2a-7000-8000-000000000116',
      userId: mealPlan.userId,
      weekStart: '2026-12-21',
      status: 'proposed',
      days: [
        {
          date: '2026-12-21',
          meals: [{ slot: 'snack', recipeId: recipeD.id, servings: 1 }],
        },
      ],
    } satisfies MealPlan;
    expect(buildGroceryList(plan, [recipeD], [])).toEqual([
      {
        name: '500g',
        quantity: 100,
        unit: 'g',
        grams: 100,
        aisle: 'other',
        fromRecipeIds: [recipeD.id],
      },
    ]);
  });

  it('returns an empty list for a plan with no meals', () => {
    const plan = {
      id: '01936c8e-1c2a-7000-8000-000000000117',
      userId: mealPlan.userId,
      weekStart: '2026-12-21',
      status: 'proposed',
      days: [{ date: '2026-12-21', meals: [] }],
    } satisfies MealPlan;
    expect(buildGroceryList(plan, [], [])).toEqual([]);
  });

  it('rejects a meal plan that references an unknown recipe', () => {
    const plan = {
      ...mealPlan,
      days: [
        {
          date: '2026-12-21',
          meals: [
            {
              slot: 'dinner' as const,
              recipeId: '01936c8e-1c2a-7000-8000-000000000199',
              servings: 1,
            },
          ],
        },
      ],
    } satisfies MealPlan;
    expect(() => buildGroceryList(plan, [recipeA], [])).toThrow(RangeError);
  });
});
