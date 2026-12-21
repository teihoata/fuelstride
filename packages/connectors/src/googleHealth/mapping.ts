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
  GoogleBodyFat,
  GoogleDailyHeartRateVariability,
  GoogleDailyRestingHeartRate,
  GoogleDailyVo2Max,
  GoogleDate,
  GoogleExercise,
  GoogleHealthPoint,
  GoogleHeartRate,
  GoogleHeartRateVariability,
  GoogleSleep,
  GoogleSteps,
  GoogleVo2Max,
  GoogleWeight,
} from './schemas.js';

const GOOGLE_EXERCISE_TYPE_MAP: Readonly<Record<string, Sport>> = {
  RUNNING: 'run',
  TRACK_RUN: 'run',
  INCLINE_RUN: 'run',
  STROLLER_RUN: 'run',
  ULTRA_RUNNING: 'run',
  TRAIL_RUN: 'trail_run',
  SKYRUNNING: 'trail_run',
  BIKING: 'ride',
  OUTDOOR_BIKE: 'ride',
  MOUNTAIN_BIKE: 'ride',
  GRAVEL_BIKING: 'ride',
  CYCLOCROSS: 'ride',
  BMX: 'ride',
  BIKEPACKING: 'ride',
  TRACK_CYCLING: 'ride',
  ELECTRIC_BIKE: 'ride',
  STATIONARY_BIKE: 'virtual_ride',
  SPINNING: 'virtual_ride',
  ASSAULT_BIKE: 'virtual_ride',
  SWIMMING: 'swim',
  SWIMMING_POOL: 'swim',
  SWIMMING_OPEN_WATER: 'open_water_swim',
  WALKING: 'walk',
  POWER_WALKING: 'walk',
  RACE_WALKING: 'walk',
  TREADMILL_WALK: 'walk',
  INCLINE_WALK: 'walk',
  STROLLER_WALK: 'walk',
  WALK_WITH_WEIGHTS: 'walk',
  NORDIC_WALKING: 'walk',
  DOG_WALKING: 'walk',
  RUCKING: 'walk',
  HIKING: 'hike',
  BACKPACKING: 'hike',
  MOUNTAINEERING: 'hike',
  ROWING: 'row',
  ROWING_MACHINE: 'row',
  STRENGTH_TRAINING: 'strength',
  WEIGHTLIFTING: 'strength',
  OLYMPIC_WEIGHTLIFTING: 'strength',
  POWERLIFTING: 'strength',
  WEIGHTS: 'strength',
  FREE_WEIGHTS: 'strength',
  WEIGHT_MACHINES: 'strength',
  BODY_WEIGHT: 'strength',
  CALISTHENICS: 'strength',
  CROSSFIT: 'strength',
  HYROX: 'strength',
  CIRCUIT_TRAINING: 'strength',
  BOOTCAMP: 'strength',
  FUNCTIONAL_STRENGTH_TRAINING: 'strength',
  ISOMETRIC_TRAINING: 'strength',
  RESISTANCE_BANDS: 'strength',
  SANDBAG_TRAINING: 'strength',
  TRX: 'strength',
  CORE_TRAINING: 'strength',
  BODY_FIT_TRAINING: 'strength',
  F45_TRAINING: 'strength',
  ORANGETHEORY: 'strength',
  BARRYS: 'strength',
  ONE_REBEL: 'strength',
  SOLIDCORE: 'strength',
  YOGA: 'yoga',
  YOGA_VINYASA: 'yoga',
  YOGA_HATHA: 'yoga',
  YOGA_ASHTANGA: 'yoga',
  YOGA_BIKRAM: 'yoga',
  YOGA_KUNDALINI: 'yoga',
  YOGA_POWER: 'yoga',
  YOGA_RESTORATIVE: 'yoga',
  YOGA_YIN: 'yoga',
  YOGA_ACRO: 'yoga',
  YOGA_AERIAL: 'yoga',
  COREPOWER_YOGA: 'yoga',
  PILATES: 'pilates',
  MAT_PILATES: 'pilates',
  CLUB_PILATES: 'pilates',
  PILATES_REFORMER: 'pilates',
  BARRE_CLASS: 'pilates',
  BARRE3: 'pilates',
  PURE_BARRE: 'pilates',
  PVOLVE: 'pilates',
  HIIT: 'hiit',
  TABATA_WORKOUT: 'hiit',
  INTERVAL_WORKOUT: 'hiit',
  SKIING: 'ski',
  CROSS_COUNTRY_SKI: 'ski',
  DOWNHILL_SKI: 'ski',
  BACKCOUNTRY_SKIING: 'ski',
  SNOWBOARDING: 'ski',
  SNOWSHOEING: 'ski',
  SKIJORING: 'ski',
  PADDLEBOARDING: 'paddle',
  CANOEING: 'paddle',
  KAYAKING: 'paddle',
  CANOE_POLO: 'paddle',
  DRAGON_BOATING: 'paddle',
  OUTRIGGER_CANOEING: 'paddle',
  SURFING: 'paddle',
  WINDSURFING: 'paddle',
  KITESURFING: 'paddle',
  SOCCER: 'team_sport',
  FOOTBALL_AMERICAN: 'team_sport',
  FOOTBALL_AUSTRALIAN: 'team_sport',
  RUGBY: 'team_sport',
  BASKETBALL: 'team_sport',
  VOLLEYBALL: 'team_sport',
  NETBALL: 'team_sport',
  HOCKEY: 'team_sport',
  FIELD_HOCKEY: 'team_sport',
  ICE_HOCKEY: 'team_sport',
  BASEBALL: 'team_sport',
  SOFTBALL: 'team_sport',
  TENNIS: 'team_sport',
  BADMINTON: 'team_sport',
  TABLE_TENNIS: 'team_sport',
  SQUASH: 'team_sport',
  RACQUETBALL: 'team_sport',
  CRICKET: 'team_sport',
  LACROSSE: 'team_sport',
  HANDBALL: 'team_sport',
  FUTSAL: 'team_sport',
  WATER_POLO: 'team_sport',
};

