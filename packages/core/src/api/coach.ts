import { z } from 'zod';

import { IsoDateTime, NonEmptyString, Uuid } from '../schemas/primitives.js';
import { ProposalKindSchema, ProposalSchema, ProposalStatusSchema } from '../schemas/proposals.js';
import { ApiErrorSchema, PaginationFields, pageOf } from './common.js';

export const COACH_MESSAGE_ROLES = ['user', 'assistant'] as const;
export const CoachMessageRoleSchema = z.enum(COACH_MESSAGE_ROLES);

export const CoachMessageSchema = z.strictObject({
  id: Uuid,
  threadId: Uuid,
  role: CoachMessageRoleSchema,
  content: NonEmptyString,
  createdAt: IsoDateTime,
});

export const CoachThreadSchema = z.strictObject({
  id: Uuid,
  userId: Uuid,
  title: NonEmptyString,
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});

export const CoachThreadDetailSchema = z.strictObject({
  ...CoachThreadSchema.shape,
  messages: z.array(CoachMessageSchema),
});

export const CoachThreadCreateBodySchema = z.strictObject({
  title: NonEmptyString.optional(),
});

export const CoachThreadListResponseSchema = pageOf(CoachThreadSchema);

export const CoachThreadParamsSchema = z.strictObject({ id: Uuid });

export const SendCoachMessageBodySchema = z.strictObject({
  content: NonEmptyString,
});

export const TOOL_ACTIVITY_STATUSES = ['started', 'completed'] as const;
export const ToolActivityStatusSchema = z.enum(TOOL_ACTIVITY_STATUSES);

export const CoachTextDeltaEventSchema = z.strictObject({
  type: z.literal('text_delta'),
  delta: NonEmptyString,
});

export const CoachToolActivityEventSchema = z.strictObject({
  type: z.literal('tool_activity'),
  tool: NonEmptyString,
  status: ToolActivityStatusSchema,
  summary: NonEmptyString.optional(),
});

export const CoachProposalEventSchema = z.strictObject({
  type: z.literal('proposal'),
  proposal: ProposalSchema,
});

export const CoachDoneEventSchema = z.strictObject({
  type: z.literal('done'),
  messageId: Uuid,
});

export const CoachErrorEventSchema = z.strictObject({
  type: z.literal('error'),
  error: ApiErrorSchema,
});

/** One Server-Sent Event payload on the coach message stream. */
export const CoachStreamEventSchema = z
  .discriminatedUnion('type', [
    CoachTextDeltaEventSchema,
    CoachToolActivityEventSchema,
    CoachProposalEventSchema,
    CoachDoneEventSchema,
    CoachErrorEventSchema,
  ])
  .describe('One Server-Sent Event data payload on the coach stream');
export type CoachStreamEvent = z.infer<typeof CoachStreamEventSchema>;

/**
 * Ordered event payloads of one streamed reply. The live route sends one
 * `CoachStreamEvent` per SSE `data:` frame; this array is the contract fixture
 * and OpenAPI response shape for the whole transcript.
 */
export const CoachStreamEventsSchema = z
  .array(CoachStreamEventSchema)
  .min(1)
  .describe('Ordered CoachStreamEvent payloads; each SSE data frame carries one item');

export const ProposalListQuerySchema = z.strictObject({
  ...PaginationFields,
  kind: ProposalKindSchema.optional(),
  status: ProposalStatusSchema.optional(),
});

export const ProposalListResponseSchema = pageOf(ProposalSchema);

export const ProposalParamsSchema = z.strictObject({ id: Uuid });

export const RejectProposalBodySchema = z.strictObject({
  reason: NonEmptyString.optional(),
});
