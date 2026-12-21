import { describe, expect, it } from 'vitest';

import {
  DAY_TYPES,
  DayTypeSchema,
  IngredientSchema,
  MEAL_PLAN_STATUSES,
  MEAL_SLOTS,
  MealPlanSchema,
  MealPlanStatusSchema,
  MealSlotSchema,
  NutritionSchema,
  NutritionTargetsSchema,
  RECIPE_ORIGINS,
  RecipeOriginSchema,
  RecipeSchema,
} from '../src/schemas/nutrition.js';
import {
  ingredientExample,
  mealPlanExample,
  nutritionExample,
  nutritionTargetsExample,
  recipeExample,
} from '../src/examples/nutrition.js';
import { accepts, rejects, withoutKey } from './helpers.js';

describe('nutrition enums', () => {
  it('exports the documented values as arrays', () => {
    expect([...DAY_TYPES]).toEqual(['rest', 'easy', 'hard', 'long']);
    expect([...MEAL_SLOTS]).toEqual(['breakfast', 'lunch', 'dinner', 'snack']);
    expect([...RECIPE_ORIGINS]).toEqual(['ai', 'library', 'user']);
    expect([...MEAL_PLAN_STATUSES]).toEqual(['proposed', 'active', 'archived']);
  });

  it('accepts every listed value and rejects unknown values', () => {
    for (const value of DAY_TYPES) accepts(DayTypeSchema, value);
    rejects(DayTypeSchema, 'taper');
    for (const value of MEAL_SLOTS) accepts(MealSlotSchema, value);
    rejects(MealSlotSchema, 'brunch');
    for (const value of RECIPE_ORIGINS) accepts(RecipeOriginSchema, value);
    rejects(RecipeOriginSchema, 'scraped');
    for (const value of MEAL_PLAN_STATUSES) accepts(MealPlanStatusSchema, value);
    rejects(MealPlanStatusSchema, 'draft');
  });
});

describe('NutritionTargetsSchema', () => {
  it('accepts the example', () => {
    accepts(NutritionTargetsSchema, nutritionTargetsExample);
  });

  it('rejects missing fields, negative numbers and bad enums', () => {
    rejects(NutritionTargetsSchema, withoutKey(nutritionTargetsExample, 'fluidMl'));
    rejects(NutritionTargetsSchema, { ...nutritionTargetsExample, energyKJ: -1 });
    rejects(NutritionTargetsSchema, { ...nutritionTargetsExample, proteinG: -1 });
    rejects(NutritionTargetsSchema, { ...nutritionTargetsExample, dayType: 'taper' });
    rejects(NutritionTargetsSchema, { ...nutritionTargetsExample, date: '2026-02-29' });
    rejects(NutritionTargetsSchema, { ...nutritionTargetsExample, extra: true });
  });
});

describe('NutritionSchema', () => {
  it('accepts the example', () => {
    accepts(NutritionSchema, nutritionExample);
  });

  it('rejects negative values and missing fields', () => {
    rejects(NutritionSchema, { ...nutritionExample, proteinG: -1 });
    rejects(NutritionSchema, { ...nutritionExample, carbsG: Number.NaN });
    rejects(NutritionSchema, withoutKey(nutritionExample, 'fibreG'));
    rejects(NutritionSchema, { ...nutritionExample, extra: true });
  });
});

describe('IngredientSchema', () => {
  it('accepts the example', () => {
    accepts(IngredientSchema, ingredientExample);
  });

  it('rejects bad quantities, units, categories and extra fields', () => {
    rejects(IngredientSchema, { ...ingredientExample, quantity: 0 });
    rejects(IngredientSchema, { ...ingredientExample, quantity: -1 });
    rejects(IngredientSchema, { ...ingredientExample, unit: 'oz' });
    rejects(IngredientSchema, { ...ingredientExample, category: 'toys' });
    rejects(IngredientSchema, { ...ingredientExample, grams: -1 });
    rejects(IngredientSchema, { ...ingredientExample, name: '' });
    rejects(IngredientSchema, { ...ingredientExample, foodId: '' });
    rejects(IngredientSchema, { ...ingredientExample, extra: true });
  });
});

describe('RecipeSchema', () => {
  it('accepts the example', () => {
    accepts(RecipeSchema, recipeExample);
  });

  it('rejects empty lists, bad servings, time and nested fields', () => {
    rejects(RecipeSchema, { ...recipeExample, servings: 0 });
    rejects(RecipeSchema, { ...recipeExample, servings: 1.5 });
    rejects(RecipeSchema, { ...recipeExample, timeMin: 0 });
    rejects(RecipeSchema, { ...recipeExample, title: '' });
    rejects(RecipeSchema, { ...recipeExample, ingredients: [] });
    rejects(RecipeSchema, { ...recipeExample, steps: [] });
    rejects(RecipeSchema, { ...recipeExample, steps: [''] });
    rejects(RecipeSchema, { ...recipeExample, origin: 'scraped' });
    rejects(RecipeSchema, { ...recipeExample, tags: [''] });
    rejects(RecipeSchema, {
      ...recipeExample,
      ingredients: [{ ...ingredientExample, unit: 'oz' }],
    });
    rejects(RecipeSchema, {
      ...recipeExample,
      perServing: { ...nutritionExample, fatG: -1 },
    });
    rejects(RecipeSchema, { ...recipeExample, extra: true });
  });
});

describe('MealPlanSchema', () => {
  it('accepts the example', () => {
    accepts(MealPlanSchema, mealPlanExample);
  });

  it('rejects empty days, bad servings, slots and ids', () => {
    rejects(MealPlanSchema, { ...mealPlanExample, days: [] });
    rejects(MealPlanSchema, { ...mealPlanExample, status: 'draft' });
    rejects(MealPlanSchema, { ...mealPlanExample, weekStart: '2026-02-29' });
    rejects(MealPlanSchema, {
      ...mealPlanExample,
      days: [{ date: '2026-12-21', meals: [{ slot: 'breakfast', recipeId: recipeExample.id }] }],
    });
    rejects(MealPlanSchema, {
      ...mealPlanExample,
      days: [
        {
          date: '2026-12-21',
          meals: [{ slot: 'breakfast', recipeId: recipeExample.id, servings: 0 }],
        },
      ],
    });
    rejects(MealPlanSchema, {
      ...mealPlanExample,
      days: [
        {
          date: '2026-12-21',
          meals: [{ slot: 'brunch', recipeId: recipeExample.id, servings: 1 }],
        },
      ],
    });
    rejects(MealPlanSchema, {
      ...mealPlanExample,
      days: [
        {
          date: '2026-12-21',
          meals: [{ slot: 'breakfast', recipeId: 'not-a-uuid', servings: 1 }],
        },
      ],
    });
    rejects(MealPlanSchema, {
      ...mealPlanExample,
      days: [{ date: '2026-02-29', meals: [] }],
    });
    rejects(MealPlanSchema, { ...mealPlanExample, extra: true });
  });
});
