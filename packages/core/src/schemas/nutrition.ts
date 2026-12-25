import { z } from 'zod';

import {
  IsoDateTime,
  LocalDate,
  NonEmptyString,
  NonNegativeNumber,
  PositiveNumber,
  QuantityUnitSchema,
  Uuid,
} from './primitives.js';
import { AisleSchema } from './grocery.js';
import { SportSchema } from './health.js';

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

export const REFUEL_EFFORTS = ['easy', 'moderate', 'hard'] as const;
export const RefuelEffortSchema = z.enum(REFUEL_EFFORTS);
export type RefuelEffort = z.infer<typeof RefuelEffortSchema>;

/** A planned meal as one person eats it: `perServing` times the meal's servings. */
export const RefuelMealSchema = z.strictObject({
  slot: MealSlotSchema,
  recipeId: Uuid,
  title: NonEmptyString,
  servings: PositiveNumber,
  carbsG: NonNegativeNumber,
  proteinG: NonNegativeNumber,
});
export type RefuelMeal = z.infer<typeof RefuelMealSchema>;

export const RefuelAmountsSchema = z.strictObject({
  carbsG: PositiveNumber,
  proteinG: PositiveNumber,
  fluidMl: PositiveNumber,
});
export type RefuelAmounts = z.infer<typeof RefuelAmountsSchema>;

/** What to eat and drink after a finished workout, and by when (`nutrition/refuel.ts`). */
export const RefuelGuidanceSchema = z.strictObject({
  /** The session refuelled after; the longest one when several ran together. */
  workoutId: Uuid,
  sport: SportSchema,
  durationMin: z.int().min(1),
  effort: RefuelEffortSchema,
  finishedAt: IsoDateTime,
  /** The end of the window. After it there is nothing left to say. */
  eatBy: IsoDateTime,
  /** Absent for a light session: the next meal covers it. */
  amounts: RefuelAmountsSchema.optional(),
  /** False when the amounts are for a typical weight because none is known. */
  weightKnown: z.boolean(),
  /** Another demanding session is planned today, so the amounts are higher and the window shorter. */
  anotherSessionToday: z.boolean(),
  /** The next planned meal, when it falls inside the window or the session was light. */
  nextMeal: RefuelMealSchema.optional(),
  /** Whether the next meal is enough. Always true for a light session. */
  nextMealCovers: z.boolean(),
});
export type RefuelGuidance = z.infer<typeof RefuelGuidanceSchema>;
