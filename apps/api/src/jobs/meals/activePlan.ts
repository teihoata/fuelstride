import { TrainingPlanSchema, type TrainingPlan } from '@fuelstride/core';
import { and, desc, eq } from 'drizzle-orm';

import type { Database } from '../../db/client.js';
import { proposals, trainingPlans } from '../../db/schema.js';
import { loadActiveTrainingPlan } from '../plans/store.js';

/**
 * Read the user's current training plan from the training plan tables. Accepted proposals recorded
 * before the plan tables existed are read from their accepted `training_plan` payload as a
 * fallback, only for someone with nothing in those tables: a stopped plan stays stopped.
 */
export function createActivePlanReader(
  db: Database,
): (userId: string) => Promise<TrainingPlan | null> {
  return async (userId) => {
    const active = await loadActiveTrainingPlan(db, userId);
    if (active !== null) return active;
    const stored = await db
      .select({ id: trainingPlans.id })
      .from(trainingPlans)
      .where(eq(trainingPlans.userId, userId))
      .limit(1);
    if (stored[0] !== undefined) return null;
    const rows = await db
      .select({ payload: proposals.payload })
      .from(proposals)
      .where(
        and(
          eq(proposals.userId, userId),
          eq(proposals.kind, 'training_plan'),
          eq(proposals.status, 'accepted'),
        ),
      )
      .orderBy(desc(proposals.createdAt), desc(proposals.id))
      .limit(1);
    const payload = rows[0]?.payload;
    if (payload === undefined) return null;
    const parsed = TrainingPlanSchema.safeParse(payload);
    return parsed.success ? parsed.data : null;
  };
}
