import type { Sport, Workout } from '../schemas/health.js';
import type { Sex } from '../schemas/identity.js';

/**
 * Session training load.
 *
 * Every method is on the Banister TRIMP scale, so one daily series can mix
 * them: an easy hour is about 60 to 80, an hour at threshold about 150 to 170.
 *
 * Priority:
 * 1. A load already attached to the record by its source (`workout.load`).
 *    A load of 0 is ignored, and so is WHOOP's: it is Day Strain, a 0 to 21
 *    logarithmic score, not a load on this scale.
 * 2. Heart-rate TRIMP (Banister, 1991): when average, maximum and resting heart
 *    rate are known. For duration in minutes `t` and heart-rate reserve
 *    fraction `h = (avgHr - restingHr) / (maxHr - restingHr)` clamped to 0..1
 *    (reserve: Karvonen et al., 1957):
 *
 *      TRIMP = t * h * 0.64 * exp(1.92 * h)   (male / unspecified)
 *      TRIMP = t * h * 0.86 * exp(1.67 * h)   (female)
 *
 *    The sex-specific constants are Banister's; unspecified uses the male
 *    constants because no neutral constants are published.
 * 3. Power: when average or normalised power and a functional threshold power
 *    (FTP) are known. This is the Training Stress Score shape (Coggan, Allen &
 *    McGregor, Training and Racing with a Power Meter):
 *
 *      intensity = power / ftpW
 *      load = (durationS / 3600) * intensity^2 * 100
 *
 *    Normalised power is used when present, otherwise average power.
 * 4. RPE x duration: Foster et al. (2001) session-RPE (CR10 rating, our 1..10
 *    RPE, times minutes), multiplied by 0.4 to bring it onto the TRIMP scale.
 *    Unscaled it is 2 to 3 times TRIMP and one rated session reads as a spike.
 * 5. Heart-rate zone seconds: the TRIMP of each zone's time at the middle of
 *    the zone (55, 65, 75, 85 and 95%), in the manner of Edwards' (1993)
 *    summated zones but with Banister's weighting. Used when the zones cover at
 *    least half the session.
 * 6. An estimate: the TRIMP of the whole duration at a modest, assumed
 *    intensity for the sport. A real session never counts as nothing.
 *
 * Only a session with no duration is 0, with method `none`.
 */

/** Brings session-RPE (RPE x minutes) onto the TRIMP scale. */
export const RPE_TRIMP_SCALE = 0.4;

/** Middle of each of the five zones, as a fraction. */
const ZONE_MIDPOINTS = [0.55, 0.65, 0.75, 0.85, 0.95] as const;

/** Assumed intensity (reserve fraction) when a session has nothing better. Deliberately modest. */
const ESTIMATED_INTENSITY: Record<Sport, number> = {
  run: 0.6,
  trail_run: 0.6,
  ride: 0.55,
  virtual_ride: 0.55,
  swim: 0.55,
  open_water_swim: 0.55,
  walk: 0.3,
  hike: 0.4,
  row: 0.6,
  strength: 0.4,
  yoga: 0.25,
  pilates: 0.25,
  hiit: 0.65,
  ski: 0.5,
  paddle: 0.45,
  team_sport: 0.6,
  other: 0.4,
};

/** Whether a record's own `load` is on a scale comparable with TRIMP. */
export function hasComparableLoad(workout: Workout): boolean {
  return workout.load !== undefined && workout.source !== 'whoop';
}

export interface SessionLoadContext {
  maxHr?: number;
  restingHr?: number;
  sex?: Sex;
  /** Functional threshold power in watts. */
  ftpW?: number;
}

export type SessionLoadMethod =
  'provided' | 'trimp' | 'power' | 'rpe' | 'zones' | 'estimate' | 'none';

export interface SessionLoadResult {
  load: number;
  method: SessionLoadMethod;
}

