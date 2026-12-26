import type {
  DailyLoad,
  DailySummary,
  Goal,
  GroceryList,
  MealPlan,
  NutritionTargets,
  PantryItem,
  Profile,
  Proposal,
  ProposalKind,
  Readiness,
  Recipe,
  RefuelGuidance,
  TrainingPlan,
  WeeklyReview,
  Workout,
} from '@fuelstride/core';

/** What a coach proposal tool asks the API to store as a pending Proposal row. */
export interface CoachProposalDraft {
  kind: ProposalKind;
  payload: Proposal['payload'];
  summary: string;
}

/**
 * The read and proposal port the API implements on top of `selectForAi(userId)`
 * (`docs/ARCHITECTURE.md` §5, §6). Everything returned is already filtered by the user's consent
 * and each source's AI policy; `packages/ai` never touches the database. `createProposal` writes a
 * pending coach proposal; the coach never changes an active plan directly.
 */
export interface CoachDataPort {
  getProfileAndGoal(): Promise<{ profile: Profile | null; goal: Goal | null }>;
  getTrainingSummary(range: CoachDataRange): Promise<CoachTrainingSummary>;
  listWorkouts(query?: CoachWorkoutQuery): Promise<readonly Workout[]>;
  getRecoveryTrend(range: CoachDataRange): Promise<readonly DailySummary[]>;
  getActivePlan(): Promise<TrainingPlan | null>;
  getNutritionTargets(range: CoachDataRange): Promise<readonly NutritionTargets[]>;
  /** What to eat and drink after the workout just finished; null when none needs it now. */
  getRefuel(): Promise<{ guidance: RefuelGuidance | null; timeZone: string }>;
  /** The review of a finished week: the newest, or the one starting on that Monday. */
  getWeeklyReview(weekStart?: string): Promise<WeeklyReview | null>;
  getMealPlan(): Promise<MealPlan | null>;
  /** The accepted plan for the week after the one `getMealPlan` returns. */
  getNextMealPlan(): Promise<MealPlan | null>;
  getGroceryList(): Promise<GroceryList | null>;
  getPantry(): Promise<readonly PantryItem[]>;
  /** Candidate recipes for meal-plan generation (the recipe library plus the user's own). */
  listRecipes(): Promise<readonly Recipe[]>;
  /** Store a pending proposal created by a coach tool. */
  createProposal(draft: CoachProposalDraft): Promise<Proposal>;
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
