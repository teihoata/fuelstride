import { z } from 'zod';

import { IsoDateTime, NonEmptyString } from '../schemas/primitives.js';
import { SourceIdSchema } from '../schemas/health.js';
import { PaginationQuerySchema, pageOf } from './common.js';

export const CONNECTION_STATUSES = ['connected', 'disconnected', 'error', 'needs_reauth'] as const;
export const ConnectionStatusSchema = z.enum(CONNECTION_STATUSES);
export type ConnectionStatus = z.infer<typeof ConnectionStatusSchema>;

/**
 * How a person connects a source: through the provider's sign-in page (`oauth`), by pasting a key
 * they made on the provider's site (`api_key`), or neither (`none`: device health stores, file
 * import and manual entry).
 */
export const CONNECT_METHODS = ['oauth', 'api_key', 'none'] as const;
export const ConnectMethodSchema = z.enum(CONNECT_METHODS);
export type ConnectMethod = z.infer<typeof ConnectMethodSchema>;

export const ConnectionSchema = z.strictObject({
  provider: SourceIdSchema,
  status: ConnectionStatusSchema,
  available: z.boolean(),
  connectMethod: ConnectMethodSchema,
  attribution: NonEmptyString.nullable(),
  policyNote: NonEmptyString.nullable(),
  connectedAt: IsoDateTime.optional(),
  lastSyncedAt: IsoDateTime.optional(),
});

export const ConnectionListResponseSchema = pageOf(ConnectionSchema);

export const ConnectionListQuerySchema = PaginationQuerySchema;

export const ProviderParamsSchema = z.strictObject({ provider: SourceIdSchema });

export const ConnectionKeyBodySchema = z.strictObject({
  apiKey: z.string().trim().min(1).max(4096),
});

export const ConnectionStartResponseSchema = z.strictObject({
  authorizationUrl: z.url(),
  state: NonEmptyString,
});

export const ConnectionCallbackQuerySchema = z
  .looseObject({
    code: NonEmptyString.optional(),
    state: NonEmptyString,
    error: NonEmptyString.optional(),
  })
  .refine((query) => query.code !== undefined || query.error !== undefined, {
    error: 'Provide the authorization code or the provider error',
  });

export const WebhookBodySchema = z.record(z.string(), z.json());
