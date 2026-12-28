import type { Readiness, ReadinessDriver } from '../schemas/health.js';
import { LocalDate } from '../schemas/primitives.js';
import {
  ACUTE_LOAD_DAYS,
  CHRONIC_LOAD_DAYS,
  acuteChronicRatio,
  exponentiallyWeightedLoad,
} from './analytics.js';
import { addDays, eachLocalDate } from './dates.js';

/**
 * Readiness score (0–100).
 *
 * Four drivers are scored against a personal baseline and weighted so the
 * maximum contributions sum to 100:
 *
 *   HRV (36)         current HRV / mean HRV over the previous 28 days
 *                    sub-score = clamp01(0.5 + (ratio - 1) * 2.5)
 *   resting HR (24)  (baseline - current) / baseline over the previous 28 days
 *                    sub-score = clamp01(0.5 + relativeDrop * 5)
 *   sleep (24)       last night's sleep / sleep need (default 8 hours)
 *                    sub-score = clamp01(sleepS / sleepNeedS)
 *   load (16)        acute (7-day EWMA) / chronic (42-day EWMA) ratio
 *                    sub-score = clamp01(0.5 + (1 - acwr) * 1.25)
 *
 * A ratio of 1 for HRV or resting HR (at baseline) or for load (steady) gives a
 * neutral sub-score of 0.5. Sleep is measured against need, not a baseline, so
 * meeting the need earns it in full: an average day with enough sleep scores 62.
 * A missing current value, or a missing baseline, uses the neutral 0.5
 * sub-score. When chronic load is zero (no
 * recorded training), the load sub-score is 1. Each driver's contribution is
 * rounded to a whole point and the score is their clamped sum.
 *
 * The 28-day baseline uses the 28 calendar days before the scored date. Days
 * with data are those with HRV, resting heart rate, sleep or a load above zero;
 * fewer than 7 such days up to the scored date returns `insufficient_data`.
 */

export interface ReadinessDay {
  date: string;
  hrvMs?: number;
  restingHr?: number;
  sleepS?: number;
  load?: number;
}

export interface ReadinessInput {
  /** Local date to score; sleep is attributed to the morning it ends. */
  date: string;
  /** Daily history up to the scored date; earlier days are used for baselines. */
  history: readonly ReadinessDay[];
  /** Sleep need in seconds; defaults to 8 hours (28800 s). */
  sleepNeedS?: number;
}

export const READINESS_MIN_DAYS = 7;
export const READINESS_BASELINE_DAYS = 28;
export const DEFAULT_SLEEP_NEED_S = 28_800;
const LOAD_HISTORY_DAYS = 365;

const WEIGHTS = {
  hrv: 36,
  resting_hr: 24,
  sleep: 24,
  load: 16,
} as const;

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function hasData(day: ReadinessDay): boolean {
  return (
    day.hrvMs !== undefined ||
    day.restingHr !== undefined ||
    day.sleepS !== undefined ||
    (day.load ?? 0) > 0
  );
}

function baselineMean(
  entries: readonly ReadinessDay[],
  start: string,
  end: string,
  pick: (day: ReadinessDay) => number | undefined,
): number | undefined {
  let sum = 0;
  let count = 0;
  for (const entry of entries) {
    if (entry.date < start || entry.date > end) continue;
    const value = pick(entry);
    if (value === undefined || !Number.isFinite(value)) continue;
    sum += value;
    count += 1;
  }
  return count > 0 ? sum / count : undefined;
}

/**
 * Score readiness for one local date from daily history, or return
 * `insufficient_data` when fewer than seven days with data exist up to it.
 */
