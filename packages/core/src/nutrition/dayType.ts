import type { DayType } from '../schemas/nutrition.js';
import { effectiveIntensity, resolveDaySessions } from './sessions.js';
import type { NutritionDay } from './types.js';

/** A session this long or longer (90 minutes) makes the day a long day. */
export const LONG_SESSION_MIN = 90;

const HARD_INTENSITIES = new Set(['tempo', 'threshold', 'vo2', 'strength']);

/**
 * Classify a day as rest, easy, hard or long from its planned or completed
 * workouts. Rules, in order:
 *
 * - rest: no sessions (skipped and moved sessions do not count)
 * - long: any session of 90 minutes or more
 * - hard: any session at tempo, threshold, VO2, strength, HIIT, or RPE 7+
 * - easy: any other session
 */
export function determineDayType(day: NutritionDay): DayType {
  const sessions = resolveDaySessions(day);
  if (sessions.length === 0) {
    return 'rest';
  }
  if (sessions.some((session) => session.durationMin >= LONG_SESSION_MIN)) {
    return 'long';
  }
  if (sessions.some((session) => HARD_INTENSITIES.has(effectiveIntensity(session)))) {
    return 'hard';
  }
  return 'easy';
}
