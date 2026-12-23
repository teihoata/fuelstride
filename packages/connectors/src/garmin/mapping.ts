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
  GarminActivity,
  GarminBodyComp,
  GarminDaily,
  GarminHrv,
  GarminPushPayload,
  GarminSleep,
  GarminStress,
  GarminUserMetrics,
} from './schemas.js';

/** Attribution text returned alongside every Garmin record (API Brand Guidelines). */
export const GARMIN_ATTRIBUTION = 'Garmin';

/** A core record paired with the attribution text that must be shown with it. */
export interface AttributedRecord<T> {
  record: T;
  attribution: string;
}

export interface GarminRecordSet {
  workouts: AttributedRecord<Workout>[];
  samples: AttributedRecord<MetricSample>[];
  sleepSessions: AttributedRecord<SleepSession>[];
}

const GARMIN_SPORT_MAP: Readonly<Record<string, Sport>> = {
  running: 'run',
  run: 'run',
  street_running: 'run',
  track_running: 'run',
  treadmill_running: 'run',
  indoor_running: 'run',
  virtual_run: 'run',
  indoor_walking: 'walk',
  casual_walking: 'walk',
  speed_walking: 'walk',
  trail_running: 'trail_run',
  trail_run: 'trail_run',
  cycling: 'ride',
  biking: 'ride',
  road_biking: 'ride',
  mountain_biking: 'ride',
  gravel_cycling: 'ride',
  virtual_cycling: 'virtual_ride',
  virtual_ride: 'virtual_ride',
  indoor_cycling: 'virtual_ride',
  swimming: 'swim',
  lap_swimming: 'swim',
  open_water_swimming: 'open_water_swim',
  open_water_swim: 'open_water_swim',
  walking: 'walk',
  walk: 'walk',
  hiking: 'hike',
  hike: 'hike',
  rowing: 'row',
  indoor_rowing: 'row',
  strength_training: 'strength',
  strength: 'strength',
  weight_training: 'strength',
  yoga: 'yoga',
  pilates: 'pilates',
  hiit: 'hiit',
  high_intensity_interval_training: 'hiit',
  skiing: 'ski',
  downhill_skiing: 'ski',
  alpine_skiing: 'ski',
  cross_country_skiing: 'ski',
  backcountry_skiing: 'ski',
  paddling: 'paddle',
  kayaking: 'paddle',
  canoeing: 'paddle',
  stand_up_paddling: 'paddle',
  surfing: 'paddle',
  tennis: 'team_sport',
  basketball: 'team_sport',
  soccer: 'team_sport',
  football: 'team_sport',
  rugby: 'team_sport',
  volleyball: 'team_sport',
};

/** Maps a Garmin activity type or sport type to a core Sport, falling back to `other`. */
export function mapGarminActivityType(type: string): Sport {
  const key = type
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  return GARMIN_SPORT_MAP[key] ?? 'other';
}

function toIso(epochSeconds: number): string {
  return new Date(epochSeconds * 1000).toISOString();
}

function optionalIso(epochSeconds: number | null | undefined): string | undefined {
  return typeof epochSeconds === 'number' ? toIso(epochSeconds) : undefined;
}

function attributed<T>(record: T): AttributedRecord<T> {
  return { record, attribution: GARMIN_ATTRIBUTION };
}

function metricSample(
  userId: string,
  sourceRecordId: string,
  type: MetricType,
  value: number,
  startTime: string,
  endTime: string,
): AttributedRecord<MetricSample> {
  const record = parseProviderPayload(
    MetricSampleSchema,
    {
      id: deterministicUuidV7(sourceRecordId),
      userId,
      source: 'garmin',
      sourceRecordId,
      type,
      value,
      startTime,
      endTime,
    },
    `Garmin metric ${sourceRecordId}`,
    'garmin',
  );
  return attributed(record);
}

function nonEmptyTrimmed(value: string | null | undefined): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function presentNumber(value: number | null | undefined): number | undefined {
  return typeof value === 'number' ? value : undefined;
}