/** Maps a Google Health exercise type to a core Sport, falling back to `other`. */
export function mapGoogleExerciseType(exerciseType: string): Sport {
  const key = exerciseType
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');
  return GOOGLE_EXERCISE_TYPE_MAP[key] ?? 'other';
}

function toUtcIso(value: string): string {
  return new Date(value).toISOString();
}

function dateString(date: GoogleDate): string {
  const month = String(date.month).padStart(2, '0');
  const day = String(date.day).padStart(2, '0');
  return `${String(date.year).padStart(4, '0')}-${month}-${day}`;
}

function dateTimeStart(date: GoogleDate): string {
  return `${dateString(date)}T00:00:00.000Z`;
}

function pointName(point: GoogleHealthPoint): string | undefined {
  if ('dataPointName' in point && point.dataPointName !== undefined) return point.dataPointName;
  if ('name' in point && point.name !== undefined) return point.name;
  return undefined;
}

function pointSourceKey(point: GoogleHealthPoint, dataType: string, fallback: string): string {
  const name = pointName(point);
  if (name !== undefined && name.length > 0) return `google_health:${dataType}:${name}`;
  const dataSource = 'dataSource' in point ? point.dataSource : undefined;
  const source =
    dataSource?.application?.packageName ?? dataSource?.device?.displayName ?? 'reconciled';
  return `google_health:${dataType}:${source}:${fallback}`;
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
      source: 'google_health',
      sourceRecordId,
      type,
      value,
      startTime,
      endTime,
    },
    `Google Health metric ${sourceRecordId}`,
    'google_health',
  );
}

export function mapGoogleSteps(point: GoogleHealthPoint, userId: string): MetricSample[] {
  const steps: GoogleSteps | undefined = point.steps;
  if (steps === undefined) return [];
  const startTime = toUtcIso(steps.interval.startTime);
  const endTime = toUtcIso(steps.interval.endTime);
  const sourceRecordId = pointSourceKey(point, 'steps', `${startTime}:${endTime}`);
  return [metricSample(userId, sourceRecordId, 'steps', steps.count, startTime, endTime)];
}

export function mapGoogleHeartRate(point: GoogleHealthPoint, userId: string): MetricSample[] {
  const heartRate: GoogleHeartRate | undefined = point.heartRate;
  if (heartRate === undefined) return [];
  const time = toUtcIso(heartRate.sampleTime.physicalTime);
  const sourceRecordId = pointSourceKey(point, 'heart-rate', time);
  return [
    metricSample(userId, sourceRecordId, 'heart_rate_bpm', heartRate.beatsPerMinute, time, time),
  ];
}

export function mapGoogleDailyRestingHeartRate(
  point: GoogleHealthPoint,
  userId: string,
): MetricSample[] {
  const resting: GoogleDailyRestingHeartRate | undefined = point.dailyRestingHeartRate;
  if (resting === undefined) return [];
  const time = dateTimeStart(resting.date);
  const sourceRecordId = pointSourceKey(
    point,
    'daily-resting-heart-rate',
    dateString(resting.date),
  );
  return [metricSample(userId, sourceRecordId, 'resting_hr', resting.beatsPerMinute, time, time)];
}

