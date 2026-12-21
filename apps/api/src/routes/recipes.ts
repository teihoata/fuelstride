import { RecipeListQuerySchema, RecipeParamsSchema, Uuid } from '@fuelstride/core';
import { asc, eq } from 'drizzle-orm';
import type { Hono, MiddlewareHandler } from 'hono';
import type { z } from 'zod';

import { recipes } from '../db/schema.js';
import { ApiError } from '../errors.js';
import type { AppEnv } from '../http/app-env.js';
import type { AppDeps } from '../http/deps.js';
import { defineRoute } from '../http/route.js';
import { toRecipe } from './mappers.js';

export type RecipeListQuery = z.infer<typeof RecipeListQuerySchema>;
export type RecipeParams = z.infer<typeof RecipeParamsSchema>;

const DEFAULT_PAGE_SIZE = 50;

function invalidCursor(message: string): ApiError {
  return new ApiError('validation_error', 'Invalid request', [
    { source: 'query', path: 'cursor', code: 'invalid_value', message },
  ]);
}

export function registerRecipeRoutes(
  app: Hono<AppEnv>,
  deps: AppDeps,
  guard: MiddlewareHandler<AppEnv>,
): void {
  const { db } = deps;

  app.get(
    '/v1/recipes',
    guard,
    defineRoute<undefined, RecipeListQuery>('list-recipes', async ({ query }) => {
      if (query.cursor !== undefined && !Uuid.safeParse(query.cursor).success) {
        throw invalidCursor('Cursor must be a valid UUID');
      }
      const limit = query.limit ?? DEFAULT_PAGE_SIZE;
      const search = query.search?.toLowerCase();
      const rows = await db.select().from(recipes).orderBy(asc(recipes.id));
      const filtered = rows.map(toRecipe).filter((recipe) => {
        if (query.cursor !== undefined && recipe.id <= query.cursor) return false;
        if (query.tag !== undefined && !recipe.tags.includes(query.tag)) return false;
        if (search !== undefined) {
          const haystack = [recipe.title, ...recipe.tags, ...recipe.ingredients.map((i) => i.name)]
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(search)) return false;
        }
        return true;
      });
      const page = filtered.slice(0, limit + 1);
      const hasMore = page.length > limit;
      const items = page.slice(0, limit);
      const last = items[items.length - 1];
      return {
        status: 200,
        body: { items, nextCursor: hasMore && last !== undefined ? last.id : null },
      };
    }),
  );

  app.get(
    '/v1/recipes/:id',
    guard,
    defineRoute<RecipeParams>('get-recipe', async ({ params }) => {
      const rows = await db.select().from(recipes).where(eq(recipes.id, params.id)).limit(1);
      const row = rows[0];
      if (row === undefined) throw new ApiError('not_found', 'Recipe not found.');
      return { status: 200, body: toRecipe(row) };
    }),
  );
}
