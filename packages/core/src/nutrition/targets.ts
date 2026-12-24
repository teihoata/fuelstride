import type { Goal, GoalKind, Profile, Sex } from '../schemas/identity.js';
import type { DayType, NutritionTargets } from '../schemas/nutrition.js';
import { KJ_PER_KCAL, kjToKcal } from '../units/conversions.js';
import { determineDayType } from './dayType.js';
import { dailyEnergy } from './energy.js';
import { resolveProfile } from './profile.js';
import { resolveDaySessions } from './sessions.js';
import type { NutritionDay } from './types.js';
import { parseLocalDate, requireNonNegativeNumber, requirePositiveNumber } from './validation.js';

/** Metabolizable energy in one kilogram of fat mass: 7700 kcal (32.2 MJ). */
export const ENERGY_KJ_PER_KG_FAT = 7700 * KJ_PER_KCAL;

/** Atwater energy conversion factors (kcal per gram). */
const PROTEIN_KCAL_PER_G = 4;
const CARBS_KCAL_PER_G = 4;
const FAT_KCAL_PER_G = 9;

/** Maximum share of energy that may come from protein when capping large targets. */
const MAX_PROTEIN_ENERGY_SHARE = 0.35;

/**
 * Safe rate of weight loss: at most 1% of body weight per week (0.5–1% is the
 * range recommended for athletes by ISSN and ACSM), capped at 1 kg/week.
 * Weight gain is capped at 0.5 kg/week.
 *
 * Sources: ACSM/AND/DC Joint Position Statement, Nutrition and Athletic
 * Performance (2016); ISSN Position Stand, Diets and Body Composition (2017).
 */
export const MAX_WEIGHT_LOSS_FRACTION_PER_WEEK = 0.01;
export const MAX_WEIGHT_LOSS_KG_PER_WEEK = 1;
export const MAX_WEIGHT_GAIN_KG_PER_WEEK = 0.5;
export const DEFAULT_WEIGHT_LOSS_KG_PER_WEEK = 0.5;
export const DEFAULT_WEIGHT_GAIN_KG_PER_WEEK = 0.25;
/**
 * Near the goal the pace eases so that the rest of the difference takes at least this long. The
 * weight comes from the scales, so without this a normal change either side of the goal would
 * swing the target between the full deficit and the full surplus.
 */
const WEEKS_TO_CLOSE_GOAL = 4;

/**
 * Conservative absolute daily energy floors: about 5.0 MJ (1200 kcal) for
 * women, 6.3 MJ (1500 kcal) for men, average for unspecified, and never below
 * resting energy expenditure. Very low energy diets (<3.3 MJ/day) require
 * medical supervision; these floors stay comfortably above that.
 */
export const ENERGY_FLOOR_KJ: Record<Sex, number> = {
  female: 5000,
  male: 6300,
  unspecified: 5650,
};

/**
 * Protein targets in g/kg/day periodised by day type and goal. Sports
 * nutrition consensus is 1.2–2.0 g/kg/day (ACSM/AND/DC 2016); 1.6–2.0 g/kg is
 * used for strength and weight-change goals to preserve lean mass (ISSN 2017
 * Position Stand: Protein and Exercise). General fitness sits at the RDI end
 * of the range (NRV: 0.84 g/kg men, 0.75 g/kg women).
 */
export const PROTEIN_G_PER_KG: Record<GoalKind, Record<DayType, number>> = {
  general_fitness: { rest: 1.2, easy: 1.4, hard: 1.6, long: 1.6 },
  event: { rest: 1.4, easy: 1.6, hard: 1.8, long: 1.8 },
  performance: { rest: 1.4, easy: 1.6, hard: 1.8, long: 1.8 },
  strength: { rest: 1.6, easy: 1.8, hard: 2.0, long: 2.0 },
  weight: { rest: 1.6, easy: 1.8, hard: 2.0, long: 2.0 },
};

/**
 * Fat as a share of daily energy, within the NRV acceptable macronutrient
 * distribution range of 20–35% of energy, lower on high-carbohydrate hard and
 * long days so carbohydrate can be periodised upward.
 */
export const FAT_ENERGY_FRACTION: Record<DayType, number> = {
  rest: 0.3,
  easy: 0.3,
  hard: 0.25,
  long: 0.22,
};

/**
 * Fibre adequate intake from the Nutrient Reference Values for Australia and
 * New Zealand (NHMRC & Ministry of Health, 2006): 30 g/day men, 25 g/day
 * women (19+ years). Unspecified sex uses the midpoint.
 */
export const FIBRE_G: Record<Sex, number> = {
  female: 25,
  male: 30,
  unspecified: 27.5,
};

/**
 * Baseline fluid adequate intake from the NRVs: 2.6 L/day men and 2.1 L/day
 * women (including drinks across the day), plus 500 ml per hour of training
 * (ACSM 2016 recommends 0.4–0.8 L/h during exercise).
 */
export const FLUID_ML: Record<Sex, number> = {
  female: 2100,
  male: 2600,
  unspecified: 2350,
};
const TRAINING_FLUID_ML_PER_HOUR = 500;

