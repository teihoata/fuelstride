import { describe, expect, it } from 'vitest';

import {
  SOURCE_PRIORITY,
  areDuplicateWorkouts,
  dedupeWorkouts,
  sportFamily,
} from '../src/training/index.js';
import { SPORTS } from '../src/schemas/health.js';
import { makeWorkout, uuid } from './training-helpers.js';

const SESSION_START = '2026-12-20T06:00:00Z';
const SESSION_END = '2026-12-20T06:45:00Z';

function session(overrides: Parameters<typeof makeWorkout>[0] = {}) {
  return makeWorkout({
    startTime: SESSION_START,
    endTime: SESSION_END,
    durationS: 2700,
    ...overrides,
  });
}

describe('sport families', () => {
  const expected: Record<string, string> = {
    run: 'run',
    trail_run: 'run',
    ride: 'ride',
    virtual_ride: 'ride',
    swim: 'swim',
    open_water_swim: 'swim',
    walk: 'walk',
    hike: 'walk',
    row: 'row',
    strength: 'strength',
    yoga: 'mobility',
    pilates: 'mobility',
    hiit: 'hiit',
    ski: 'ski',
    paddle: 'paddle',
    team_sport: 'team_sport',
    other: 'other',
  };

  it('maps every sport to its documented family', () => {
    for (const sport of SPORTS) {
      expect(sportFamily(sport)).toBe(expected[sport]);
    }
  });
});

describe('source priorities', () => {
  it('orders cloud < file import < health store < manual < Strava', () => {
    for (const source of [
      'garmin',
      'oura',
      'whoop',
      'polar',
      'withings',
      'google_health',
    ] as const) {
      expect(SOURCE_PRIORITY[source]).toBe(0);
    }
    expect(SOURCE_PRIORITY.file_import).toBe(1);
    expect(SOURCE_PRIORITY.apple_health).toBe(2);
    expect(SOURCE_PRIORITY.health_connect).toBe(2);
    expect(SOURCE_PRIORITY.manual).toBe(3);
    expect(SOURCE_PRIORITY.strava).toBe(4);
  });
});

describe('areDuplicateWorkouts', () => {
  const base = session({ id: uuid(1), source: 'garmin', sourceRecordId: 'g1', sport: 'run' });

  it.each([
    [
      'same family within 120 s',
      { sport: 'trail_run' as const, startTime: '2026-12-20T06:02:00Z' },
      true,
    ],
    ['start 121 s apart', { startTime: '2026-12-20T06:02:01Z' }, false],
    ['different sport family', { sport: 'ride' as const }, false],
    ['different user', { userId: uuid(999) }, false],
    ['duration 10% longer (within)', { durationS: 2970 }, true],
    ['duration 10% shorter (within)', { durationS: 2430 }, true],
    ['duration exactly 10% different (within)', { durationS: 3000 }, true],
    ['duration more than 10% different', { durationS: 3001 }, false],
    [
      'same source and record id',
      {
        source: 'garmin' as const,
        sourceRecordId: 'g1',
        startTime: '2027-01-01T00:00:00Z',
        sport: 'ride' as const,
      },
      true,
    ],
  ])('%s', (_name, overrides, expected) => {
    const other = session({
      id: uuid(2),
      source: 'apple_health',
      sourceRecordId: 'a1',
      ...overrides,
    });
    expect(areDuplicateWorkouts(base, other)).toBe(expected);
  });

  it('treats two zero-duration records as matching but 0 vs 1 as not', () => {
    const zero = session({ id: uuid(1), sourceRecordId: 'z1', durationS: 0 });
    const zeroOther = session({
      id: uuid(2),
      source: 'strava',
      sourceRecordId: 'z2',
      durationS: 0,
    });
    const one = session({ id: uuid(3), source: 'strava', sourceRecordId: 'z3', durationS: 1 });
    expect(areDuplicateWorkouts(zero, zeroOther)).toBe(true);
    expect(areDuplicateWorkouts(zero, one)).toBe(false);
  });
});

