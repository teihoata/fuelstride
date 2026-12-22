import { describe, expect, it } from 'vitest';

import {
  GroceryChangePayloadSchema,
  MealSwapPayloadSchema,
  PlanAdjustmentPayloadSchema,
  PROPOSAL_CREATORS,
  PROPOSAL_KINDS,
  PROPOSAL_STATUSES,
  ProposalCreatorSchema,
  ProposalKindSchema,
  ProposalSchema,
  ProposalStatusSchema,
} from '../src/schemas/proposals.js';
import { proposalExample } from '../src/examples/proposals.js';
import { accepts, rejects, withoutKey } from './helpers.js';

describe('proposal enums', () => {
  it('exports the documented values as arrays', () => {
    expect([...PROPOSAL_KINDS]).toEqual([
      'training_plan',
      'meal_plan',
      'grocery_list',
      'plan_adjustment',
    ]);
    expect([...PROPOSAL_STATUSES]).toEqual(['pending', 'accepted', 'rejected']);
    expect([...PROPOSAL_CREATORS]).toEqual(['coach', 'generator']);
  });

  it('accepts every listed value and rejects unknown values', () => {
    for (const value of PROPOSAL_KINDS) accepts(ProposalKindSchema, value);
    rejects(ProposalKindSchema, 'shopping_list');
    for (const value of PROPOSAL_STATUSES) accepts(ProposalStatusSchema, value);
    rejects(ProposalStatusSchema, 'draft');
    for (const value of PROPOSAL_CREATORS) accepts(ProposalCreatorSchema, value);
    rejects(ProposalCreatorSchema, 'user');
  });
});

describe('ProposalSchema', () => {
  it('accepts the example and any JSON payload', () => {
    accepts(ProposalSchema, proposalExample);
    accepts(ProposalSchema, { ...proposalExample, payload: ['a', 1, null] });
  });

  it('rejects missing payloads, non-JSON payloads and bad enums', () => {
    rejects(ProposalSchema, withoutKey(proposalExample, 'payload'));
    rejects(ProposalSchema, { ...proposalExample, payload: undefined });
    rejects(ProposalSchema, { ...proposalExample, payload: () => 1 });
    rejects(ProposalSchema, { ...proposalExample, kind: 'shopping_list' });
    rejects(ProposalSchema, { ...proposalExample, status: 'draft' });
    rejects(ProposalSchema, { ...proposalExample, createdBy: 'user' });
    rejects(ProposalSchema, { ...proposalExample, summary: '' });
    rejects(ProposalSchema, { ...proposalExample, id: 'not-a-uuid' });
    rejects(ProposalSchema, { ...proposalExample, userId: 'not-a-uuid' });
    rejects(ProposalSchema, { ...proposalExample, extra: true });
  });
});

describe('proposal payload schemas', () => {
  const adjustment = {
    planId: '01936c8e-1c2a-7000-8000-000000000006',
    rationale: 'Readiness is low this week.',
    changes: [
      {
        workoutId: '01936c8e-1c2a-7000-8000-000000000007',
        status: 'skipped',
      },
    ],
  };
  const swap = {
    mealPlanId: '01936c8e-1c2a-7000-8000-000000000009',
    date: '2026-12-21',
    slot: 'breakfast',
    recipeId: '01936c8e-1c2a-7000-8000-000000000104',
  };
  const grocery = {
    listId: '01936c8e-1c2a-7000-8000-000000000010',
    changes: [
      { action: 'add', name: 'Kūmara', quantity: 2, unit: 'each', aisle: 'produce' },
      {
        action: 'update',
        itemId: '01936c8e-1c2a-7000-8000-000000000011',
        version: 1,
        quantity: 750,
      },
      { action: 'remove', itemId: '01936c8e-1c2a-7000-8000-000000000012', version: 2 },
    ],
  };

  it('accepts valid plan adjustment, meal swap and grocery change payloads', () => {
    accepts(PlanAdjustmentPayloadSchema, adjustment);
    accepts(MealSwapPayloadSchema, swap);
    accepts(MealSwapPayloadSchema, { ...swap, servings: 2 });
    accepts(GroceryChangePayloadSchema, grocery);
    accepts(GroceryChangePayloadSchema, {
      listId: grocery.listId,
      changes: [{ action: 'add', name: 'Salt', quantity: 1, unit: 'g' }],
    });
  });

  it('rejects malformed and unbounded payloads', () => {
    rejects(PlanAdjustmentPayloadSchema, { ...adjustment, changes: [] });
    rejects(PlanAdjustmentPayloadSchema, {
      ...adjustment,
      changes: Array.from({ length: 21 }, () => adjustment.changes[0]),
    });
    rejects(PlanAdjustmentPayloadSchema, {
      ...adjustment,
      changes: [{ workoutId: adjustment.changes[0]!.workoutId }],
    });
    rejects(PlanAdjustmentPayloadSchema, { ...adjustment, extra: true });
    rejects(MealSwapPayloadSchema, { ...swap, date: '2026-02-29' });
    rejects(MealSwapPayloadSchema, { ...swap, slot: 'brunch' });
    rejects(MealSwapPayloadSchema, { ...swap, userId: '01936c8e-1c2a-7000-8000-000000000001' });
    rejects(GroceryChangePayloadSchema, { ...grocery, changes: [] });
    rejects(GroceryChangePayloadSchema, {
      ...grocery,
      changes: [{ action: 'update', itemId: grocery.changes[1]!.itemId, version: 1 }],
    });
    rejects(GroceryChangePayloadSchema, {
      ...grocery,
      changes: [
        grocery.changes[1],
        { action: 'remove', itemId: grocery.changes[1]!.itemId, version: 1 },
      ],
    });
    rejects(GroceryChangePayloadSchema, {
      ...grocery,
      changes: [{ action: 'remove', itemId: grocery.changes[2]!.itemId, version: 0 }],
    });
  });
});
