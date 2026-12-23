import { describe, expect, it } from 'vitest';

import {
  powerLoad,
  rpeLoad,
  sessionLoad,
  trimp,
  type SessionLoadContext,
} from '../src/training/index.js';
import type { Workout } from '../src/schemas/health.js';
import { makeWorkout } from './training-helpers.js';

describe('trimp', () => {
  it('matches Banister TRIMP for male, unspecified and female constants', () => {
    const base = { durationS: 3600, avgHr: 150, maxHr: 190, restingHr: 50 };
    const h = (150 - 50) / (190 - 50);
    const minutes = 60;
    expect(trimp(base)).toBeCloseTo(minutes * h * 0.64 * Math.exp(1.92 * h), 10);
    expect(trimp({ ...base, sex: 'unspecified' })).toBeCloseTo(trimp(base), 10);
    expect(trimp({ ...base, sex: 'male' })).toBeCloseTo(trimp(base), 10);
    expect(trimp({ ...base, sex: 'female' })).toBeCloseTo(
      minutes * h * 0.86 * Math.exp(1.67 * h),
      10,
    );
  });

  it('clamps heart-rate reserve to 0..1 and respects zero duration', () => {
    expect(trimp({ durationS: 3600, avgHr: 40, maxHr: 190, restingHr: 50 })).toBe(0);
    expect(trimp({ durationS: 0, avgHr: 150, maxHr: 190, restingHr: 50 })).toBe(0);
    const atMax = trimp({ durationS: 60, avgHr: 200, maxHr: 190, restingHr: 50 });
    const h = 1;
    expect(atMax).toBeCloseTo(1 * h * 0.64 * Math.exp(1.92 * h), 10);
  });

  it.each([
    { durationS: -1, avgHr: 150, maxHr: 190, restingHr: 50 },
    { durationS: Number.NaN, avgHr: 150, maxHr: 190, restingHr: 50 },
    { durationS: 3600, avgHr: 0, maxHr: 190, restingHr: 50 },
    { durationS: 3600, avgHr: 150, maxHr: 0, restingHr: 50 },
    { durationS: 3600, avgHr: 150, maxHr: 190, restingHr: 0 },
    { durationS: 3600, avgHr: 150, maxHr: 50, restingHr: 50 },
  ])('rejects invalid input %o', (params) => {
    expect(() => trimp(params)).toThrow(RangeError);
  });
});

describe('powerLoad', () => {
  it.each([
    [{ durationS: 3600, powerW: 250, ftpW: 250 }, 100],
    [{ durationS: 1800, powerW: 250, ftpW: 250 }, 50],
    [{ durationS: 3600, powerW: 125, ftpW: 250 }, 25],
    [{ durationS: 0, powerW: 300, ftpW: 250 }, 0],
    [{ durationS: 5400, powerW: 300, ftpW: 250 }, 216],
  ])('computes TSS-shaped load for %o', (params, expected) => {
    expect(powerLoad(params)).toBeCloseTo(expected, 10);
  });

  it.each([
    { durationS: -1, powerW: 250, ftpW: 250 },
    { durationS: 3600, powerW: -1, ftpW: 250 },
    { durationS: 3600, powerW: 250, ftpW: 0 },
    { durationS: 3600, powerW: 250, ftpW: -250 },
    { durationS: 3600, powerW: 250, ftpW: Number.NaN },
  ])('rejects invalid input %o', (params) => {
    expect(() => powerLoad(params)).toThrow(RangeError);
  });
});

describe('rpeLoad', () => {
  it('multiplies RPE by duration in minutes', () => {
    expect(rpeLoad({ durationS: 2700, rpe: 6 })).toBe(270);
    expect(rpeLoad({ durationS: 0, rpe: 10 })).toBe(0);
  });

  it.each([
    { durationS: -1, rpe: 6 },
    { durationS: 2700, rpe: 0 },
    { durationS: 2700, rpe: -2 },
    { durationS: 2700, rpe: Number.NaN },
  ])('rejects invalid input %o', (params) => {
    expect(() => rpeLoad(params)).toThrow(RangeError);
  });
});

