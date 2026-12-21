import { describe, expect, it } from 'vitest';

import { hrZoneSeconds, mapFitSport, mapSportToken } from '../../src/files/index.js';
import {
  elevationGainMetres,
  finiteNumber,
  haversineMetres,
  maxValue,
  pathDistanceMetres,
  positiveNumber,
  nonNegativeNumber,
  roundedMean,
  sumHrZoneSeconds,
  timestampMs,
  weightedMean,
} from '../../src/files/shared.js';

describe('shared file import helpers', () => {
  it('maps sport tokens and FIT sports with fallbacks', () => {
    expect(mapSportToken(undefined)).toBe('other');
    expect(mapSportToken('')).toBe('other');
    expect(mapSportToken('Trail Running')).toBe('trail_run');
    expect(mapSportToken('open water swim')).toBe('open_water_swim');
    expect(mapSportToken('Team Sport')).toBe('team_sport');
    expect(mapSportToken('kayaking')).toBe('paddle');
    expect(mapSportToken('something-unusual')).toBe('other');

    expect(mapFitSport('running', 'trail')).toBe('trail_run');
    expect(mapFitSport('running', 'ultra')).toBe('trail_run');
    expect(mapFitSport('running', 'generic')).toBe('run');
    expect(mapFitSport('cycling', 'indoorCycling')).toBe('virtual_ride');
    expect(mapFitSport('cycling', 'spin')).toBe('virtual_ride');
    expect(mapFitSport('cycling', 'virtualActivity')).toBe('virtual_ride');
    expect(mapFitSport('cycling', 'road')).toBe('ride');
    expect(mapFitSport('eBiking', 'generic')).toBe('ride');
    expect(mapFitSport('swimming', 'openWater')).toBe('open_water_swim');
    expect(mapFitSport('swimming', 'lapSwimming')).toBe('swim');
    expect(mapFitSport('walking', 'generic')).toBe('walk');
    expect(mapFitSport('hiking', 'generic')).toBe('hike');
    expect(mapFitSport('mountaineering', 'generic')).toBe('hike');
    expect(mapFitSport('rowing', 'generic')).toBe('row');
    expect(mapFitSport('hiit', 'generic')).toBe('hiit');
    expect(mapFitSport('training', 'strengthTraining')).toBe('strength');
    expect(mapFitSport('generic', 'yoga')).toBe('yoga');
    expect(mapFitSport('generic', 'pilates')).toBe('pilates');
    expect(mapFitSport('skiing', 'generic')).toBe('ski');
    expect(mapFitSport('paddling', 'generic')).toBe('paddle');
    expect(mapFitSport('teamSport', 'generic')).toBe('team_sport');
    expect(mapFitSport('generic', 'tabata')).toBe('hiit');
    expect(mapFitSport('generic', undefined)).toBe('other');
    expect(mapFitSport(undefined, undefined)).toBe('other');
    expect(mapFitSport('unknown', 'unknown')).toBe('other');
  });

  it('parses numbers and timestamps conservatively', () => {
    expect(finiteNumber(12)).toBe(12);
    expect(finiteNumber(' 12.5 ')).toBe(12.5);
    expect(finiteNumber('')).toBeUndefined();
    expect(finiteNumber('abc')).toBeUndefined();
    expect(finiteNumber(Number.NaN)).toBeUndefined();
    expect(finiteNumber(undefined)).toBeUndefined();
    expect(positiveNumber(0)).toBeUndefined();
    expect(positiveNumber(-1)).toBeUndefined();
    expect(positiveNumber(3)).toBe(3);
    expect(nonNegativeNumber(0)).toBe(0);
    expect(nonNegativeNumber(-1)).toBeUndefined();
    expect(roundedMean([])).toBeUndefined();
    expect(roundedMean([140, 150, 160])).toBe(150);
    expect(maxValue([])).toBeUndefined();
    expect(maxValue([1, 5, 3])).toBe(5);
    expect(weightedMean([])).toBeUndefined();
    expect(
      weightedMean([
        { value: 10, weight: 1 },
        { value: 20, weight: 3 },
      ]),
    ).toBe(18);

    const expected = Date.parse('2026-12-20T06:00:00Z');
    expect(timestampMs(new Date('2026-12-20T06:00:00Z'))).toBe(expected);
    expect(timestampMs(new Date('invalid'))).toBeUndefined();
    expect(timestampMs('2026-12-20T06:00:00')).toBe(expected);
    expect(timestampMs('2026-12-20T06:00:00+01:00')).toBe(expected - 60 * 60 * 1000);
    expect(timestampMs('2026-12-20T06:00:00Z')).toBe(expected);
    expect(timestampMs('2026-12-20')).toBeUndefined();
    expect(timestampMs('nonsense')).toBeUndefined();
    expect(timestampMs(42)).toBeUndefined();
  });

  it('computes distances, elevation gain and averages', () => {
    expect(haversineMetres(0, 0, 0, 0)).toBe(0);
    expect(pathDistanceMetres([])).toBe(0);
    expect(pathDistanceMetres([{ lat: 0, lon: 0 }])).toBe(0);
    expect(
      pathDistanceMetres([
        { lat: -36.8485, lon: 174.7633 },
        { lat: -36.8475, lon: 174.7633 },
      ]),
    ).toBeCloseTo(111.2, 0);
    expect(elevationGainMetres([])).toBeUndefined();
    expect(elevationGainMetres([undefined, 10, undefined, 14, 12, 20])).toBe(12);
    expect(elevationGainMetres([5, 5])).toBe(0);
  });

  it('counts time in heart-rate zones only from valid intervals', () => {
    const thresholds = [145, 155, 165, 175] as const;
    expect(hrZoneSeconds([], thresholds)).toBeUndefined();
    expect(hrZoneSeconds([{ timeMs: 0, heartRate: 150 }], thresholds)).toBeUndefined();
    expect(hrZoneSeconds([{ timeMs: 0, heartRate: 150 }], undefined)).toBeUndefined();
    expect(
      hrZoneSeconds(
        [
          { timeMs: 0, heartRate: 150 },
          { timeMs: 0, heartRate: 150 },
          { timeMs: 1000, heartRate: undefined },
          { timeMs: 2000, heartRate: 150 },
        ],
        thresholds,
      ),
    ).toEqual([0, 1, 0, 0, 0]);
    expect(
      hrZoneSeconds(
        [
          { timeMs: 0, heartRate: 0 },
          { timeMs: 10_000, heartRate: 144 },
          { timeMs: 20_000, heartRate: 145 },
          { timeMs: 30_000, heartRate: 155 },
          { timeMs: 40_000, heartRate: 165 },
          { timeMs: 50_000, heartRate: 175 },
        ],
        thresholds,
      ),
    ).toEqual([10, 10, 10, 10, 0]);
    expect(sumHrZoneSeconds([undefined, undefined])).toBeUndefined();
    expect(sumHrZoneSeconds([[10, 0, 0, 0, 0], undefined, [0, 0.5, 2.5, 0, 0]])).toEqual([
      10, 0.5, 2.5, 0, 0,
    ]);
  });
});