export function mapGoogleDailyHeartRateVariability(
  point: GoogleHealthPoint,
  userId: string,
): MetricSample[] {
  const hrv: GoogleDailyHeartRateVariability | undefined = point.dailyHeartRateVariability;
  if (hrv === undefined) return [];
  // Google defines averageHeartRateVariabilityMilliseconds as average HRV calculated using RMSSD
  // between heartbeats, and the deep-sleep field is explicitly RMSSD too.
  const value =
    hrv.averageHeartRateVariabilityMilliseconds ??
    hrv.deepSleepRootMeanSquareOfSuccessiveDifferencesMilliseconds;
  if (value === undefined) return [];
  const time = dateTimeStart(hrv.date);
  const sourceRecordId = pointSourceKey(
    point,
    'daily-heart-rate-variability',
    dateString(hrv.date),
  );
  return [metricSample(userId, sourceRecordId, 'hrv_rmssd_ms', value, time, time)];
}

export function mapGoogleHeartRateVariability(
  point: GoogleHealthPoint,
  userId: string,
): MetricSample[] {
  const hrv: GoogleHeartRateVariability | undefined = point.heartRateVariability;
  if (hrv === undefined) return [];
  const time = toUtcIso(hrv.sampleTime.physicalTime);
  const baseId = pointSourceKey(point, 'heart-rate-variability', time);
  const samples: MetricSample[] = [];
  if (hrv.rootMeanSquareOfSuccessiveDifferencesMilliseconds !== undefined) {
    samples.push(
      metricSample(
        userId,
        `${baseId}:rmssd`,
        'hrv_rmssd_ms',
        hrv.rootMeanSquareOfSuccessiveDifferencesMilliseconds,
        time,
        time,
      ),
    );
  }
  if (hrv.standardDeviationMilliseconds !== undefined) {
    samples.push(
      metricSample(
        userId,
        `${baseId}:sdnn`,
        'hrv_sdnn_ms',
        hrv.standardDeviationMilliseconds,
        time,
        time,
      ),
    );
  }
  return samples;
}

export function mapGoogleWeight(point: GoogleHealthPoint, userId: string): MetricSample[] {
  const weight: GoogleWeight | undefined = point.weight;
  if (weight === undefined) return [];
  const time = toUtcIso(weight.sampleTime.physicalTime);
  const sourceRecordId = pointSourceKey(point, 'weight', time);
  return [metricSample(userId, sourceRecordId, 'weight_kg', weight.weightGrams / 1000, time, time)];
}

export function mapGoogleBodyFat(point: GoogleHealthPoint, userId: string): MetricSample[] {
  const bodyFat: GoogleBodyFat | undefined = point.bodyFat;
  if (bodyFat === undefined) return [];
  const time = toUtcIso(bodyFat.sampleTime.physicalTime);
  const sourceRecordId = pointSourceKey(point, 'body-fat', time);
  return [metricSample(userId, sourceRecordId, 'body_fat_pct', bodyFat.percentage, time, time)];
}

export function mapGoogleVo2Max(point: GoogleHealthPoint, userId: string): MetricSample[] {
  const vo2Max: GoogleVo2Max | undefined = point.vo2Max;
  if (vo2Max === undefined) return [];
  const time = toUtcIso(vo2Max.sampleTime.physicalTime);
  const sourceRecordId = pointSourceKey(point, 'vo2-max', time);
  return [metricSample(userId, sourceRecordId, 'vo2max', vo2Max.vo2Max, time, time)];
}

export function mapGoogleDailyVo2Max(point: GoogleHealthPoint, userId: string): MetricSample[] {
  const daily: GoogleDailyVo2Max | undefined = point.dailyVo2Max;
  if (daily === undefined) return [];
  const time = dateTimeStart(daily.date);
  const sourceRecordId = pointSourceKey(point, 'daily-vo2-max', dateString(daily.date));
  return [metricSample(userId, sourceRecordId, 'vo2max', daily.vo2Max, time, time)];
}

function parseDurationSeconds(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  const match = /^(\d+(?:\.\d+)?)s$/.exec(value.trim());
  if (match === null) return undefined;
  const seconds = Number(match[1]);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds : undefined;
}

