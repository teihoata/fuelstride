export * from './identity.js';
export * from './health.js';
export * from './training.js';
export * from './nutrition.js';
export * from './grocery.js';
export * from './proposals.js';

import {
  consentExample,
  dietaryPrefsExample,
  goalExample,
  profileExample,
  userExample,
} from './identity.js';
import {
  dailySummaryExample,
  metricSampleExample,
  readinessDriverExample,
  readinessExample,
  sleepSessionExample,
  workoutExample,
} from './health.js';
import {
  planWeekExample,
  plannedWorkoutExample,
  trainingPlanExample,
  workoutStepExample,
} from './training.js';
import {
  ingredientExample,
  mealPlanExample,
  nutritionExample,
  nutritionTargetsExample,
  recipeExample,
} from './nutrition.js';
import {
  groceryItemExample,
  groceryListExample,
  pantryItemExample,
  priceEstimateExample,
  priceObservationExample,
} from './grocery.js';
import { proposalExample } from './proposals.js';

/**
 * One valid example per schema, keyed by schema name. Tests parse each of
 * these against its schema, and T05 builds the contract fixtures from them.
 */
export const SCHEMA_EXAMPLES = {
  User: userExample,
  DietaryPrefs: dietaryPrefsExample,
  Profile: profileExample,
  Goal: goalExample,
  Consent: consentExample,
  Workout: workoutExample,
  MetricSample: metricSampleExample,
  SleepSession: sleepSessionExample,
  ReadinessDriver: readinessDriverExample,
  Readiness: readinessExample,
  DailySummary: dailySummaryExample,
  WorkoutStep: workoutStepExample,
  PlannedWorkout: plannedWorkoutExample,
  PlanWeek: planWeekExample,
  TrainingPlan: trainingPlanExample,
  NutritionTargets: nutritionTargetsExample,
  Nutrition: nutritionExample,
  Ingredient: ingredientExample,
  Recipe: recipeExample,
  MealPlan: mealPlanExample,
  PriceEstimate: priceEstimateExample,
  GroceryItem: groceryItemExample,
  GroceryList: groceryListExample,
  PantryItem: pantryItemExample,
  PriceObservation: priceObservationExample,
  Proposal: proposalExample,
} as const;