export function readiness(input: ReadinessInput): Readiness {
  if (!LocalDate.safeParse(input.date).success) {
    throw new RangeError(`Invalid readiness date: ${input.date}`);
  }
  const sleepNeedS = input.sleepNeedS ?? DEFAULT_SLEEP_NEED_S;
  if (!Number.isFinite(sleepNeedS) || sleepNeedS <= 0) {
    throw new RangeError('sleepNeedS must be a finite number greater than zero');
  }

  const byDate = new Map<string, ReadinessDay>();
  for (const day of input.history) {
    if (day.date <= input.date) byDate.set(day.date, day);
  }
  const entries = [...byDate.values()];
  const dataDates = entries.filter(hasData).map((day) => day.date);
  if (dataDates.length < READINESS_MIN_DAYS) {
    return { status: 'insufficient_data' };
  }

  const today = byDate.get(input.date);
  const baselineStart = addDays(input.date, -READINESS_BASELINE_DAYS);
  const baselineEnd = addDays(input.date, -1);

  // HRV: higher than baseline is better.
  const hrvBaseline = baselineMean(entries, baselineStart, baselineEnd, (day) => day.hrvMs);
  let hrvSubScore = 0.5;
  if (today?.hrvMs !== undefined && hrvBaseline !== undefined && hrvBaseline > 0) {
    hrvSubScore = clamp01(0.5 + (today.hrvMs / hrvBaseline - 1) * 2.5);
  }

  // Resting heart rate: lower than baseline is better.
  const rhrBaseline = baselineMean(entries, baselineStart, baselineEnd, (day) => day.restingHr);
  let rhrSubScore = 0.5;
  if (today?.restingHr !== undefined && rhrBaseline !== undefined && rhrBaseline > 0) {
    rhrSubScore = clamp01(0.5 + ((rhrBaseline - today.restingHr) / rhrBaseline) * 5);
  }

  // Sleep: last night's sleep against the sleep need.
  let sleepSubScore = 0.5;
  if (today?.sleepS !== undefined) {
    sleepSubScore = clamp01(today.sleepS / sleepNeedS);
  }

  // Recent load: acute/chronic ratio from a dense daily load series.
  // Older load than a year no longer moves either average, and years of it are slow to walk.
  const yearAgo = addDays(input.date, -LOAD_HISTORY_DAYS);
  const earliest = dataDates.filter((date) => date >= yearAgo).sort()[0];
  let loadSubScore = 0.5;
  if (earliest !== undefined) {
    const dates = eachLocalDate(earliest, input.date);
    const loads = dates.map((date) => byDate.get(date)?.load ?? 0);
    const acuteSeries = exponentiallyWeightedLoad(loads, ACUTE_LOAD_DAYS);
    const chronicSeries = exponentiallyWeightedLoad(loads, CHRONIC_LOAD_DAYS);
    const acute = acuteSeries[acuteSeries.length - 1] ?? 0;
    const chronic = chronicSeries[chronicSeries.length - 1] ?? 0;
    const firstLoad = loads.findIndex((load) => load > 0);
    const acwr = acuteChronicRatio(acute, chronic, loads.length - firstLoad);
    loadSubScore = chronic > 0 ? clamp01(0.5 + (1 - acwr) * 1.25) : 1;
  }

  const contributions: Record<ReadinessDriver['key'], number> = {
    hrv: Math.round(WEIGHTS.hrv * hrvSubScore),
    resting_hr: Math.round(WEIGHTS.resting_hr * rhrSubScore),
    sleep: Math.round(WEIGHTS.sleep * sleepSubScore),
    load: Math.round(WEIGHTS.load * loadSubScore),
  };
  const drivers: ReadinessDriver[] = [
    { key: 'hrv', contribution: contributions.hrv },
    { key: 'resting_hr', contribution: contributions.resting_hr },
    { key: 'sleep', contribution: contributions.sleep },
    { key: 'load', contribution: contributions.load },
  ];
  const score = Math.min(
    100,
    Math.max(
      0,
      drivers.reduce((total, driver) => total + driver.contribution, 0),
    ),
  );

  return { status: 'ok', score, drivers };
}
