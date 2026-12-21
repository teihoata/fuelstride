import { z } from 'zod';

import { NonEmptyString, Uuid } from './primitives.js';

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
