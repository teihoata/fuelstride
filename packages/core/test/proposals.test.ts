import { describe, expect, it } from 'vitest';

import {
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
