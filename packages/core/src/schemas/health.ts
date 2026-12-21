import { z } from 'zod';

import {
  IsoDateTime,
  LocalDate,
  NonEmptyString,
  NonNegativeNumber,
  PositiveNumber,
  Uuid,
} from './primitives.js';

export const SOURCE_IDS = [
  'apple_health',
  'health_connect',
  'strava',
  'garmin',
  'oura',
  'whoop',
  'polar',
  'withings',
  'google_health',
  'file_import',
  'manual',
] as const;
export const SourceIdSchema = z.enum(SOURCE_IDS);
export type SourceId = z.infer<typeof SourceIdSchema>;

export const SPORTS = [
  'run',
  'trail_run',
  'ride',
  'virtual_ride',
  'swim',
  'open_water_swim',
  'walk',
  'hike',
  'row',
  'strength',
  'yoga',
  'pilates',
  'hiit',
  'ski',
  'paddle',
  'team_sport',
  'other',
] as const;
export const SportSchema = z.enum(SPORTS);
export type Sport = z.infer<typeof SportSchema>;

export const METRIC_TYPES = [
  'steps',
  'active_energy_kj',
  'resting_energy_kj',
  'resting_hr',
  'heart_rate_bpm',
  'hrv_rmssd_ms',
  'hrv_sdnn_ms',
  'vo2max',
  'weight_kg',
  'body_fat_pct',
  'body_fat_mass_kg',
  'muscle_mass_kg',
  'bone_mass_kg',
  'respiratory_rate',
  'spo2_pct',
  'readiness_score',
  'recovery_score',
  'strain_score',
  'body_battery',
  'sleep_score',
  'skin_temp_delta_c',
] as const;
export const MetricTypeSchema = z.enum(METRIC_TYPES);
export type MetricType = z.infer<typeof MetricTypeSchema>;

export const READINESS_DRIVERS = ['hrv', 'resting_hr', 'sleep', 'load'] as const;
export const ReadinessDriverSchema = z.strictObject({
  key: z.enum(READINESS_DRIVERS),
  contribution: z.number(),
});
export type ReadinessDriver = z.infer<typeof ReadinessDriverSchema>;

export const READINESS_STATUSES = ['insufficient_data', 'ok'] as const;
export const ReadinessSchema = z.discriminatedUnion('status', [
  z.strictObject({ status: z.literal('insufficient_data') }),
  z.strictObject({
    status: z.literal('ok'),
    score: z.int().min(0).max(100),
    drivers: z.array(ReadinessDriverSchema),
  }),
]);
export type Readiness = z.infer<typeof ReadinessSchema>;

export const WorkoutSchema = z
  .strictObject({
    id: Uuid,
    userId: Uuid,
    source: SourceIdSchema,
    sourceRecordId: NonEmptyString,
    originApp: NonEmptyString.optional(),
    originDevice: NonEmptyString.optional(),
    sport: SportSchema,
    startTime: IsoDateTime,
    endTime: IsoDateTime,
    durationS: NonNegativeNumber,
    movingS: NonNegativeNumber.optional(),
    distanceM: NonNegativeNumber.optional(),
    elevationGainM: NonNegativeNumber.optional(),
    energyKJ: NonNegativeNumber.optional(),
    avgHr: PositiveNumber.optional(),
    maxHr: PositiveNumber.optional(),
    avgPowerW: NonNegativeNumber.optional(),
    normPowerW: NonNegativeNumber.optional(),
    avgCadence: NonNegativeNumber.optional(),
    hrZoneSeconds: z.array(NonNegativeNumber).length(5).optional(),
    rpe: z.int().min(1).max(10).optional(),
    load: NonNegativeNumber.optional(),
    notes: NonEmptyString.optional(),
  })
  .refine((workout) => Date.parse(workout.endTime) >= Date.parse(workout.startTime), {
    error: 'endTime must be on or after startTime',
    path: ['endTime'],
  })
  .refine(
    (workout) =>
      workout.avgHr === undefined || workout.maxHr === undefined || workout.avgHr <= workout.maxHr,
    {
      error: 'avgHr must not exceed maxHr',
      path: ['avgHr'],
    },
  );
export type Workout = z.infer<typeof WorkoutSchema>;

export const MetricSampleSchema = z
  .strictObject({
    id: Uuid,
    userId: Uuid,
    source: SourceIdSchema,
    sourceRecordId: NonEmptyString,
    type: MetricTypeSchema,
    value: z.number(),
    startTime: IsoDateTime,
    endTime: IsoDateTime,
  })
  .refine((sample) => Date.parse(sample.endTime) >= Date.parse(sample.startTime), {
    error: 'endTime must be on or after startTime',
    path: ['endTime'],
  });
export type MetricSample = z.infer<typeof MetricSampleSchema>;

export const SleepSessionSchema = z
  .strictObject({
    id: Uuid,
    userId: Uuid,
    source: SourceIdSchema,
    sourceRecordId: NonEmptyString,
    startTime: IsoDateTime,
    endTime: IsoDateTime,
    stagesS: z
      .strictObject({
        awake: NonNegativeNumber,
        light: NonNegativeNumber,
        deep: NonNegativeNumber,
        rem: NonNegativeNumber,
      })
      .optional(),
    efficiencyPct: z.number().min(0).max(100).optional(),
  })
  .refine((sleep) => Date.parse(sleep.endTime) >= Date.parse(sleep.startTime), {
    error: 'endTime must be on or after startTime',
    path: ['endTime'],
  });
export type SleepSession = z.infer<typeof SleepSessionSchema>;

export const DailySummarySchema = z.strictObject({
  date: LocalDate,
  sleepS: NonNegativeNumber.optional(),
  restingHr: PositiveNumber.optional(),
  hrvMs: NonNegativeNumber.optional(),
  steps: z.int().nonnegative().optional(),
  activeEnergyKJ: NonNegativeNumber.optional(),
  weightKg: PositiveNumber.optional(),
  load: NonNegativeNumber,
  readiness: ReadinessSchema.optional(),
});
export type DailySummary = z.infer<typeof DailySummarySchema>;
