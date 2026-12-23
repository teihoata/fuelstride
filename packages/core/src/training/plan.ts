import type { Goal } from '../schemas/identity.js';
import type { PlannedWorkout, TrainingPlan, WorkoutIntensity } from '../schemas/training.js';
import { trailingWeekLoad, type DailyLoad } from './analytics.js';
import { addDays, daysBetween, weekdayMondayZero } from './dates.js';

/**
 * Deterministic checks on a generated training plan (docs/ARCHITECTURE.md §6).
 *
 * Rules:
 * - Weekly load ramp: a week's `plannedLoad` may rise by at most 10% over the
 *   previous week's load, or 15% when the previous week's load is below the low
 *   base of 100 load units. Week 0 is compared with the trailing 7 days of
 *   history before `plan.startDate` when that history exists; later weeks are
 *   compared with the previous plan week. A previous load of 0 skips the check.
 * - Rest: each week (7 days from `startDate` + 7 × week position) must leave at
 *   least one day with no active planned workout.
 * - Availability: a week has no more distinct training days than
 *   `goal.availability.daysPerWeek`, and each calendar day's total
 *   `durationMin` is at most `goal.availability.minutesPerDay[weekday]`.
 *   Weekdays use Monday = 0 through Sunday = 6, matching JS/ISO weeks.
 * - No hard sessions back to back: tempo, threshold and vo2 sessions may not
 *   fall on adjacent calendar days.
 * - Taper before an event: when `goal.kind === 'event'` and `targetDate` falls
 *   within the plan, the event week's `plannedLoad` must be at most 80% of the
 *   highest earlier plan week (or the trailing history week when the event is
 *   in week 0).
 *
 * Planned workouts with status `skipped` or `moved` are ignored. Weeks are
 * evaluated in array order; `week` in a violation is the position in
 * `plan.weeks` (0-based).
 */

export const LOW_BASE_WEEKLY_LOAD = 100;
export const LOW_BASE_RAMP_PCT = 15;
export const STANDARD_RAMP_PCT = 10;
export const TAPER_MAX_LOAD_FRACTION = 0.8;
export const HARD_INTENSITIES: readonly WorkoutIntensity[] = ['tempo', 'threshold', 'vo2'];
const HARD_INTENSITY_SET = new Set<WorkoutIntensity>(HARD_INTENSITIES);
const EPSILON = 1e-9;

export type TrainingPlanViolation =
  | {
      code: 'weekly_load_ramp';
      week: number;
      previousLoad: number;
      plannedLoad: number;
      allowedPct: number;
      allowedLoad: number;
    }
  | { code: 'no_rest_day'; week: number }
  | {
      code: 'availability_days_exceeded';
      week: number;
      plannedDays: number;
      allowedDays: number;
    }
  | {
      code: 'availability_minutes_exceeded';
      date: string;
      weekday: number;
      plannedMinutes: number;
      allowedMinutes: number;
    }
  | {
      code: 'hard_sessions_back_to_back';
      dates: [string, string];
      workoutIds: [string, string];
    }
  | {
      code: 'taper_missing';
      eventDate: string;
      week: number;
      plannedLoad: number;
      peakLoad: number;
      allowedLoad: number;
    };

function isActive(workout: PlannedWorkout): boolean {
  return workout.status !== 'skipped' && workout.status !== 'moved';
}

/**
 * The week a plan builds on: the last seven days, or the average week of the
 * last four when that is higher, so one light week does not hold a plan down.
 */
function baseWeeklyLoad(history: readonly DailyLoad[], startDate: string): number | undefined {
  const lastWeek = trailingWeekLoad(history, startDate);
  if (lastWeek.days === 0) return undefined;
  const from = addDays(startDate, -28);
  const recent = history.filter((day) => day.date >= from && day.date < startDate);
  const average = (recent.reduce((total, day) => total + day.load, 0) / recent.length) * 7;
  return Math.max(lastWeek.load, recent.length >= 28 ? average : 0);
}

function checkRamp(plan: TrainingPlan, history: readonly DailyLoad[]): TrainingPlanViolation[] {
  const violations: TrainingPlanViolation[] = [];
  let previousLoad: number | undefined;
  previousLoad = baseWeeklyLoad(history, plan.startDate);

  plan.weeks.forEach((week, position) => {
    if (previousLoad !== undefined && previousLoad > 0) {
      const allowedPct =
        previousLoad < LOW_BASE_WEEKLY_LOAD ? LOW_BASE_RAMP_PCT : STANDARD_RAMP_PCT;
      const allowedLoad = (previousLoad * (100 + allowedPct)) / 100;
      if (week.plannedLoad > allowedLoad + EPSILON) {
        violations.push({
          code: 'weekly_load_ramp',
          week: position,
          previousLoad,
          plannedLoad: week.plannedLoad,
          allowedPct,
          allowedLoad,
        });
      }
    }
    previousLoad = week.plannedLoad;
  });
  return violations;
}

