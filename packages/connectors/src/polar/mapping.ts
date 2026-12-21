import {
  kcalToKj,
  MetricSampleSchema,
  SleepSessionSchema,
  WorkoutSchema,
  type MetricSample,
  type MetricType,
  type SleepSession,
  type Sport,
  type Workout,
} from '@fuelstride/core';

import { ConnectorError } from '../errors.js';
import { deterministicUuidV7 } from '../ids.js';
import { parseProviderPayload } from '../parse.js';
import type {
  PolarActivity,
  PolarCardioLoad,
  PolarExercise,
  PolarNightlyRecharge,
  PolarSleep,
} from './schemas.js';

const POLAR_SPORT_MAP: Readonly<Record<string, Sport>> = {
  RUNNING: 'run',
  RUN: 'run',
  ROAD_RUNNING: 'run',
  TRAIL_RUNNING: 'trail_run',
  ULTRARUNNING: 'trail_run',
  CYCLING: 'ride',
  ROAD_CYCLING: 'ride',
  MOUNTAIN_BIKING: 'ride',
  MTB: 'ride',
  CYCLOCROSS: 'ride',
  GRAVEL_CYCLING: 'ride',
  INDOOR_CYCLING: 'virtual_ride',
  SPINNING: 'virtual_ride',
  SPIN: 'virtual_ride',
  VIRTUAL_CYCLING: 'virtual_ride',
  SWIMMING: 'swim',
  POOL_SWIMMING: 'swim',
  OPEN_WATER_SWIMMING: 'open_water_swim',
  SWIM_OPEN_WATER: 'open_water_swim',
  WALKING: 'walk',
  NORDIC_WALKING: 'walk',
  HIKING: 'hike',
  TREKKING: 'hike',
  BACKPACKING: 'hike',
  ROWING: 'row',
  INDOOR_ROWING: 'row',
  STRENGTH_TRAINING: 'strength',
  WEIGHTLIFTING: 'strength',
  POWERLIFTING: 'strength',
  CIRCUIT_TRAINING: 'strength',
  FUNCTIONAL_TRAINING: 'strength',
  YOGA: 'yoga',
  PILATES: 'pilates',
  HIIT: 'hiit',
  HIGH_INTENSITY_INTERVAL_TRAINING: 'hiit',
  CROSS_TRAINING: 'hiit',
  SKIING: 'ski',
  CROSS_COUNTRY_SKIING: 'ski',
  DOWNHILL_SKIING: 'ski',
  SNOWBOARDING: 'ski',
  TELEMARK_SKIING: 'ski',
  CANOEING: 'paddle',
  KAYAKING: 'paddle',
  PADDLING: 'paddle',
  STAND_UP_PADDLING: 'paddle',
  SURFING: 'paddle',
  WINDSURFING: 'paddle',
  FOOTBALL: 'team_sport',
  SOCCER: 'team_sport',
  BASKETBALL: 'team_sport',
  TENNIS: 'team_sport',
  BADMINTON: 'team_sport',
  SQUASH: 'team_sport',
  TABLE_TENNIS: 'team_sport',
  VOLLEYBALL: 'team_sport',
  BEACH_VOLLEYBALL: 'team_sport',
  RUGBY: 'team_sport',
  AMERICAN_FOOTBALL: 'team_sport',
  ICE_HOCKEY: 'team_sport',
  FIELD_HOCKEY: 'team_sport',
  FLOORBALL: 'team_sport',
  HANDBALL: 'team_sport',
  BASEBALL: 'team_sport',
  SOFTBALL: 'team_sport',
  LACROSSE: 'team_sport',
  CRICKET: 'team_sport',
  GOLF: 'team_sport',
  FENCING: 'team_sport',
  MARTIAL_ARTS: 'team_sport',
  BOXING: 'team_sport',
  WRESTLING: 'team_sport',
  OTHER: 'other',
};

