import { describe, expect, it } from 'vitest';

import {
  ACUTE_LOAD_DAYS,
  CHRONIC_LOAD_DAYS,
  dailyLoadSeries,
  exponentiallyWeightedLoad,
  loadMetricsSeries,
  trailingWeekLoad,
} from '../src/training/index.js';
import { addDays } from '../src/training/index.js';
import { makeWorkout, uuid } from './training-helpers.js';

describe('exponentiallyWeightedLoad', () => {
  it('returns an empty series for no days', () => {
    expect(exponentiallyWeightedLoad([], 7)).toEqual([]);
  });

  it('matches the recursive EWMA with time-constant alpha', () => {
    const alpha7 = 1 - Math.exp(-1 / ACUTE_LOAD_DAYS);
    const alpha42 = 1 - Math.exp(-1 / CHRONIC_LOAD_DAYS);
    const values = exponentiallyWeightedLoad([100, 0, 50], 7);
    const day1 = 100 * alpha7;
    const day2 = day1 + (0 - day1) * alpha7;
    const day3 = day2 + (50 - day2) * alpha7;
    expect(values[0]).toBeCloseTo(day1, 10);
    expect(values[1]).toBeCloseTo(day2, 10);
    expect(values[2]).toBeCloseTo(day3, 10);
    expect(exponentiallyWeightedLoad([100], 7)[0]).toBeCloseTo(day1, 10);
    expect(exponentiallyWeightedLoad([100], 42)[0]).toBeCloseTo(100 * alpha42, 10);
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])(
    'rejects time constant %s',
    (timeConstant) => {
      expect(() => exponentiallyWeightedLoad([10], timeConstant)).toThrow(RangeError);
    },
  );

  it.each([-1, Number.NaN, Number.POSITIVE_INFINITY])('rejects invalid daily load %s', (load) => {
    expect(() => exponentiallyWeightedLoad([load], 7)).toThrow(RangeError);
  });
});

describe('loadMetricsSeries', () => {
  it('computes acute, chronic, form, ACWR and the ramp flag', () => {
    const series = loadMetricsSeries(
      [
        { date: '2026-12-19', load: 100 },
        { date: '2026-12-20', load: 0 },
      ],
      { rampThreshold: 2 },
    );
    const alpha7 = 1 - Math.exp(-1 / 7);
    const alpha42 = 1 - Math.exp(-1 / 42);
    const acute1 = 100 * alpha7;
    const chronic1 = 100 * alpha42;
    expect(series[0]).toEqual({
      date: '2026-12-19',
      load: 100,
      acute: acute1,
      chronic: chronic1,
      form: chronic1 - acute1,
      // One day in, both averages hold one day's share, so the corrected ratio is 1.
      acwr: expect.closeTo(1, 10) as number,
      rampingTooFast: false,
    });
    const acute2 = acute1 * (1 - alpha7);
    const chronic2 = chronic1 * (1 - alpha42);
    expect(series[1]?.acute).toBeCloseTo(acute2, 10);
    expect(series[1]?.chronic).toBeCloseTo(chronic2, 10);
    expect(series[1]?.form).toBeCloseTo(chronic2 - acute2, 10);
    expect(series[1]?.acwr).toBeCloseTo(
      acute2 / (1 - Math.exp(-2 / 7)) / (chronic2 / (1 - Math.exp(-2 / 42))),
      10,
    );
  });

  it('does not flag steady training in a short, new history', () => {
    const days = Array.from({ length: 42 }, (_, index) => ({
      date: addDays('2026-11-01', index),
      load: index < 3 ? 0 : 80,
    }));
    for (const day of loadMetricsSeries(days)) expect(day.rampingTooFast).toBe(false);
    expect(loadMetricsSeries(days).at(-1)?.acwr).toBeCloseTo(1, 10);
  });

  it('uses 0 ACWR and no ramp flag when load is absent', () => {
    const series = loadMetricsSeries([{ date: '2026-12-19', load: 0 }]);
    expect(series[0]).toEqual({
      date: '2026-12-19',
      load: 0,
      acute: 0,
      chronic: 0,
      form: 0,
      acwr: 0,
      rampingTooFast: false,
    });
  });

  it('flags the default 1.3 threshold and accepts a custom threshold', () => {
    const days = [10, 10, 10, 10, 10, 10, 10, 200].map((load, index) => ({
      date: addDays('2026-12-01', index),
      load,
    }));
    expect(loadMetricsSeries(days).at(-1)?.rampingTooFast).toBe(true);
    expect(loadMetricsSeries(days, { rampThreshold: 10 }).at(-1)?.rampingTooFast).toBe(false);
  });

  it.each([0, -0.5, Number.NaN, Number.POSITIVE_INFINITY])(
    'rejects ramp threshold %s',
    (rampThreshold) => {
      expect(() => loadMetricsSeries([{ date: '2026-12-19', load: 0 }], { rampThreshold })).toThrow(
        RangeError,
      );
    },
  );
});