function checkWeeks(plan: TrainingPlan, goal: Goal): TrainingPlanViolation[] {
  const violations: TrainingPlanViolation[] = [];
  plan.weeks.forEach((week, position) => {
    const active = week.days.filter(isActive);
    const weekStart = addDays(plan.startDate, position * 7);
    const weekDates = new Set(active.map((workout) => workout.date));
    let hasRestDay = false;
    for (let offset = 0; offset < 7; offset += 1) {
      if (!weekDates.has(addDays(weekStart, offset))) {
        hasRestDay = true;
        break;
      }
    }
    if (!hasRestDay) {
      violations.push({ code: 'no_rest_day', week: position });
    }

    if (weekDates.size > goal.availability.daysPerWeek) {
      violations.push({
        code: 'availability_days_exceeded',
        week: position,
        plannedDays: weekDates.size,
        allowedDays: goal.availability.daysPerWeek,
      });
    }
  });

  const minutesByDate = new Map<string, number>();
  for (const week of plan.weeks) {
    for (const workout of week.days) {
      if (!isActive(workout)) continue;
      minutesByDate.set(workout.date, (minutesByDate.get(workout.date) ?? 0) + workout.durationMin);
    }
  }
  for (const date of [...minutesByDate.keys()].sort()) {
    const plannedMinutes = minutesByDate.get(date) ?? 0;
    const weekday = weekdayMondayZero(date);
    const allowedMinutes = goal.availability.minutesPerDay[weekday] ?? 0;
    if (plannedMinutes > allowedMinutes + EPSILON) {
      violations.push({
        code: 'availability_minutes_exceeded',
        date,
        weekday,
        plannedMinutes,
        allowedMinutes,
      });
    }
  }
  return violations;
}

function checkHardSessions(plan: TrainingPlan): TrainingPlanViolation[] {
  const hardByDate = new Map<string, string[]>();
  for (const week of plan.weeks) {
    for (const workout of week.days) {
      if (!isActive(workout) || !HARD_INTENSITY_SET.has(workout.intensity)) continue;
      const ids = hardByDate.get(workout.date) ?? [];
      ids.push(workout.id);
      hardByDate.set(workout.date, ids);
    }
  }
  const violations: TrainingPlanViolation[] = [];
  const dates = [...hardByDate.keys()].sort();
  for (const date of dates) {
    const previousDate = addDays(date, -1);
    const previousIds = hardByDate.get(previousDate);
    const currentIds = hardByDate.get(date);
    if (!previousIds || !currentIds) continue;
    const previousId = [...previousIds].sort()[0];
    const currentId = [...currentIds].sort()[0];
    if (previousId === undefined || currentId === undefined) continue;
    violations.push({
      code: 'hard_sessions_back_to_back',
      dates: [previousDate, date],
      workoutIds: [previousId, currentId],
    });
  }
  return violations;
}

function checkTaper(
  plan: TrainingPlan,
  goal: Goal,
  history: readonly DailyLoad[],
): TrainingPlanViolation[] {
  if (goal.kind !== 'event' || goal.targetDate === undefined) return [];
  const days = daysBetween(plan.startDate, goal.targetDate);
  if (days < 0 || days >= plan.weeks.length * 7) return [];
  const eventWeek = Math.floor(days / 7);

  let peakLoad = 0;
  for (let position = 0; position < eventWeek; position += 1) {
    const week = plan.weeks[position];
    if (week && week.plannedLoad > peakLoad) peakLoad = week.plannedLoad;
  }
  if (eventWeek === 0) peakLoad = baseWeeklyLoad(history, plan.startDate) ?? 0;
  if (peakLoad <= 0) return [];

  const eventWeekPlan = plan.weeks[eventWeek];
  if (!eventWeekPlan) return [];
  const allowedLoad = peakLoad * TAPER_MAX_LOAD_FRACTION;
  if (eventWeekPlan.plannedLoad <= allowedLoad + EPSILON) return [];
  return [
    {
      code: 'taper_missing',
      eventDate: goal.targetDate,
      week: eventWeek,
      plannedLoad: eventWeekPlan.plannedLoad,
      peakLoad,
      allowedLoad,
    },
  ];
}

/**
 * Validate a training plan against a goal and daily load history. Returns all
 * typed violations (an empty list means the plan passes).
 */
export function validateTrainingPlan(
  plan: TrainingPlan,
  goal: Goal,
  history: readonly DailyLoad[] = [],
): TrainingPlanViolation[] {
  return [
    ...checkRamp(plan, history),
    ...checkWeeks(plan, goal),
    ...checkHardSessions(plan),
    ...checkTaper(plan, goal, history),
  ];
}
