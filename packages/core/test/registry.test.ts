import { describe, expect, it } from 'vitest';

import { SCHEMA_EXAMPLES } from '../src/examples/index.js';
import {
  ConsentSchema,
  DietaryPrefsSchema,
  GoalSchema,
  ProfileSchema,
  UserSchema,
} from '../src/schemas/identity.js';
import {
  DailySummarySchema,
  MetricSampleSchema,
  ReadinessDriverSchema,
  ReadinessSchema,
  SleepSessionSchema,
  WorkoutSchema,
} from '../src/schemas/health.js';
import {
  PlanWeekSchema,
  PlannedWorkoutSchema,
  TrainingPlanSchema,
  WorkoutStepSchema,
} from '../src/schemas/training.js';
import {
  IngredientSchema,
  MealPlanSchema,
  NutritionSchema,
  NutritionTargetsSchema,
  RecipeSchema,
} from '../src/schemas/nutrition.js';
import {
  GroceryItemSchema,
  GroceryListSchema,
  PantryItemSchema,
  PriceEstimateSchema,
  PriceObservationSchema,
} from '../src/schemas/grocery.js';
import { ProposalSchema } from '../src/schemas/proposals.js';
import type { ZodType } from 'zod';
import { accepts } from './helpers.js';

const schemas: Record<keyof typeof SCHEMA_EXAMPLES, ZodType> = {
  User: UserSchema,
  DietaryPrefs: DietaryPrefsSchema,
  Profile: ProfileSchema,
  Goal: GoalSchema,
  Consent: ConsentSchema,
  Workout: WorkoutSchema,
  MetricSample: MetricSampleSchema,
  SleepSession: SleepSessionSchema,
  ReadinessDriver: ReadinessDriverSchema,
  Readiness: ReadinessSchema,
  DailySummary: DailySummarySchema,
  WorkoutStep: WorkoutStepSchema,
  PlannedWorkout: PlannedWorkoutSchema,
  PlanWeek: PlanWeekSchema,
  TrainingPlan: TrainingPlanSchema,
  NutritionTargets: NutritionTargetsSchema,
  Nutrition: NutritionSchema,
  Ingredient: IngredientSchema,
  Recipe: RecipeSchema,
  MealPlan: MealPlanSchema,
  PriceEstimate: PriceEstimateSchema,
  GroceryItem: GroceryItemSchema,
  GroceryList: GroceryListSchema,
  PantryItem: PantryItemSchema,
  PriceObservation: PriceObservationSchema,
  Proposal: ProposalSchema,
};

const schemaNames = Object.keys(schemas) as (keyof typeof SCHEMA_EXAMPLES)[];

describe('schema example registry', () => {
  it('has one example for every schema in the registry', () => {
    expect(schemaNames.length).toBe(26);
    expect(Object.keys(SCHEMA_EXAMPLES).sort()).toEqual([...schemaNames].sort());
  });

  for (const name of schemaNames) {
    it(`${name} parses its example`, () => {
      accepts(schemas[name], SCHEMA_EXAMPLES[name]);
    });
  }

  it('examples survive a JSON round trip', () => {
    for (const name of schemaNames) {
      const roundTripped: unknown = JSON.parse(JSON.stringify(SCHEMA_EXAMPLES[name]));
      accepts(schemas[name], roundTripped);
    }
  });
});
