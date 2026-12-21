import type { ErrorCode } from '@fuelstride/core';

/** Contentful HTTP statuses this API returns (Hono's `c.json` status type). */
export type ContentStatus =
  | 200
  | 201
  | 202
  | 203
  | 206
  | 207
  | 208
  | 226
  | 400
  | 401
  | 403
  | 404
  | 409
  | 413
  | 415
  | 429
  | 500
  | 502
  | 503;

export const ERROR_HTTP_STATUS: Record<ErrorCode, number> = {
  validation_error: 400,
  unauthorized: 401,
  forbidden: 403,
  consent_required: 403,
  not_found: 404,
  conflict: 409,
  payload_too_large: 413,
  unsupported_media_type: 415,
  rate_limited: 429,
  internal_error: 500,
  upstream_error: 502,
  feature_unavailable: 503,
};

export interface ApiErrorDetails {
  code: ErrorCode;
  message: string;
  details?: unknown;
}

/** An error that maps directly onto the API error body from `docs/ARCHITECTURE.md` §4. */
export class ApiError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details: unknown;

  constructor(code: ErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = ERROR_HTTP_STATUS[code];
    this.details = details;
  }
}

export function errorPayload(code: ErrorCode, message: string, details?: unknown): ApiErrorDetails {
  if (details === undefined) return { code, message };
  return { code, message, details };
}

export function errorResponseBody(code: ErrorCode, message: string, details?: unknown) {
  const error = errorPayload(code, message, details);
  return { error: details === undefined ? { code, message } : error };
}

export function errorName(error: unknown): string {
  return error instanceof Error ? error.name : 'UnknownError';
}

export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}
