import { describe, expect, it } from 'vitest';

import {
  heartRateZones,
  hrZoneFor,
  timeInZones,
  totalZoneSeconds,
  zonePercentages,
} from '../src/training/index.js';

describe('heartRateZones', () => {
  it('builds five Karvonen zones from max and resting heart rate', () => {
    const zones = heartRateZones({ maxHr: 190, restingHr: 50 });
    expect(zones).toEqual([
      { zone: 1, minBpm: 120, maxBpm: 134, minReservePct: 50, maxReservePct: 60 },
      { zone: 2, minBpm: 134, maxBpm: 148, minReservePct: 60, maxReservePct: 70 },
      { zone: 3, minBpm: 148, maxBpm: 162, minReservePct: 70, maxReservePct: 80 },
      { zone: 4, minBpm: 162, maxBpm: 176, minReservePct: 80, maxReservePct: 90 },
      { zone: 5, minBpm: 176, maxBpm: 190, minReservePct: 90, maxReservePct: 100 },
    ]);
  });

  it.each([
    { maxHr: 0, restingHr: 50 },
    { maxHr: 190, restingHr: 0 },
    { maxHr: 50, restingHr: 50 },
    { maxHr: 40, restingHr: 50 },
    { maxHr: Number.NaN, restingHr: 50 },
    { maxHr: 190, restingHr: Number.POSITIVE_INFINITY },
    { maxHr: -190, restingHr: 50 },
  ])('rejects invalid bounds %o', (params) => {
    expect(() => heartRateZones(params)).toThrow(RangeError);
  });
});

describe('hrZoneFor', () => {
  const zones = heartRateZones({ maxHr: 190, restingHr: 50 });

  it.each([
    [119, null],
    [120, 1],
    [133.9, 1],
    [134, 2],
    [148, 3],
    [162, 4],
    [176, 5],
    [190, 5],
    [220, 5],
    [0, null],
    [-10, null],
    [Number.NaN, null],
  ] as const)('classifies %s bpm as %s', (bpm, expected) => {
    expect(hrZoneFor(bpm, zones)).toBe(expected);
  });

  it('returns null when no zones are supplied', () => {
    expect(hrZoneFor(150, [])).toBeNull();
  });
});

describe('time-in-zone helpers', () => {
  const zones = heartRateZones({ maxHr: 190, restingHr: 50 });

  it('sums interval seconds per zone and skips intervals without heart rate', () => {
    const seconds = timeInZones(
      [
        { startTime: '2026-12-20T06:00:00Z', endTime: '2026-12-20T06:05:00Z', avgHr: 125 },
        { startTime: '2026-12-20T06:05:00Z', endTime: '2026-12-20T06:10:00Z', avgHr: 140 },
        { startTime: '2026-12-20T06:10:00Z', endTime: '2026-12-20T06:12:00Z', avgHr: 180 },
        { startTime: '2026-12-20T06:12:00Z', endTime: '2026-12-20T06:14:00Z' },
        { startTime: '2026-12-20T06:14:00Z', endTime: '2026-12-20T06:16:00Z', avgHr: 100 },
      ],
      zones,
    );
    expect(seconds).toEqual([300, 300, 0, 0, 120]);
  });

  it('rejects invalid interval bounds', () => {
    expect(() =>
      timeInZones([{ startTime: 'nope', endTime: '2026-12-20T06:05:00Z', avgHr: 140 }], zones),
    ).toThrow(RangeError);
    expect(() =>
      timeInZones([{ startTime: '2026-12-20T06:05:00Z', endTime: 'nope', avgHr: 140 }], zones),
    ).toThrow(RangeError);
    expect(() =>
      timeInZones(
        [{ startTime: '2026-12-20T06:05:00Z', endTime: '2026-12-20T06:00:00Z', avgHr: 140 }],
        zones,
      ),
    ).toThrow(RangeError);
  });

  it('returns all zeros for no intervals', () => {
    expect(timeInZones([], zones)).toEqual([0, 0, 0, 0, 0]);
  });

  it('totals and converts to percentages', () => {
    expect(totalZoneSeconds([100, 300, 0, 0, 600])).toBe(1000);
    const percentages = zonePercentages([100, 300, 0, 0, 600]);
    expect(percentages[0]).toBeCloseTo(10);
    expect(percentages[1]).toBeCloseTo(30);
    expect(percentages[4]).toBeCloseTo(60);
    expect(zonePercentages([0, 0, 0, 0, 0])).toEqual([0, 0, 0, 0, 0]);
    expect(zonePercentages([50])).toEqual([100, 0, 0, 0, 0]);
  });
});
