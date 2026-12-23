import type { Sport, Workout } from '../schemas/health.js';
import { addDays, localDateInTimeZone } from './dates.js';
import { dedupeWorkouts } from './dedupe.js';

/** What was done in one seven-day block: facts that need no heart rate to read. */
export interface RecentWeek {
  /** First local date of the block. */
  from: string;
  to: string;
  sessions: number;
  minutes: number;
  distanceKm: number;
  longestRunKm: number;
  sports: Sport[];
}

const RUNS: ReadonlySet<Sport> = new Set(['run', 'trail_run']);

function oneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

/** The `weeks` seven-day blocks ending the day before `today`, oldest first. */
export function summariseRecentWeeks(
  workouts: readonly Workout[],
  options: { timeZone: string; today: string; weeks: number },
): RecentWeek[] {
  const dated = dedupeWorkouts(workouts).map((workout) => ({
    workout,
    date: localDateInTimeZone(workout.startTime, options.timeZone),
  }));
  return Array.from({ length: options.weeks }, (_, index) => {
    const from = addDays(options.today, -7 * (options.weeks - index));
    const to = addDays(from, 6);
    const done = dated
      .filter((entry) => entry.date >= from && entry.date <= to)
      .map((entry) => entry.workout);
    const metres = done.reduce((total, workout) => total + (workout.distanceM ?? 0), 0);
    const longestRun = Math.max(
      0,
      ...done.filter((workout) => RUNS.has(workout.sport)).map((w) => w.distanceM ?? 0),
    );
    return {
      from,
      to,
      sessions: done.length,
      minutes: Math.round(done.reduce((total, workout) => total + workout.durationS, 0) / 60),
      distanceKm: oneDecimal(metres / 1000),
      longestRunKm: oneDecimal(longestRun / 1000),
      sports: [...new Set(done.map((workout) => workout.sport))].sort(),
    };
  });
}
