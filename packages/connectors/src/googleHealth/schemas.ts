import { z } from 'zod';

export const GoogleDateTime = z.iso.datetime({ offset: true });

/** google.type.Date as returned by the Google Health API. */
export const GoogleDateSchema = z.object({
  year: z.number().int(),
  month: z.number().int().min(1).max(12),
  day: z.number().int().min(1).max(31),
});
export type GoogleDate = z.infer<typeof GoogleDateSchema>;

/** Google returns int64 values as JSON strings; accept a number too for safety. */
export const GoogleInt64 = z
  .union([z.string().regex(/^-?\d+$/), z.number().int()])
  .transform((value) => (typeof value === 'string' ? Number(value) : value));

export const GoogleTimeIntervalSchema = z.object({
  startTime: GoogleDateTime,
  endTime: GoogleDateTime,
  startUtcOffset: z.string().optional(),
  endUtcOffset: z.string().optional(),
});
export type GoogleTimeInterval = z.infer<typeof GoogleTimeIntervalSchema>;

export const GoogleSampleTimeSchema = z.object({
  physicalTime: GoogleDateTime,
  utcOffset: z.string().optional(),
});
export type GoogleSampleTime = z.infer<typeof GoogleSampleTimeSchema>;

export const GoogleDataSourceSchema = z.object({
  recordingMethod: z.string().optional(),
  device: z
    .object({
      formFactor: z.string().optional(),
      manufacturer: z.string().optional(),
      displayName: z.string().optional(),
    })
    .optional(),
  application: z
    .object({
      packageName: z.string().optional(),
      webClientId: z.string().optional(),
      googleWebClientId: z.string().optional(),
    })
    .optional(),
  platform: z.string().optional(),
});
export type GoogleDataSource = z.infer<typeof GoogleDataSourceSchema>;

export const GoogleStepsSchema = z.object({
  interval: GoogleTimeIntervalSchema,
  count: GoogleInt64,
});
export type GoogleSteps = z.infer<typeof GoogleStepsSchema>;

export const GoogleHeartRateSchema = z.object({
  sampleTime: GoogleSampleTimeSchema,
  beatsPerMinute: GoogleInt64,
  metadata: z
    .object({
      motionContext: z.string().optional(),
      sensorLocation: z.string().optional(),
    })
    .optional(),
});
export type GoogleHeartRate = z.infer<typeof GoogleHeartRateSchema>;

export const GoogleSleepStageSchema = z.object({
  startTime: GoogleDateTime,
  endTime: GoogleDateTime,
  type: z.string(),
});
export type GoogleSleepStage = z.infer<typeof GoogleSleepStageSchema>;

export const GoogleSleepSummarySchema = z.object({
  stagesSummary: z
    .array(
      z.object({
        type: z.string(),
        minutes: GoogleInt64.optional(),
        count: GoogleInt64.optional(),
      }),
    )
    .optional(),
  minutesInSleepPeriod: GoogleInt64.optional(),
  minutesAfterWakeUp: GoogleInt64.optional(),
  minutesToFallAsleep: GoogleInt64.optional(),
  minutesAsleep: GoogleInt64.optional(),
  minutesAwake: GoogleInt64.optional(),
});
export type GoogleSleepSummary = z.infer<typeof GoogleSleepSummarySchema>;

export const GoogleSleepSchema = z.object({
  interval: GoogleTimeIntervalSchema,
  type: z.string().optional(),
  stages: z.array(GoogleSleepStageSchema).optional(),
  summary: GoogleSleepSummarySchema.optional(),
  createTime: GoogleDateTime.optional(),
  updateTime: GoogleDateTime.optional(),
});
export type GoogleSleep = z.infer<typeof GoogleSleepSchema>;

export const GoogleDailyRestingHeartRateSchema = z.object({
  date: GoogleDateSchema,
  beatsPerMinute: GoogleInt64,
  dailyRestingHeartRateMetadata: z.object({ calculationMethod: z.string().optional() }).optional(),
});
export type GoogleDailyRestingHeartRate = z.infer<typeof GoogleDailyRestingHeartRateSchema>;

export const GoogleDailyHeartRateVariabilitySchema = z.object({
  date: GoogleDateSchema,
  averageHeartRateVariabilityMilliseconds: z.number().nonnegative().optional(),
  nonRemHeartRateBeatsPerMinute: GoogleInt64.optional(),
  entropy: z.number().nonnegative().optional(),
  deepSleepRootMeanSquareOfSuccessiveDifferencesMilliseconds: z.number().nonnegative().optional(),
});
export type GoogleDailyHeartRateVariability = z.infer<typeof GoogleDailyHeartRateVariabilitySchema>;

export const GoogleHeartRateVariabilitySchema = z.object({
  sampleTime: GoogleSampleTimeSchema,
  rootMeanSquareOfSuccessiveDifferencesMilliseconds: z.number().nonnegative().optional(),
  standardDeviationMilliseconds: z.number().nonnegative().optional(),
  metadata: z
    .object({
      highFrequencyPower: z.number().optional(),
      lowFrequencyPower: z.number().optional(),
    })
    .optional(),
});
export type GoogleHeartRateVariability = z.infer<typeof GoogleHeartRateVariabilitySchema>;

export const GoogleWeightSchema = z.object({
  sampleTime: GoogleSampleTimeSchema,
  weightGrams: z.number().nonnegative(),
  notes: z.string().optional(),
});
export type GoogleWeight = z.infer<typeof GoogleWeightSchema>;

