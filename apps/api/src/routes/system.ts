import { IdParamsSchema } from '@fuelstride/core';
import { and, eq, sql } from 'drizzle-orm';
import type { Hono, MiddlewareHandler } from 'hono';
import type { z } from 'zod';

import { jobs } from '../db/schema.js';
import { ApiError, errorName } from '../errors.js';
import type { AppEnv } from '../http/app-env.js';
import type { AppDeps } from '../http/deps.js';
import { defineRoute } from '../http/route.js';
import { sessionUser } from '../http/session.js';
import { loadOpenApiDocument } from '../openapi.js';
import { toJob } from './mappers.js';

export type JobParams = z.infer<typeof IdParamsSchema>;

export function registerSystemRoutes(
  app: Hono<AppEnv>,
  deps: AppDeps,
  guard: MiddlewareHandler<AppEnv>,
): void {
  const { db, logger } = deps;

  app.get(
    '/healthz',
    defineRoute('healthz', () => ({ status: 200, body: { status: 'ok' } })),
  );

  app.get(
    '/readyz',
    defineRoute(
      'readyz',
      async () => {
        try {
          await db.execute(sql`select 1`);
          return { status: 200, body: { status: 'ok' as const } };
        } catch (error) {
          logger.error(
            { errorName: errorName(error) },
            'readiness check failed: database is unreachable',
          );
          return { status: 503, body: { status: 'unavailable' as const } };
        }
      },
      { allowedStatuses: [503] },
    ),
  );

  app.get(
    '/v1/openapi.json',
    defineRoute('openapi', () => ({ status: 200, body: loadOpenApiDocument() })),
  );

  app.get(
    '/v1/jobs/:id',
    guard,
    defineRoute<JobParams>('get-job', async ({ c, params }) => {
      const user = sessionUser(c);
      const rows = await db
        .select()
        .from(jobs)
        .where(and(eq(jobs.id, params.id), eq(jobs.userId, user.id)))
        .limit(1);
      const job = rows[0];
      if (job === undefined) throw new ApiError('not_found', 'Job not found.');
      return { status: 200, body: toJob(job) };
    }),
  );
}
