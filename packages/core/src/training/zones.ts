/**
 * Heart-rate training zones.
 *
 * Zones use the Karvonen heart-rate-reserve method (Karvonen, Kentala &
 * Mustala, 1957): each zone is a percentage of the reserve between resting and
 * maximum heart rate,
 *
 *   bpm = restingHr + pct * (maxHr - restingHr)
 *
 * with the five classic boundaries at 50, 60, 70, 80, 90 and 100% of reserve.
 * These are training-intensity bands, not medical thresholds.
 */

export type HrZoneNumber = 1 | 2 | 3 | 4 | 5;

export interface HrZone {
  zone: HrZoneNumber;
  /** Lower boundary in beats per minute, inclusive. */
  minBpm: number;
  /** Upper boundary in beats per minute, exclusive except for zone 5. */
  maxBpm: number;
  /** Lower boundary as a percentage of heart-rate reserve. */
  minReservePct: number;
  /** Upper boundary as a percentage of heart-rate reserve. */
  maxReservePct: number;
}

export type ZoneSeconds = [number, number, number, number, number];

export interface HeartRateInterval {
  /** ISO 8601 instant the interval starts. */
  startTime: string;
  /** ISO 8601 instant the interval ends. */
  endTime: string;
  /** Mean heart rate over the interval; intervals without one are skipped. */
  avgHr?: number;
}

const ZONE_BOUNDARIES: readonly {
  zone: HrZoneNumber;
  min: number;
  max: number;
}[] = [
  { zone: 1, min: 50, max: 60 },
  { zone: 2, min: 60, max: 70 },
  { zone: 3, min: 70, max: 80 },
  { zone: 4, min: 80, max: 90 },
  { zone: 5, min: 90, max: 100 },
];

function requirePositiveFinite(value: number, label: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${label} must be a finite number greater than zero`);
  }
}

/**
 * Build the five heart-rate zones from maximum and resting heart rate.
 * Throws a RangeError when either value is not positive or maxHr <= restingHr.
 */
export function heartRateZones(params: { maxHr: number; restingHr: number }): HrZone[] {
  requirePositiveFinite(params.maxHr, 'maxHr');
  requirePositiveFinite(params.restingHr, 'restingHr');
  if (params.maxHr <= params.restingHr) {
    throw new RangeError('maxHr must be greater than restingHr');
  }
  const reserve = params.maxHr - params.restingHr;
  return ZONE_BOUNDARIES.map((boundary) => ({
    zone: boundary.zone,
    minBpm: params.restingHr + (reserve * boundary.min) / 100,
    maxBpm: params.restingHr + (reserve * boundary.max) / 100,
    minReservePct: boundary.min,
    maxReservePct: boundary.max,
  }));
}

/**
 * The zone for a heart rate: zone 1 starts at 50% of reserve; a rate at or
 * above the top of zone 5 (maximum heart rate) is clamped to zone 5. A rate
 * below zone 1, or a non-positive/unknown rate, is null.
 */
export function hrZoneFor(bpm: number, zones: readonly HrZone[]): HrZoneNumber | null {
  if (!Number.isFinite(bpm) || bpm <= 0 || zones.length === 0) return null;
  const first = zones[0];
  const last = zones[zones.length - 1];
  if (!first || !last) return null;
  if (bpm < first.minBpm) return null;
  for (const zone of zones) {
    if (bpm < zone.maxBpm) return zone.zone;
  }
  // At or above the top of the highest zone (including above max heart rate).
  return last.zone;
}

function requireValidInterval(interval: HeartRateInterval): number {
  const start = Date.parse(interval.startTime);
  const end = Date.parse(interval.endTime);
  if (Number.isNaN(start) || Number.isNaN(end)) {
    throw new RangeError('Heart-rate interval bounds must be ISO 8601 instants');
  }
  if (end < start) {
    throw new RangeError('Heart-rate interval endTime must be on or after startTime');
  }
  return (end - start) / 1000;
}

/**
 * Sum the seconds spent in each of the five zones across heart-rate
 * intervals, classifying each interval by its mean heart rate. Intervals with
 * no average heart rate, or below zone 1, are not counted.
 */
export function timeInZones(
  intervals: readonly HeartRateInterval[],
  zones: readonly HrZone[],
): ZoneSeconds {
  const seconds: ZoneSeconds = [0, 0, 0, 0, 0];
  for (const interval of intervals) {
    const durationS = requireValidInterval(interval);
    if (interval.avgHr === undefined) continue;
    const zone = hrZoneFor(interval.avgHr, zones);
    if (zone === null) continue;
    seconds[zone - 1] = (seconds[zone - 1] ?? 0) + durationS;
  }
  return seconds;
}

/** Total seconds across all five zones. */
export function totalZoneSeconds(seconds: readonly number[]): number {
  return seconds.reduce((total, value) => total + value, 0);
}

/**
 * Share of recorded time in each zone as a percentage (0–100), in zone order.
 * Returns all zeros when no time was recorded.
 */
export function zonePercentages(seconds: readonly number[]): ZoneSeconds {
  const total = totalZoneSeconds(seconds);
  if (total <= 0) return [0, 0, 0, 0, 0];
  const at = (index: number): number => ((seconds[index] ?? 0) / total) * 100;
  return [at(0), at(1), at(2), at(3), at(4)];
}
