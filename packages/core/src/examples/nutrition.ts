import type {
  Ingredient,
  MealPlan,
  Nutrition,
  NutritionTargets,
  Recipe,
  RefuelGuidance,
} from '../schemas/nutrition.js';
import { workoutExample } from './health.js';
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

export const refuelGuidanceExample = {
  workoutId: workoutExample.id,
  sport: 'run',
  durationMin: 52,
  effort: 'moderate',
  finishedAt: '2026-12-20T06:52:00Z',
  eatBy: '2026-12-20T08:52:00Z',
  amounts: { carbsG: 50, proteinG: 20, fluidMl: 450 },
  weightKnown: true,
  anotherSessionToday: false,
  nextMeal: {
    slot: 'dinner',
    recipeId: recipeExample.id,
    title: 'Chicken rice bowl',
    servings: 1,
    carbsG: 82,
    proteinG: 38,
  },
  nextMealCovers: true,
} satisfies RefuelGuidance;