export function mapGarminActivity(item: GarminActivity, userId: string): AttributedRecord<Workout> {
  const startTime = toIso(item.startTimeInSeconds);
  const elapsedSeconds = presentNumber(item.durationInSeconds) ?? 0;
  const endTime = new Date(Date.parse(startTime) + elapsedSeconds * 1000).toISOString();
  const sourceRecordId = `garmin:activity:${String(item.activityId)}`;
  const candidate: Record<string, unknown> = {
    id: deterministicUuidV7(sourceRecordId),
    userId,
    source: 'garmin',
    sourceRecordId,
    sport: mapGarminActivityType(item.activityType ?? item.sportType ?? ''),
    startTime,
    endTime,
    durationS: elapsedSeconds,
  };
  const originDevice = nonEmptyTrimmed(item.deviceName);
  if (originDevice !== undefined) {
    candidate.originApp = 'Garmin Connect';
    candidate.originDevice = originDevice;
  }
  const movingS = presentNumber(item.movingDurationInSeconds);
  if (movingS !== undefined) candidate.movingS = movingS;
  const distanceM = presentNumber(item.distanceInMeters);
  if (distanceM !== undefined) candidate.distanceM = distanceM;
  const elevationGainM = presentNumber(
    item.totalElevationGainInMeters ?? item.elevationGainInMeters,
  );
  if (elevationGainM !== undefined) candidate.elevationGainM = elevationGainM;
  const activeKilocalories = presentNumber(item.activeKilocalories);
  if (activeKilocalories !== undefined) candidate.energyKJ = kcalToKj(activeKilocalories);
  const avgHr = presentNumber(item.averageHeartRateInBeatsPerMinute);
  if (avgHr !== undefined && avgHr > 0) candidate.avgHr = avgHr;
  const maxHr = presentNumber(item.maxHeartRateInBeatsPerMinute);
  if (maxHr !== undefined && maxHr > 0) candidate.maxHr = maxHr;
  const avgPowerW = presentNumber(item.avgPowerInWatts ?? item.averagePowerInWatts);
  if (avgPowerW !== undefined) candidate.avgPowerW = avgPowerW;
  const normPowerW = presentNumber(item.normalizedPowerInWatts ?? item.normPowerInWatts);
  if (normPowerW !== undefined) candidate.normPowerW = normPowerW;
  const avgCadence = presentNumber(
    item.averageCadence ??
      item.averageRunCadenceInStepsPerMinute ??
      item.averageBikingCadenceInRevPerMinute ??
      item.averageBikeCadenceInRoundsPerMinute ??
      item.averageSwimCadenceInStrokesPerMinute,
  );
  if (avgCadence !== undefined) candidate.avgCadence = avgCadence;
  const notes = nonEmptyTrimmed(item.activityName);
  if (notes !== undefined) candidate.notes = notes;
  const record = parseProviderPayload(
    WorkoutSchema,
    candidate,
    `Garmin activity ${String(item.activityId)}`,
    'garmin',
  );
  return attributed(record);
}

