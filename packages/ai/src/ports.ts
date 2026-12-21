import type {
  DailyLoad,
  DailySummary,
  Goal,
  GroceryList,
  MealPlan,
  NutritionTargets,
  PantryItem,
  Profile,
  Readiness,
  Recipe,
  TrainingPlan,
  Workout,
} from '@fuelstride/core';

/**
 * The read-only port the API implements on top of `selectForAi(userId)`
 * (`docs/ARCHITECTURE.md` §5, §6). Everything returned is already filtered by the user's consent
 * and each source's AI policy; `packages/ai` never touches the database.
 */
export interface CoachDataPort {
  getProfileAndGoal(): Promise<{ profile: Profile | null; goal: Goal | null }>;
  getTrainingSummary(range: CoachDataRange): Promise<CoachTrainingSummary>;
  listWorkouts(query?: CoachWorkoutQuery): Promise<readonly Workout[]>;
  getRecoveryTrend(range: CoachDataRange): Promise<readonly DailySummary[]>;
  getActivePlan(): Promise<TrainingPlan | null>;
  getNutritionTargets(range: CoachDataRange): Promise<readonly NutritionTargets[]>;
  getMealPlan(): Promise<MealPlan | null>;
  getGroceryList(): Promise<GroceryList | null>;
  getPantry(): Promise<readonly PantryItem[]>;
  /** Candidate recipes for meal-plan generation (the recipe library plus the user's own). */
  listRecipes(): Promise<readonly Recipe[]>;
}

export interface CoachDataRange {
  /** Inclusive local date, `YYYY-MM-DD`. */
  from: string;
  /** Inclusive local date, `YYYY-MM-DD`. */
  to: string;
}

export interface CoachWorkoutQuery {
  from?: string;
  to?: string;
  limit?: number;
}

/** Compact, pre-aggregated training context, computed by the API with the core engine. */
export interface CoachTrainingSummary {
  from: string;
  to: string;
  dailyLoads: readonly DailyLoad[];
  readiness: Readiness;
}
