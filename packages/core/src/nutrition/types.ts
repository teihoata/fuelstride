import type { Sport, Workout } from '../schemas/health.js';
import type { PlannedWorkout, WorkoutIntensity } from '../schemas/training.js';

/**
 * One calendar day of planned and/or completed training. Dates are local dates
 * (`YYYY-MM-DD`) in the user's time zone, as in the core schemas.
 */
export interface NutritionDay {
  date: string;
  plannedWorkouts?: readonly PlannedWorkout[];
  completedWorkouts?: readonly Workout[];
}

/** A planned or completed workout reduced to the fields nutrition needs. */
export interface ResolvedSession {
  sport: Sport;
  durationMin: number;
  intensity?: WorkoutIntensity;
  energyKJ?: number;
  rpe?: number;
  origin: 'planned' | 'completed';
}

/** The profile fields the adult energy and macronutrient equations require. */
export interface ResolvedProfile {
  birthYear: number;
  age: number;
  sex: 'female' | 'male' | 'unspecified';
  heightCm: number;
  weightKg: number;
}
