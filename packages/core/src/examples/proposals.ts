import type { Proposal } from '../schemas/proposals.js';
import { userExample } from './identity.js';
import { trainingPlanExample } from './training.js';

export const proposalExample = {
  id: '01936c8e-1c2a-7000-8000-000000000014',
  userId: userExample.id,
  kind: 'training_plan',
  payload: trainingPlanExample,
  summary: 'A four-week threshold block with a cutback week.',
  status: 'pending',
  createdBy: 'coach',
} satisfies Proposal;
