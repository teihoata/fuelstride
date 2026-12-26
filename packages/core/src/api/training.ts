import { z } from 'zod';

import { LocalDate, NonEmptyString, Uuid } from '../schemas/primitives.js';
import { PlannedWorkoutStatusSchema } from '../schemas/training.js';

export const GeneratePlanBodySchema = z.strictObject({
  goalId: Uuid,
});

export const TrainingPlanParamsSchema = z.strictObject({ id: Uuid });

export const PlannedWorkoutParamsSchema = z.strictObject({
  id: Uuid,
  workoutId: Uuid,
});

export const UpdatePlannedWorkoutBodySchema = z
  .strictObject({
    status: PlannedWorkoutStatusSchema.optional(),
    date: LocalDate.optional(),
    completedWorkoutId: Uuid.optional(),
  })
  .refine((update) => Object.keys(update).length > 0, {
    error: 'At least one workout field is required',
  });

/** The days a planned session may be moved to with `PATCH { date }`. */
export const PlannedWorkoutMoveOptionsResponseSchema = z.strictObject({
  workoutId: Uuid,
  /** The day the session is on now. */
  date: LocalDate,
  /** The days it may move to, soonest first. */
  dates: z.array(LocalDate),
  /** Why there is none; only set when `dates` is empty. */
  message: NonEmptyString.optional(),
});
