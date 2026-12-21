import { z } from 'zod';

import { Cents, IsoDateTime, NonEmptyString, PositiveNumber } from '../schemas/primitives.js';
import {
  ConsentSchema,
  DietaryPrefsSchema,
  EnergyUnitSchema,
  GoalSchema,
  ProfileSchema,
  SexSchema,
  UserSchema,
} from '../schemas/identity.js';
import {
  DailySummarySchema,
  MetricSampleSchema,
  SleepSessionSchema,
  SourceIdSchema,
  WorkoutSchema,
} from '../schemas/health.js';
import { TrainingPlanSchema } from '../schemas/training.js';
import { MealPlanSchema, RecipeSchema } from '../schemas/nutrition.js';
import { GroceryListSchema, PantryItemSchema, PriceObservationSchema } from '../schemas/grocery.js';
import { ProposalSchema } from '../schemas/proposals.js';

export const MeResponseSchema = z.strictObject({
  user: UserSchema,
  profile: ProfileSchema,
});

export const UpdateMeBodySchema = z
  .strictObject({
    displayName: NonEmptyString.optional(),
    birthYear: z.int().min(1900).max(2100).optional(),
    sex: SexSchema.optional(),
    heightCm: PositiveNumber.optional(),
    weightKg: PositiveNumber.optional(),
    timeZone: NonEmptyString.optional(),
    locale: NonEmptyString.optional(),
    energyUnit: EnergyUnitSchema.optional(),
    dietary: DietaryPrefsSchema.optional(),
    householdSize: z.int().min(1).optional(),
    weeklyGroceryBudgetCents: Cents.optional(),
  })
  .refine((update) => Object.keys(update).length > 0, {
    error: 'At least one profile field is required',
  });

export const UpdateConsentBodySchema = z.strictObject({
  aiProcessing: z.boolean(),
  aiSources: z.array(SourceIdSchema),
});

export const AccountExportResponseSchema = z.strictObject({
  exportedAt: IsoDateTime,
  user: UserSchema,
  profile: ProfileSchema,
  consent: ConsentSchema,
  goals: z.array(GoalSchema),
  workouts: z.array(WorkoutSchema),
  samples: z.array(MetricSampleSchema),
  sleepSessions: z.array(SleepSessionSchema),
  dailySummaries: z.array(DailySummarySchema),
  trainingPlans: z.array(TrainingPlanSchema),
  mealPlans: z.array(MealPlanSchema),
  recipes: z.array(RecipeSchema),
  groceryLists: z.array(GroceryListSchema),
  pantryItems: z.array(PantryItemSchema),
  priceObservations: z.array(PriceObservationSchema),
  proposals: z.array(ProposalSchema),
});
