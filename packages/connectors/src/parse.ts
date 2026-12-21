import { z } from 'zod';

import { ConnectorError } from './errors.js';
import type { ProviderId } from './types.js';

/**
 * Validate an external provider payload with Zod at the boundary. A mismatch
 * is a typed `invalid_response`, never an unhandled exception.
 */
export function parseProviderPayload<T>(
  schema: z.ZodType<T>,
  value: unknown,
  label: string,
  provider?: ProviderId,
): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('; ');
    throw new ConnectorError('invalid_response', `${label}: ${details}`, { provider });
  }
  return result.data;
}
