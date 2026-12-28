import { describe, expect, it } from 'vitest';

import { ReadinessSchema } from '../src/schemas/health.js';
import { DEFAULT_SLEEP_NEED_S, readiness, type ReadinessDay } from '../src/training/index.js';
import { accepts } from './helpers.js';
import { addDays } from '../src/training/index.js';

const TARGET = '2026-12-20';

function historyDays(
  count: number,
  target: string,
  overrides: Partial<ReadinessDay> = {},
): ReadinessDay[] {
  const days: ReadinessDay[] = [];
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    days.push({ date: addDays(target, -offset), ...overrides });
  }
  return days;
}

function contributions(result: ReturnType<typeof readiness>): Record<string, number> {
  if (result.status !== 'ok') return {};
  return Object.fromEntries(result.drivers.map((driver) => [driver.key, driver.contribution]));
}

describe('readiness', () => {
  it.each([
    ['empty history', []],
    ['six days of data', historyDays(6, TARGET, { hrvMs: 50, load: 10 })],
    [
      'seven days where the last has no data',
      [...historyDays(6, addDays(TARGET, -1), { load: 10 }), { date: TARGET }],
    ],
  ] as const)('returns insufficient_data for %s', (_name, history) => {
    const result = readiness({ date: TARGET, history });
    expect(result).toEqual({ status: 'insufficient_data' });
    accepts(ReadinessSchema, result);
  });

  it('counts each kind of data day toward the seven-day minimum', () => {
    const kinds: Partial<ReadinessDay>[] = [
      { hrvMs: 50 },
      { restingHr: 55 },
      { sleepS: 28_800 },
      { load: 20 },
      { hrvMs: 0 },
      { sleepS: 0 },
      { restingHr: 50 },
    ];
    const history = kinds.map((values, index) => ({
      date: addDays(TARGET, -(6 - index)),
      ...values,
    }));
    expect(readiness({ date: TARGET, history }).status).toBe('ok');
  });

  it('scores a neutral day from the weighted drivers and sums to the score', () => {
    const history = historyDays(7, TARGET, {
      hrvMs: 50,
      restingHr: 50,
      sleepS: 28_800,
      load: 0,
    });
    const result = readiness({ date: TARGET, history });
    expect(result).toEqual({
      status: 'ok',
      score: 70,
      drivers: [
        { key: 'hrv', contribution: 18 },
        { key: 'resting_hr', contribution: 12 },
        { key: 'sleep', contribution: 24 },
        { key: 'load', contribution: 16 },
      ],
    });
    accepts(ReadinessSchema, result);
  });

  it('scores an average day with enough sleep 62, above the halfway mark', () => {
    // Steady load for long enough that the acute and chronic averages agree.
    const history = historyDays(365, TARGET, {
      hrvMs: 50,
      restingHr: 50,
      sleepS: DEFAULT_SLEEP_NEED_S,
      load: 100,
    });
    expect(readiness({ date: TARGET, history })).toMatchObject({ status: 'ok', score: 62 });
  });

  it('raises or lowers each driver against its baseline', () => {
    const goodHistory = historyDays(6, addDays(TARGET, -1), {
      hrvMs: 50,
      restingHr: 60,
      sleepS: 28_800,
      load: 0,
    });
    goodHistory.push({
      date: TARGET,
      hrvMs: 60,
      restingHr: 54,
      sleepS: 36_000,
      load: 100,
    });
    const good = readiness({ date: TARGET, history: goodHistory });
    expect(good).toEqual({
      status: 'ok',
      score: 92,
      drivers: [
        { key: 'hrv', contribution: 36 },
        { key: 'resting_hr', contribution: 24 },
        { key: 'sleep', contribution: 24 },
        { key: 'load', contribution: 8 },
      ],
    });

    const poorHistory = historyDays(6, addDays(TARGET, -1), {
      hrvMs: 50,
      restingHr: 50,
      sleepS: 28_800,
      load: 0,
    });
    poorHistory.push({ date: TARGET, hrvMs: 40, restingHr: 55, sleepS: 14_400, load: 0 });
    const poor = readiness({ date: TARGET, history: poorHistory });
    expect(poor).toEqual({
      status: 'ok',
      score: 28,
      drivers: [
        { key: 'hrv', contribution: 0 },
        { key: 'resting_hr', contribution: 0 },
        { key: 'sleep', contribution: 12 },
        { key: 'load', contribution: 16 },
      ],
    });
  });

  it('uses neutral sub-scores for missing current values or baselines', () => {
    const missingToday = readiness({
      date: TARGET,
      history: historyDays(7, addDays(TARGET, -1), {
        hrvMs: 50,
        restingHr: 50,
        sleepS: 28_800,
        load: 0,
      }),
    });
    expect(missingToday).toEqual({
      status: 'ok',
      score: 58,
      drivers: [
        { key: 'hrv', contribution: 18 },
        { key: 'resting_hr', contribution: 12 },
        { key: 'sleep', contribution: 12 },
        { key: 'load', contribution: 16 },
      ],
    });

    const loadOnly = historyDays(7, TARGET, { load: 100 });
    const onlyLoad = readiness({ date: TARGET, history: loadOnly });
    expect(onlyLoad.status).toBe('ok');
    expect(contributions(onlyLoad)).toEqual({
      hrv: 18,
      resting_hr: 12,
      sleep: 12,
      load: 8,
    });
  });

  it('uses only the 28 days before the target as the baseline', () => {
    const history: ReadinessDay[] = [];
    const windowStart = addDays(TARGET, -28);
    history.push({ date: addDays(TARGET, -29), hrvMs: 1000 });
    for (let offset = 28; offset >= 2; offset -= 1) {
      history.push({ date: addDays(TARGET, -offset), hrvMs: 50, restingHr: 50 });
    }
    expect(addDays(TARGET, -28)).toBe(windowStart);
    history.push({ date: addDays(TARGET, -1), hrvMs: 50, restingHr: 50, sleepS: 28_800 });
    history.push({
      date: TARGET,
      hrvMs: 60,
      restingHr: 50,
      sleepS: 28_800,
    });
    const result = readiness({ date: TARGET, history });
    expect(contributions(result).hrv).toBe(36);
  });

  it('supports a custom sleep need and clamps oversleep', () => {
    const history = historyDays(7, TARGET, { sleepS: 25_200, load: 0 });
    const withNeed = readiness({ date: TARGET, history, sleepNeedS: 25_200 });
    expect(contributions(withNeed).sleep).toBe(24);
    const oversleep = historyDays(7, TARGET, { sleepS: 40_000, load: 0 });
    expect(contributions(readiness({ date: TARGET, history: oversleep })).sleep).toBe(24);
    expect(DEFAULT_SLEEP_NEED_S).toBe(28_800);
  });

  it('scores a heavy recent load day at zero load contribution and steady load at half', () => {
    const heavy = historyDays(30, addDays(TARGET, -1), {
      hrvMs: 50,
      restingHr: 50,
      sleepS: 28_800,
      load: 100,
    });
    heavy.push({ date: TARGET, hrvMs: 50, restingHr: 50, sleepS: 28_800, load: 1000 });
    expect(contributions(readiness({ date: TARGET, history: heavy })).load).toBe(0);

    const steady = historyDays(200, TARGET, { load: 100 });
    const steadyLoad = contributions(readiness({ date: TARGET, history: steady })).load;
    expect(steadyLoad).toBeGreaterThanOrEqual(7);
    expect(steadyLoad).toBeLessThanOrEqual(9);
  });

  it('ignores future entries and lets a repeated date replace the earlier entry', () => {
    const history = historyDays(7, TARGET, {
      hrvMs: 50,
      restingHr: 50,
      sleepS: 28_800,
      load: 0,
    });
    history.push({ date: addDays(TARGET, 1), hrvMs: 500 });
    history.push({ date: TARGET, hrvMs: 60, restingHr: 50, sleepS: 28_800, load: 0 });
    const result = readiness({ date: TARGET, history });
    expect(contributions(result).hrv).toBe(36);
  });

  it('validates the date and sleep need', () => {
    expect(() => readiness({ date: '2026-02-30', history: [] })).toThrow(RangeError);
    expect(() => readiness({ date: TARGET, history: [], sleepNeedS: 0 })).toThrow(RangeError);
    expect(() => readiness({ date: TARGET, history: [], sleepNeedS: Number.NaN })).toThrow(
      RangeError,
    );
  });
});