export const GoogleBodyFatSchema = z.object({
  sampleTime: GoogleSampleTimeSchema,
  percentage: z.number().nonnegative(),
});
export type GoogleBodyFat = z.infer<typeof GoogleBodyFatSchema>;

export const GoogleVo2MaxSchema = z.object({
  sampleTime: GoogleSampleTimeSchema,
  vo2Max: z.number().nonnegative(),
  measurementMethod: z.string().optional(),
});
export type GoogleVo2Max = z.infer<typeof GoogleVo2MaxSchema>;

export const GoogleDailyVo2MaxSchema = z.object({
  date: GoogleDateSchema,
  vo2Max: z.number().nonnegative(),
  estimated: z.boolean().optional(),
  cardioFitnessLevel: z.string().optional(),
  vo2MaxCovariance: z.number().optional(),
});
export type GoogleDailyVo2Max = z.infer<typeof GoogleDailyVo2MaxSchema>;

export const GoogleMetricsSummarySchema = z.object({
  heartRateZoneDurations: z
    .object({
      lightTime: z.string().optional(),
      moderateTime: z.string().optional(),
      vigorousTime: z.string().optional(),
      peakTime: z.string().optional(),
    })
    .optional(),
  mobilityMetrics: z
    .object({
      avgGroundContactTimeDuration: z.string().optional(),
      avgCadenceStepsPerMinute: z.number().optional(),
      avgStrideLengthMillimeters: GoogleInt64.optional(),
      avgVerticalOscillationMillimeters: GoogleInt64.optional(),
      avgVerticalRatio: z.number().optional(),
    })
    .optional(),
  caloriesKcal: z.number().nonnegative().optional(),
  distanceMillimeters: z.number().nonnegative().optional(),
  steps: GoogleInt64.optional(),
  averageSpeedMillimetersPerSecond: z.number().nonnegative().optional(),
  averagePaceSecondsPerMeter: z.number().nonnegative().optional(),
  averageHeartRateBeatsPerMinute: GoogleInt64.optional(),
  elevationGainMillimeters: z.number().optional(),
  activeZoneMinutes: GoogleInt64.optional(),
  runVo2Max: z.number().optional(),
  totalSwimLengths: z.number().optional(),
});
export type GoogleMetricsSummary = z.infer<typeof GoogleMetricsSummarySchema>;

export const GoogleExerciseSchema = z.object({
  interval: GoogleTimeIntervalSchema,
  exerciseType: z.string(),
  metricsSummary: GoogleMetricsSummarySchema,
  exerciseMetadata: z
    .object({
      hasGps: z.boolean().optional(),
      poolLengthMillimeters: GoogleInt64.optional(),
    })
    .optional(),
  displayName: z.string().optional(),
  activeDuration: z.string().optional(),
  notes: z.string().optional(),
  createTime: GoogleDateTime.optional(),
  updateTime: GoogleDateTime.optional(),
});
export type GoogleExercise = z.infer<typeof GoogleExerciseSchema>;

const pointDataFields = {
  steps: GoogleStepsSchema.optional(),
  heartRate: GoogleHeartRateSchema.optional(),
  sleep: GoogleSleepSchema.optional(),
  dailyRestingHeartRate: GoogleDailyRestingHeartRateSchema.optional(),
  dailyHeartRateVariability: GoogleDailyHeartRateVariabilitySchema.optional(),
  exercise: GoogleExerciseSchema.optional(),
  weight: GoogleWeightSchema.optional(),
  bodyFat: GoogleBodyFatSchema.optional(),
  heartRateVariability: GoogleHeartRateVariabilitySchema.optional(),
  vo2Max: GoogleVo2MaxSchema.optional(),
  dailyVo2Max: GoogleDailyVo2MaxSchema.optional(),
};

export const GoogleDataPointSchema = z.object({
  name: z.string().min(1).optional(),
  dataSource: GoogleDataSourceSchema.optional(),
  ...pointDataFields,
});
export type GoogleDataPoint = z.infer<typeof GoogleDataPointSchema>;

export const GoogleReconciledDataPointSchema = z.object({
  dataPointName: z.string().min(1).optional(),
  ...pointDataFields,
});
export type GoogleReconciledDataPoint = z.infer<typeof GoogleReconciledDataPointSchema>;

export type GoogleHealthPoint = GoogleDataPoint | GoogleReconciledDataPoint;

export const GoogleDataPointsResponseSchema = z.object({
  dataPoints: z.array(GoogleDataPointSchema).default([]),
  nextPageToken: z.string().optional(),
});
export type GoogleDataPointsResponse = z.infer<typeof GoogleDataPointsResponseSchema>;

export const GoogleReconciledDataPointsResponseSchema = z.object({
  dataPoints: z.array(GoogleReconciledDataPointSchema).default([]),
  nextPageToken: z.string().optional(),
});
export type GoogleReconciledDataPointsResponse = z.infer<
  typeof GoogleReconciledDataPointsResponseSchema
>;

export const GoogleTokenResponseSchema = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1).optional(),
  expires_in: z.number().int().positive().optional(),
  scope: z.string().optional(),
  token_type: z.string().min(1).optional(),
});
export type GoogleTokenResponse = z.infer<typeof GoogleTokenResponseSchema>;
