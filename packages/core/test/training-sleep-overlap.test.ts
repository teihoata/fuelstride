import { describe, expect, it } from 'vitest';

import type { SleepSession } from '../src/schemas/health.js';
import { buildDailySummaries } from '../src/training/summaries.js';

function night(id: string, start: string, end: string, lightHours?: number): SleepSession {
  return {
    id,
    userId: 'user-1',
    source: 'apple_health',
    sourceRecordId: id,
    startTime: start,
    endTime: end,
    ...(lightHours === undefined
      ? {}
      : { stagesS: { awake: 0, light: lightHours * 3600, deep: 0, rem: 0 } }),
  };
}

function sleptSeconds(sleep: SleepSession[]): (number | undefined)[] {
  return buildDailySummaries({ workouts: [], samples: [], sleep, timeZone: 'UTC' }).map(
    (day) => day.sleepS,
  );
}

describe('overlapping sleep sessions', () => {
  it('counts a night two trackers recorded once, preferring the one with stages', () => {
    const inBed = night('phone', '2026-12-01T10:00:00Z', '2026-12-01T20:00:00Z');
    const watch = night('watch', '2026-12-01T11:00:00Z', '2026-12-01T19:00:00Z', 7);
    expect(sleptSeconds([inBed, watch])).toEqual([7 * 3600]);
    expect(sleptSeconds([watch, inBed])).toEqual([7 * 3600]);
  });

  it('still adds a nap to the night', () => {
    const main = night('night', '2026-12-01T00:00:00Z', '2026-12-01T07:00:00Z', 7);
    const nap = night('nap', '2026-12-01T13:00:00Z', '2026-12-01T14:00:00Z');
    expect(sleptSeconds([main, nap])).toEqual([8 * 3600]);
  });
});