function normalizeSportName(name: string): string {
  return name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function lookupSport(name: string | null | undefined): Sport | undefined {
  if (name === null || name === undefined || name.trim().length === 0) return undefined;
  return POLAR_SPORT_MAP[normalizeSportName(name)];
}

/**
 * Maps Polar's detailed sport name first and falls back to the coarse `sport`
 * field, then to `other` when neither is in the explicit table.
 */
export function mapPolarSport(
  sport: string | null | undefined,
  detailedSportInfo?: string | null,
): Sport {
  const detailed = lookupSport(detailedSportInfo);
  if (detailed !== undefined && detailed !== 'other') return detailed;
  return lookupSport(sport) ?? 'other';
}

const ISO_DURATION_PATTERN = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/;

/** Parses an ISO 8601 duration (for example `PT2H44M45S`) to seconds. */
export function parseIsoDurationSeconds(value: string): number {
  const match = ISO_DURATION_PATTERN.exec(value.trim());
  if (match === null || value.trim() === 'P' || value.trim() === 'PT') {
    throw new ConnectorError('invalid_response', `Polar duration ${value} is not ISO 8601`, {
      provider: 'polar',
    });
  }
  const [, days, hours, minutes, seconds] = match;
  const total =
    Number(days ?? 0) * 86_400 +
    Number(hours ?? 0) * 3600 +
    Number(minutes ?? 0) * 60 +
    Number(seconds ?? 0);
  if (!Number.isFinite(total) || total < 0) {
    throw new ConnectorError('invalid_response', `Polar duration ${value} is invalid`, {
      provider: 'polar',
    });
  }
  return total;
}

const LOCAL_DATETIME_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?$/;

/**
 * Polar exercise `start_time` is local time with a UTC offset in minutes.
 * Returns the UTC ISO timestamp.
 */
export function polarLocalToUtcIso(startTime: string, offsetMinutes: number): string {
  const match = LOCAL_DATETIME_PATTERN.exec(startTime.trim());
  if (match === null) {
    throw new ConnectorError(
      'invalid_response',
      `Polar start_time ${startTime} is not a local ISO 8601 timestamp`,
      { provider: 'polar' },
    );
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  const millis = Number((match[7] ?? '0').padEnd(3, '0'));
  const utcMs =
    Date.UTC(year, month - 1, day, hour, minute, second, millis) - offsetMinutes * 60_000;
  if (!Number.isFinite(utcMs)) {
    throw new ConnectorError('invalid_response', `Polar start_time ${startTime} is invalid`, {
      provider: 'polar',
    });
  }
  return new Date(utcMs).toISOString();
}

function parseUtcOrLocal(value: string): string {
  const trimmed = value.trim();
  const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed);
  const parsed = Date.parse(hasZone ? trimmed : `${trimmed}Z`);
  if (Number.isNaN(parsed)) {
    throw new ConnectorError('invalid_response', `Polar timestamp ${value} is invalid`, {
      provider: 'polar',
    });
  }
  return new Date(parsed).toISOString();
}

function metricSample(
  userId: string,
  sourceRecordId: string,
  type: MetricType,
  value: number,
  startTime: string,
  endTime: string,
): MetricSample {
  return parseProviderPayload(
    MetricSampleSchema,
    {
      id: deterministicUuidV7(sourceRecordId),
      userId,
      source: 'polar',
      sourceRecordId,
      type,
      value,
      startTime,
      endTime,
    },
    `Polar metric ${sourceRecordId}`,
    'polar',
  );
}

export function mapPolarExercise(item: PolarExercise, userId: string): Workout {
  const startTime = polarLocalToUtcIso(item.start_time, item.start_time_utc_offset ?? 0);
  const durationS = item.duration === undefined ? 0 : parseIsoDurationSeconds(item.duration);
  const endTime = new Date(Date.parse(startTime) + durationS * 1000).toISOString();
  const sourceRecordId = `polar:exercise:${item.id}`;
  const candidate: Record<string, unknown> = {
    id: deterministicUuidV7(sourceRecordId),
    userId,
    source: 'polar',
    sourceRecordId,
    originApp: 'Polar Flow',
    sport: mapPolarSport(item.sport, item.detailed_sport_info),
    startTime,
    endTime,
    durationS,
  };
  if (typeof item.device === 'string' && item.device.trim().length > 0) {
    candidate.originDevice = item.device.trim();
  }
  if (typeof item.calories === 'number') candidate.energyKJ = kcalToKj(item.calories);
  if (typeof item.distance === 'number') candidate.distanceM = item.distance;
  if (typeof item.training_load === 'number') candidate.load = item.training_load;
  if (item.heart_rate !== null && item.heart_rate !== undefined) {
    if (typeof item.heart_rate.average === 'number') candidate.avgHr = item.heart_rate.average;
    if (typeof item.heart_rate.maximum === 'number') candidate.maxHr = item.heart_rate.maximum;
  }
  return parseProviderPayload(WorkoutSchema, candidate, `Polar exercise ${item.id}`, 'polar');
}

export interface MappedPolarSleep {
  sleepSession: SleepSession;
  samples: MetricSample[];
}

export function mapPolarSleep(item: PolarSleep, userId: string): MappedPolarSleep {
  const startTime = new Date(item.sleep_start_time).toISOString();
  const endTime = new Date(item.sleep_end_time).toISOString();
  const sourceRecordId = `polar:sleep:${item.date}`;
  const candidate: Record<string, unknown> = {
    id: deterministicUuidV7(sourceRecordId),
    userId,
    source: 'polar',
    sourceRecordId,
    startTime,
    endTime,
  };
  if (
    typeof item.light_sleep === 'number' &&
    typeof item.deep_sleep === 'number' &&
    typeof item.rem_sleep === 'number'
  ) {
    candidate.stagesS = {
      awake: item.total_interruption_duration ?? 0,
      light: item.light_sleep,
      deep: item.deep_sleep,
      rem: item.rem_sleep,
    };
  }
  const sleepSession = parseProviderPayload(
    SleepSessionSchema,
    candidate,
    `Polar sleep ${item.date}`,
    'polar',
  );
  const samples: MetricSample[] = [];
  if (typeof item.sleep_score === 'number') {
    samples.push(
      metricSample(
        userId,
        `${sourceRecordId}:sleep_score`,
        'sleep_score',
        item.sleep_score,
        startTime,
        endTime,
      ),
    );
  }
  return { sleepSession, samples };
}

export function mapPolarNightlyRecharge(
  item: PolarNightlyRecharge,
  userId: string,
): MetricSample[] {
  const time = `${item.date}T00:00:00.000Z`;
  const base = `polar:nightly_recharge:${item.date}`;
  const samples: MetricSample[] = [];
  if (typeof item.heart_rate_variability_avg === 'number') {
    samples.push(
      metricSample(
        userId,
        `${base}:hrv_rmssd`,
        'hrv_rmssd_ms',
        item.heart_rate_variability_avg,
        time,
        time,
      ),
    );
  }
  if (typeof item.heart_rate_avg === 'number') {
    samples.push(
      metricSample(userId, `${base}:resting_hr`, 'resting_hr', item.heart_rate_avg, time, time),
    );
  }
  if (typeof item.breathing_rate_avg === 'number') {
    samples.push(
      metricSample(
        userId,
        `${base}:respiratory_rate`,
        'respiratory_rate',
        item.breathing_rate_avg,
        time,
        time,
      ),
    );
  }
  return samples;
}

export function mapPolarDailyActivity(item: PolarActivity, userId: string): MetricSample[] {
  const startTime = parseUtcOrLocal(item.start_time);
  const endTime = parseUtcOrLocal(item.end_time);
  const day = startTime.slice(0, 10);
  const base = `polar:activity:${day}`;
  const samples: MetricSample[] = [];
  if (typeof item.steps === 'number') {
    samples.push(metricSample(userId, `${base}:steps`, 'steps', item.steps, startTime, endTime));
  }
  if (typeof item.active_calories === 'number') {
    samples.push(
      metricSample(
        userId,
        `${base}:active_energy_kj`,
        'active_energy_kj',
        kcalToKj(item.active_calories),
        startTime,
        endTime,
      ),
    );
  }
  return samples;
}

export function mapPolarCardioLoad(item: PolarCardioLoad, userId: string): MetricSample[] {
  if (item.cardio_load === undefined || item.cardio_load === null) return [];
  const time = `${item.date}T00:00:00.000Z`;
  return [
    metricSample(
      userId,
      `polar:cardio_load:${item.date}:strain`,
      'strain_score',
      item.cardio_load,
      time,
      time,
    ),
  ];
}
