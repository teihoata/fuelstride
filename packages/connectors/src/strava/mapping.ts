import { kcalToKj, WorkoutSchema, type Sport, type Workout } from '@fuelstride/core';

import { deterministicUuidV7 } from '../ids.js';
import { parseProviderPayload } from '../parse.js';
import type { StravaActivity } from './schemas.js';

const STRAVA_SPORT_MAP: Readonly<Record<string, Sport>> = {
  run: 'run',
  virtual_run: 'run',
  trail_run: 'trail_run',
  ride: 'ride',
  mountain_bike_ride: 'ride',
  e_mountain_bike_ride: 'ride',
  e_bike_ride: 'ride',
  gravel_ride: 'ride',
  velomobile: 'ride',
  virtual_ride: 'virtual_ride',
  swim: 'swim',
  open_water_swim: 'open_water_swim',
  walk: 'walk',
  snowshoe: 'walk',
  hike: 'hike',
  rowing: 'row',
  virtual_row: 'row',
  weight_training: 'strength',
  crossfit: 'strength',
  workout: 'strength',
  yoga: 'yoga',
  pilates: 'pilates',
  high_intensity_interval_training: 'hiit',
  alpine_ski: 'ski',
  backcountry_ski: 'ski',
  nordic_ski: 'ski',
  roller_ski: 'ski',
  snowboard: 'ski',
  canoeing: 'paddle',
  kayaking: 'paddle',
  stand_up_paddling: 'paddle',
  surfing: 'paddle',
  kitesurf: 'paddle',
  windsurf: 'paddle',
  rafting: 'paddle',
  soccer: 'team_sport',
};

function normalizeSportKey(value: string): string {
  return value
    .trim()
    .replace(/[\s-]+/g, '_')
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase();
}

/** Maps a Strava sport_type (or legacy type) to a core Sport, falling back to `other`. */
export function mapStravaSport(...values: (string | undefined)[]): Sport {
  for (const value of values) {
    if (value === undefined || value.trim().length === 0) continue;
    const mapped = STRAVA_SPORT_MAP[normalizeSportKey(value)];
    if (mapped !== undefined) return mapped;
  }
  return 'other';
}

function presentNumber(value: number | null | undefined): number | undefined {
  return typeof value === 'number' ? value : undefined;
}

function nonEmptyTrimmed(value: string | null | undefined): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function mapStravaActivity(item: StravaActivity, userId: string): Workout {
  const id = String(item.id);
  const sourceRecordId = `strava:activity:${id}`;
  const startTime = new Date(item.start_date).toISOString();
  const endTime = new Date(Date.parse(startTime) + item.elapsed_time * 1000).toISOString();
  const candidate: Record<string, unknown> = {
    id: deterministicUuidV7(sourceRecordId),
    userId,
    source: 'strava',
    sourceRecordId,
    originApp: 'Strava',
    sport: mapStravaSport(item.sport_type, item.type),
    startTime,
    endTime,
    durationS: item.elapsed_time,
  };
  const originDevice = nonEmptyTrimmed(item.device_name);
  if (originDevice !== undefined) candidate.originDevice = originDevice;
  const movingS = presentNumber(item.moving_time);
  if (movingS !== undefined) candidate.movingS = movingS;
  const distanceM = presentNumber(item.distance);
  if (distanceM !== undefined) candidate.distanceM = distanceM;
  const elevationGainM = presentNumber(item.total_elevation_gain);
  if (elevationGainM !== undefined) candidate.elevationGainM = elevationGainM;
  const kilojoules = presentNumber(item.kilojoules);
  const calories = presentNumber(item.calories);
  if (kilojoules !== undefined) {
    candidate.energyKJ = kilojoules;
  } else if (calories !== undefined) {
    candidate.energyKJ = kcalToKj(calories);
  }
  const avgHr = presentNumber(item.average_heartrate);
  if (avgHr !== undefined && avgHr > 0) candidate.avgHr = avgHr;
  const maxHr = presentNumber(item.max_heartrate);
  if (maxHr !== undefined && maxHr > 0) candidate.maxHr = maxHr;
  const avgPowerW = presentNumber(item.average_watts);
  if (avgPowerW !== undefined) candidate.avgPowerW = avgPowerW;
  const normPowerW = presentNumber(item.weighted_average_watts);
  if (normPowerW !== undefined) candidate.normPowerW = normPowerW;
  const avgCadence = presentNumber(item.average_cadence);
  if (avgCadence !== undefined) candidate.avgCadence = avgCadence;
  const load = presentNumber(item.suffer_score);
  if (load !== undefined) candidate.load = load;
  const notes = nonEmptyTrimmed(item.name);
  if (notes !== undefined) candidate.notes = notes;
  return parseProviderPayload(WorkoutSchema, candidate, `Strava activity ${id}`, 'strava');
}
