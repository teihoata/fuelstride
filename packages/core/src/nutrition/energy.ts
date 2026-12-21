import type { Profile } from '../schemas/identity.js';
import type { Sport } from '../schemas/health.js';
import type { WorkoutIntensity } from '../schemas/training.js';
import { KJ_PER_KCAL } from '../units/conversions.js';
import { resolveProfile } from './profile.js';
import { effectiveIntensity, resolveDaySessions } from './sessions.js';
import type { NutritionDay, ResolvedSession } from './types.js';
import { requireNonNegativeNumber, requirePositiveNumber } from './validation.js';

/**
 * Resting metabolic rate in kcal/day from the Mifflin-St Jeor equation:
 *
 *   men:   10 × weightKg + 6.25 × heightCm − 5 × age + 5
 *   women: 10 × weightKg + 6.25 × heightCm − 5 × age − 161
 *
 * For an unspecified sex the mean of the two constants (+5 and −161) is used.
 *
 * Source: Mifflin MD, St Jeor ST, Hill LA, et al. A new predictive equation
 * for resting energy expenditure in healthy individuals. Am J Clin Nutr.
 * 1990;51(2):241–247.
 */
function restingKcal(profile: Profile, date: string): number {
  const metrics = resolveProfile(profile, date);
  const sexConstant = metrics.sex === 'male' ? 5 : metrics.sex === 'female' ? -161 : (5 - 161) / 2;
  return 10 * metrics.weightKg + 6.25 * metrics.heightCm - 5 * metrics.age + sexConstant;
}

/** Resting energy expenditure in kilojoules (Mifflin-St Jeor, adult). */
export function restingEnergyKj(profile: Profile, date: string): number {
  return restingKcal(profile, date) * KJ_PER_KCAL;
}

/**
 * Non-exercise activity thermogenesis (NEAT) for ordinary daily living,
 * estimated at 30% of resting energy. Combined with planned training this
 * corresponds to a physical activity level of roughly 1.4–1.7
 * (FAO/WHO/UNU 2004, Human Energy Requirements, PAL categories).
 */
export function nonExerciseEnergyKj(restingKj: number): number {
  requireNonNegativeNumber(restingKj, 'restingKj');
  return restingKj * 0.3;
}

/**
 * Metabolic equivalents (MET) for a moderate (steady) session of each sport.
 * Values are drawn from the Compendium of Physical Activities (Ainsworth BE
 * et al., 2011) and rounded to the common ranges used in exercise
 * prescription (ACSM's Guidelines for Exercise Testing and Prescription).
 */
const MODERATE_MET_BY_SPORT: Record<Sport, number> = {
  run: 9,
  trail_run: 9.5,
  ride: 7.5,
  virtual_ride: 7.5,
  swim: 8,
  open_water_swim: 8,
  walk: 3.5,
  hike: 6,
  row: 7,
  strength: 5,
  yoga: 2.5,
  pilates: 3,
  hiit: 8,
  ski: 7,
  paddle: 6,
  team_sport: 7,
  other: 5,
};

/** Multipliers applied to moderate MET values for each intensity band. */
const INTENSITY_MET_FACTOR: Record<WorkoutIntensity, number> = {
  recovery: 0.5,
  easy: 0.75,
  steady: 1,
  tempo: 1.2,
  threshold: 1.3,
  vo2: 1.5,
  strength: 1,
};

/**
 * Estimate the energy cost of one session in kilojoules.
 *
 * If the device recorded `energyKJ` that value is used unchanged. Otherwise
 * the ACSM metabolic equation is used:
 *
 *   kcal/min = MET × 3.5 × weightKg / 200
 *
 * (1 MET is about 3.5 ml O2/kg/min; 1 L O2 releases about 5 kcal.)
 */
export function sessionEnergyKj(session: ResolvedSession, weightKg: number): number {
  const weight = requirePositiveNumber(weightKg, 'weightKg');
  if (session.energyKJ !== undefined) {
    return requireNonNegativeNumber(session.energyKJ, 'workout.energyKJ');
  }
  const durationMin = requireNonNegativeNumber(session.durationMin, 'session.durationMin');
  const met =
    MODERATE_MET_BY_SPORT[session.sport] * INTENSITY_MET_FACTOR[effectiveIntensity(session)];
  const kcalPerMinute = (met * 3.5 * weight) / 200;
  return kcalPerMinute * durationMin * KJ_PER_KCAL;
}

/** Total planned or completed training energy for a day, in kilojoules. */
export function trainingEnergyKj(day: NutritionDay, weightKg: number): number {
  const weight = requirePositiveNumber(weightKg, 'weightKg');
  return resolveDaySessions(day).reduce(
    (total, session) => total + sessionEnergyKj(session, weight),
    0,
  );
}

export interface EnergyExpenditure {
  restingKJ: number;
  nonExerciseKJ: number;
  trainingKJ: number;
  totalKJ: number;
}

/**
 * Daily energy expenditure from resting energy, non-exercise activity and the
 * day's planned or completed training (before any goal adjustment).
 */
export function dailyEnergy(profile: Profile, day: NutritionDay): EnergyExpenditure {
  const metrics = resolveProfile(profile, day.date);
  const restingKJ = restingEnergyKj(profile, day.date);
  const nonExerciseKJ = nonExerciseEnergyKj(restingKJ);
  const trainingKJ = trainingEnergyKj(day, metrics.weightKg);
  return {
    restingKJ,
    nonExerciseKJ,
    trainingKJ,
    totalKJ: restingKJ + nonExerciseKJ + trainingKJ,
  };
}