describe('sessionLoad', () => {
  const context: SessionLoadContext = { maxHr: 190, restingHr: 50, ftpW: 250 };

  it.each<{
    name: string;
    workout: Partial<Workout>;
    context: SessionLoadContext;
    method: string;
    expected: number | 'trimp';
  }>([
    {
      name: 'provided load wins over every other input',
      workout: { load: 77, avgHr: 150, avgPowerW: 250, rpe: 8 },
      context,
      method: 'provided',
      expected: 77,
    },
    {
      name: 'heart-rate TRIMP is used when average HR and bounds exist',
      workout: { avgHr: 150, avgPowerW: 250, rpe: 8 },
      context,
      method: 'trimp',
      expected: 'trimp',
    },
    {
      name: 'female TRIMP uses female constants',
      workout: { avgHr: 150 },
      context: { ...context, sex: 'female' },
      method: 'trimp',
      expected: 'trimp',
    },
    {
      name: 'power uses normalised power when present',
      workout: { durationS: 3600, avgHr: 150, avgPowerW: 200, normPowerW: 250 },
      context: { ftpW: 250 },
      method: 'power',
      expected: 100,
    },
    {
      name: 'power falls back to average power',
      workout: { durationS: 3600, avgPowerW: 125 },
      context: { ftpW: 250 },
      method: 'power',
      expected: 25,
    },
    {
      name: 'missing HR bounds falls through from HR to power',
      workout: { durationS: 3600, avgHr: 150, normPowerW: 250, rpe: 9 },
      context: { ftpW: 250 },
      method: 'power',
      expected: 100,
    },
    {
      name: 'missing FTP falls through from power to RPE',
      workout: { avgHr: 150, avgPowerW: 250, rpe: 6 },
      context: {},
      method: 'rpe',
      expected: 108,
    },
    {
      name: 'RPE is the fallback when heart rate and power are missing',
      workout: { rpe: 7 },
      context,
      method: 'rpe',
      expected: 126,
    },
    {
      name: 'no duration gives zero load',
      workout: { durationS: 0 },
      context,
      method: 'none',
      expected: 0,
    },
  ])('$name', ({ workout, context: loadContext, method, expected }) => {
    const result = sessionLoad(makeWorkout(workout), loadContext);
    expect(result.method).toBe(method);
    if (expected === 'trimp') {
      const source = makeWorkout(workout);
      const ref = trimp({
        durationS: source.durationS,
        avgHr: source.avgHr ?? 0,
        maxHr: loadContext.maxHr ?? 0,
        restingHr: loadContext.restingHr ?? 0,
        ...(loadContext.sex === undefined ? {} : { sex: loadContext.sex }),
      });
      expect(result.load).toBeCloseTo(ref, 10);
    } else {
      expect(result.load).toBeCloseTo(expected, 10);
    }
  });

  it('uses the default empty context when omitted', () => {
    expect(sessionLoad(makeWorkout({ rpe: 5 }))).toEqual({ load: 90, method: 'rpe' });
    expect(sessionLoad(makeWorkout({ load: 12 }))).toEqual({ load: 12, method: 'provided' });
  });

  it('never counts a real session as nothing', () => {
    const run = { durationS: 3600, sport: 'run' as const };
    const estimated = sessionLoad(makeWorkout(run), context);
    expect(estimated.method).toBe('estimate');
    expect(estimated.load).toBeCloseTo(60 * 0.6 * 0.64 * Math.exp(1.92 * 0.6), 10);
    // A bad average at or below resting, and a source's own 0, both fall through.
    expect(sessionLoad(makeWorkout({ ...run, avgHr: 45 }), context)).toEqual(estimated);
    expect(sessionLoad(makeWorkout({ ...run, load: 0 }), context)).toEqual(estimated);
  });

  it('weighs zone seconds like TRIMP at each zone midpoint', () => {
    const zoned = makeWorkout({ durationS: 3600, hrZoneSeconds: [0, 0, 0, 3600, 0] });
    const result = sessionLoad(zoned);
    expect(result.method).toBe('zones');
    expect(result.load).toBeCloseTo(60 * 0.85 * 0.64 * Math.exp(1.92 * 0.85), 10);
    const sparse = makeWorkout({ durationS: 3600, hrZoneSeconds: [0, 0, 0, 60, 0] });
    expect(sessionLoad(sparse).method).toBe('estimate');
  });

  it('keeps one hour of each method on a comparable scale', () => {
    const hour = { durationS: 3600 };
    const loads = [
      sessionLoad(makeWorkout({ ...hour, avgHr: 160 }), context).load,
      sessionLoad(makeWorkout({ ...hour, rpe: 7 }), context).load,
      sessionLoad(makeWorkout({ ...hour, hrZoneSeconds: [0, 0, 3600, 0, 0] }), context).load,
      sessionLoad(makeWorkout(hour), context).load,
    ];
    expect(Math.max(...loads) / Math.min(...loads)).toBeLessThan(2.5);
  });

  it("ignores WHOOP's strain, which is not a load", () => {
    const whoop = makeWorkout({ source: 'whoop', load: 15, avgHr: 150 });
    expect(sessionLoad(whoop, context).method).toBe('trimp');
  });

  it('rejects invalid loads and heart-rate bounds', () => {
    expect(() => sessionLoad(makeWorkout({ load: -1 }))).toThrow(RangeError);
    expect(() => sessionLoad(makeWorkout({ durationS: -1 }))).toThrow(RangeError);
    expect(() => sessionLoad(makeWorkout({ avgHr: 150 }), { maxHr: 50, restingHr: 50 })).toThrow(
      RangeError,
    );
  });
});
