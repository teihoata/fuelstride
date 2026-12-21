import { z } from 'zod';

import {
  LocalDate,
  NonEmptyString,
  NonNegativeNumber,
  PositiveNumber,
  QuantityUnitSchema,
  Uuid,
} from './primitives.js';
import { AisleSchema } from './grocery.js';

export const DAY_TYPES = ['rest', 'easy', 'hard', 'long'] as const;
export const DayTypeSchema = z.enum(DAY_TYPES);
export type DayType = z.infer<typeof DayTypeSchema>;

export const MEAL_SLOTS = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
export const MealSlotSchema = z.enum(MEAL_SLOTS);
export type MealSlot = z.infer<typeof MealSlotSchema>;

export const RECIPE_ORIGINS = ['ai', 'library', 'user'] as const;
export const RecipeOriginSchema = z.enum(RECIPE_ORIGINS);
export type RecipeOrigin = z.infer<typeof RecipeOriginSchema>;

export const MEAL_PLAN_STATUSES = ['proposed', 'active', 'archived'] as const;
export const MealPlanStatusSchema = z.enum(MEAL_PLAN_STATUSES);
export type MealPlanStatus = z.infer<typeof MealPlanStatusSchema>;

export const NutritionTargetsSchema = z.strictObject({
  date: LocalDate,
  dayType: DayTypeSchema,
  energyKJ: NonNegativeNumber,
  proteinG: NonNegativeNumber,
  carbsG: NonNegativeNumber,
  fatG: NonNegativeNumber,
  fibreG: NonNegativeNumber,
  fluidMl: NonNegativeNumber,
});
export type NutritionTargets = z.infer<typeof NutritionTargetsSchema>;

export const NutritionSchema = z.strictObject({
  energyKJ: NonNegativeNumber,
  proteinG: NonNegativeNumber,
  carbsG: NonNegativeNumber,
  fatG: NonNegativeNumber,
  fibreG: NonNegativeNumber,
});
export type Nutrition = z.infer<typeof NutritionSchema>;

export const IngredientSchema = z.strictObject({
  name: NonEmptyString,
  quantity: PositiveNumber,
  unit: QuantityUnitSchema,
  grams: NonNegativeNumber,
  category: AisleSchema,
  foodId: NonEmptyString.optional(),
});
export type Ingredient = z.infer<typeof IngredientSchema>;

export const RecipeSchema = z.strictObject({
  id: Uuid,
  title: NonEmptyString,
  servings: z.int().min(1),
  timeMin: PositiveNumber,
  ingredients: z.array(IngredientSchema).min(1),
  steps: z.array(NonEmptyString).min(1),
  perServing: NutritionSchema,
  tags: z.array(NonEmptyString),
  origin: RecipeOriginSchema,
});
export type Recipe = z.infer<typeof RecipeSchema>;

export const MealPlanSchema = z.strictObject({
  id: Uuid,
  userId: Uuid,
  weekStart: LocalDate,
  status: MealPlanStatusSchema,
  days: z
    .array(
      z.strictObject({
        date: LocalDate,
        meals: z.array(
          z.strictObject({
            slot: MealSlotSchema,
            recipeId: Uuid,
            servings: PositiveNumber,
          }),
        ),
      }),
    )
    .min(1),
});
export type MealPlan = z.infer<typeof MealPlanSchema>;
