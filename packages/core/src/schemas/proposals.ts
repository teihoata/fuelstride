import { z } from 'zod';

import { AisleSchema } from './grocery.js';
import { MealSlotSchema } from './nutrition.js';
import {
  LocalDate,
  NonEmptyString,
  PositiveNumber,
  QuantityUnitSchema,
  Uuid,
} from './primitives.js';
import { WorkoutIntensitySchema, WorkoutStepSchema } from './training.js';

export const PROPOSAL_KINDS = [
  'training_plan',
  'meal_plan',
  'grocery_list',
  'plan_adjustment',
] as const;
export const ProposalKindSchema = z.enum(PROPOSAL_KINDS);
export type ProposalKind = z.infer<typeof ProposalKindSchema>;

export const PROPOSAL_STATUSES = ['pending', 'accepted', 'rejected'] as const;
export const ProposalStatusSchema = z.enum(PROPOSAL_STATUSES);
export type ProposalStatus = z.infer<typeof ProposalStatusSchema>;

export const PROPOSAL_CREATORS = ['coach', 'generator'] as const;
export const ProposalCreatorSchema = z.enum(PROPOSAL_CREATORS);
export type ProposalCreator = z.infer<typeof ProposalCreatorSchema>;

export const ProposalSchema = z.strictObject({
  id: Uuid,
  userId: Uuid,
  kind: ProposalKindSchema,
  payload: z.json(),
  summary: NonEmptyString,
  status: ProposalStatusSchema,
  createdBy: ProposalCreatorSchema,
});
export type Proposal = z.infer<typeof ProposalSchema>;

/** One change to a planned workout in a coach plan adjustment proposal. */
export const PlanAdjustmentChangeSchema = z
  .strictObject({
    workoutId: Uuid,
    status: z.enum(['planned', 'skipped', 'moved']).optional(),
    date: LocalDate.optional(),
    title: NonEmptyString.optional(),
    purpose: NonEmptyString.optional(),
    durationMin: PositiveNumber.optional(),
    intensity: WorkoutIntensitySchema.optional(),
    steps: z.array(WorkoutStepSchema).optional(),
  })
  .refine(
    (change) =>
      (['status', 'date', 'title', 'purpose', 'durationMin', 'intensity', 'steps'] as const).some(
        (field) => change[field] !== undefined,
      ),
    {
      error: 'Each change needs at least one field to change besides workoutId',
      path: ['workoutId'],
    },
  );
export type PlanAdjustmentChange = z.infer<typeof PlanAdjustmentChangeSchema>;

export const PlanAdjustmentPayloadSchema = z.strictObject({
  planId: Uuid,
  goalId: Uuid.optional(),
  rationale: NonEmptyString.optional(),
  changes: z.array(PlanAdjustmentChangeSchema).min(1).max(20),
});
export type PlanAdjustmentPayload = z.infer<typeof PlanAdjustmentPayloadSchema>;

/** One meal to replace in the person's active meal plan. */
export const MealSwapPayloadSchema = z.strictObject({
  mealPlanId: Uuid,
  date: LocalDate,
  slot: MealSlotSchema,
  recipeId: Uuid,
  servings: PositiveNumber.optional(),
});
export type MealSwapPayload = z.infer<typeof MealSwapPayloadSchema>;

export const GroceryChangeSchema = z.union([
  z.strictObject({
    action: z.literal('add'),
    name: NonEmptyString,
    quantity: PositiveNumber,
    unit: QuantityUnitSchema,
    aisle: AisleSchema.optional(),
  }),
  z.strictObject({
    action: z.literal('remove'),
    itemId: Uuid,
    /** Item version the coach saw; acceptance refuses a stale version with 409. */
    version: z.int().min(1),
  }),
  z
    .strictObject({
      action: z.literal('update'),
      itemId: Uuid,
      /** Item version the coach saw; acceptance refuses a stale version with 409. */
      version: z.int().min(1),
      name: NonEmptyString.optional(),
      quantity: PositiveNumber.optional(),
      unit: QuantityUnitSchema.optional(),
    })
    .refine(
      (change) =>
        (['name', 'quantity', 'unit'] as const).some((field) => change[field] !== undefined),
      { error: 'An update needs name, quantity or unit', path: ['itemId'] },
    ),
]);
export type GroceryChange = z.infer<typeof GroceryChangeSchema>;

export const GroceryChangePayloadSchema = z
  .strictObject({
    listId: Uuid,
    changes: z.array(GroceryChangeSchema).min(1).max(30),
  })
  .refine(
    (payload) => {
      const seen = new Set<string>();
      for (const change of payload.changes) {
        if (change.action === 'add') continue;
        if (seen.has(change.itemId)) return false;
        seen.add(change.itemId);
      }
      return true;
    },
    { error: 'Each grocery item can only be changed once in a proposal', path: ['changes'] },
  );
export type GroceryChangePayload = z.infer<typeof GroceryChangePayloadSchema>;
