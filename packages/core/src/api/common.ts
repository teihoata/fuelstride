import { z } from 'zod';

import { ErrorBodySchema } from '../errors.js';
import { IsoDateTime, NonEmptyString, Uuid } from '../schemas/primitives.js';

/** Largest page a list route returns. */
export const MAX_PAGE_SIZE = 100;

/** Query fields shared by every paginated list route. */
export const PaginationFields = {
  cursor: NonEmptyString.optional(),
  limit: z.int().min(1).max(MAX_PAGE_SIZE).optional(),
} as const;

export const PaginationQuerySchema = z.strictObject(PaginationFields);
export type PaginationQuery = z.infer<typeof PaginationQuerySchema>;

/** Cursor pagination envelope used by every list route. */
export function pageOf<T extends z.ZodType>(item: T) {
  return z.strictObject({
    items: z.array(item),
    nextCursor: NonEmptyString.nullable(),
  });
}

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

/** Route params that name one resource by UUID. */
export const IdParamsSchema = z.strictObject({ id: Uuid });

/** The `error` object inside the API error body. */
export const ApiErrorSchema = ErrorBodySchema.shape.error;

export const OkResponseSchema = z.strictObject({ ok: z.literal(true) });

/** Response for routes that queue background work. */
export const JobAcceptedResponseSchema = z.strictObject({ jobId: Uuid });

export const JOB_STATUSES = ['queued', 'running', 'succeeded', 'failed'] as const;
export const JobStatusSchema = z.enum(JOB_STATUSES);
export type JobStatus = z.infer<typeof JobStatusSchema>;

export const JobSchema = z.strictObject({
  id: Uuid,
  kind: NonEmptyString,
  status: JobStatusSchema,
  createdAt: IsoDateTime,
  startedAt: IsoDateTime.optional(),
  finishedAt: IsoDateTime.optional(),
  error: ApiErrorSchema.optional(),
  result: z.json().optional(),
});
export type Job = z.infer<typeof JobSchema>;

export const HealthResponseSchema = z.strictObject({ status: z.literal('ok') });

export const ReadyResponseSchema = z.strictObject({
  status: z.enum(['ok', 'unavailable']),
});

/** Minimal shape of the served OpenAPI document; extra keys are allowed. */
export const OpenApiDocumentSchema = z.looseObject({
  openapi: z.literal('3.1.0'),
  info: z.json(),
  paths: z.json(),
});