describe('dailyLoadSeries', () => {
  it('returns an empty list with no workouts and no range', () => {
    expect(dailyLoadSeries([], { timeZone: 'Pacific/Auckland' })).toEqual([]);
  });

  it('assigns workouts to local days across a time-zone boundary', () => {
    const workouts = [
      makeWorkout({
        id: uuid(101),
        sourceRecordId: 'w1',
        startTime: '2026-12-19T10:30:00Z', // 23:30 on 19/12 in Auckland
        endTime: '2026-12-19T10:40:00Z',
        durationS: 600,
        rpe: 6,
      }),
      makeWorkout({
        id: uuid(102),
        sourceRecordId: 'w2',
        startTime: '2026-12-19T11:30:00Z', // 00:30 on 20/12 in Auckland
        endTime: '2026-12-19T11:40:00Z',
        durationS: 600,
        rpe: 6,
      }),
    ];
    const series = dailyLoadSeries(workouts, { timeZone: 'Pacific/Auckland' });
    expect(series.map((day) => [day.date, day.load])).toEqual([
      ['2026-12-19', 24],
      ['2026-12-20', 24],
    ]);
    expect(series[0]?.acute).toBeGreaterThan(0);
    expect(series[0]?.chronic).toBeGreaterThan(0);
  });

  it('builds a dense series over rest days and explicit from/to dates', () => {
    const workout = makeWorkout({
      id: uuid(103),
      startTime: '2026-12-19T06:00:00Z',
      endTime: '2026-12-19T06:30:00Z',
      durationS: 1800,
      rpe: 4,
    });
    const series = dailyLoadSeries([workout], {
      timeZone: 'UTC',
      from: '2026-12-18',
      to: '2026-12-21',
    });
    expect(series.map((day) => [day.date, day.load])).toEqual([
      ['2026-12-18', 0],
      ['2026-12-19', 48],
      ['2026-12-20', 0],
      ['2026-12-21', 0],
    ]);
    expect(series[0]?.acute).toBe(0);
    expect(series[0]?.rampingTooFast).toBe(false);
  });

  it('counts a cross-source duplicate once', () => {
    const start = '2026-12-20T06:00:00Z';
    const end = '2026-12-20T06:20:00Z';
    const garmin = makeWorkout({
      id: uuid(110),
      source: 'garmin',
      sourceRecordId: 'g1',
      startTime: start,
      endTime: end,
      durationS: 1200,
      rpe: 5,
    });
    const strava = makeWorkout({
      id: uuid(111),
      source: 'strava',
      sourceRecordId: 's1',
      startTime: start,
      endTime: end,
      durationS: 1200,
      rpe: 8,
    });
    const series = dailyLoadSeries([strava, garmin], { timeZone: 'UTC' });
    expect(series).toHaveLength(1);
    expect(series[0]?.load).toBe(40); // garmin's RPE 5 × 20 min × 0.4 wins
  });

  it('computes load with HR, power and provided-load inputs', () => {
    const base = {
      userId: makeWorkout().userId,
      sport: 'run' as const,
      startTime: '2026-12-20T06:00:00Z',
      endTime: '2026-12-20T07:00:00Z',
      durationS: 3600,
    };
    const series = dailyLoadSeries(
      [
        makeWorkout({
          ...base,
          id: uuid(120),
          sourceRecordId: 'hr',
          avgHr: 150,
        }),
      ],
      { timeZone: 'UTC', maxHr: 190, restingHr: 50 },
    );
    expect(series[0]?.load).toBeGreaterThan(50);
    expect(series[0]?.load).toBeLessThan(150);
  });

  it('flags a sustained load increase and settles at a steady ratio', () => {
    const start = new Date('2026-06-01T00:00:00Z');
    const workouts = Array.from({ length: 200 }, (_, index) => {
      const date = new Date(start.getTime() + index * 86_400_000);
      const startTime = date.toISOString();
      return makeWorkout({
        id: uuid(2000 + index),
        sourceRecordId: `day-${String(index)}`,
        startTime,
        endTime: startTime,
        durationS: 0,
        load: 100,
      });
    });
    const steady = dailyLoadSeries(workouts, { timeZone: 'UTC' });
    const last = steady[steady.length - 1];
    expect(last?.acwr).toBeCloseTo(1, 1);
    expect(last?.rampingTooFast).toBe(false);

    const spiked = dailyLoadSeries(
      [
        ...workouts.slice(0, 199),
        makeWorkout({
          id: uuid(9999),
          sourceRecordId: 'spike',
          startTime: addDays('2026-06-01', 199) + 'T00:00:00Z',
          endTime: addDays('2026-06-01', 199) + 'T00:00:00Z',
          durationS: 0,
          load: 1000,
        }),
      ],
      { timeZone: 'UTC' },
    );
    const spikedLast = spiked[spiked.length - 1];
    expect(spikedLast?.rampingTooFast).toBe(true);
    expect(spikedLast?.acwr).toBeGreaterThan(1.3);
  });

  it('validates range, time zone and threshold', () => {
    expect(() =>
      dailyLoadSeries([], { timeZone: 'UTC', from: '2026-12-21', to: '2026-12-20' }),
    ).toThrow(RangeError);
    expect(() => dailyLoadSeries([], { timeZone: 'Not/AZone' })).toThrow(RangeError);
    expect(() =>
      dailyLoadSeries([], {
        timeZone: 'UTC',
        from: '2026-12-20',
        to: '2026-12-20',
        rampThreshold: 0,
      }),
    ).toThrow(RangeError);
  });
});

describe('trailingWeekLoad', () => {
  const history = Array.from({ length: 10 }, (_, index) => ({
    date: `2026-12-${String(index + 1).padStart(2, '0')}`,
    load: (index + 1) * 10,
  }));

  it('sums the seven days before the date, excluding the date itself', () => {
    // 03/12..09/12 are days 3..9 = 30+40+...+90 = 420.
    expect(trailingWeekLoad(history, '2026-12-10')).toEqual({ load: 420, days: 7 });
    expect(trailingWeekLoad(history, '2026-12-01')).toEqual({ load: 0, days: 0 });
    expect(trailingWeekLoad([], '2026-12-10')).toEqual({ load: 0, days: 0 });
  });
});
