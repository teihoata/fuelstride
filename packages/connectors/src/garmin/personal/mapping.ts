import {
  addDays,
  kcalToKj,
  localDateInTimeZone,
  MetricSampleSchema,
  SleepSessionSchema,
  startOfLocalDateInTimeZone,
  WorkoutSchema,
  type MetricSample,
  type MetricType,
  type SleepSession,
  type Workout,
} from '@fuelstride/core';

import { deterministicUuidV7 } from '../../ids.js';
import { mapGarminActivityType } from '../mapping.js';
import {
  ActivitySchema,
  DailySummarySchema,
  HrvSchema,
  MaxMetSchema,
  NapSchema,
  SleepSchema,
  WeightSchema,
  type PersonalActivity,
} from './schemas.js';

export interface MappingContext {
  userId: string;
  /** The person's time zone: a Garmin calendar date is that day here. */
  timeZone: string;
}

/**
 * Garmin's schema calls weight kilograms and gives no unit for bone and muscle mass, while its
 * web app has long reported grams. No person or body part weighs over 500 kg, so larger values
 * are grams.
 */
function kilograms(value: number): number {
  return value > 500 ? value / 1000 : value;
}

function positive(value: number | null | undefined): number | undefined {
  return typeof value === 'number' && value > 0 ? value : undefined;
}

/** Garmin reports -1 or -2 where it has no reading. */
function nonNegative(value: number | null | undefined): number | undefined {
  return typeof value === 'number' && value >= 0 ? value : undefined;
}

/** Epoch milliseconds, or ISO text that Garmin gives in GMT with or without a zone suffix. */
function toIso(value: number | string | null | undefined): string | undefined {
  if (value === null || value === undefined) return undefined;
  let ms: number;
  if (typeof value === 'number') {
    ms = value;
  } else {
    const text = value.trim().replace(' ', 'T');
    ms = Date.parse(/(?:Z|[+-]\d{2}:?\d{2})$/.test(text) ? text : `${text}Z`);
  }
  return Number.isFinite(ms) && ms > 0 ? new Date(ms).toISOString() : undefined;
}

interface Interval {
  startTime: string;
  endTime: string;
}

/** The whole local day, which is 23 or 25 hours long when daylight saving changes. */
export function localDay(date: string, timeZone: string): Interval {
  return {
    startTime: startOfLocalDateInTimeZone(date, timeZone),
    endTime: startOfLocalDateInTimeZone(addDays(date, 1), timeZone),
  };
}

function sample(
  context: MappingContext,
  sourceRecordId: string,
  type: MetricType,
  value: number | undefined,
  interval: Interval,
): MetricSample[] {
  if (value === undefined) return [];
  const parsed = MetricSampleSchema.safeParse({
    id: deterministicUuidV7(sourceRecordId),
    userId: context.userId,
    source: 'garmin',
    sourceRecordId,
    type,
    value,
    ...interval,
  });
  return parsed.success ? [parsed.data] : [];
}

function zoneSeconds(item: PersonalActivity): number[] | undefined {
  const zones = [
    item.hrTimeInZone_1,
    item.hrTimeInZone_2,
    item.hrTimeInZone_3,
    item.hrTimeInZone_4,
    item.hrTimeInZone_5,
  ];
  if (zones.every((zone) => nonNegative(zone) === undefined)) return undefined;
  return zones.map((zone) => nonNegative(zone) ?? 0);
}

