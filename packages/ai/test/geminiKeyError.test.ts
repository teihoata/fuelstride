import { ApiError } from '@google/genai';
import { describe, expect, it } from 'vitest';

import { mapGeminiError } from '../src/gemini/errors.js';

describe('a Gemini key that is not accepted', () => {
  it.each([
    [400, '{"error":{"status":"INVALID_ARGUMENT","details":[{"reason":"API_KEY_INVALID"}]}}'],
    [401, 'unauthenticated'],
    [403, 'permission denied'],
  ])('says to check the key (%i)', (status, message) => {
    const mapped = mapGeminiError(new ApiError({ status, message }));
    expect(mapped.message).toBe('Gemini did not accept the API key. Check the key in Settings.');
    expect(mapped.code).toBe('validation_error');
  });
});
