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

import { deterministicUuidV7 } from '../ids.js';
import { parseProviderPayload } from '../parse.js';
import type {
  OuraDailyActivity,
  OuraDailyReadiness,
  OuraDailySleep,
  OuraHeartRate,
  OuraSleep,
  OuraVo2Max,
  OuraWorkout,
} from './schemas.js';

const OURA_SPORT_MAP: Readonly<Record<string, Sport>> = {
  running: 'run',
  trail_running: 'trail_run',
  trail_run: 'trail_run',
  cycling: 'ride',
  cycling_road: 'ride',
  mountain_biking: 'ride',
  indoor_cycling: 'virtual_ride',
  virtual_cycling: 'virtual_ride',
  swimming: 'swim',
  open_water_swimming: 'open_water_swim',
  walking: 'walk',
  hiking: 'hike',
  rowing: 'row',
  indoor_rowing: 'row',
  strength_training: 'strength',
  weight_training: 'strength',
  yoga: 'yoga',
  pilates: 'pilates',
  hiit: 'hiit',
  high_intensity_interval_training: 'hiit',
  skiing: 'ski',
  downhill_skiing: 'ski',
  cross_country_skiing: 'ski',
  paddling: 'paddle',
  kayaking: 'paddle',
  tennis: 'team_sport',
  basketball: 'team_sport',
  football: 'team_sport',
  soccer: 'team_sport',
  rugby: 'team_sport',
  volleyball: 'team_sport',
};

/** Maps an Oura workout activity to a core Sport, falling back to `other`. */
export function mapOuraActivity(activity: string): Sport {
  const key = activity
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  return OURA_SPORT_MAP[key] ?? 'other';
}

function toUtcIso(value: string): string {
  return new Date(value).toISOString();
}

function dailyTime(day: string, timestamp: string | null | undefined): string {
  return timestamp === undefined || timestamp === null
    ? `${day}T00:00:00.000Z`
    : toUtcIso(timestamp);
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
      source: 'oura',
      sourceRecordId,
      type,
      value,
      startTime,
      endTime,
    },
    `Oura metric ${sourceRecordId}`,
    'oura',
  );
}

export interface MappedOuraSleep {
  sleepSession?: SleepSession;
  samples: MetricSample[];
}

export function mapOuraSleep(item: OuraSleep, userId: string): MappedOuraSleep {
  if (item.type === 'deleted' || item.type === 'rest') return { samples: [] };
  const startTime = toUtcIso(item.bedtime_start);
  const endTime = toUtcIso(item.bedtime_end);
  const sourceRecordId = `oura:sleep:${item.id}`;
  const candidate: Record<string, unknown> = {
    id: deterministicUuidV7(sourceRecordId),
    userId,
    source: 'oura',
    sourceRecordId,
    startTime,
    endTime,
  };
  if (
    typeof item.awake_time === 'number' &&
    typeof item.light_sleep_duration === 'number' &&
    typeof item.deep_sleep_duration === 'number' &&
    typeof item.rem_sleep_duration === 'number'
  ) {
    candidate.stagesS = {
      awake: item.awake_time,
      light: item.light_sleep_duration,
      deep: item.deep_sleep_duration,
      rem: item.rem_sleep_duration,
    };
  }
  if (typeof item.efficiency === 'number') candidate.efficiencyPct = item.efficiency;
  const sleepSession = parseProviderPayload(
    SleepSessionSchema,
    candidate,
    `Oura sleep ${item.id}`,
    'oura',
  );
  const samples: MetricSample[] = [];
  if (typeof item.average_hrv === 'number') {
    samples.push(
      metricSample(
        userId,
        `${sourceRecordId}:hrv`,
        'hrv_rmssd_ms',
        item.average_hrv,
        startTime,
        endTime,
      ),
    );
  }
  if (typeof item.lowest_heart_rate === 'number') {
    samples.push(
      metricSample(
        userId,
        `${sourceRecordId}:lowest_hr`,
        'resting_hr',
        item.lowest_heart_rate,
        startTime,
        endTime,
      ),
    );
  }
  return { sleepSession, samples };
}

export function mapOuraDailySleep(item: OuraDailySleep, userId: string): MetricSample[] {
  if (typeof item.score !== 'number') return [];
  const time = dailyTime(item.day, item.timestamp);
  return [
    metricSample(
      userId,
      `oura:daily_sleep:${item.id}:score`,
      'sleep_score',
      item.score,
      time,
      time,
    ),
  ];
}

export function mapOuraDailyReadiness(item: OuraDailyReadiness, userId: string): MetricSample[] {
  const time = dailyTime(item.day, item.timestamp);
  const samples: MetricSample[] = [];
  if (typeof item.score === 'number') {
    samples.push(
      metricSample(
        userId,
        `oura:daily_readiness:${item.id}:score`,
        'readiness_score',
        item.score,
        time,
        time,
      ),
    );
  }
  if (typeof item.temperature_deviation === 'number') {
    samples.push(
      metricSample(
        userId,
        `oura:daily_readiness:${item.id}:temperature_deviation`,
        'skin_temp_delta_c',
        item.temperature_deviation,
        time,
        time,
      ),
    );
  }
  return samples;
}

export function mapOuraDailyActivity(item: OuraDailyActivity, userId: string): MetricSample[] {
  const time = dailyTime(item.day, item.timestamp);
  const samples: MetricSample[] = [];
  if (typeof item.steps === 'number') {
    samples.push(
      metricSample(userId, `oura:daily_activity:${item.id}:steps`, 'steps', item.steps, time, time),
    );
  }
  if (typeof item.active_calories === 'number') {
    samples.push(
      metricSample(
        userId,
        `oura:daily_activity:${item.id}:active_energy_kj`,
        'active_energy_kj',
        kcalToKj(item.active_calories),
        time,
        time,
      ),
    );
  }
  return samples;
}

export function mapOuraHeartRate(item: OuraHeartRate, userId: string): MetricSample {
  const time = toUtcIso(item.timestamp);
  return metricSample(
    userId,
    `oura:heartrate:${String(item.timestamp_unix)}`,
    'heart_rate_bpm',
    item.bpm,
    time,
    time,
  );
}

export function mapOuraWorkout(item: OuraWorkout, userId: string): Workout {
  const startTime = toUtcIso(item.start_datetime);
  const endTime = toUtcIso(item.end_datetime);
  const sourceRecordId = `oura:workout:${item.id}`;
  const candidate: Record<string, unknown> = {
    id: deterministicUuidV7(sourceRecordId),
    userId,
    source: 'oura',
    sourceRecordId,
    originApp: 'Oura',
    sport: mapOuraActivity(item.activity),
    startTime,
    endTime,
    durationS: (Date.parse(endTime) - Date.parse(startTime)) / 1000,
  };
  if (typeof item.distance === 'number') candidate.distanceM = item.distance;
  if (typeof item.calories === 'number') candidate.energyKJ = kcalToKj(item.calories);
  if (typeof item.label === 'string' && item.label.trim().length > 0) {
    candidate.notes = item.label.trim();
  }
  return parseProviderPayload(WorkoutSchema, candidate, `Oura workout ${item.id}`, 'oura');
}

export function mapOuraVo2Max(item: OuraVo2Max, userId: string): MetricSample {
  const time = dailyTime(item.day, item.timestamp);
  return metricSample(userId, `oura:vo2_max:${item.id}`, 'vo2max', item.vo2_max, time, time);
}
