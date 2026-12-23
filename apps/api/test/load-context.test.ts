import { deriveLoadContext, sessionLoad, type AiConsent, type SourceId } from '@fuelstride/core';
import { afterEach, describe, expect, it } from 'vitest';

import { loadContextFor } from '../src/data/loadContext.js';
import { selectForAi, selectForDisplay } from '../src/data/policy.js';
import { buildPlanInput } from '../src/jobs/plans/index.js';
import {
  apiRequest,
  createHarness,
  GOAL_BODY,
  readJson,
  signUp,
  type SignedUpUser,
  type TestHarness,
} from './harness.js';
import { ingestOk, makeSample, makeWorkout } from './health-fixtures.js';

/** A 51 min 24 s run as Garmin reports one. Invented. */
function garminRun(userId: string, n: number, date: string) {
  return makeWorkout(userId, {
    n,
    source: 'garmin',
    sourceRecordId: `garmin-run-${String(n)}`,
    startTime: `${date}T06:00:00Z`,
    endTime: `${date}T06:51:24Z`,
    durationS: 3084,
    distanceM: 10_100,
    avgHr: 168,
    maxHr: 185,
    hrZoneSeconds: [60, 120, 300, 1800, 804],
  });
}

function restingHr(userId: string, n: number, source: SourceId, value: number) {
  return makeSample(userId, {
    n,
    source,
    sourceRecordId: `${source}-rhr-${String(n)}`,
    type: 'resting_hr',
    value,
    startTime: '2026-12-18T12:00:00Z',
    endTime: '2026-12-18T12:00:00Z',
  });
}

describe('training load from heart rate', () => {
  let harness: TestHarness | undefined;

  afterEach(async () => {
    await harness?.close().catch(() => undefined);
    harness = undefined;
  });

  async function setUp(aiSources: AiConsent['aiSources']) {
    harness = await createHarness();
    const user = await signUp(harness);
    const consent = await apiRequest(harness.app, '/v1/me/consent', {
      method: 'PUT',
      token: user.accessToken,
      body: { aiProcessing: true, aiSources },
    });
    expect(consent.status).toBe(200);
    return { harness, user };
  }

  async function planInput(of: TestHarness, user: SignedUpUser) {
    const goal = await apiRequest(of.app, '/v1/goals', {
      method: 'POST',
      token: user.accessToken,
      body: GOAL_BODY,
    });
    return buildPlanInput(of.db, user.userId, await readJson(goal), of.clock.now());
  }

  const total = (days: readonly { load: number }[]) => days.reduce((sum, day) => sum + day.load, 0);

  it('gives Garmin runs a load that the plan and the screens agree on', async () => {
    const { harness: h, user } = await setUp(['garmin']);
    await ingestOk(h, user.accessToken, {
      workouts: [garminRun(user.userId, 1, '2026-12-15'), garminRun(user.userId, 2, '2026-12-18')],
      samples: [restingHr(user.userId, 3, 'garmin', 50)],
    });

    const input = await planInput(h, user);
    // No birth year: the recorded 185 beats the default age estimate of 180.
    const expected = sessionLoad(garminRun(user.userId, 1, '2026-12-15'), {
      maxHr: 185,
      restingHr: 50,
    });
    expect(expected.method).toBe('trimp');
    expect(Math.round(expected.load)).toBe(154);
    expect(total(input.history)).toBeCloseTo(2 * expected.load, 6);
    expect(input.withheldSources).toEqual([]);
    expect(input.recentWeeks.at(-1)).toMatchObject({ sessions: 2, longestRunKm: 10.1 });

    const insights = await readJson<{ weeks: { load: number }[] }>(
      await apiRequest(h.app, '/v1/insights/training', { token: user.accessToken }),
    );
    expect(total(insights.weeks)).toBeCloseTo(total(input.history), 6);
    const daily = await readJson<{ days: { load: number }[] }>(
      await apiRequest(h.app, '/v1/daily?from=2026-12-15&to=2026-12-18', {
        token: user.accessToken,
      }),
    );
    expect(total(daily.days)).toBeCloseTo(total(input.history), 6);
  }, 60_000);

  it('names a withheld source and takes no figures or heart-rate limits from it', async () => {
    const { harness: h, user } = await setUp(['apple_health']);
    const apple = { ...garminRun(user.userId, 1, '2026-12-15'), source: 'apple_health' as const };
    await ingestOk(h, user.accessToken, {
      workouts: [
        apple,
        // The same session again from Garmin is not a hidden one.
        garminRun(user.userId, 2, '2026-12-15'),
      ],
      samples: [restingHr(user.userId, 3, 'garmin', 35)],
    });
    const before = await planInput(h, user);
    expect(before.withheldSources).toEqual([]);

    await ingestOk(h, user.accessToken, {
      workouts: [garminRun(user.userId, 4, '2026-12-18')],
    });
    const input = await planInput(h, user);
    expect(input.withheldSources).toEqual(['Garmin']);
    expect(input.history).toEqual(before.history);
    expect(input.recentWeeks).toEqual(before.recentWeeks);
    const at = h.clock.now();
    expect(await loadContextFor(h.db, user.userId, selectForAi, at)).toEqual(
      deriveLoadContext({ workouts: [apple], samples: [], now: at }),
    );
    expect(await loadContextFor(h.db, user.userId, selectForDisplay, at)).toMatchObject({
      restingHr: 35,
    });
  }, 60_000);

  it('still counts a run with no resting heart rate and no birth year', async () => {
    const { harness: h, user } = await setUp(['garmin']);
    await ingestOk(h, user.accessToken, {
      workouts: [garminRun(user.userId, 1, '2026-12-18')],
    });
    expect(await loadContextFor(h.db, user.userId, selectForAi, h.clock.now())).toEqual({
      restingHr: 60,
      maxHr: 185,
    });
    expect(total((await planInput(h, user)).history)).toBeGreaterThan(100);
  }, 60_000);
});
