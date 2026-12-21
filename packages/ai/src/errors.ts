import {
  APIError,
  BadRequestError,
  ContentTooLargeError,
  NotFoundError,
  RateLimitError,
  UnprocessableEntityError,
} from '@anthropic-ai/sdk';

import type { ErrorCode } from '@fuelstride/core';

/**
 * Map an `@anthropic-ai/sdk` error to a Fuelstride `ErrorCode` (`docs/ARCHITECTURE.md` §6).
 *
 * The SDK already retries connection errors, 408, 409, 429 and 5xx; this only translates the
 * final error class so callers return the API's error shape without a retry loop of their own.
 * 4xx errors caused by our request map to `validation_error`, rate limits to `rate_limited`, and
 * everything else (auth, permission, timeout, connection, overload, server errors) to
 * `upstream_error`.
 */
export function mapSdkErrorToErrorCode(error: unknown): ErrorCode {
  if (error instanceof RateLimitError) {
    return 'rate_limited';
  }
  if (
    error instanceof BadRequestError ||
    error instanceof UnprocessableEntityError ||
    error instanceof ContentTooLargeError ||
    error instanceof NotFoundError
  ) {
    return 'validation_error';
  }
  return 'upstream_error';
}

export interface MappedSdkError {
  code: ErrorCode;
  message: string;
  status?: number;
}

/** Translate an SDK (or unexpected) error into its Fuelstride code, message and HTTP status. */
export function mapSdkError(error: unknown): MappedSdkError {
  const code = mapSdkErrorToErrorCode(error);
  const message =
    error instanceof Error && error.message.length > 0 ? error.message : 'The AI request failed';
  if (error instanceof APIError && typeof error.status === 'number') {
    return { code, message, status: error.status };
  }
  return { code, message };
}
