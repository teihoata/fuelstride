import { z } from 'zod';

import { IsoDateTime, NonEmptyString, Uuid } from '../schemas/primitives.js';
import { PaginationFields, pageOf } from './common.js';

export const ACCESS_TOKEN_SCOPES = [
  'read:training',
  'read:recovery',
  'read:nutrition',
  'read:grocery',
] as const;
export const AccessTokenScopeSchema = z.enum(ACCESS_TOKEN_SCOPES);
export type AccessTokenScope = z.infer<typeof AccessTokenScopeSchema>;

export const AccessTokenSchema = z.strictObject({
  id: Uuid,
  name: NonEmptyString,
  scopes: z.array(AccessTokenScopeSchema).min(1),
  createdAt: IsoDateTime,
  lastUsedAt: IsoDateTime.optional(),
});

export const AccessTokenListResponseSchema = pageOf(AccessTokenSchema);

export const AccessTokenListQuerySchema = z.strictObject(PaginationFields);

export const AccessTokenCreateBodySchema = z.strictObject({
  name: NonEmptyString,
  scopes: z.array(AccessTokenScopeSchema).min(1),
});

export const AccessTokenCreateResponseSchema = z.strictObject({
  token: AccessTokenSchema,
  secret: NonEmptyString,
});

export const AccessTokenParamsSchema = z.strictObject({ id: Uuid });

export const McpRequestSchema = z.looseObject({
  jsonrpc: z.literal('2.0'),
  id: z.union([z.string(), z.number()]).optional(),
  method: NonEmptyString,
  params: z.json().optional(),
});

export const McpErrorSchema = z.strictObject({
  code: z.int(),
  message: NonEmptyString,
  data: z.json().optional(),
});

export const McpResponseSchema = z
  .looseObject({
    jsonrpc: z.literal('2.0'),
    id: z.union([z.string(), z.number(), z.null()]),
    result: z.json().optional(),
    error: McpErrorSchema.optional(),
  })
  .refine((response) => response.result !== undefined || response.error !== undefined, {
    error: 'A JSON-RPC response carries result or error',
  });
