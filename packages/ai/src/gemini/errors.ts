import { ApiError, FinishReason } from '@google/genai';

import type { ErrorCode } from '@fuelstride/core';

export interface MappedGeminiError {
  code: ErrorCode;
  message: string;
  status?: number;
}

const REFUSAL_REASONS: ReadonlySet<string> = new Set([
  FinishReason.SAFETY,
  FinishReason.RECITATION,
  FinishReason.BLOCKLIST,
  FinishReason.PROHIBITED_CONTENT,
  FinishReason.SPII,
  FinishReason.IMAGE_SAFETY,
  FinishReason.IMAGE_PROHIBITED_CONTENT,
  FinishReason.IMAGE_RECITATION,
]);

/**
 * Translate a `@google/genai` error into a Fuelstride code, a plain message and the HTTP status.
 * Messages are our own and never repeat the provider's error text, so a rejected key can never
 * reach a caller, log line or error message through here.
 */
export function mapGeminiError(error: unknown): MappedGeminiError {
  if (error instanceof ApiError) {
    if (error.status === 429) {
      return {
        code: 'rate_limited',
        message: 'The Gemini API rate limit was reached. Try again shortly.',
        status: error.status,
      };
    }
    // A bad key comes back as a 400 that names it; the provider's text itself is never passed on.
    if ([401, 403].includes(error.status) || error.message.includes('API_KEY_INVALID')) {
      return {
        code: 'validation_error',
        message: 'Gemini did not accept the API key. Check the key in Settings.',
        status: error.status,
      };
    }
    if ([400, 404, 413, 422].includes(error.status)) {
      return {
        code: 'validation_error',
        message: 'The Gemini API rejected the request.',
        status: error.status,
      };
    }
    return {
      code: 'upstream_error',
      message: 'The Gemini request failed.',
      status: error.status,
    };
  }
  return { code: 'upstream_error', message: 'The Gemini request failed.' };
}

/** True when a finish reason means the model declined or was blocked from answering. */
export function isGeminiRefusalFinishReason(reason: string | undefined): boolean {
  return reason !== undefined && REFUSAL_REASONS.has(reason);
}
