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

/** The optional values of a goal that an update can remove. */
export const GOAL_CLEARABLE_FIELDS = ['sport', 'targetDate', 'targetValue'] as const;
export const GoalClearableFieldSchema = z.enum(GOAL_CLEARABLE_FIELDS);
export type GoalClearableField = z.infer<typeof GoalClearableFieldSchema>;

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
    clear: z.array(GoalClearableFieldSchema).min(1).optional(),
  })
  .refine((update) => Object.keys(update).length > 0, {
    error: 'At least one goal field is required',
  })
  .refine((update) => (update.clear ?? []).every((field) => update[field] === undefined), {
    error: 'A goal field cannot be both set and cleared',
    path: ['clear'],
  });

export const GoalListQuerySchema = z.strictObject({
  ...PaginationFields,
  kind: GoalKindSchema.optional(),
  status: GoalStatusSchema.optional(),
});

export const GoalListResponseSchema = pageOf(GoalSchema);

/** The goal targets, meal plans and the coach work from; null when no goal is active. */
export const GoalCurrentResponseSchema = z.strictObject({ goal: GoalSchema.nullable() });

export const GoalParamsSchema = z.strictObject({ id: Uuid });