function requireFiniteNonNegative(value: number, label: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${label} must be a finite number of zero or more`);
  }
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/** Banister's weighted minutes at a heart-rate reserve fraction. */
function weightedMinutes(minutes: number, h: number, sex: Sex | undefined): number {
  const factor = sex === 'female' ? 0.86 * Math.exp(1.67 * h) : 0.64 * Math.exp(1.92 * h);
  return minutes * h * factor;
}

/**
 * Banister TRIMP for one session. `durationS` is seconds, heart rates are bpm.
 */
export function trimp(params: {
  durationS: number;
  avgHr: number;
  maxHr: number;
  restingHr: number;
  sex?: Sex;
}): number {
  requireFiniteNonNegative(params.durationS, 'durationS');
  if (!Number.isFinite(params.avgHr) || params.avgHr <= 0) {
    throw new RangeError('avgHr must be a finite number greater than zero');
  }
  if (!Number.isFinite(params.maxHr) || params.maxHr <= 0) {
    throw new RangeError('maxHr must be a finite number greater than zero');
  }
  if (!Number.isFinite(params.restingHr) || params.restingHr <= 0) {
    throw new RangeError('restingHr must be a finite number greater than zero');
  }
  if (params.maxHr <= params.restingHr) {
    throw new RangeError('maxHr must be greater than restingHr');
  }
  const h = clamp01((params.avgHr - params.restingHr) / (params.maxHr - params.restingHr));
  return weightedMinutes(params.durationS / 60, h, params.sex);
}

/**
 * Training Stress Score shaped power load for one session.
 */
export function powerLoad(params: { durationS: number; powerW: number; ftpW: number }): number {
  requireFiniteNonNegative(params.durationS, 'durationS');
  requireFiniteNonNegative(params.powerW, 'powerW');
  if (!Number.isFinite(params.ftpW) || params.ftpW <= 0) {
    throw new RangeError('ftpW must be a finite number greater than zero');
  }
  const intensity = params.powerW / params.ftpW;
  return (params.durationS / 3600) * intensity * intensity * 100;
}

/**
 * Session-RPE load: CR10 rating times duration in minutes (Foster et al. 2001).
 */
export function rpeLoad(params: { durationS: number; rpe: number }): number {
  requireFiniteNonNegative(params.durationS, 'durationS');
  if (!Number.isFinite(params.rpe) || params.rpe <= 0) {
    throw new RangeError('rpe must be a finite number greater than zero');
  }
  return params.rpe * (params.durationS / 60);
}

function zoneLoad(workout: Workout, sex: Sex | undefined): number | undefined {
  const zones = workout.hrZoneSeconds;
  if (zones === undefined) return undefined;
  const covered = zones.reduce((total, seconds) => total + seconds, 0);
  if (covered <= 0 || covered < workout.durationS / 2) return undefined;
  return ZONE_MIDPOINTS.reduce(
    (total, h, index) => total + weightedMinutes((zones[index] ?? 0) / 60, h, sex),
    0,
  );
}

/**
 * Pick the session load for a workout, using the documented priority above.
 */
export function sessionLoad(workout: Workout, context: SessionLoadContext = {}): SessionLoadResult {
  requireFiniteNonNegative(workout.durationS, 'workout.durationS');
  if (workout.load !== undefined) requireFiniteNonNegative(workout.load, 'workout.load');
  if (workout.load !== undefined && workout.load > 0 && hasComparableLoad(workout)) {
    return { load: workout.load, method: 'provided' };
  }
  if (workout.durationS === 0) return { load: 0, method: 'none' };

  if (
    workout.avgHr !== undefined &&
    context.maxHr !== undefined &&
    context.restingHr !== undefined
  ) {
    const load = trimp({
      durationS: workout.durationS,
      avgHr: workout.avgHr,
      maxHr: context.maxHr,
      restingHr: context.restingHr,
      ...(context.sex === undefined ? {} : { sex: context.sex }),
    });
    // An average at or below resting is a bad reading, not a session that did not happen.
    if (load > 0) return { load, method: 'trimp' };
  }

  const power = workout.normPowerW ?? workout.avgPowerW;
  if (power !== undefined && power > 0 && context.ftpW !== undefined) {
    const load = powerLoad({
      durationS: workout.durationS,
      powerW: power,
      ftpW: context.ftpW,
    });
    return { load, method: 'power' };
  }

  if (workout.rpe !== undefined) {
    const load = rpeLoad({ durationS: workout.durationS, rpe: workout.rpe }) * RPE_TRIMP_SCALE;
    return { load, method: 'rpe' };
  }

  const fromZones = zoneLoad(workout, context.sex);
  if (fromZones !== undefined) return { load: fromZones, method: 'zones' };

  const load = weightedMinutes(
    workout.durationS / 60,
    ESTIMATED_INTENSITY[workout.sport],
    context.sex,
  );
  return { load, method: 'estimate' };
}
