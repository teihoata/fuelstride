import { PaginationQuerySchema, RETAILER_INFO, RETAILERS } from '@fuelstride/core';
import type { Hono, MiddlewareHandler } from 'hono';
import type { z } from 'zod';

import { ApiError } from '../errors.js';
import type { AppEnv } from '../http/app-env.js';
import type { AppDeps } from '../http/deps.js';
import { defineRoute } from '../http/route.js';

export type RetailerListQuery = z.infer<typeof PaginationQuerySchema>;

const DEFAULT_PAGE_SIZE = 50;

export function registerRetailerRoutes(
  app: Hono<AppEnv>,
  _deps: AppDeps,
  guard: MiddlewareHandler<AppEnv>,
): void {
  app.get(
    '/v1/retailers',
    guard,
    defineRoute<undefined, RetailerListQuery>('list-retailers', async ({ query }) => {
      const limit = query.limit ?? DEFAULT_PAGE_SIZE;
      let start = 0;
      if (query.cursor !== undefined) {
        const index = RETAILERS.indexOf(query.cursor as (typeof RETAILERS)[number]);
        if (index === -1) {
          throw new ApiError('validation_error', 'Invalid request', [
            {
              source: 'query',
              path: 'cursor',
              code: 'invalid_value',
              message: 'Cursor must be a retailer id from the previous page',
            },
          ]);
        }
        start = index + 1;
      }
      const remaining = RETAILERS.slice(start).map((id) => ({ ...RETAILER_INFO[id] }));
      const items = remaining.slice(0, limit);
      const hasMore = remaining.length > limit;
      const last = items[items.length - 1];
      const nextCursor = hasMore && last !== undefined ? last.id : null;
      return { status: 200, body: { items, nextCursor } };
    }),
  );
}
