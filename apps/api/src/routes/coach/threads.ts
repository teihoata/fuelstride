import {
  CoachThreadCreateBodySchema,
  CoachThreadParamsSchema,
  PaginationQuerySchema,
  Uuid,
} from '@fuelstride/core';
import { and, asc, desc, eq, lt } from 'drizzle-orm';
import type { Hono, MiddlewareHandler } from 'hono';
import type { z } from 'zod';

import { uuidv7 } from '../../crypto.js';
import { coachMessages, coachThreads } from '../../db/schema.js';
import { ApiError } from '../../errors.js';
import type { AppEnv } from '../../http/app-env.js';
import type { AppDeps } from '../../http/deps.js';
import { defineRoute } from '../../http/route.js';
import { sessionUser } from '../../http/session.js';
import { toCoachThread, toCoachThreadDetail } from './mappers.js';

export type CoachThreadListQuery = z.infer<typeof PaginationQuerySchema>;
export type CoachThreadParams = z.infer<typeof CoachThreadParamsSchema>;
export type CoachThreadCreateBody = z.infer<typeof CoachThreadCreateBodySchema>;

const DEFAULT_PAGE_SIZE = 50;
const DEFAULT_TITLE = 'New chat';

function invalidCursor(message: string): ApiError {
  return new ApiError('validation_error', 'Invalid request', [
    { source: 'query', path: 'cursor', code: 'invalid_value', message },
  ]);
}

export function registerCoachThreadRoutes(
  app: Hono<AppEnv>,
  deps: AppDeps,
  guard: MiddlewareHandler<AppEnv>,
): void {
  const { db, now } = deps;

  app.get(
    '/v1/coach/threads',
    guard,
    defineRoute<undefined, CoachThreadListQuery>('list-coach-threads', async ({ c, query }) => {
      const user = sessionUser(c);
      if (query.cursor !== undefined && !Uuid.safeParse(query.cursor).success) {
        throw invalidCursor('Cursor must be a valid UUID');
      }
      const limit = query.limit ?? DEFAULT_PAGE_SIZE;
      const filters = [eq(coachThreads.userId, user.id)];
      if (query.cursor !== undefined) filters.push(lt(coachThreads.id, query.cursor));
      const rows = await db
        .select()
        .from(coachThreads)
        .where(and(...filters))
        // Newest first: the apps show the first of the first page.
        .orderBy(desc(coachThreads.id))
        .limit(limit + 1);
      const hasMore = rows.length > limit;
      const items = rows.slice(0, limit).map(toCoachThread);
      const last = items[items.length - 1];
      return {
        status: 200,
        body: { items, nextCursor: hasMore && last !== undefined ? last.id : null },
      };
    }),
  );

  app.post(
    '/v1/coach/threads',
    guard,
    defineRoute<undefined, undefined, CoachThreadCreateBody>(
      'create-coach-thread',
      async ({ c, body }) => {
        const user = sessionUser(c);
        const at = now();
        const row = {
          id: uuidv7(at.getTime()),
          userId: user.id,
          title: body.title ?? DEFAULT_TITLE,
          createdAt: at,
          updatedAt: at,
        };
        await db.insert(coachThreads).values(row);
        return { status: 201, body: toCoachThread(row) };
      },
    ),
  );

  app.get(
    '/v1/coach/threads/:id',
    guard,
    defineRoute<CoachThreadParams>('get-coach-thread', async ({ c, params }) => {
      const user = sessionUser(c);
      const threadRows = await db
        .select()
        .from(coachThreads)
        .where(and(eq(coachThreads.id, params.id), eq(coachThreads.userId, user.id)))
        .limit(1);
      const thread = threadRows[0];
      if (thread === undefined) throw new ApiError('not_found', 'Coach thread not found.');
      const messages = await db
        .select()
        .from(coachMessages)
        .where(and(eq(coachMessages.threadId, thread.id), eq(coachMessages.visible, true)))
        .orderBy(asc(coachMessages.position));
      return { status: 200, body: toCoachThreadDetail(thread, messages) };
    }),
  );
}
