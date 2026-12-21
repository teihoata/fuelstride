import { z } from 'zod';

import {
  LocalDate,
  MealSlotSchema,
  NonEmptyString,
  NonNegativeNumber,
  PositiveNumber,
  RetailerSchema,
  SportSchema,
  Uuid,
  WorkoutIntensitySchema,
  WorkoutStepSchema,
} from '@fuelstride/core';

/**
 * Draft schemas the model returns. Server-owned fields (IDs, statuses, userId, timestamps, week
 * indexes) are added deterministically by the generators after parsing.
 */

export const TrainingPlanDraftSchema = z.strictObject({
  weeks: z
    .array(
      z.strictObject({
        focus: NonEmptyString,
        plannedLoad: NonNegativeNumber,
        days: z.array(
          z.strictObject({
            date: LocalDate,
            sport: SportSchema,
            title: NonEmptyString,
            purpose: NonEmptyString,
            durationMin: PositiveNumber,
            intensity: WorkoutIntensitySchema,
            steps: z.array(WorkoutStepSchema),
          }),
        ),
      }),
    )
    .min(1),
  rationale: NonEmptyString,
});
export type TrainingPlanDraft = z.infer<typeof TrainingPlanDraftSchema>;

export const MealPlanDraftSchema = z.strictObject({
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
export type MealPlanDraft = z.infer<typeof MealPlanDraftSchema>;

const ReceiptMultiBuyDraftSchema = z.strictObject({
  quantity: z.int().min(2),
  totalCents: z.int().nonnegative(),
});

const ReceiptLineDraftSchema = z.strictObject({
  name: NonEmptyString,
  brand: NonEmptyString.optional(),
  barcode: NonEmptyString.optional(),
  packSize: PositiveNumber,
  packUnit: NonEmptyString,
  priceCents: z.int().nonnegative(),
  memberPriceCents: z.int().nonnegative().optional(),
  multiBuy: ReceiptMultiBuyDraftSchema.optional(),
  isSpecial: z.boolean(),
  validFrom: NonEmptyString.optional(),
  validTo: NonEmptyString.optional(),
});

export const ReceiptDraftSchema = z.strictObject({
  retailer: RetailerSchema.optional(),
  storeName: NonEmptyString.optional(),
  lines: z.array(ReceiptLineDraftSchema),
});
export type ReceiptDraft = z.infer<typeof ReceiptDraftSchema>;
export type ReceiptLineDraft = z.infer<typeof ReceiptLineDraftSchema>;
