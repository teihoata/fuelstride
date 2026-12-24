import { currentAndNextWeek, localDateInTimeZone } from '@fuelstride/core';
import { and, eq } from 'drizzle-orm';

import type { Database } from '../db/client.js';
import { mealPlans, type MealPlanRow } from '../db/schema.js';
import { profileTimeZone } from './store.js';

/** The accepted plan for now and the one after it, by the date where the person is. */
export async function loadMealWeeks(
  db: Database,
  userId: string,
  now: Date,
): Promise<{ current: MealPlanRow | null; next: MealPlanRow | null }> {
  const rows = await db
    .select()
    .from(mealPlans)
    .where(and(eq(mealPlans.userId, userId), eq(mealPlans.status, 'active')));
  if (rows.length === 0) return { current: null, next: null };
  const today = localDateInTimeZone(now.toISOString(), await profileTimeZone(db, userId));
  return currentAndNextWeek(rows, today);
}
