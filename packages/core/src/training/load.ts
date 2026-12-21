import type { Workout } from '../schemas/health.js';
import type { Sex } from '../schemas/identity.js';

/**
 * Session training load.
 *
 * Priority:
 * 1. A load already attached to the record by its source (`workout.load`).
 * 2. Heart-rate TRIMP (Banister, 1991): when average, maximum and resting heart
 *    rate are known. For duration in minutes `t` and heart-rate reserve
 *    fraction `h = (avgHr - restingHr) / (maxHr - restingHr)` clamped to 0..1:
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
 * 4. RPE × duration: Foster et al. (2001) session-RPE, with the CR10 rating
 *    (our 1..10 RPE) multiplied by duration in minutes:
 *
 *      load = rpe * (durationS / 60)
 *
 * When none of these inputs exist the result is 0 with method `none`. The
 * methods are not on identical scales; the fallbacks follow the contract in
 * docs/PLAN.md and are intentionally simple.
 */

export interface SessionLoadContext {
  maxHr?: number;
  restingHr?: number;
  sex?: Sex;
  /** Functional threshold power in watts. */
  ftpW?: number;
}

export type SessionLoadMethod = 'provided' | 'trimp' | 'power' | 'rpe' | 'none';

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
  const minutes = params.durationS / 60;
  const factor = params.sex === 'female' ? 0.86 * Math.exp(1.67 * h) : 0.64 * Math.exp(1.92 * h);
  return minutes * h * factor;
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

/**
 * Pick the session load for a workout, using the documented priority:
 * provided load, heart-rate TRIMP, power with a threshold, then RPE × duration.
 */
export function sessionLoad(workout: Workout, context: SessionLoadContext = {}): SessionLoadResult {
  requireFiniteNonNegative(workout.durationS, 'workout.durationS');

  if (workout.load !== undefined) {
    requireFiniteNonNegative(workout.load, 'workout.load');
    return { load: workout.load, method: 'provided' };
  }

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
    return { load, method: 'trimp' };
  }

  const power = workout.normPowerW ?? workout.avgPowerW;
  if (power !== undefined && context.ftpW !== undefined) {
    const load = powerLoad({
      durationS: workout.durationS,
      powerW: power,
      ftpW: context.ftpW,
    });
    return { load, method: 'power' };
  }

  if (workout.rpe !== undefined) {
    const load = rpeLoad({ durationS: workout.durationS, rpe: workout.rpe });
    return { load, method: 'rpe' };
  }

  return { load: 0, method: 'none' };
}
