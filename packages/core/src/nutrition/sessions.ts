import type { WorkoutIntensity } from '../schemas/training.js';
import type { NutritionDay, ResolvedSession } from './types.js';
import { requireNonNegativeNumber } from './validation.js';

/**
 * Reduce a day's planned and completed workouts to the sessions that count.
 *
 * Completed workouts are always used. A planned workout is dropped when it was
 * skipped or moved, or when it is marked done and its `completedWorkoutId`
 * already appears in the completed list (so a synced workout is not counted
 * twice). If a plan marks a session done without a completed record, the
 * planned session itself counts.
 */
export function resolveDaySessions(day: NutritionDay): ResolvedSession[] {
  const completed = day.completedWorkouts ?? [];
  const planned = day.plannedWorkouts ?? [];
  const completedIds = new Set(completed.map((workout) => workout.id));
  const sessions: ResolvedSession[] = [];
  for (const workout of completed) {
    sessions.push({
      sport: workout.sport,
      durationMin: requireNonNegativeNumber(workout.durationS, 'completedWorkout.durationS') / 60,
      energyKJ: workout.energyKJ,
      rpe: workout.rpe,
      origin: 'completed',
    });
  }
  for (const workout of planned) {
    if (workout.status === 'skipped' || workout.status === 'moved') {
      continue;
    }
    if (
      workout.status === 'done' &&
      workout.completedWorkoutId !== undefined &&
      completedIds.has(workout.completedWorkoutId)
    ) {
      continue;
    }
    sessions.push({
      sport: workout.sport,
      durationMin: requireNonNegativeNumber(workout.durationMin, 'plannedWorkout.durationMin'),
      intensity: workout.intensity,
      origin: 'planned',
    });
  }
  return sessions;
}

/** Map a 1–10 RPE to an intensity band (RPE 7+ is a hard session). */
export function intensityFromRpe(rpe: number): WorkoutIntensity {
  if (rpe <= 2) {
    return 'recovery';
  }
  if (rpe <= 4) {
    return 'easy';
  }
  if (rpe <= 6) {
    return 'steady';
  }
  if (rpe <= 8) {
    return 'tempo';
  }
  return 'vo2';
}

/**
 * A session's effective intensity. Planned sessions carry it explicitly;
 * completed sessions use RPE when recorded, otherwise sport defaults.
 */
export function effectiveIntensity(session: ResolvedSession): WorkoutIntensity {
  if (session.intensity !== undefined) {
    return session.intensity;
  }
  if (session.rpe !== undefined) {
    return intensityFromRpe(session.rpe);
  }
  if (session.sport === 'hiit') {
    return 'threshold';
  }
  if (session.sport === 'strength') {
    return 'strength';
  }
  return 'steady';
}
