import { z } from 'zod';

import {
  IsoDateTime,
  LocalDate,
  NonEmptyString,
  NonNegativeNumber,
  PositiveNumber,
  Uuid,
} from './primitives.js';
import { SportSchema } from './health.js';

export const TRAINING_PLAN_STATUSES = ['proposed', 'active', 'archived'] as const;
export const TrainingPlanStatusSchema = z.enum(TRAINING_PLAN_STATUSES);
export type TrainingPlanStatus = z.infer<typeof TrainingPlanStatusSchema>;

export const WORKOUT_INTENSITIES = [
  'recovery',
  'easy',
  'steady',
  'tempo',
  'threshold',
  'vo2',
  'strength',
] as const;
export const WorkoutIntensitySchema = z.enum(WORKOUT_INTENSITIES);
export type WorkoutIntensity = z.infer<typeof WorkoutIntensitySchema>;

export const PLANNED_WORKOUT_STATUSES = ['planned', 'done', 'skipped', 'moved'] as const;
export const PlannedWorkoutStatusSchema = z.enum(PLANNED_WORKOUT_STATUSES);
export type PlannedWorkoutStatus = z.infer<typeof PlannedWorkoutStatusSchema>;

export const WorkoutStepSchema = z
  .strictObject({
    description: NonEmptyString,
    durationMin: PositiveNumber.optional(),
    distanceM: PositiveNumber.optional(),
    target: NonEmptyString.optional(),
    repeats: z.int().min(1).optional(),
  })
  .refine((step) => step.durationMin !== undefined || step.distanceM !== undefined, {
    error: 'A workout step needs durationMin or distanceM',
    path: ['durationMin'],
  });
export type WorkoutStep = z.infer<typeof WorkoutStepSchema>;

export const PlannedWorkoutSchema = z.strictObject({
  id: Uuid,
  date: LocalDate,
  sport: SportSchema,
  title: NonEmptyString,
  purpose: NonEmptyString,
  durationMin: PositiveNumber,
  intensity: WorkoutIntensitySchema,
  steps: z.array(WorkoutStepSchema),
  status: PlannedWorkoutStatusSchema,
  completedWorkoutId: Uuid.optional(),
});
export type PlannedWorkout = z.infer<typeof PlannedWorkoutSchema>;

export const PlanWeekSchema = z.strictObject({
  index: z.int().min(0),
  focus: NonEmptyString,
  plannedLoad: NonNegativeNumber,
  days: z.array(PlannedWorkoutSchema),
});
export type PlanWeek = z.infer<typeof PlanWeekSchema>;

export const TrainingPlanSchema = z.strictObject({
  id: Uuid,
  userId: Uuid,
  goalId: Uuid,
  status: TrainingPlanStatusSchema,
  startDate: LocalDate,
  weeks: z.array(PlanWeekSchema).min(1),
  rationale: NonEmptyString,
  generatedBy: z.strictObject({
    model: NonEmptyString,
    at: IsoDateTime,
  }),
});
export type TrainingPlan = z.infer<typeof TrainingPlanSchema>;
