import { IngestBatchBodySchema } from '@fuelstride/core';
import type { Hono, MiddlewareHandler } from 'hono';
import type { z } from 'zod';

import { ingestBatch } from '../data/ingest.js';
import { ApiError } from '../errors.js';
import type { AppEnv } from '../http/app-env.js';
import type { AppDeps } from '../http/deps.js';
import { defineRoute } from '../http/route.js';
import { sessionUser } from '../http/session.js';

export type IngestBatchBody = z.infer<typeof IngestBatchBodySchema>;

const MAX_IDEMPOTENCY_KEY_LENGTH = 255;

function readIdempotencyKey(raw: string | undefined): string | undefined {
  if (raw === undefined) return undefined;
  const key = raw.trim();
  if (key.length === 0 || key.length > MAX_IDEMPOTENCY_KEY_LENGTH) {
    throw new ApiError('validation_error', 'Idempotency-Key must be 1 to 255 characters.', [
      {
        source: 'header',
        path: 'idempotency-key',
        code: 'invalid_value',
        message: 'Invalid Idempotency-Key header',
      },
    ]);
  }
  return key;
}

export function registerIngestRoutes(
  app: Hono<AppEnv>,
  deps: AppDeps,
  guard: MiddlewareHandler<AppEnv>,
): void {
  const { db, now } = deps;

  app.post(
    '/v1/ingest/batch',
    guard,
    defineRoute<undefined, undefined, IngestBatchBody>('ingest-batch', async ({ c, body }) => {
      const user = sessionUser(c);
      const idempotencyKey = readIdempotencyKey(c.req.header('idempotency-key'));
      const counts = await ingestBatch(db, {
        userId: user.id,
        body,
        ...(idempotencyKey === undefined ? {} : { idempotencyKey }),
        now: now(),
      });
      return { status: 200, body: counts };
    }),
  );
}
