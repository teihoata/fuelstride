import { z } from 'zod';

import { LocalDate, NonEmptyString, PositiveNumber, Uuid } from '../schemas/primitives.js';
import { GoalKindSchema, GoalSchema, GoalStatusSchema } from '../schemas/identity.js';
import { SportSchema } from '../schemas/health.js';
import { PaginationFields, pageOf } from './common.js';

const GoalAvailabilitySchema = GoalSchema.shape.availability;

export const GoalCreateBodySchema = z.strictObject({
  kind: GoalKindSchema,
  title: NonEmptyString,
  sport: SportSchema.optional(),
  targetDate: LocalDate.optional(),
  targetValue: PositiveNumber.optional(),
  availability: GoalAvailabilitySchema,
  constraints: z.array(NonEmptyString),
});

export const GoalUpdateBodySchema = z
  .strictObject({
    kind: GoalKindSchema.optional(),
    title: NonEmptyString.optional(),
    sport: SportSchema.optional(),
    targetDate: LocalDate.optional(),
    targetValue: PositiveNumber.optional(),
    availability: GoalAvailabilitySchema.optional(),
    constraints: z.array(NonEmptyString).optional(),
    status: GoalStatusSchema.optional(),
  })
  .refine((update) => Object.keys(update).length > 0, {
    error: 'At least one goal field is required',
  });

export const GoalListQuerySchema = z.strictObject({
  ...PaginationFields,
  kind: GoalKindSchema.optional(),
  status: GoalStatusSchema.optional(),
});

export const GoalListResponseSchema = pageOf(GoalSchema);

export const GoalParamsSchema = z.strictObject({ id: Uuid });
