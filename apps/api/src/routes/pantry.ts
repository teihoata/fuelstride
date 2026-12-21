import {
  IdParamsSchema,
  PaginationQuerySchema,
  PantryItemCreateBodySchema,
  PantryItemUpdateBodySchema,
  Uuid,
} from '@fuelstride/core';
import { and, asc, eq, gt } from 'drizzle-orm';
import type { Hono, MiddlewareHandler } from 'hono';
import type { z } from 'zod';

import { uuidv7 } from '../crypto.js';
import { pantryItems } from '../db/schema.js';
import { ApiError } from '../errors.js';
import type { AppEnv } from '../http/app-env.js';
import type { AppDeps } from '../http/deps.js';
import { defineRoute } from '../http/route.js';
import { sessionUser } from '../http/session.js';
import { toPantryItem } from './mappers.js';

export type PantryItemCreateBody = z.infer<typeof PantryItemCreateBodySchema>;
export type PantryItemUpdateBody = z.infer<typeof PantryItemUpdateBodySchema>;
export type PantryItemParams = z.infer<typeof IdParamsSchema>;
export type PantryListQuery = z.infer<typeof PaginationQuerySchema>;

const DEFAULT_PAGE_SIZE = 50;

export function registerPantryRoutes(
  app: Hono<AppEnv>,
  deps: AppDeps,
  guard: MiddlewareHandler<AppEnv>,
): void {
  const { db, now } = deps;

  app.get(
    '/v1/pantry',
    guard,
    defineRoute<undefined, PantryListQuery>('list-pantry', async ({ c, query }) => {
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
      const filters = [eq(pantryItems.userId, user.id)];
      if (query.cursor !== undefined) filters.push(gt(pantryItems.id, query.cursor));
      const rows = await db
        .select()
        .from(pantryItems)
        .where(and(...filters))
        .orderBy(asc(pantryItems.id))
        .limit(limit + 1);
      const hasMore = rows.length > limit;
      const items = rows.slice(0, limit).map(toPantryItem);
      const last = items[items.length - 1];
      const nextCursor = hasMore && last !== undefined ? last.id : null;
      return { status: 200, body: { items, nextCursor } };
    }),
  );

  app.post(
    '/v1/pantry',
    guard,
    defineRoute<undefined, undefined, PantryItemCreateBody>(
      'create-pantry-item',
      async ({ c, body }) => {
        const user = sessionUser(c);
        const at = now();
        const row = {
          id: uuidv7(at.getTime()),
          userId: user.id,
          name: body.name,
          quantity: body.quantity,
          unit: body.unit,
          expiresOn: body.expiresOn ?? null,
          createdAt: at,
          updatedAt: at,
        };
        await db.insert(pantryItems).values(row);
        return { status: 201, body: toPantryItem(row) };
      },
    ),
  );

  app.patch(
    '/v1/pantry/:id',
    guard,
    defineRoute<PantryItemParams, undefined, PantryItemUpdateBody>(
      'update-pantry-item',
      async ({ c, params, body }) => {
        const user = sessionUser(c);
        const rows = await db
          .select()
          .from(pantryItems)
          .where(and(eq(pantryItems.id, params.id), eq(pantryItems.userId, user.id)))
          .limit(1);
        const existing = rows[0];
        if (existing === undefined) throw new ApiError('not_found', 'Pantry item not found.');
        const at = now();
        const updates: Partial<typeof pantryItems.$inferInsert> = { updatedAt: at };
        if (body.name !== undefined) updates.name = body.name;
        if (body.quantity !== undefined) updates.quantity = body.quantity;
        if (body.unit !== undefined) updates.unit = body.unit;
        if (body.expiresOn !== undefined) updates.expiresOn = body.expiresOn;
        await db
          .update(pantryItems)
          .set(updates)
          .where(and(eq(pantryItems.id, params.id), eq(pantryItems.userId, user.id)));
        const item = {
          ...existing,
          name: body.name ?? existing.name,
          quantity: body.quantity ?? existing.quantity,
          unit: body.unit ?? existing.unit,
          expiresOn: body.expiresOn ?? existing.expiresOn,
          updatedAt: at,
        };
        return { status: 200, body: toPantryItem(item) };
      },
    ),
  );

  app.delete(
    '/v1/pantry/:id',
    guard,
    defineRoute<PantryItemParams>('delete-pantry-item', async ({ c, params }) => {
      const user = sessionUser(c);
      const rows = await db
        .delete(pantryItems)
        .where(and(eq(pantryItems.id, params.id), eq(pantryItems.userId, user.id)))
        .returning({ id: pantryItems.id });
      if (rows[0] === undefined) throw new ApiError('not_found', 'Pantry item not found.');
      return { status: 204 };
    }),
  );
}