describe('dedupeWorkouts', () => {
  it('returns an empty list for no workouts', () => {
    expect(dedupeWorkouts([])).toEqual([]);
  });

  it('keeps distinct sessions and sorts them by start time', () => {
    const later = makeWorkout({
      id: uuid(2),
      source: 'garmin',
      sourceRecordId: 'later',
      startTime: '2026-12-21T06:00:00Z',
      endTime: '2026-12-21T06:30:00Z',
      durationS: 1800,
    });
    const earlier = makeWorkout({
      id: uuid(1),
      source: 'garmin',
      sourceRecordId: 'earlier',
      startTime: '2026-12-20T06:00:00Z',
      endTime: '2026-12-20T06:30:00Z',
      durationS: 1800,
    });
    expect(dedupeWorkouts([later, earlier]).map((item) => item.id)).toEqual([earlier.id, later.id]);
  });

  it('merges a four-source session by priority and fills missing fields', () => {
    const strava = session({
      id: uuid(4),
      source: 'strava',
      sourceRecordId: 'strava-1',
      sport: 'run',
      avgHr: 155,
      maxHr: 180,
      notes: 'strava note',
      rpe: 8,
    });
    const apple = session({
      id: uuid(3),
      source: 'apple_health',
      sourceRecordId: 'apple-1',
      sport: 'trail_run',
      avgHr: 145,
      distanceM: 10000,
      hrZoneSeconds: [60, 120, 180, 100, 20],
      rpe: 6,
    });
    const fileImport = session({
      id: uuid(2),
      source: 'file_import',
      sourceRecordId: 'fit-1',
      sport: 'run',
      notes: 'file note',
      distanceM: 9990,
      energyKJ: 2100,
      avgHr: 150,
      rpe: 7,
    });
    const garmin = session({
      id: uuid(1),
      source: 'garmin',
      sourceRecordId: 'garmin-1',
      sport: 'trail_run',
      avgHr: 148,
      maxHr: 172,
      movingS: 2600,
    });

    const merged = dedupeWorkouts([strava, apple, fileImport, garmin]);
    expect(merged).toHaveLength(1);
    expect(merged[0]).toEqual({
      ...garmin,
      notes: 'file note',
      distanceM: 9990,
      energyKJ: 2100,
      rpe: 7,
      hrZoneSeconds: [60, 120, 180, 100, 20],
      originApp: undefined,
      originDevice: undefined,
      elevationGainM: undefined,
      avgPowerW: undefined,
      normPowerW: undefined,
      avgCadence: undefined,
      load: undefined,
    });
  });

  it('fills every optional field from lower-priority records when absent', () => {
    const minimal = session({
      id: uuid(1),
      source: 'garmin',
      sourceRecordId: 'minimal',
    });
    const full = session({
      id: uuid(2),
      source: 'strava',
      sourceRecordId: 'full',
      originApp: 'Strava',
      originDevice: 'Phone',
      movingS: 2600,
      distanceM: 10000,
      elevationGainM: 80,
      energyKJ: 2500,
      avgHr: 150,
      maxHr: 175,
      avgPowerW: 240,
      normPowerW: 250,
      avgCadence: 176,
      hrZoneSeconds: [100, 200, 300, 400, 500],
      rpe: 7,
      load: 90,
      notes: 'Notes',
    });
    const merged = dedupeWorkouts([full, minimal]);
    expect(merged).toEqual([
      { ...minimal, ...full, id: minimal.id, source: 'garmin', sourceRecordId: 'minimal' },
    ]);
  });

  it('keeps all fields from the primary when it has them', () => {
    const primary = session({
      id: uuid(1),
      source: 'garmin',
      sourceRecordId: 'primary',
      notes: 'primary notes',
      distanceM: 10000,
      rpe: 5,
    });
    const secondary = session({
      id: uuid(2),
      source: 'strava',
      sourceRecordId: 'secondary',
      notes: 'secondary notes',
      distanceM: 12000,
      rpe: 9,
    });
    const merged = dedupeWorkouts([secondary, primary]);
    expect(merged).toHaveLength(1);
    expect(merged[0]?.notes).toBe('primary notes');
    expect(merged[0]?.distanceM).toBe(10000);
    expect(merged[0]?.rpe).toBe(5);
    expect(merged[0]?.source).toBe('garmin');
  });

  it('walks past members that lack a field to a later member', () => {
    const first = session({ id: uuid(1), source: 'garmin', sourceRecordId: 'a' });
    const second = session({ id: uuid(2), source: 'apple_health', sourceRecordId: 'b' });
    const third = session({
      id: uuid(3),
      source: 'strava',
      sourceRecordId: 'c',
      notes: 'from third',
    });
    const merged = dedupeWorkouts([first, second, third]);
    expect(merged).toHaveLength(1);
    expect(merged[0]?.notes).toBe('from third');
    expect(merged[0]?.source).toBe('garmin');
  });

  it('drops exact duplicate source records even with different timing', () => {
    const first = session({
      id: uuid(1),
      source: 'garmin',
      sourceRecordId: 'same',
      startTime: '2026-12-20T06:00:00Z',
    });
    const second = session({
      id: uuid(2),
      source: 'garmin',
      sourceRecordId: 'same',
      startTime: '2026-12-22T06:00:00Z',
      sport: 'ride',
    });
    const merged = dedupeWorkouts([second, first]);
    expect(merged).toHaveLength(1);
    expect(merged[0]?.id).toBe(first.id);
  });

  it('orders same-start merged records on output by priority then id', () => {
    const strava = session({ id: uuid(2), source: 'strava', sourceRecordId: 's1', distanceM: 10 });
    const garmin = session({ id: uuid(2), source: 'garmin', sourceRecordId: 'g1', distanceM: 20 });
    const merged = dedupeWorkouts([strava, garmin]);
    expect(merged).toHaveLength(1);
    expect(merged[0]?.distanceM).toBe(20);
  });

  it('orders distinct sessions with the same start by priority then id', () => {
    const strava = session({
      id: uuid(1),
      source: 'strava',
      sourceRecordId: 'ride',
      sport: 'ride',
    });
    const garminSwim = session({
      id: uuid(2),
      source: 'garmin',
      sourceRecordId: 'swim',
      sport: 'swim',
    });
    const garminRow = session({
      id: uuid(3),
      source: 'garmin',
      sourceRecordId: 'row',
      sport: 'row',
    });
    expect(dedupeWorkouts([strava, garminRow, garminSwim]).map((item) => item.id)).toEqual([
      garminSwim.id,
      garminRow.id,
      strava.id,
    ]);
  });

  it('merges a chain of duplicates even when the last only matches a middle record', () => {
    // Differences: 0 s, 100 s, 200 s. First and third are 200 s apart.
    const first = session({
      id: uuid(1),
      source: 'garmin',
      sourceRecordId: 'c1',
      startTime: '2026-12-20T06:00:00Z',
    });
    const middle = session({
      id: uuid(2),
      source: 'strava',
      sourceRecordId: 'c2',
      startTime: '2026-12-20T06:01:40Z',
    });
    const last = session({
      id: uuid(3),
      source: 'apple_health',
      sourceRecordId: 'c3',
      startTime: '2026-12-20T06:03:20Z',
    });
    const merged = dedupeWorkouts([middle, last, first]);
    expect(merged).toHaveLength(1);
    expect(merged[0]?.sourceRecordId).toBe('c1');
    expect(merged[0]?.source).toBe('garmin');
  });
});
