import type { Workout } from '../schemas/health.js';
import { addDays, assertTimeZone, eachLocalDate, localDateInTimeZone } from './dates.js';
import { dedupeWorkouts } from './dedupe.js';
import { sessionLoad, type SessionLoadContext } from './load.js';

/**
 * Daily training load and the acute/chronic load model.
 *
 * Daily load is the sum of session loads for workouts starting on that local
 * day. Acute and chronic load are exponentially weighted moving averages with
 * the Banister impulse-response time constants of 7 and 42 days (Banister
 * 1975; Morton, Fitz-Clarke & Banister, 1990). With time constant `N` days:
 *
 *   alpha = 1 - exp(-1 / N)
 *   EWMA_t = EWMA_(t-1) + alpha * (load_t - EWMA_(t-1))
 *
 * starting at 0 before the first day in the series.
 *
 *   acute   = 7-day EWMA (fatigue)
 *   chronic = 42-day EWMA (fitness)
 *   form    = chronic - acute (Training Stress Balance / TSB)
 *   acwr    = acute / chronic
 *
 * The acute-to-chronic ratio uses Gabbett's (2016) "sweet spot" upper bound of
 * 1.3: an ACWR above 1.3 sets `rampingTooFast`. Both averages start at 0, and
 * the 42-day one fills far more slowly, so the ratio of the raw values would
 * flag any steady new history. The ratio divides each average by the share of
 * it that has filled, `1 - exp(-n / N)`, where `n` counts days since the first
 * day with load. When chronic is 0, `acwr` is
 * reported as 0 and `rampingTooFast` is true only if acute load is above 0.
 */

export const ACUTE_LOAD_DAYS = 7;
export const CHRONIC_LOAD_DAYS = 42;
export const DEFAULT_RAMP_THRESHOLD = 1.3;

export interface DailyLoad {
  date: string;
  load: number;
}

export interface LoadDay extends DailyLoad {
  acute: number;
  chronic: number;
  form: number;
  acwr: number;
  rampingTooFast: boolean;
}

export interface DailyLoadOptions extends SessionLoadContext {
  timeZone: string;
  /** First local date to include; defaults to the earliest workout date. */
  from?: string;
  /** Last local date to include; defaults to the latest workout date. */
  to?: string;
  /** ACWR above which `rampingTooFast` is set; defaults to 1.3. */
  rampThreshold?: number;
}

/**
 * Exponentially weighted moving average for a contiguous daily series, with
 * `timeConstantDays` as the decay time constant and an initial value of 0.
 */
export function exponentiallyWeightedLoad(
  dailyLoads: readonly number[],
  timeConstantDays: number,
): number[] {
  if (!Number.isFinite(timeConstantDays) || timeConstantDays <= 0) {
    throw new RangeError('timeConstantDays must be a finite number greater than zero');
  }
  const alpha = 1 - Math.exp(-1 / timeConstantDays);
  let value = 0;
  const result: number[] = [];
  for (const load of dailyLoads) {
    if (!Number.isFinite(load) || load < 0) {
      throw new RangeError('daily loads must be finite numbers of zero or more');
    }
    value += (load - value) * alpha;
    result.push(value);
  }
  return result;
}

/**
 * ACWR from the two averages `days` days after the first load, each corrected
 * for starting at 0. 0 when there is no chronic load.
 */
export function acuteChronicRatio(acute: number, chronic: number, days: number): number {
  if (chronic <= 0) return 0;
  const filled = (timeConstant: number) => 1 - Math.exp(-days / timeConstant);
  return acute / filled(ACUTE_LOAD_DAYS) / (chronic / filled(CHRONIC_LOAD_DAYS));
}

/**
 * Add acute, chronic, form, ACWR and the ramp flag to a contiguous daily load
 * series (one entry per calendar day, oldest first).
 */
export function loadMetricsSeries(
  dailyLoads: readonly DailyLoad[],
  options: { rampThreshold?: number } = {},
): LoadDay[] {
  const threshold = options.rampThreshold ?? DEFAULT_RAMP_THRESHOLD;
  if (!Number.isFinite(threshold) || threshold <= 0) {
    throw new RangeError('rampThreshold must be a finite number greater than zero');
  }
  const acuteSeries = exponentiallyWeightedLoad(
    dailyLoads.map((day) => day.load),
    ACUTE_LOAD_DAYS,
  );
  const chronicSeries = exponentiallyWeightedLoad(
    dailyLoads.map((day) => day.load),
    CHRONIC_LOAD_DAYS,
  );

  const firstLoad = dailyLoads.findIndex((day) => day.load > 0);
  return dailyLoads.map((day, index) => {
    const acute = acuteSeries[index] ?? 0;
    const chronic = chronicSeries[index] ?? 0;
    const acwr = acuteChronicRatio(acute, chronic, index - firstLoad + 1);
    const rampingTooFast = chronic > 0 ? acwr > threshold : acute > 0;
    return {
      date: day.date,
      load: day.load,
      acute,
      chronic,
      form: chronic - acute,
      acwr,
      rampingTooFast,
    };
  });
}

/**
 * Build a dense daily load series for workouts in the user's local time zone,
 * with acute/chronic load and ACWR metrics. Duplicate cross-source workouts
 * are merged first. With no workouts and no `from`/`to`, returns an empty list.
 */
export function dailyLoadSeries(
  workouts: readonly Workout[],
  options: DailyLoadOptions,
): LoadDay[] {
  assertTimeZone(options.timeZone);
  const deduped = dedupeWorkouts(workouts);
  const loadByDate = new Map<string, number>();
  for (const workout of deduped) {
    const date = localDateInTimeZone(workout.startTime, options.timeZone);
    const { load } = sessionLoad(workout, options);
    loadByDate.set(date, (loadByDate.get(date) ?? 0) + load);
  }

  const dataDates = [...loadByDate.keys()].sort();
  const first = options.from ?? dataDates[0];
  const last = options.to ?? dataDates[dataDates.length - 1];
  if (first === undefined || last === undefined) return [];
  if (first > last) {
    throw new RangeError('from must be on or before to');
  }

  const dailyLoads: DailyLoad[] = eachLocalDate(first, last).map((date) => ({
    date,
    load: loadByDate.get(date) ?? 0,
  }));
  return loadMetricsSeries(dailyLoads, {
    ...(options.rampThreshold === undefined ? {} : { rampThreshold: options.rampThreshold }),
  });
}

/** Sum daily loads in the seven calendar days ending the day before `date`. */
export function trailingWeekLoad(
  history: readonly DailyLoad[],
  date: string,
): { load: number; days: number } {
  const start = addDays(date, -7);
  let load = 0;
  let days = 0;
  for (const entry of history) {
    if (entry.date >= start && entry.date < date) {
      load += entry.load;
      days += 1;
    }
  }
  return { load, days };
}
