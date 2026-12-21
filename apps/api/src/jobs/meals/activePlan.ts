import { TrainingPlanSchema, type TrainingPlan } from '@fuelstride/core';
import { and, desc, eq } from 'drizzle-orm';

import type { Database } from '../../db/client.js';
import { proposals } from '../../db/schema.js';

/**
 * Read the user's current training plan from the most recent accepted `training_plan` proposal.
 *
 * Training plan storage and the proposal accept route belong to the training plan API task; this
 * reader uses the contract's `Proposal` record (status `accepted`, payload `TrainingPlan`) so the
 * nutrition targets route can work without duplicating that task's tables.
 */
export function createActivePlanReader(
  db: Database,
): (userId: string) => Promise<TrainingPlan | null> {
  return async (userId) => {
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
