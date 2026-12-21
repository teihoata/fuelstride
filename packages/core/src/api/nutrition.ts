import { z } from 'zod';

import { LocalDate, NonEmptyString, PositiveNumber, Uuid } from '../schemas/primitives.js';
import {
  MealPlanSchema,
  MealSlotSchema,
  NutritionTargetsSchema,
  RecipeSchema,
} from '../schemas/nutrition.js';
import { PaginationFields, pageOf } from './common.js';

export const NutritionTargetsQuerySchema = z
  .strictObject({
    from: LocalDate,
    to: LocalDate,
  })
  .refine((query) => query.to >= query.from, {
    error: 'to must be on or after from',
    path: ['to'],
  });

export const NutritionTargetsResponseSchema = z.strictObject({
  from: LocalDate,
  to: LocalDate,
  targets: z.array(NutritionTargetsSchema),
});

export const GenerateMealPlanBodySchema = z.strictObject({
  weekStart: LocalDate,
});

export const MealPlanParamsSchema = z.strictObject({ id: Uuid });

export const UpdateMealPlanBodySchema = z
  .strictObject({
    date: LocalDate,
    slot: MealSlotSchema,
    recipeId: Uuid.optional(),
    servings: PositiveNumber.optional(),
  })
  .refine((update) => update.recipeId !== undefined || update.servings !== undefined, {
    error: 'Provide a recipeId or servings to update',
  });

export const MealPlanResponseSchema = MealPlanSchema;

export const RecipeListQuerySchema = z.strictObject({
  ...PaginationFields,
  tag: NonEmptyString.optional(),
  search: NonEmptyString.optional(),
});

export const RecipeListResponseSchema = pageOf(RecipeSchema);

export const RecipeParamsSchema = z.strictObject({ id: Uuid });
