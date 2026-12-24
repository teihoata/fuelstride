import { addDays, LocalDate, summariseRecentWeeks } from '@fuelstride/core';
import type {
  DailyLoad,
  DietaryPrefs,
  EnergyUnit,
  Goal,
  GoalKind,
  GoalStatus,
  NutritionTargets,
  Profile,
  Readiness,
  RecentWeek,
  Recipe,
  Sex,
  Sport,
} from '@fuelstride/core';

import type { CoachDataPort } from './ports.js';

function assertLocalDate(value: string, label: string): void {
  if (!LocalDate.safeParse(value).success) {
    throw new RangeError(`${label} must be a local date in YYYY-MM-DD format`);
  }
}

/**
 * The only profile fields sent to a model or kept on a generator input. Deliberately excludes
 * the display name, email and any exact birth date; only the birth year (if known) is useful to
 * a coach.
 */
export interface SafeProfile {
  sex?: Sex;
  birthYear?: number;
  heightCm?: number;
  weightKg?: number;
  timeZone: string;
  locale: string;
  energyUnit: EnergyUnit;
  dietary: DietaryPrefs;
  householdSize: number;
  weeklyGroceryBudgetCents?: number;
}

export interface SafeGoal {
  id: string;
  kind: GoalKind;
  title: string;
  sport?: Sport;
  targetDate?: string;
  targetValue?: number;
  availability: {
    daysPerWeek: number;
    minutesPerDay: number[];
  };
  constraints: string[];
  status: GoalStatus;
}

export function sanitiseProfile(profile: Profile): SafeProfile {
  return {
    ...(profile.sex === undefined ? {} : { sex: profile.sex }),
    ...(profile.birthYear === undefined ? {} : { birthYear: profile.birthYear }),
    ...(profile.heightCm === undefined ? {} : { heightCm: profile.heightCm }),
    ...(profile.weightKg === undefined ? {} : { weightKg: profile.weightKg }),
    timeZone: profile.timeZone,
    locale: profile.locale,
    energyUnit: profile.energyUnit,
    dietary: {
      pattern: profile.dietary.pattern,
      allergens: [...profile.dietary.allergens],
      dislikes: [...profile.dietary.dislikes],
      cookingSkill: profile.dietary.cookingSkill,
      maxWeeknightMinutes: profile.dietary.maxWeeknightMinutes,
    },
    householdSize: profile.householdSize,
    ...(profile.weeklyGroceryBudgetCents === undefined
      ? {}
      : { weeklyGroceryBudgetCents: profile.weeklyGroceryBudgetCents }),
  };
}

export function sanitiseGoal(goal: Goal): SafeGoal {
  return {
    id: goal.id,
    kind: goal.kind,
    title: goal.title,
    ...(goal.sport === undefined ? {} : { sport: goal.sport }),
    ...(goal.targetDate === undefined ? {} : { targetDate: goal.targetDate }),
    ...(goal.targetValue === undefined ? {} : { targetValue: goal.targetValue }),
    availability: {
      daysPerWeek: goal.availability.daysPerWeek,
      minutesPerDay: [...goal.availability.minutesPerDay],
    },
    constraints: [...goal.constraints],
    status: goal.status,
  };
}

export interface BuildTrainingPlanInputOptions {
  /** Today's local date in the user's time zone, `YYYY-MM-DD`. */
  today: string;
  /** First day of the plan; defaults to today. */
  startDate?: string;
  /** Number of weeks to generate; defaults to 4. */
  weeks?: number;
  /** Days of load history before `startDate`; defaults to 42. */
  historyDays?: number;
}

export interface TrainingPlanInput {
  userId: string;
  goalId: string;
  today: string;
  startDate: string;
  weeks: number;
  profile: SafeProfile;
  goal: SafeGoal;
  history: DailyLoad[];
  /** What was done in each of the last weeks, from sources allowed for AI. */
  recentWeeks: RecentWeek[];
  /** Names of sources with sessions the person has not shared with AI. No data from them. */
  withheldSources: string[];
  readiness: Readiness;
}

export async function buildTrainingPlanInput(
  port: CoachDataPort,
  options: BuildTrainingPlanInputOptions,
): Promise<TrainingPlanInput> {
  assertLocalDate(options.today, 'options.today');
  const startDate = options.startDate ?? options.today;
  assertLocalDate(startDate, 'options.startDate');
  const weeks = options.weeks ?? 4;
  if (!Number.isInteger(weeks) || weeks < 1) {
    throw new RangeError('options.weeks must be a positive integer');
  }
  const historyDays = options.historyDays ?? 42;
  if (!Number.isInteger(historyDays) || historyDays < 0) {
    throw new RangeError('options.historyDays must be an integer of zero or more');
  }

  const { profile, goal } = await port.getProfileAndGoal();
  if (profile === null) {
    throw new Error('A training plan needs a profile');
  }
  if (goal === null) {
    throw new Error('A training plan needs a goal');
  }
  const summary = await port.getTrainingSummary({
    from: addDays(startDate, -historyDays),
    to: addDays(startDate, -1),
  });
  const workouts = await port.listWorkouts({
    from: addDays(startDate, -historyDays),
    to: addDays(startDate, -1),
  });
  return {
    userId: goal.userId,
    goalId: goal.id,
    today: options.today,
    startDate,
    weeks,
    profile: sanitiseProfile(profile),
    goal: sanitiseGoal(goal),
    history: summary.dailyLoads.map((day) => ({ date: day.date, load: day.load })),
    recentWeeks: summariseRecentWeeks(workouts, {
      timeZone: profile.timeZone,
      today: startDate,
      weeks: Math.floor(historyDays / 7),
    }),
    // The port only sees what may be shared, so it has nothing to name.
    withheldSources: [],
    readiness: summary.readiness,
  };
}

export interface BuildMealPlanInputOptions {
  /** Monday of the week to plan, `YYYY-MM-DD` in the user's time zone. */
  weekStart: string;
}

export interface MealPlanInput {
  userId: string;
  weekStart: string;
  profile: SafeProfile;
  goal: SafeGoal | null;
  targets: NutritionTargets[];
  /** Without a plan, a day with no training is told to the model as "no_plan", not rest. */
  hasActivePlan: boolean;
  recipes: Recipe[];
}

export async function buildMealPlanInput(
  port: CoachDataPort,
  options: BuildMealPlanInputOptions,
): Promise<MealPlanInput> {
  assertLocalDate(options.weekStart, 'options.weekStart');
  const weekEnd = addDays(options.weekStart, 6);
  const { profile, goal } = await port.getProfileAndGoal();
  if (profile === null) {
    throw new Error('A meal plan needs a profile');
  }
  const [targets, recipes, plan] = await Promise.all([
    port.getNutritionTargets({ from: options.weekStart, to: weekEnd }),
    port.listRecipes(),
    port.getActivePlan(),
  ]);
  return {
    userId: profile.userId,
    weekStart: options.weekStart,
    profile: sanitiseProfile(profile),
    goal: goal === null ? null : sanitiseGoal(goal),
    targets: targets.map((target) => ({ ...target })),
    hasActivePlan: plan !== null,
    recipes: recipes.map((recipe) => ({
      ...recipe,
      ingredients: recipe.ingredients.map((ingredient) => ({ ...ingredient })),
      steps: [...recipe.steps],
      perServing: { ...recipe.perServing },
      tags: [...recipe.tags],
    })),
  };
}
