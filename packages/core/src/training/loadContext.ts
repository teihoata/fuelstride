import type { MetricSample, Workout } from '../schemas/health.js';
import type { Sex } from '../schemas/identity.js';
import type { SessionLoadContext } from './load.js';

/**
 * A person's heart-rate limits for session load, worked out from their own
 * records. Callers pass only records they are allowed to use: whatever is
 * derived here carries those sources into the load figures.
 *
 * Resting heart rate is the median of `resting_hr` samples from the last 90
 * days (30 to 110 bpm), or {@link DEFAULT_RESTING_HR}.
 *
 * Maximum heart rate is the higher of an age estimate, 208 - 0.7 * age
 * (Tanaka, Monahan & Seals, 2001), and the highest believable recorded workout
 * maximum of the last 365 days. Sensors spike, so a value more than
 * {@link SPIKE_MARGIN_BPM} above the estimate is ignored, and with three or
 * more values the single highest is dropped. Without a birth year the age is
 * taken as {@link DEFAULT_AGE_YEARS}, with a wider margin.
 */

export const RESTING_HR_WINDOW_DAYS = 90;
export const MAX_HR_WINDOW_DAYS = 365;
export const DEFAULT_RESTING_HR = 60;
export const DEFAULT_AGE_YEARS = 40;
export const SPIKE_MARGIN_BPM = 25;
/** The margin without a birth year, when the true maximum may be a young person's. */
export const UNKNOWN_AGE_SPIKE_MARGIN_BPM = 35;

const DAY_MS = 86_400_000;

export interface LoadContextInput {
  workouts: readonly Workout[];
  samples: readonly MetricSample[];
  birthYear?: number | undefined;
  sex?: Sex | undefined;
  ftpW?: number | undefined;
  /** The moment the figures are worked out. */
  now: Date;
}

function median(values: readonly number[]): number | undefined {
  if (values.length === 0) return undefined;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const upper = sorted[middle] ?? 0;
  return sorted.length % 2 === 1 ? upper : ((sorted[middle - 1] ?? 0) + upper) / 2;
}

export function deriveLoadContext(input: LoadContextInput): SessionLoadContext {
  const nowMs = input.now.getTime();
  const within = (instant: string, days: number) => Date.parse(instant) >= nowMs - days * DAY_MS;

  const resting = input.samples
    .filter(
      (sample) =>
        sample.type === 'resting_hr' &&
        sample.value >= 30 &&
        sample.value <= 110 &&
        within(sample.startTime, RESTING_HR_WINDOW_DAYS),
    )
    .map((sample) => sample.value);

  const age =
    input.birthYear === undefined ? undefined : input.now.getUTCFullYear() - input.birthYear;
  const estimate = 208 - 0.7 * (age ?? DEFAULT_AGE_YEARS);
  const ceiling = estimate + (age === undefined ? UNKNOWN_AGE_SPIKE_MARGIN_BPM : SPIKE_MARGIN_BPM);
  const recorded = input.workouts
    .filter((workout) => within(workout.startTime, MAX_HR_WINDOW_DAYS))
    .map((workout) => workout.maxHr)
    .filter((value): value is number => value !== undefined && value <= ceiling)
    .sort((a, b) => b - a);
  const observed = (recorded.length >= 3 ? recorded[1] : recorded[0]) ?? 0;

  return {
    restingHr: median(resting) ?? DEFAULT_RESTING_HR,
    maxHr: Math.max(estimate, observed),
    ...(input.sex === undefined ? {} : { sex: input.sex }),
    ...(input.ftpW === undefined ? {} : { ftpW: input.ftpW }),
  };
}
