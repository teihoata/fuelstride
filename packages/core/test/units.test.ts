import { describe, expect, it } from 'vitest';

import {
  KJ_PER_KCAL,
  KG_PER_LB,
  KM_PER_MILE,
  kcalToKj,
  kgToLb,
  kjToKcal,
  kmToMiles,
  lbToKg,
  milesToKm,
  paceToSpeed,
  speedToPace,
} from '../src/units/conversions.js';
import { formatDate, formatDistance, formatDuration, formatMoney } from '../src/units/format.js';

describe('unit conversions', () => {
  it('converts energy between kilojoules and kilocalories', () => {
    expect(KJ_PER_KCAL).toBe(4.184);
    expect(kjToKcal(4184)).toBeCloseTo(1000, 10);
    expect(kcalToKj(1000)).toBeCloseTo(4184, 10);
    expect(kjToKcal(0)).toBe(0);
    expect(kcalToKj(kjToKcal(2500))).toBeCloseTo(2500, 10);
  });

  it('converts distance between kilometres and miles', () => {
    expect(KM_PER_MILE).toBe(1.609344);
    expect(kmToMiles(KM_PER_MILE)).toBeCloseTo(1, 12);
    expect(milesToKm(1)).toBeCloseTo(KM_PER_MILE, 12);
    expect(kmToMiles(5)).toBeCloseTo(3.106855961, 8);
    expect(milesToKm(kmToMiles(42.195))).toBeCloseTo(42.195, 10);
  });

  it('converts weight between kilograms and pounds', () => {
    expect(KG_PER_LB).toBe(0.45359237);
    expect(kgToLb(1)).toBeCloseTo(2.20462262185, 8);
    expect(lbToKg(1)).toBeCloseTo(KG_PER_LB, 12);
    expect(lbToKg(kgToLb(72.5))).toBeCloseTo(72.5, 10);
  });

  it('converts pace and speed in both directions', () => {
    expect(paceToSpeed(300)).toBe(12);
    expect(paceToSpeed(240)).toBe(15);
    expect(speedToPace(12)).toBe(300);
    expect(speedToPace(10)).toBe(360);
    expect(paceToSpeed(speedToPace(12.5))).toBeCloseTo(12.5, 10);
  });

  it('rejects non-finite conversion inputs', () => {
    expect(() => kjToKcal(Number.NaN)).toThrow(RangeError);
    expect(() => kcalToKj(Number.POSITIVE_INFINITY)).toThrow(RangeError);
    expect(() => kmToMiles(Number.NaN)).toThrow(RangeError);
    expect(() => milesToKm(Number.NEGATIVE_INFINITY)).toThrow(RangeError);
    expect(() => kgToLb(Number.NaN)).toThrow(RangeError);
    expect(() => lbToKg(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });

  it('requires positive finite pace and speed values', () => {
    expect(() => paceToSpeed(0)).toThrow(RangeError);
    expect(() => paceToSpeed(-300)).toThrow(RangeError);
    expect(() => paceToSpeed(Number.NaN)).toThrow(RangeError);
    expect(() => speedToPace(0)).toThrow(RangeError);
    expect(() => speedToPace(-12)).toThrow(RangeError);
    expect(() => speedToPace(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});

describe('en-NZ formatting', () => {
  it('formats local dates as dd/mm/yyyy', () => {
    expect(formatDate('2026-12-21')).toBe('21/12/2026');
    expect(formatDate('2024-02-29')).toBe('29/02/2024');
    expect(() => formatDate('2026-02-29')).toThrow(RangeError);
    expect(() => formatDate('21/12/2026')).toThrow(RangeError);
    expect(() => formatDate('2026-2-1')).toThrow(RangeError);
    expect(() => formatDate('')).toThrow(RangeError);
  });

  it('formats durations compactly', () => {
    expect(formatDuration(0)).toBe('0s');
    expect(formatDuration(45)).toBe('45s');
    expect(formatDuration(59.6)).toBe('1m');
    expect(formatDuration(60)).toBe('1m');
    expect(formatDuration(90)).toBe('1m 30s');
    expect(formatDuration(3599)).toBe('59m 59s');
    expect(formatDuration(3600)).toBe('1h');
    expect(formatDuration(3660)).toBe('1h 1m');
    expect(formatDuration(3661)).toBe('1h 1m 1s');
    expect(formatDuration(86399)).toBe('23h 59m 59s');
    expect(() => formatDuration(-1)).toThrow(RangeError);
    expect(() => formatDuration(Number.NaN)).toThrow(RangeError);
    expect(() => formatDuration(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });

  it('formats distances in kilometres or miles', () => {
    expect(formatDistance(0)).toBe('0 m');
    expect(formatDistance(750)).toBe('750 m');
    expect(formatDistance(999.4)).toBe('999 m');
    expect(formatDistance(1000)).toBe('1.00 km');
    expect(formatDistance(5000)).toBe('5.00 km');
    expect(formatDistance(10999)).toBe('11.00 km');
    expect(formatDistance(5000, 'mi')).toBe('3.11 mi');
    expect(formatDistance(2500, 'mi')).toBe('1.55 mi');
    expect(() => formatDistance(-1)).toThrow(RangeError);
    expect(() => formatDistance(Number.NaN)).toThrow(RangeError);
    expect(() => formatDistance(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });

  it('formats integer NZ cents as New Zealand dollars', () => {
    expect(formatMoney(0)).toBe('$0.00');
    expect(formatMoney(5)).toBe('$0.05');
    expect(formatMoney(1250)).toBe('$12.50');
    expect(formatMoney(123456)).toBe('$1,234.56');
    expect(formatMoney(-125)).toBe('-$1.25');
    expect(() => formatMoney(12.5)).toThrow(RangeError);
    expect(() => formatMoney(Number.NaN)).toThrow(RangeError);
    expect(() => formatMoney(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});
