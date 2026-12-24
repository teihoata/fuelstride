import {
  GroceryItemParamsSchema,
  GroceryItemUpdateBodySchema,
  GroceryListCreateBodySchema,
  GroceryListEstimateQuerySchema,
  GroceryListParamsSchema,
  GroceryListQuerySchema,
  GroceryListUpdateBodySchema,
  Uuid,
  buildGroceryList,
  estimateAgeDays,
  estimateList,
  type EstimatedItem,
} from '@fuelstride/core';
import { and, asc, desc, eq, inArray, isNull, lt, or } from 'drizzle-orm';
import type { Hono, MiddlewareHandler } from 'hono';
import type { z } from 'zod';

import { uuidv7 } from '../crypto.js';
import {
  groceryItems,
  groceryLists,
  mealPlans,
  nationalAveragePrices,
  pantryItems,
  priceObservations,
  profiles,
  type GroceryItemRow,
  type GroceryListRow,
} from '../db/schema.js';
import { ApiError, errorMessage } from '../errors.js';
import { loadRecipes } from '../jobs/meals/data.js';
import type { AppEnv } from '../http/app-env.js';
import type { AppDeps } from '../http/deps.js';
import { defineRoute } from '../http/route.js';
import { sessionUser } from '../http/session.js';
import {
  toGroceryItem,
  toGroceryList,
  toMealPlan,
  toPantryItem,
  toPriceObservation,
} from './mappers.js';

export type GroceryListCreateBody = z.infer<typeof GroceryListCreateBodySchema>;
export type GroceryListUpdateBody = z.infer<typeof GroceryListUpdateBodySchema>;
export type GroceryListParams = z.infer<typeof GroceryListParamsSchema>;
export type GroceryItemParams = z.infer<typeof GroceryItemParamsSchema>;
export type GroceryItemUpdateBody = z.infer<typeof GroceryItemUpdateBodySchema>;
export type GroceryListEstimateQuery = z.infer<typeof GroceryListEstimateQuerySchema>;
export type GroceryListQuery = z.infer<typeof GroceryListQuerySchema>;

const DEFAULT_PAGE_SIZE = 50;
const DEFAULT_TIME_ZONE = 'Pacific/Auckland';

function localDate(at: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(at);
  const year = parts.find((part) => part.type === 'year')?.value;
  const month = parts.find((part) => part.type === 'month')?.value;
  const day = parts.find((part) => part.type === 'day')?.value;
  return `${year ?? '1970'}-${month ?? '01'}-${day ?? '01'}`;
}