export function mapGarminDaily(
  item: GarminDaily,
  userId: string,
): AttributedRecord<MetricSample>[] {
  const startTime = toIso(item.startTimeInSeconds);
  const duration = presentNumber(item.durationInSeconds) ?? 0;
  const endTime = new Date(Date.parse(startTime) + duration * 1000).toISOString();
  const base = `garmin:daily:${item.summaryId}`;
  const samples: AttributedRecord<MetricSample>[] = [];
  const steps = presentNumber(item.steps ?? item.totalSteps);
  if (steps !== undefined) {
    samples.push(metricSample(userId, `${base}:steps`, 'steps', steps, startTime, endTime));
  }
  const activeKilocalories = presentNumber(item.activeKilocalories);
  if (activeKilocalories !== undefined) {
    samples.push(
      metricSample(
        userId,
        `${base}:active_energy_kj`,
        'active_energy_kj',
        kcalToKj(activeKilocalories),
        startTime,
        endTime,
      ),
    );
  }
  const bmrKilocalories = presentNumber(item.bmrKilocalories);
  if (bmrKilocalories !== undefined) {
    samples.push(
      metricSample(
        userId,
        `${base}:resting_energy_kj`,
        'resting_energy_kj',
        kcalToKj(bmrKilocalories),
        startTime,
        endTime,
      ),
    );
  }
  const restingHr = presentNumber(item.restingHeartRateInBeatsPerMinute);
  if (restingHr !== undefined && restingHr > 0) {
    samples.push(
      metricSample(userId, `${base}:resting_hr`, 'resting_hr', restingHr, startTime, endTime),
    );
  }
  const spo2 = presentNumber(item.averageSpo2 ?? item.lowestSpo2);
  if (spo2 !== undefined) {
    samples.push(metricSample(userId, `${base}:spo2_pct`, 'spo2_pct', spo2, startTime, endTime));
  }
  const respiratoryRate = presentNumber(item.averageWakingRespirationValue);
  if (respiratoryRate !== undefined) {
    samples.push(
      metricSample(
        userId,
        `${base}:respiratory_rate`,
        'respiratory_rate',
        respiratoryRate,
        startTime,
        endTime,
      ),
    );
  }
  const bodyBattery = presentNumber(item.bodyBatteryMostRecentValue);
  if (bodyBattery !== undefined) {
    samples.push(
      metricSample(userId, `${base}:body_battery`, 'body_battery', bodyBattery, startTime, endTime),
    );
  }
  if (item.timeOffsetHeartRateSamples !== undefined) {
    const entries = Object.entries(item.timeOffsetHeartRateSamples).sort(
      ([left], [right]) => Number(left) - Number(right),
    );
    for (const [offset, bpm] of entries) {
      if (!Number.isFinite(Number(offset))) continue;
      const time = new Date(Date.parse(startTime) + Number(offset) * 1000).toISOString();
      samples.push(
        metricSample(userId, `${base}:heart_rate:${offset}`, 'heart_rate_bpm', bpm, time, time),
      );
    }
  }
  return samples;
}

export function mapGarminSleep(item: GarminSleep, userId: string): AttributedRecord<SleepSession> {
  const startTime = toIso(item.startTimeInSeconds);
  const endTime = new Date(Date.parse(startTime) + item.durationInSeconds * 1000).toISOString();
  const sourceRecordId = `garmin:sleep:${item.summaryId}`;
  const candidate: Record<string, unknown> = {
    id: deterministicUuidV7(sourceRecordId),
    userId,
    source: 'garmin',
    sourceRecordId,
    startTime,
    endTime,
  };
  if (
    typeof item.deepSleepDurationInSeconds === 'number' &&
    typeof item.lightSleepDurationInSeconds === 'number' &&
    typeof item.remSleepInSeconds === 'number'
  ) {
    candidate.stagesS = {
      awake: item.awakeDurationInSeconds ?? 0,
      light: item.lightSleepDurationInSeconds,
      deep: item.deepSleepDurationInSeconds,
      rem: item.remSleepInSeconds,
    };
  }
  const record = parseProviderPayload(
    SleepSessionSchema,
    candidate,
    `Garmin sleep ${item.summaryId}`,
    'garmin',
  );
  return attributed(record);
}

export function mapGarminHrv(item: GarminHrv, userId: string): AttributedRecord<MetricSample>[] {
  if (item.lastNightAvg === undefined || item.lastNightAvg === null) return [];
  const startTime =
    optionalIso(item.startTimeInSeconds) ??
    (item.calendarDate === undefined ? undefined : `${item.calendarDate}T00:00:00.000Z`);
  if (startTime === undefined) return [];
  const duration = presentNumber(item.durationInSeconds) ?? 0;
  const endTime = new Date(Date.parse(startTime) + duration * 1000).toISOString();
  return [
    metricSample(
      userId,
      `garmin:hrv:${item.summaryId}:last_night_avg`,
      'hrv_rmssd_ms',
      item.lastNightAvg,
      startTime,
      endTime,
    ),
  ];
}

