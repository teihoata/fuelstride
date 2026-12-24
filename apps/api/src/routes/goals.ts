import {
  GoalCreateBodySchema,
  GoalListQuerySchema,
  GoalParamsSchema,
  GoalUpdateBodySchema,
  Uuid,
} from '@fuelstride/core';
import { and, desc, eq, lt } from 'drizzle-orm';
import type { Hono, MiddlewareHandler } from 'hono';
import type { z } from 'zod';

import { uuidv7 } from '../crypto.js';
import { goals } from '../db/schema.js';
import { ApiError } from '../errors.js';
import type { AppEnv } from '../http/app-env.js';
import type { AppDeps } from '../http/deps.js';
import { defineRoute } from '../http/route.js';
import { sessionUser } from '../http/session.js';
import { loadActiveGoal } from '../jobs/meals/data.js';
import { toGoal } from './mappers.js';

export type GoalCreateBody = z.infer<typeof GoalCreateBodySchema>;
export type GoalUpdateBody = z.infer<typeof GoalUpdateBodySchema>;
export type GoalParams = z.infer<typeof GoalParamsSchema>;
export type GoalListQuery = z.infer<typeof GoalListQuerySchema>;

const DEFAULT_PAGE_SIZE = 50;

export function registerGoalRoutes(
  app: Hono<AppEnv>,
  deps: AppDeps,
  guard: MiddlewareHandler<AppEnv>,
): void {
  const { db, now } = deps;

  async function findGoal(userId: string, id: string) {
    const rows = await db
      .select()
      .from(goals)
      .where(and(eq(goals.id, id), eq(goals.userId, userId)))
      .limit(1);
    const goal = rows[0];
    if (goal === undefined) throw new ApiError('not_found', 'Goal not found.');
    return goal;
  }

  app.get(
    '/v1/goals',
    guard,
    defineRoute<undefined, GoalListQuery>('list-goals', async ({ c, query }) => {
      const user = sessionUser(c);
      if (query.cursor !== undefined && !Uuid.safeParse(query.cursor).success) {
        throw new ApiError('validation_error', 'Invalid request', [
          {
            source: 'query',
            path: 'cursor',
            code: 'invalid_value',
            message: 'Cursor must be a valid UUID',
          },
        ]);
      }
      const limit = query.limit ?? DEFAULT_PAGE_SIZE;
      const filters = [eq(goals.userId, user.id)];
      if (query.kind !== undefined) filters.push(eq(goals.kind, query.kind));
      if (query.status !== undefined) filters.push(eq(goals.status, query.status));
      if (query.cursor !== undefined) filters.push(lt(goals.id, query.cursor));
      const rows = await db
        .select()
        .from(goals)
        .where(and(...filters))
        // Newest first: the apps show the first of the first page.
        .orderBy(desc(goals.id))
        .limit(limit + 1);
      const hasMore = rows.length > limit;
      const items = rows.slice(0, limit).map(toGoal);
      const last = items[items.length - 1];
      const nextCursor = hasMore && last !== undefined ? last.id : null;
      return { status: 200, body: { items, nextCursor } };
    }),
  );

  app.get(
    '/v1/goals/current',
    guard,
    defineRoute('current-goal', async ({ c }) => {
      const goal = await loadActiveGoal(db, sessionUser(c).id);
      return { status: 200, body: { goal } };
    }),
  );

  app.post(
    '/v1/goals',
    guard,
    defineRoute<undefined, undefined, GoalCreateBody>('create-goal', async ({ c, body }) => {
      const user = sessionUser(c);
      const at = now();
      const id = uuidv7(at.getTime());
      const goal = {
        id,
        userId: user.id,
        kind: body.kind,
        title: body.title,
        sport: body.sport ?? null,
        targetDate: body.targetDate ?? null,
        targetValue: body.targetValue ?? null,
        availability: body.availability,
        constraints: body.constraints,
        status: 'active' as const,
        createdAt: at,
        updatedAt: at,
      };
      await db.insert(goals).values(goal);
      return { status: 201, body: toGoal(goal) };
    }),
  );

  app.patch(
    '/v1/goals/:id',
    guard,
    defineRoute<GoalParams, undefined, GoalUpdateBody>(
      'update-goal',
      async ({ c, params, body }) => {
        const user = sessionUser(c);
        const existing = await findGoal(user.id, params.id);
        const at = now();
        const updates: Partial<typeof goals.$inferInsert> = { updatedAt: at };
        if (body.kind !== undefined) updates.kind = body.kind;
        if (body.title !== undefined) updates.title = body.title;
        if (body.sport !== undefined) updates.sport = body.sport;
        if (body.targetDate !== undefined) updates.targetDate = body.targetDate;
        if (body.targetValue !== undefined) updates.targetValue = body.targetValue;
        if (body.availability !== undefined) updates.availability = body.availability;
        if (body.constraints !== undefined) updates.constraints = body.constraints;
        if (body.status !== undefined) updates.status = body.status;
        // A target value means something only for the kind it was set for.
        if (body.kind !== undefined && body.kind !== existing.kind) {
          updates.targetValue = body.targetValue ?? null;
        }
        for (const field of body.clear ?? []) updates[field] = null;
        const rows = await db
          .update(goals)
          .set(updates)
          .where(and(eq(goals.id, params.id), eq(goals.userId, user.id)))
          .returning();
        const goal = rows[0];
        if (goal === undefined) throw new ApiError('not_found', 'Goal not found.');
        return { status: 200, body: toGoal(goal) };
      },
    ),
  );

  app.delete(
    '/v1/goals/:id',
    guard,
    defineRoute<GoalParams>('delete-goal', async ({ c, params }) => {
      const user = sessionUser(c);
      const rows = await db
        .delete(goals)
        .where(and(eq(goals.id, params.id), eq(goals.userId, user.id)))
        .returning({ id: goals.id });
      if (rows[0] === undefined) throw new ApiError('not_found', 'Goal not found.');
      return { status: 204 };
    }),
  );
}
