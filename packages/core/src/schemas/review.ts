import { z } from 'zod';

import {
  Cents,
  LocalDate,
  NonEmptyString,
  NonNegativeNumber,
  PositiveNumber,
} from './primitives.js';

/** What a finding is about. It decides the colour: Stride, Dusk, Fuel. */
export const REVIEW_AREAS = ['training', 'recovery', 'food'] as const;
export const ReviewAreaSchema = z.enum(REVIEW_AREAS);
export type ReviewArea = z.infer<typeof ReviewAreaSchema>;

/** `percent_change` and `kg_change` are signed; the others are zero or more. */
export const REVIEW_UNITS = [
  'sessions',
  'percent_change',
  'points',
  'kg_change',
  'days',
  'cents',
] as const;
export const ReviewUnitSchema = z.enum(REVIEW_UNITS);
export type ReviewUnit = z.infer<typeof ReviewUnitSchema>;

export const ReviewFigureSchema = z.strictObject({
  value: z.number(),
  unit: ReviewUnitSchema,
  /** For sessions counted against a plan: 3 of 4. */
  outOf: z.int().min(1).optional(),
});
export type ReviewFigure = z.infer<typeof ReviewFigureSchema>;

/** One plain finding. The words are written in core, so the apps and the coach say the same. */
export const ReviewFindingSchema = z.strictObject({
  /** Which rule chose it. A plain string, so a new rule never breaks an installed app. */
  rule: NonEmptyString,
  area: ReviewAreaSchema,
  title: NonEmptyString,
  detail: NonEmptyString,
  /** Absent where a number would only read as blame, such as a week with nothing recorded. */
  figure: ReviewFigureSchema.optional(),
});
export type ReviewFinding = z.infer<typeof ReviewFindingSchema>;

export const REVIEW_ACTIONS = ['plan_meals', 'ask_coach'] as const;
export const ReviewActionSchema = z.enum(REVIEW_ACTIONS);
export type ReviewAction = z.infer<typeof ReviewActionSchema>;

export const ReviewSuggestionSchema = z.strictObject({
  action: ReviewActionSchema,
  title: NonEmptyString,
  detail: NonEmptyString,
  /** The Monday of the week it is for: the one after the week reviewed. */
  weekStart: LocalDate,
  /** What to put to the coach, for `ask_coach`. */
  message: NonEmptyString.optional(),
});
export type ReviewSuggestion = z.infer<typeof ReviewSuggestionSchema>;

export const ReviewTrainingSchema = z.strictObject({
  /** 0 when no plan covered the week. */
  plannedSessions: z.int().nonnegative(),
  doneSessions: z.int().nonnegative(),
  /** Every recorded session, planned or not. */
  recordedSessions: z.int().nonnegative(),
  minutes: z.int().nonnegative(),
  load: NonNegativeNumber,
  /** The average of up to four whole weeks before; absent without one. */
  usualLoad: PositiveNumber.optional(),
  loadChangePct: z.int().optional(),
});
export type ReviewTraining = z.infer<typeof ReviewTrainingSchema>;

/** Fitness is the 42-day load average and fatigue the 7-day one, on the week's last day. */
export const ReviewFitnessSchema = z.strictObject({
  fitness: NonNegativeNumber,
  fitnessChange: z.number(),
  fatigue: NonNegativeNumber,
});
export type ReviewFitness = z.infer<typeof ReviewFitnessSchema>;

export const ReviewReadinessSchema = z.strictObject({
  average: z.int().min(0).max(100),
  days: z.int().min(1).max(7),
});
export type ReviewReadiness = z.infer<typeof ReviewReadinessSchema>;

export const ReviewWeightSchema = z.strictObject({
  weightKg: PositiveNumber,
  changeKg: z.number(),
});
export type ReviewWeight = z.infer<typeof ReviewWeightSchema>;

export const ReviewMealsSchema = z.strictObject({
  plannedMeals: z.int().nonnegative(),
  plannedDays: z.int().min(0).max(7),
});
export type ReviewMeals = z.infer<typeof ReviewMealsSchema>;

export const REVIEW_GROCERY_BASES = ['receipts', 'estimate'] as const;
export const ReviewGroceriesSchema = z.strictObject({
  /** Prices saved from receipts that week, or else the estimate for that week's list. */
  basis: z.enum(REVIEW_GROCERY_BASES),
  cents: Cents,
  /** Items on the list with no price, which the estimate leaves out. */
  unpricedItems: z.int().nonnegative(),
  budgetCents: Cents.optional(),
});
export type ReviewGroceries = z.infer<typeof ReviewGroceriesSchema>;

export const ReviewLoadWeekSchema = z.strictObject({
  weekStart: LocalDate,
  load: NonNegativeNumber,
});
export type ReviewLoadWeek = z.infer<typeof ReviewLoadWeekSchema>;

export const ReviewReadinessDaySchema = z.strictObject({
  date: LocalDate,
  score: z.int().min(0).max(100),
});
export type ReviewReadinessDay = z.infer<typeof ReviewReadinessDaySchema>;

/** One finished Monday-to-Sunday week, derived when read (`review/weekly.ts`). */
export const WeeklyReviewSchema = z.strictObject({
  weekStart: LocalDate,
  weekEnd: LocalDate,
  /** The neighbouring reviews; absent at either end. The newest review has no `nextWeekStart`. */
  previousWeekStart: LocalDate.optional(),
  nextWeekStart: LocalDate.optional(),
  /** Next to nothing was recorded. */
  quiet: z.boolean(),
  /** Most telling first: the first is the headline. */
  findings: z.array(ReviewFindingSchema).min(1).max(4),
  /** Only on the newest review: advice for a week already gone helps nobody. */
  suggestion: ReviewSuggestionSchema.optional(),
  training: ReviewTrainingSchema,
  /** Absent until there are four weeks of training, while the averages are still filling. */
  fitness: ReviewFitnessSchema.optional(),
  readiness: ReviewReadinessSchema.optional(),
  weight: ReviewWeightSchema.optional(),
  meals: ReviewMealsSchema,
  groceries: ReviewGroceriesSchema.optional(),
  /** Up to six weeks ending with this one, oldest first. */
  loadWeeks: z.array(ReviewLoadWeekSchema).max(6),
  /** The days of the week that have a score. */
  readinessDays: z.array(ReviewReadinessDaySchema).max(7),
});
export type WeeklyReview = z.infer<typeof WeeklyReviewSchema>;