export function mapActivity(value: unknown, context: MappingContext): Workout[] {
  const parsed = ActivitySchema.safeParse(value);
  if (!parsed.success) return [];
  const item = parsed.data;
  const startTime = toIso(item.startTimeGMT) ?? toIso(item.beginTimestamp);
  const durationS = nonNegative(item.duration) ?? nonNegative(item.elapsedDuration);
  if (startTime === undefined || durationS === undefined) return [];
  const elapsedS = Math.max(durationS, nonNegative(item.elapsedDuration) ?? 0);
  const sourceRecordId = activityRecordId(item.activityId);
  const calories = nonNegative(item.calories);
  const avgHr = positive(item.averageHR);
  const maxHr = positive(item.maxHR);
  const name = item.activityName?.trim();
  const workout = WorkoutSchema.safeParse({
    id: deterministicUuidV7(sourceRecordId),
    userId: context.userId,
    source: 'garmin',
    sourceRecordId,
    originApp: 'Garmin Connect',
    sport: mapGarminActivityType(item.activityType?.typeKey ?? ''),
    startTime,
    endTime: new Date(Date.parse(startTime) + elapsedS * 1000).toISOString(),
    durationS,
    movingS: nonNegative(item.movingDuration),
    distanceM: nonNegative(item.distance),
    elevationGainM: nonNegative(item.elevationGain),
    // Active energy, as the phone health stores report it: the total less the resting part.
    energyKJ:
      calories === undefined
        ? undefined
        : kcalToKj(Math.max(0, calories - (nonNegative(item.bmrCalories) ?? 0))),
    avgHr,
    maxHr: maxHr !== undefined && avgHr !== undefined && maxHr < avgHr ? undefined : maxHr,
    avgPowerW: nonNegative(item.avgPower),
    normPowerW: nonNegative(item.normPower),
    avgCadence: nonNegative(
      item.averageRunningCadenceInStepsPerMinute ??
        item.averageBikingCadenceInRevPerMinute ??
        item.averageSwimCadenceInStrokesPerMinute,
    ),
    hrZoneSeconds: zoneSeconds(item),
    notes: name === '' ? undefined : name,
  });
  return workout.success ? [workout.data] : [];
}

export function activityRecordId(activityId: number | string): string {
  return `garmin:activity:${String(activityId)}`;
}

export function mapDailySummary(value: unknown, context: MappingContext): MetricSample[] {
  const parsed = DailySummarySchema.safeParse(value);
  if (!parsed.success) return [];
  const day = parsed.data;
  // A day the watch was not worn has activity data only: its zeroes are not measurements.
  if (day.includesWellnessData === false) return [];
  const interval = localDay(day.calendarDate, context.timeZone);
  const base = `garmin:daily:${day.calendarDate}`;
  const active = nonNegative(day.calories?.burnedActive);
  const resting = positive(day.calories?.burnedResting);
  const values: [MetricType, number | undefined][] = [
    ['steps', nonNegative(day.movement?.steps?.value)],
    ['active_energy_kj', active === undefined ? undefined : kcalToKj(active)],
    ['resting_energy_kj', resting === undefined ? undefined : kcalToKj(resting)],
    ['resting_hr', positive(day.heartRate?.restingValue)],
    ['respiratory_rate', positive(day.respiration?.avgValue)],
    ['spo2_pct', positive(day.pulseOx?.avgValue)],
    ['body_battery', nonNegative(day.bodyBattery?.latestValue)],
  ];
  return values.flatMap(([type, amount]) =>
    sample(context, `${base}:${type}`, type, amount, interval),
  );
}

function sleepSession(
  context: MappingContext,
  sourceRecordId: string,
  startTime: string | undefined,
  endTime: string | undefined,
  stagesS?: SleepSession['stagesS'],
): SleepSession[] {
  if (startTime === undefined || endTime === undefined) return [];
  const parsed = SleepSessionSchema.safeParse({
    id: deterministicUuidV7(sourceRecordId),
    userId: context.userId,
    source: 'garmin',
    sourceRecordId,
    startTime,
    endTime,
    stagesS,
  });
  return parsed.success ? [parsed.data] : [];
}

