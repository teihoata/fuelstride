import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';

import { selectForAi, selectForDisplay, selectForExternalAgents } from '../src/data/policy.js';
import { consents, workouts } from '../src/db/schema.js';
import { createHarness, signUp, type SignedUpUser, type TestHarness } from './harness.js';
import { ingestOk, makeSample, makeSleep, makeWorkout } from './health-fixtures.js';

const SOURCES = ['apple_health', 'oura', 'garmin', 'strava', 'file_import'] as const;

function ids(records: readonly { source: string; sourceRecordId: string }[]): string[] {
  return records.map((record) => `${record.source}:${record.sourceRecordId}`).sort();
}

describe('data policy selection', () => {
  let harness: TestHarness;
  let user: SignedUpUser;

  beforeEach(async () => {
    harness = await createHarness();
    user = await signUp(harness);
    await ingestOk(harness, user.accessToken, {
      workouts: SOURCES.map((source, index) =>
        makeWorkout(user.userId, {
          n: index + 1,
          source,
          sourceRecordId: `${source}-workout`,
        }),
      ),
      samples: SOURCES.map((source, index) =>
        makeSample(user.userId, {
          n: index + 101,
          source,
          sourceRecordId: `${source}-sample`,
        }),
      ),
      sleep: SOURCES.map((source, index) =>
        makeSleep(user.userId, {
          n: index + 201,
          source,
          sourceRecordId: `${source}-sleep`,
        }),
      ),
    });
  });

  afterEach(async () => {
    await harness.close();
  });

  async function setConsent(aiProcessing: boolean, aiSources: string[]): Promise<void> {
    await harness.db
      .update(consents)
      .set({ aiProcessing, aiSources: aiSources as typeof consents.$inferSelect.aiSources })
      .where(eq(consents.userId, user.userId));
  }

  it('shows every source to the user within its retention policy', async () => {
    const data = await selectForDisplay(harness.db, user.userId, {
      now: new Date('2026-12-21T00:00:00Z'),
    });
    expect(ids(data.workouts)).toEqual(
      SOURCES.map((source) => `${source}:${source}-workout`).sort(),
    );
    expect(ids(data.samples)).toHaveLength(SOURCES.length);
    expect(ids(data.sleepSessions)).toHaveLength(SOURCES.length);
  });

  it('does not display Strava rows older than seven days', async () => {
    const old = await harness.db
      .update(workouts)
      .set({ startTime: new Date('2026-12-10T00:00:00Z') })
      .where(eq(workouts.sourceRecordId, 'strava-workout'))
      .returning({ id: workouts.id });
    expect(old).toHaveLength(1);
    const data = await selectForDisplay(harness.db, user.userId, {
      now: new Date('2026-12-21T00:00:00Z'),
    });
    expect(ids(data.workouts)).not.toContain('strava:strava-workout');
    expect(ids(data.workouts)).toContain('apple_health:apple_health-workout');
  });

  it('returns nothing for AI or external agents without consent', async () => {
    // Consent row exists but AI processing is off.
    const ai = await selectForAi(harness.db, user.userId);
    const external = await selectForExternalAgents(harness.db, user.userId);
    expect(ai).toEqual({ workouts: [], samples: [], sleepSessions: [] });
    expect(external).toEqual({ workouts: [], samples: [], sleepSessions: [] });

    // Removing the consent row entirely still yields nothing.
    await harness.db.delete(consents).where(eq(consents.userId, user.userId));
    expect(await selectForAi(harness.db, user.userId)).toEqual({
      workouts: [],
      samples: [],
      sleepSessions: [],
    });
    expect(await selectForExternalAgents(harness.db, user.userId)).toEqual({
      workouts: [],
      samples: [],
      sleepSessions: [],
    });
  });

  it('only returns consented sources for AI and never Strava even when opted in', async () => {
    await setConsent(true, ['apple_health', 'oura', 'garmin', 'strava']);
    const ai = await selectForAi(harness.db, user.userId);
    expect(ids(ai.workouts)).toEqual(
      ['apple_health:apple_health-workout', 'garmin:garmin-workout', 'oura:oura-workout'].sort(),
    );
    expect(ids(ai.samples)).not.toContain('strava:strava-sample');
    expect(ids(ai.sleepSessions)).not.toContain('strava:strava-sleep');
    expect(JSON.stringify(ai)).not.toContain('strava');

    await setConsent(true, [...SOURCES]);
    const all = await selectForAi(harness.db, user.userId);
    expect(ids(all.workouts)).not.toContain('strava:strava-workout');
    expect(ids(all.workouts)).toContain('file_import:file_import-workout');
    expect(JSON.stringify(all)).not.toContain('strava');
  });

  it('never serves Strava or Garmin to external agents and requires consent', async () => {
    await setConsent(true, [...SOURCES]);
    const external = await selectForExternalAgents(harness.db, user.userId);
    expect(ids(external.workouts)).toEqual(
      [
        'apple_health:apple_health-workout',
        'oura:oura-workout',
        'file_import:file_import-workout',
      ].sort(),
    );
    expect(JSON.stringify(external)).not.toContain('strava');
    expect(JSON.stringify(external)).not.toContain('garmin');

    await setConsent(true, ['apple_health', 'garmin', 'strava']);
    const narrowed = await selectForExternalAgents(harness.db, user.userId);
    expect(ids(narrowed.workouts)).toEqual(['apple_health:apple_health-workout']);
  });

  it('applies local date ranges to selections', async () => {
    await setConsent(true, ['oura']);
    // All three fixture records fall on 2026-12-20 in Pacific/Auckland (NZDT, UTC+13).
    const day20 = await selectForAi(harness.db, user.userId, {
      timeZone: 'Pacific/Auckland',
      from: '2026-12-20',
      to: '2026-12-20',
    });
    expect(ids(day20.samples)).toEqual(['oura:oura-sample']);
    expect(ids(day20.workouts)).toEqual(['oura:oura-workout']);
    expect(ids(day20.sleepSessions)).toEqual(['oura:oura-sleep']);

    const day20AllSources = await selectForDisplay(harness.db, user.userId, {
      now: new Date('2026-12-21T00:00:00Z'),
      timeZone: 'Pacific/Auckland',
      from: '2026-12-20',
      to: '2026-12-20',
    });
    expect(ids(day20AllSources.workouts)).toContain('oura:oura-workout');
    expect(ids(day20AllSources.sleepSessions)).toContain('oura:oura-sleep');

    const day21 = await selectForDisplay(harness.db, user.userId, {
      now: new Date('2026-12-21T00:00:00Z'),
      timeZone: 'Pacific/Auckland',
      from: '2026-12-21',
      to: '2026-12-21',
    });
    expect(day21.workouts).toHaveLength(0);
    expect(day21.samples).toHaveLength(0);
    expect(day21.sleepSessions).toHaveLength(0);
  });
});
