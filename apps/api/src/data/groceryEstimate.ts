import { estimateList, type EstimateListResult, type Retailer } from '@fuelstride/core';
import { eq, isNull, or } from 'drizzle-orm';

import type { Database } from '../db/client.js';
import { nationalAveragePrices, priceObservations, type GroceryItemRow } from '../db/schema.js';
import { toPriceObservation } from '../routes/mappers.js';

/** Price a list from the person's own prices, then national averages, as of a local date. */
export async function estimateGroceryItems(
  db: Database,
  userId: string,
  items: readonly GroceryItemRow[],
  options: { asOf: string; retailer?: Retailer; retailers?: readonly Retailer[] },
): Promise<EstimateListResult> {
  const observations = await db
    .select()
    .from(priceObservations)
    .where(or(eq(priceObservations.userId, userId), isNull(priceObservations.userId)));
  const averages = await db.select().from(nationalAveragePrices);
  return estimateList(
    items.map((item) => ({
      id: item.id,
      name: item.name,
      quantity: item.quantity,
      unit: item.unit,
      ...(item.grams === null ? {} : { grams: item.grams }),
    })),
    observations.map(toPriceObservation),
    averages.map((average) => ({
      name: average.name,
      unitPriceCents: average.unitPriceCents,
      unitPriceBasis: average.unitPriceBasis,
      ...(average.observedAt === null ? {} : { observedAt: average.observedAt.toISOString() }),
    })),
    { ...options, memberRetailers: [] },
  );
}