export function registerGroceryRoutes(
  app: Hono<AppEnv>,
  deps: AppDeps,
  guard: MiddlewareHandler<AppEnv>,
): void {
  const { db, now } = deps;

  async function loadOwnedList(userId: string, id: string): Promise<GroceryListRow> {
    const rows = await db
      .select()
      .from(groceryLists)
      .where(and(eq(groceryLists.id, id), eq(groceryLists.userId, userId)))
      .limit(1);
    const list = rows[0];
    if (list === undefined) throw new ApiError('not_found', 'Grocery list not found.');
    return list;
  }

  async function loadItems(listId: string): Promise<GroceryItemRow[]> {
    return db
      .select()
      .from(groceryItems)
      .where(eq(groceryItems.listId, listId))
      .orderBy(asc(groceryItems.position), asc(groceryItems.id));
  }

  app.get(
    '/v1/grocery-lists',
    guard,
    defineRoute<undefined, GroceryListQuery>('list-grocery-lists', async ({ c, query }) => {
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
      const filters = [eq(groceryLists.userId, user.id)];
      if (query.cursor !== undefined) filters.push(lt(groceryLists.id, query.cursor));
      const rows = await db
        .select()
        .from(groceryLists)
        .where(and(...filters))
        // Newest first: the apps show the first of the first page.
        .orderBy(desc(groceryLists.id))
        .limit(limit + 1);
      const hasMore = rows.length > limit;
      const pageRows = rows.slice(0, limit);
      const ids = pageRows.map((row) => row.id);
      const itemRows =
        ids.length === 0
          ? []
          : await db
              .select()
              .from(groceryItems)
              .where(inArray(groceryItems.listId, ids))
              .orderBy(asc(groceryItems.position), asc(groceryItems.id));
      const itemsByList = new Map<string, GroceryItemRow[]>();
      for (const item of itemRows) {
        const items = itemsByList.get(item.listId) ?? [];
        items.push(item);
        itemsByList.set(item.listId, items);
      }
      const items = pageRows.map((row) => toGroceryList(row, itemsByList.get(row.id) ?? []));
      const last = items[items.length - 1];
      const nextCursor = hasMore && last !== undefined ? last.id : null;
      return { status: 200, body: { items, nextCursor } };
    }),
  );

  app.post(
    '/v1/grocery-lists',
    guard,
    defineRoute<undefined, undefined, GroceryListCreateBody>(
      'create-grocery-list',
      async ({ c, body }) => {
        const user = sessionUser(c);
        const at = now();
        const listId = uuidv7(at.getTime());
        let drafts: ReturnType<typeof buildGroceryList> = [];
        // The apps name a stored plan by its id; its meals and recipes are read from here.
        let { mealPlan, recipes } = body;
        if (mealPlan === undefined && body.mealPlanId !== undefined) {
          const [row] = await db
            .select()
            .from(mealPlans)
            .where(and(eq(mealPlans.id, body.mealPlanId), eq(mealPlans.userId, user.id)));
          if (row !== undefined) {
            mealPlan = toMealPlan(row);
            recipes = await loadRecipes(db);
          }
        }
        if (mealPlan !== undefined) {
          if (recipes === undefined) {
            throw new ApiError('validation_error', 'Invalid request', [
              {
                source: 'body',
                path: 'recipes',
                code: 'invalid_value',
                message: 'Recipes are required when a meal plan is supplied',
              },
            ]);
          }
          try {
            const pantryRows = await db
              .select()
              .from(pantryItems)
              .where(eq(pantryItems.userId, user.id));
            // Fixed when the list is made: a later change of household leaves it as it is.
            const [profile] = await db
              .select({ householdSize: profiles.householdSize })
              .from(profiles)
              .where(eq(profiles.userId, user.id))
              .limit(1);
            drafts = buildGroceryList(mealPlan, recipes, pantryRows.map(toPantryItem), {
              householdSize: profile?.householdSize ?? 1,
            });
          } catch (error) {
            throw new ApiError(
              'validation_error',
              errorMessage(error, 'The meal plan could not be built'),
            );
          }
        }
        const listRow = {
          id: listId,
          userId: user.id,
          mealPlanId: body.mealPlan?.id ?? body.mealPlanId ?? null,
          title: body.title,
          retailer: body.retailer ?? null,
          createdAt: at,
          updatedAt: at,
        };
        const itemRows: GroceryItemRow[] = drafts.map((draft, index) => ({
          id: uuidv7(at.getTime()),
          listId,
          position: index,
          name: draft.name,
          quantity: draft.quantity,
          unit: draft.unit,
          grams: draft.grams ?? null,
          aisle: draft.aisle,
          checked: false,
          fromRecipeIds: draft.fromRecipeIds,
          version: 1,
          createdAt: at,
          updatedAt: at,
        }));
        await db.transaction(async (tx) => {
          await tx.insert(groceryLists).values(listRow);
          if (itemRows.length > 0) await tx.insert(groceryItems).values(itemRows);
        });
        return { status: 201, body: toGroceryList(listRow, itemRows) };
      },
    ),
  );

  app.get(
    '/v1/grocery-lists/:id',
    guard,
    defineRoute<GroceryListParams>('get-grocery-list', async ({ c, params }) => {
      const user = sessionUser(c);
      const list = await loadOwnedList(user.id, params.id);
      const items = await loadItems(list.id);
      return { status: 200, body: toGroceryList(list, items) };
    }),
  );

  app.patch(
    '/v1/grocery-lists/:id',
    guard,
    defineRoute<GroceryListParams, undefined, GroceryListUpdateBody>(
      'update-grocery-list',
      async ({ c, params, body }) => {
        const user = sessionUser(c);
        const existing = await loadOwnedList(user.id, params.id);
        const at = now();
        const updates: Partial<typeof groceryLists.$inferInsert> = { updatedAt: at };
        if (body.title !== undefined) updates.title = body.title;
        if (body.retailer !== undefined) updates.retailer = body.retailer;
        await db
          .update(groceryLists)
          .set(updates)
          .where(and(eq(groceryLists.id, params.id), eq(groceryLists.userId, user.id)));
        const list = {
          ...existing,
          title: body.title ?? existing.title,
          retailer: body.retailer ?? existing.retailer,
          updatedAt: at,
        };
        const items = await loadItems(list.id);
        return { status: 200, body: toGroceryList(list, items) };
      },
    ),
  );

  app.patch(
    '/v1/grocery-lists/:id/items/:itemId',
    guard,
    defineRoute<GroceryItemParams, undefined, GroceryItemUpdateBody>(
      'update-grocery-item',
      async ({ c, params, body }) => {
        const user = sessionUser(c);
        await loadOwnedList(user.id, params.id);
        const rows = await db
          .select()
          .from(groceryItems)
          .where(and(eq(groceryItems.id, params.itemId), eq(groceryItems.listId, params.id)))
          .limit(1);
        const existing = rows[0];
        if (existing === undefined) throw new ApiError('not_found', 'Grocery item not found.');
        if (existing.version !== body.version) {
          throw new ApiError('conflict', 'The grocery item changed on another device.', {
            currentVersion: existing.version,
            item: toGroceryItem(existing),
          });
        }
        const at = now();
        const updates: Partial<typeof groceryItems.$inferInsert> = {
          version: existing.version + 1,
          updatedAt: at,
        };
        if (body.checked !== undefined) updates.checked = body.checked;
        if (body.quantity !== undefined) updates.quantity = body.quantity;
        const [updated] = await db
          .update(groceryItems)
          .set(updates)
          .where(
            and(
              eq(groceryItems.id, params.itemId),
              eq(groceryItems.listId, params.id),
              eq(groceryItems.version, body.version),
            ),
          )
          .returning();
        if (updated === undefined) {
          throw new ApiError('conflict', 'The grocery item changed on another device.', {
            currentVersion: existing.version + 1,
          });
        }
        return { status: 200, body: toGroceryItem(updated) };
      },
    ),
  );

  app.get(
    '/v1/grocery-lists/:id/estimate',
    guard,
    defineRoute<GroceryListParams, GroceryListEstimateQuery>(
      'get-grocery-estimate',
      async ({ c, params, query }) => {
        const user = sessionUser(c);
        const list = await loadOwnedList(user.id, params.id);
        const items = await loadItems(list.id);
        const at = now();
        const profileRows = await db
          .select({ timeZone: profiles.timeZone })
          .from(profiles)
          .where(eq(profiles.userId, user.id))
          .limit(1);
        const timeZone = profileRows[0]?.timeZone ?? DEFAULT_TIME_ZONE;
        const observations = await db
          .select()
          .from(priceObservations)
          .where(or(eq(priceObservations.userId, user.id), isNull(priceObservations.userId)));
        const averages = await db.select().from(nationalAveragePrices);
        const estimateItems = items.map((item) => ({
          id: item.id,
          name: item.name,
          quantity: item.quantity,
          unit: item.unit,
          ...(item.grams === null ? {} : { grams: item.grams }),
        }));
        const result = estimateList(
          estimateItems,
          observations.map(toPriceObservation),
          averages.map((average) => ({
            name: average.name,
            unitPriceCents: average.unitPriceCents,
            unitPriceBasis: average.unitPriceBasis,
            ...(average.observedAt === null
              ? {}
              : { observedAt: average.observedAt.toISOString() }),
          })),
          {
            asOf: localDate(at, timeZone),
            memberRetailers: [],
            ...(query.retailer === undefined ? {} : { retailer: query.retailer }),
          },
        );
        const atIso = at.toISOString();
        const toResponseItems = (estimated: readonly EstimatedItem[]) =>
          estimated.map((item) => {
            const ageDays = estimateAgeDays(item.estimate, atIso);
            return {
              itemId: String(item.itemId),
              estimate: item.estimate,
              ...(ageDays === undefined ? {} : { ageDays }),
            };
          });
        const responseItems = toResponseItems(result.items);
        const totalCents = responseItems.reduce((sum, item) => sum + item.estimate.cents, 0);
        const retailers = result.retailers.map((retailer) => ({
          retailer: retailer.retailer,
          totalCents: retailer.totalCents,
          pricedCount: retailer.pricedCount,
          estimatedCount: retailer.estimatedCount,
          noPriceCount: retailer.noPriceCount,
          counts: retailer.counts,
          items: toResponseItems(retailer.items),
        }));
        return {
          status: 200,
          body: { listId: list.id, totalCents, items: responseItems, retailers },
        };
      },
    ),
  );
}