export function mapSleep(
  value: unknown,
  context: MappingContext,
): { sleepSessions: SleepSession[]; samples: MetricSample[] } {
  const parsed = SleepSchema.safeParse(value);
  if (!parsed.success) return { sleepSessions: [], samples: [] };
  const night = parsed.data;
  const deep = nonNegative(night.deepSleepSeconds);
  const light = nonNegative(night.lightSleepSeconds);
  const rem = nonNegative(night.remSleepSeconds);
  const stages =
    deep !== undefined && light !== undefined && rem !== undefined && deep + light + rem > 0
      ? { awake: nonNegative(night.awakeSleepSeconds) ?? 0, light, deep, rem }
      : undefined;
  const sleepSessions = sleepSession(
    context,
    `garmin:sleep:${night.calendarDate}`,
    toIso(night.sleepStartTimestampGMT),
    toIso(night.sleepEndTimestampGMT),
    stages,
  );
  for (const entry of night.dailyNapDTOS ?? []) {
    const nap = NapSchema.safeParse(entry);
    if (!nap.success) continue;
    const start = toIso(nap.data.napStartTimestampGMT);
    sleepSessions.push(
      ...sleepSession(
        context,
        `garmin:nap:${String(start)}`,
        start,
        toIso(nap.data.napEndTimestampGMT),
      ),
    );
  }
  const samples = sample(
    context,
    `garmin:sleep:${night.calendarDate}:sleep_score`,
    'sleep_score',
    positive(night.sleepScores?.overall?.value),
    localDay(night.calendarDate, context.timeZone),
  );
  return { sleepSessions, samples };
}

/** Garmin's overnight HRV average is an RMSSD figure. */
export function mapHrv(value: unknown, context: MappingContext): MetricSample[] {
  const parsed = HrvSchema.safeParse(value);
  if (!parsed.success) return [];
  const { calendarDate, lastNightAvg } = parsed.data;
  return sample(
    context,
    `garmin:hrv:${calendarDate}`,
    'hrv_rmssd_ms',
    positive(lastNightAvg),
    localDay(calendarDate, context.timeZone),
  );
}

export function mapMaxMet(value: unknown, context: MappingContext): MetricSample[] {
  const parsed = MaxMetSchema.safeParse(value);
  if (!parsed.success) return [];
  // One VO2 max per day: the general (running) estimate, else the cycling one.
  const { generic, cycling } = parsed.data;
  for (const entry of [generic, cycling]) {
    const vo2 = positive(entry?.vo2MaxPreciseValue) ?? positive(entry?.vo2MaxValue);
    const date = entry?.calendarDate;
    if (vo2 === undefined || typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      continue;
    }
    return sample(
      context,
      `garmin:vo2max:${date}`,
      'vo2max',
      vo2,
      localDay(date, context.timeZone),
    );
  }
  return [];
}

export function mapWeight(value: unknown, context: MappingContext): MetricSample[] {
  const parsed = WeightSchema.safeParse(value);
  if (!parsed.success) return [];
  const entry = parsed.data;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(entry.calendarDate ?? '')
    ? (entry.calendarDate ?? undefined)
    : undefined;
  let time = toIso(entry.timestampGMT);
  // Keep the day Garmin gives, even when the watch and the profile disagree on the time zone.
  if (
    date !== undefined &&
    (time === undefined || localDateInTimeZone(time, context.timeZone) !== date)
  ) {
    time = new Date(
      Date.parse(startOfLocalDateInTimeZone(date, context.timeZone)) + 12 * 3_600_000,
    ).toISOString();
  }
  if (time === undefined) return [];
  const interval = { startTime: time, endTime: time };
  const base = `garmin:weight:${String(entry.timestampGMT ?? date)}`;
  const weight = positive(entry.weight);
  const bone = positive(entry.boneMass);
  const muscle = positive(entry.muscleMass);
  const values: [MetricType, number | undefined][] = [
    ['weight_kg', weight === undefined ? undefined : kilograms(weight)],
    ['body_fat_pct', positive(entry.bodyFat)],
    ['bone_mass_kg', bone === undefined ? undefined : kilograms(bone)],
    ['muscle_mass_kg', muscle === undefined ? undefined : kilograms(muscle)],
  ];
  return values.flatMap(([type, amount]) =>
    sample(context, `${base}:${type}`, type, amount, interval),
  );
}