/**
 * Maps a stressDetails summary. Body Battery readings become `body_battery`
 * samples; stress-level readings are parsed but not stored because the core
 * `MetricType` enum has no stress score type yet.
 */
export function mapGarminStress(
  item: GarminStress,
  userId: string,
): AttributedRecord<MetricSample>[] {
  const values = item.timeOffsetBodyBatteryValues;
  if (values === undefined) return [];
  const entries = Object.entries(values).sort(([left], [right]) => Number(left) - Number(right));
  const samples: AttributedRecord<MetricSample>[] = [];
  for (const [offset, value] of entries) {
    if (!Number.isFinite(Number(offset))) continue;
    const time = toIso(item.startTimeInSeconds + Number(offset));
    samples.push(
      metricSample(
        userId,
        `garmin:stress:${item.summaryId}:body_battery:${offset}`,
        'body_battery',
        value,
        time,
        time,
      ),
    );
  }
  return samples;
}

export function mapGarminBodyComp(
  item: GarminBodyComp,
  userId: string,
): AttributedRecord<MetricSample>[] {
  const time = toIso(item.measurementTimeInSeconds);
  const base = `garmin:bodycomp:${item.summaryId}`;
  const samples: AttributedRecord<MetricSample>[] = [];
  const weightInGrams = presentNumber(item.weightInGrams);
  if (weightInGrams !== undefined) {
    samples.push(
      metricSample(userId, `${base}:weight_kg`, 'weight_kg', weightInGrams / 1000, time, time),
    );
  }
  const bodyFat = presentNumber(item.bodyFatInPercent);
  if (bodyFat !== undefined) {
    samples.push(metricSample(userId, `${base}:body_fat_pct`, 'body_fat_pct', bodyFat, time, time));
  }
  return samples;
}

export function mapGarminUserMetrics(
  item: GarminUserMetrics,
  userId: string,
): AttributedRecord<MetricSample>[] {
  if (item.vo2Max === undefined || item.vo2Max === null) return [];
  const time =
    optionalIso(item.startTimeInSeconds) ??
    (item.calendarDate === undefined ? undefined : `${item.calendarDate}T00:00:00.000Z`);
  if (time === undefined) return [];
  return [
    metricSample(
      userId,
      `garmin:user_metrics:${item.summaryId}:vo2max`,
      'vo2max',
      item.vo2Max,
      time,
      time,
    ),
  ];
}

/** Maps a parsed Garmin push envelope to attributed core records. */
export function mapGarminPayload(payload: GarminPushPayload, userId: string): GarminRecordSet {
  const workouts: AttributedRecord<Workout>[] = [];
  const samples: AttributedRecord<MetricSample>[] = [];
  const sleepSessions: AttributedRecord<SleepSession>[] = [];
  for (const item of payload.activities ?? []) workouts.push(mapGarminActivity(item, userId));
  for (const item of payload.dailies ?? []) samples.push(...mapGarminDaily(item, userId));
  for (const item of payload.sleeps ?? []) sleepSessions.push(mapGarminSleep(item, userId));
  for (const item of payload.hrv ?? []) samples.push(...mapGarminHrv(item, userId));
  for (const item of payload.stressDetails ?? []) samples.push(...mapGarminStress(item, userId));
  for (const item of payload.bodyComps ?? []) samples.push(...mapGarminBodyComp(item, userId));
  for (const item of payload.userMetrics ?? []) samples.push(...mapGarminUserMetrics(item, userId));
  return {
    workouts: dedupeAttributed(workouts),
    samples: dedupeAttributed(samples),
    sleepSessions: dedupeAttributed(sleepSessions),
  };
}

export function dedupeAttributed<T extends { sourceRecordId: string }>(
  records: readonly AttributedRecord<T>[],
): AttributedRecord<T>[] {
  const byRecordId = new Map<string, AttributedRecord<T>>();
  for (const entry of records) byRecordId.set(entry.record.sourceRecordId, entry);
  return [...byRecordId.values()];
}