export function mapGoogleExercise(point: GoogleHealthPoint, userId: string): Workout | undefined {
  const exercise: GoogleExercise | undefined = point.exercise;
  if (exercise === undefined) return undefined;
  const startTime = toUtcIso(exercise.interval.startTime);
  const endTime = toUtcIso(exercise.interval.endTime);
  const sourceRecordId = pointSourceKey(
    point,
    'exercise',
    `${startTime}:${endTime}:${exercise.exerciseType}`,
  );
  const durationS = Math.max(0, (Date.parse(endTime) - Date.parse(startTime)) / 1000);
  const candidate: Record<string, unknown> = {
    id: deterministicUuidV7(sourceRecordId),
    userId,
    source: 'google_health',
    sourceRecordId,
    originApp: 'Google Health',
    sport: mapGoogleExerciseType(exercise.exerciseType),
    startTime,
    endTime,
    durationS,
  };
  const deviceName = 'dataSource' in point ? point.dataSource?.device?.displayName : undefined;
  if (deviceName !== undefined && deviceName.trim().length > 0) {
    candidate.originDevice = deviceName.trim();
  }
  const activeSeconds = parseDurationSeconds(exercise.activeDuration);
  if (activeSeconds !== undefined) candidate.movingS = activeSeconds;
  const metrics = exercise.metricsSummary;
  if (metrics.distanceMillimeters !== undefined) {
    candidate.distanceM = metrics.distanceMillimeters / 1000;
  }
  if (metrics.elevationGainMillimeters !== undefined) {
    candidate.elevationGainM = Math.max(0, metrics.elevationGainMillimeters / 1000);
  }
  if (metrics.caloriesKcal !== undefined) {
    candidate.energyKJ = kcalToKj(metrics.caloriesKcal);
  }
  if (metrics.averageHeartRateBeatsPerMinute !== undefined) {
    candidate.avgHr = metrics.averageHeartRateBeatsPerMinute;
  }
  if (metrics.mobilityMetrics?.avgCadenceStepsPerMinute !== undefined) {
    candidate.avgCadence = metrics.mobilityMetrics.avgCadenceStepsPerMinute;
  }
  if (exercise.notes !== undefined && exercise.notes.trim().length > 0) {
    candidate.notes = exercise.notes.trim();
  }
  return parseProviderPayload(
    WorkoutSchema,
    candidate,
    `Google Health exercise ${sourceRecordId}`,
    'google_health',
  );
}

function sleepStagesFromSummary(sleep: GoogleSleep): SleepSession['stagesS'] | undefined {
  const summary = sleep.summary?.stagesSummary;
  if (summary === undefined) return undefined;
  const minutes = new Map<string, number>();
  for (const stage of summary) {
    if (stage.minutes !== undefined) minutes.set(stage.type, stage.minutes);
  }
  const awake = minutes.get('AWAKE');
  const light = minutes.get('LIGHT');
  const deep = minutes.get('DEEP');
  const rem = minutes.get('REM');
  if (awake === undefined || light === undefined || deep === undefined || rem === undefined) {
    return undefined;
  }
  return { awake: awake * 60, light: light * 60, deep: deep * 60, rem: rem * 60 };
}

function sleepStagesFromSegments(sleep: GoogleSleep): SleepSession['stagesS'] | undefined {
  if (sleep.stages === undefined || sleep.stages.length === 0) return undefined;
  const totals = { awake: 0, light: 0, deep: 0, rem: 0 };
  let hasStagedSleep = false;
  for (const stage of sleep.stages) {
    const seconds = Math.max(
      0,
      (Date.parse(toUtcIso(stage.endTime)) - Date.parse(toUtcIso(stage.startTime))) / 1000,
    );
    switch (stage.type) {
      case 'AWAKE':
        totals.awake += seconds;
        break;
      case 'LIGHT':
        totals.light += seconds;
        hasStagedSleep = true;
        break;
      case 'DEEP':
        totals.deep += seconds;
        hasStagedSleep = true;
        break;
      case 'REM':
        totals.rem += seconds;
        hasStagedSleep = true;
        break;
      default:
        break;
    }
  }
  return hasStagedSleep ? totals : undefined;
}

export function mapGoogleSleep(point: GoogleHealthPoint, userId: string): SleepSession | undefined {
  const sleep: GoogleSleep | undefined = point.sleep;
  if (sleep === undefined) return undefined;
  const startTime = toUtcIso(sleep.interval.startTime);
  const endTime = toUtcIso(sleep.interval.endTime);
  const sourceRecordId = pointSourceKey(point, 'sleep', `${startTime}:${endTime}`);
  const candidate: Record<string, unknown> = {
    id: deterministicUuidV7(sourceRecordId),
    userId,
    source: 'google_health',
    sourceRecordId,
    startTime,
    endTime,
  };
  const stagesS = sleepStagesFromSummary(sleep) ?? sleepStagesFromSegments(sleep);
  if (stagesS !== undefined) candidate.stagesS = stagesS;
  const summary = sleep.summary;
  const minutesAsleep = summary?.minutesAsleep;
  const minutesInSleepPeriod = summary?.minutesInSleepPeriod;
  if (
    minutesAsleep !== undefined &&
    minutesAsleep >= 0 &&
    minutesInSleepPeriod !== undefined &&
    minutesInSleepPeriod > 0
  ) {
    const percent = (minutesAsleep / minutesInSleepPeriod) * 100;
    candidate.efficiencyPct = Math.min(100, Math.max(0, Number(percent.toFixed(2))));
  }
  return parseProviderPayload(
    SleepSessionSchema,
    candidate,
    `Google Health sleep ${sourceRecordId}`,
    'google_health',
  );
}
