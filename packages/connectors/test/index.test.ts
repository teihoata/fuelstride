import { describe, expect, it } from 'vitest';

import { isRetryableStatus } from '../src/index.js';

describe('isRetryableStatus', () => {
  it.each([429, 500, 502, 503, 599])('retries %i', (status) => {
    expect(isRetryableStatus(status)).toBe(true);
  });

  it.each([200, 201, 301, 400, 401, 404, 422])('does not retry %i', (status) => {
    expect(isRetryableStatus(status)).toBe(false);
  });
});
