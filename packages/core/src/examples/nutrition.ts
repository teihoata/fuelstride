import type {
  Ingredient,
  MealPlan,
  Nutrition,
  NutritionTargets,
  Recipe,
} from '../schemas/nutrition.js';
import { userExample } from './identity.js';

export const nutritionTargetsExample = {
  date: '2026-12-21',
  dayType: 'hard',
  energyKJ: 11500,
  proteinG: 135,
  carbsG: 420,
  fatG: 95,
  fibreG: 35,
  fluidMl: 3000,
} satisfies NutritionTargets;

export const nutritionExample = {
  energyKJ: 1850,
  proteinG: 24,
  carbsG: 68,
  fatG: 18,
  fibreG: 9,
} satisfies Nutrition;

export const ingredientExample = {
  name: 'Rolled oats',
  quantity: 80,
  unit: 'g',
  grams: 80,
  category: 'pantry',
  foodId: 'FOOD-0012',
} satisfies Ingredient;

export const recipeExample = {
  id: '01936c8e-1c2a-7000-8000-000000000008',
  title: 'Overnight oats with berries',
  servings: 2,
  timeMin: 10,
  ingredients: [ingredientExample],
  steps: ['Combine oats and milk in a jar.', 'Chill overnight and top with berries.'],
  perServing: nutritionExample,
  tags: ['breakfast', 'high-carb'],
  origin: 'library',
} satisfies Recipe;

export const mealPlanExample = {
  id: '01936c8e-1c2a-7000-8000-000000000009',
  userId: userExample.id,
  weekStart: '2026-12-21',
  status: 'active',
  days: [
    {
      date: '2026-12-21',
      meals: [
        { slot: 'breakfast', recipeId: recipeExample.id, servings: 1 },
        { slot: 'snack', recipeId: recipeExample.id, servings: 1 },
      ],
    },
  ],
} satisfies MealPlan;
