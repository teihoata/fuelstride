import { z } from 'zod';

import { IsoDateTime, LocalDate, NonNegativeNumber } from '../schemas/primitives.js';
import {
  DailySummarySchema,
  SourceIdSchema,
  SportSchema,
  WorkoutSchema,
} from '../schemas/health.js';
import { weekdayMondayZero } from '../training/dates.js';
import { PaginationFields, pageOf } from './common.js';

export const WorkoutListQuerySchema = z
  .strictObject({
    ...PaginationFields,
    from: LocalDate.optional(),
    to: LocalDate.optional(),
    source: SourceIdSchema.optional(),
    sport: SportSchema.optional(),
  })
  .refine((query) => query.from === undefined || query.to === undefined || query.to >= query.from, {
    error: 'to must be on or after from',
    path: ['to'],
  });

export const WorkoutListResponseSchema = pageOf(WorkoutSchema);

export const DailyQuerySchema = z
  .strictObject({
    from: LocalDate,
    to: LocalDate,
  })
  .refine((query) => query.to >= query.from, {
    error: 'to must be on or after from',
    path: ['to'],
  });

export const DailyResponseSchema = z.strictObject({
  from: LocalDate,
  to: LocalDate,
  days: z.array(DailySummarySchema),
});

export const FitnessTrendDaySchema = z.strictObject({
  date: LocalDate,
  /** 42-day exponentially weighted load. */
  fitness: NonNegativeNumber,
  /** 7-day exponentially weighted load. */
  fatigue: NonNegativeNumber,
  /** Fitness minus fatigue. */
  form: z.number(),
});
export type FitnessTrendDay = z.infer<typeof FitnessTrendDaySchema>;

export const FitnessTrendResponseSchema = z.strictObject({
  from: LocalDate,
  to: LocalDate,
  /** One entry per day from the first recorded workout to today, within the range asked for. */
  days: z.array(FitnessTrendDaySchema),
});

export const TrainingInsightWeekSchema = z.strictObject({
  weekStart: LocalDate,
  load: NonNegativeNumber,
  plannedLoad: NonNegativeNumber.optional(),
});
export type TrainingInsightWeek = z.infer<typeof TrainingInsightWeekSchema>;

export const WeeklyReviewQuerySchema = z.strictObject({
  /** A Monday; the newest finished week when left out. */
  weekStart: LocalDate.refine((date) => weekdayMondayZero(date) === 0, {
    error: 'weekStart must be a Monday',
  }).optional(),
});

export const TrainingInsightsResponseSchema = z.strictObject({
  generatedAt: IsoDateTime,
  averageWeeklyLoad: NonNegativeNumber,
  weeks: z.array(TrainingInsightWeekSchema),
});