function weightAdjustmentKj(goal: Goal, date: string, weightKg: number): number {
  if (goal.kind !== 'weight' || goal.targetValue === undefined) {
    return 0;
  }
  const targetWeightKg = requirePositiveNumber(goal.targetValue, 'goal.targetValue');
  const deltaKg = targetWeightKg - weightKg;
  if (deltaKg === 0) {
    return 0;
  }
  const day = parseLocalDate(date, 'day.date');
  let desiredRateKgPerWeek: number;
  const daysUntilTarget =
    goal.targetDate === undefined
      ? undefined
      : parseLocalDate(goal.targetDate, 'goal.targetDate').epochDay - day.epochDay;
  // A date that has arrived or passed sets no pace: the change carries on at the default rate.
  if (daysUntilTarget !== undefined && daysUntilTarget > 0) {
    desiredRateKgPerWeek = Math.abs(deltaKg) / (daysUntilTarget / 7);
  } else {
    desiredRateKgPerWeek =
      deltaKg < 0 ? DEFAULT_WEIGHT_LOSS_KG_PER_WEEK : DEFAULT_WEIGHT_GAIN_KG_PER_WEEK;
  }
  desiredRateKgPerWeek = Math.min(desiredRateKgPerWeek, Math.abs(deltaKg) / WEEKS_TO_CLOSE_GOAL);
  if (deltaKg < 0) {
    const maxLossRate = Math.min(
      MAX_WEIGHT_LOSS_KG_PER_WEEK,
      weightKg * MAX_WEIGHT_LOSS_FRACTION_PER_WEEK,
    );
    const rate = Math.min(desiredRateKgPerWeek, maxLossRate);
    return -(rate * ENERGY_KJ_PER_KG_FAT) / 7;
  }
  const rate = Math.min(desiredRateKgPerWeek, MAX_WEIGHT_GAIN_KG_PER_WEEK);
  return (rate * ENERGY_KJ_PER_KG_FAT) / 7;
}

export function energyFloorKj(profile: Profile, date: string): number {
  const metrics = resolveProfile(profile, date);
  const restingKJ = dailyEnergy(profile, { date }).restingKJ;
  return Math.max(restingKJ, ENERGY_FLOOR_KJ[metrics.sex]);
}

/**
 * Daily nutrition targets from the profile, goal and day's planned or
 * completed training.
 *
 * Energy before the goal adjustment is resting energy (Mifflin-St Jeor) plus
 * non-exercise activity plus training energy. A weight goal adds a deficit or
 * surplus limited to a safe weekly rate (see `MAX_WEIGHT_LOSS_*`), and every
 * target - maintenance, deficit or surplus - is held at or above the energy
 * floor (resting energy or the sex-specific absolute floor). Protein is
 * periodised by day type and goal;
 * fat is 22–30% of energy; carbohydrate fills the remaining energy. Fibre and
 * fluid follow the NRVs plus training fluid.
 */
export function nutritionTargets(
  profile: Profile,
  goal: Goal,
  day: NutritionDay,
): NutritionTargets {
  const metrics = resolveProfile(profile, day.date);
  const dayType = determineDayType(day);
  const expenditure = dailyEnergy(profile, day);
  const adjustmentKJ = weightAdjustmentKj(goal, day.date, metrics.weightKg);
  let rawEnergyKJ = expenditure.totalKJ + adjustmentKJ;
  const floorKJ = Math.max(expenditure.restingKJ, ENERGY_FLOOR_KJ[metrics.sex]);
  rawEnergyKJ = Math.max(rawEnergyKJ, floorKJ);
  const energyKJ = Math.max(0, Math.round(requireNonNegativeNumber(rawEnergyKJ, 'energyKJ')));
  const energyKcal = kjToKcal(energyKJ);

  const proteinRaw = metrics.weightKg * PROTEIN_G_PER_KG[goal.kind][dayType];
  const maxProteinG = (energyKcal * MAX_PROTEIN_ENERGY_SHARE) / PROTEIN_KCAL_PER_G;
  const proteinG = Math.round(Math.max(0, Math.min(proteinRaw, maxProteinG)));
  const fatG = Math.round(
    Math.max(0, (energyKcal * FAT_ENERGY_FRACTION[dayType]) / FAT_KCAL_PER_G),
  );
  const remainingKcal = Math.max(
    0,
    energyKcal - proteinG * PROTEIN_KCAL_PER_G - fatG * FAT_KCAL_PER_G,
  );
  const carbsG = Math.round(remainingKcal / CARBS_KCAL_PER_G);

  const trainingMinutes = resolveDaySessions(day).reduce(
    (total, session) => total + session.durationMin,
    0,
  );
  const fluidMl = Math.round(
    FLUID_ML[metrics.sex] + (trainingMinutes / 60) * TRAINING_FLUID_ML_PER_HOUR,
  );
  const fibreG = Math.round(FIBRE_G[metrics.sex]);

  return {
    date: day.date,
    dayType,
    energyKJ,
    proteinG,
    carbsG,
    fatG,
    fibreG,
    fluidMl,
  };
}
