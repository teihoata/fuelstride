/**
 * Which days a planned session may be moved to (docs/DECISIONS.md D-55).
 *
 * A session stays inside its own plan week (7 days from `startDate` + 7 × week position), so the
 * week's `plannedLoad` is still right afterwards.
 */
import type { PlannedWorkout, TrainingPlan } from '../schemas/training.js';
import { addDays, eachLocalDate } from './dates.js';
import { HARD_INTENSITIES } from './plan.js';

export interface MoveOptions {
  /** The days the session may be moved to, soonest first. */
  dates: string[];
  /** Why there is no day to move to; only set when `dates` is empty. */
  message?: string;
}

/** A session that still takes up its day. */
function takesDay(workout: PlannedWorkout): boolean {
  return workout.status === 'planned' || workout.status === 'done';
}

function isHard(workout: PlannedWorkout): boolean {
  return HARD_INTENSITIES.includes(workout.intensity);
}

/** The position of the plan week holding the session, or undefined when the plan lacks it. */
function weekOf(plan: TrainingPlan, workoutId: string): number | undefined {
  const position = plan.weeks.findIndex((week) => week.days.some((day) => day.id === workoutId));
  return position === -1 ? undefined : position;
}

export function moveOptions(plan: TrainingPlan, workoutId: string, today: string): MoveOptions {
  const position = weekOf(plan, workoutId);
  const workout = plan.weeks.flatMap((week) => week.days).find((day) => day.id === workoutId);
  if (position === undefined || workout === undefined) {
    return { dates: [], message: 'This session is not in the plan.' };
  }
  if (workout.status !== 'planned' || workout.completedWorkoutId !== undefined) {
    return { dates: [], message: 'Only a session still to come can be moved.' };
  }
  const weekStart = addDays(plan.startDate, position * 7);
  const weekDates = eachLocalDate(weekStart, addDays(weekStart, 6));
  const others = plan.weeks
    .flatMap((week) => week.days)
    .filter((day) => day.id !== workoutId && takesDay(day));
  const taken = new Set(others.map((day) => day.date));
  const hardDays = new Set(others.filter(isHard).map((day) => day.date));
  const dates = weekDates.filter((date) => {
    if (date < today || date === workout.date || taken.has(date)) return false;
    if (isHard(workout) && (hardDays.has(addDays(date, -1)) || hardDays.has(addDays(date, 1)))) {
      return false;
    }
    // Every plan week keeps at least one day without a session.
    return weekDates.some((day) => day !== date && !taken.has(day));
  });
  if (dates.length > 0) return { dates };
  return { dates, message: 'No other day in this plan week is free for this session.' };
}

/**
 * Whether a session may go back to `previousDate`, the day it was moved from. Undo restores the
 * plan as it was, so a day now in the past is fine; a day another session has since been moved to
 * is not.
 */
export function canUndoMove(
  plan: TrainingPlan,
  workoutId: string,
  previousDate: string,
  movedOnto: ReadonlySet<string>,
): boolean {
  const workout = plan.weeks.flatMap((week) => week.days).find((day) => day.id === workoutId);
  if (workout?.status !== 'planned' || workout.completedWorkoutId !== undefined) return false;
  return !plan.weeks
    .flatMap((week) => week.days)
    .some(
      (day) =>
        day.id !== workoutId && takesDay(day) && day.date === previousDate && movedOnto.has(day.id),
    );
}
