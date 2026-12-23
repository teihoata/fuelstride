import {
  MAX_HR_WINDOW_DAYS,
  addDays,
  deriveLoadContext,
  localDateInTimeZone,
  type SessionLoadContext,
} from '@fuelstride/core';
import { eq } from 'drizzle-orm';

import type { Database } from '../db/client.js';
import { profiles } from '../db/schema.js';
import type { selectForDisplay } from './policy.js';

/**
 * The one place a person's load context is worked out. Every caller that turns workouts into load
 * passes the same policy selector it reads those workouts with, so figures for AI or external
 * agents never derive from a withheld source. The window is fixed, so a narrow question (one week)
 * gets the same heart-rate limits as a wide one. There is no FTP on a profile yet.
 */
export async function loadContextFor(
  db: Database,
  userId: string,
  select: typeof selectForDisplay,
  now: Date,
): Promise<SessionLoadContext> {
  const rows = await db
    .select({ birthYear: profiles.birthYear, sex: profiles.sex, timeZone: profiles.timeZone })
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .limit(1);
  const profile = rows[0];
  if (profile === undefined) throw new Error('Profile is missing for the signed-in user');
  const today = localDateInTimeZone(now.toISOString(), profile.timeZone);
  const data = await select(db, userId, {
    now,
    timeZone: profile.timeZone,
    from: addDays(today, -MAX_HR_WINDOW_DAYS),
    to: today,
    sampleTypes: ['resting_hr'],
  });
  return deriveLoadContext({
    workouts: data.workouts,
    samples: data.samples,
    birthYear: profile.birthYear ?? undefined,
    sex: profile.sex ?? undefined,
    now,
  });
}
