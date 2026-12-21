import { z } from 'zod';

/** Error codes returned in the API error body (`docs/ARCHITECTURE.md` §4). */
export const ERROR_CODES = [
  'validation_error',
  'unauthorized',
  'forbidden',
  'consent_required',
  'not_found',
  'conflict',
  'payload_too_large',
  'unsupported_media_type',
  'rate_limited',
  'feature_unavailable',
  'upstream_error',
  'internal_error',
] as const;
export const ErrorCodeSchema = z.enum(ERROR_CODES);
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;

/** The single error body shape used by every API route. */
export const ErrorBodySchema = z.strictObject({
  error: z.strictObject({
    code: ErrorCodeSchema,
    message: z.string().min(1),
    details: z.json().optional(),
  }),
});
export type ErrorBody = z.infer<typeof ErrorBodySchema>;
