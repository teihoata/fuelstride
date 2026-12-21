import { z } from 'zod';

export const GarminDate = z.iso.date();
export const GarminEpochSeconds = z.number().int().nonnegative();

export const GARMIN_TOKEN_RESPONSE = 'garmin token response';
export const GarminTokenResponseSchema = z.object({
  access_token: z.string().min(1),
  token_type: z.string().min(1),
  expires_in: z.number().int().positive().optional(),
  refresh_token: z.string().min(1).optional(),
  scope: z.string().optional(),
  refresh_token_expires_in: z.number().int().nonnegative().optional(),
  jti: z.string().min(1).optional(),
});
export type GarminTokenResponse = z.infer<typeof GarminTokenResponseSchema>;

export const GarminUserIdSchema = z.object({
  userId: z.string().min(1),
});
export type GarminUserIdResponse = z.infer<typeof GarminUserIdSchema>;

const optionalPositive = z.number().positive().nullable().optional();
const optionalNonNegative = z.number().nonnegative().nullable().optional();
const optionalEpochSeconds = GarminEpochSeconds.nullable().optional();

export const GarminActivitySchema = z.object({
  userId: z.string().min(1).optional(),
  activityId: z.union([z.string().min(1), z.number().int()]),
  summaryId: z.string().min(1).optional(),
  activityName: z.string().nullable().optional(),
  activityType: z.string().min(1).optional(),
  sportType: z.string().min(1).optional(),
  startTimeInSeconds: GarminEpochSeconds,
  startTimeOffsetInSeconds: z.number().int().optional(),
  durationInSeconds: optionalNonNegative,
  movingDurationInSeconds: optionalNonNegative,
  distanceInMeters: optionalNonNegative,
  totalElevationGainInMeters: optionalNonNegative,
  elevationGainInMeters: optionalNonNegative,
  activeKilocalories: optionalNonNegative,
  averageHeartRateInBeatsPerMinute: optionalPositive,
  maxHeartRateInBeatsPerMinute: optionalPositive,
  averageRunCadenceInStepsPerMinute: optionalNonNegative,
  averageBikingCadenceInRevPerMinute: optionalNonNegative,
  averageBikeCadenceInRoundsPerMinute: optionalNonNegative,
  averageSwimCadenceInStrokesPerMinute: optionalNonNegative,
  averageCadence: optionalNonNegative,
  avgPowerInWatts: optionalNonNegative,
  averagePowerInWatts: optionalNonNegative,
  normalizedPowerInWatts: optionalNonNegative,
  normPowerInWatts: optionalNonNegative,
  deviceName: z.string().nullable().optional(),
});
export type GarminActivity = z.infer<typeof GarminActivitySchema>;

export const GarminDailySchema = z.object({
  userId: z.string().min(1).optional(),
  summaryId: z.string().min(1),
  calendarDate: GarminDate.optional(),
  startTimeInSeconds: GarminEpochSeconds,
  startTimeOffsetInSeconds: z.number().int().optional(),
  durationInSeconds: optionalNonNegative,
  steps: z.number().int().nonnegative().nullable().optional(),
  totalSteps: z.number().int().nonnegative().nullable().optional(),
  activeKilocalories: optionalNonNegative,
  bmrKilocalories: optionalNonNegative,
  restingHeartRateInBeatsPerMinute: optionalPositive,
  averageHeartRateInBeatsPerMinute: optionalPositive,
  averageSpo2: optionalNonNegative,
  lowestSpo2: optionalNonNegative,
  averageWakingRespirationValue: optionalNonNegative,
  bodyBatteryMostRecentValue: optionalNonNegative,
  averageStressLevel: optionalNonNegative,
  timeOffsetHeartRateSamples: z.record(z.string(), z.number().positive()).optional(),
});
export type GarminDaily = z.infer<typeof GarminDailySchema>;

export const GarminSleepSchema = z.object({
  userId: z.string().min(1).optional(),
  summaryId: z.string().min(1),
  calendarDate: GarminDate.optional(),
  startTimeInSeconds: GarminEpochSeconds,
  startTimeOffsetInSeconds: z.number().int().optional(),
  durationInSeconds: z.number().nonnegative(),
  deepSleepDurationInSeconds: optionalNonNegative,
  lightSleepDurationInSeconds: optionalNonNegative,
  remSleepInSeconds: optionalNonNegative,
  awakeDurationInSeconds: optionalNonNegative,
  averageHeartRate: optionalPositive,
  lowestHeartRate: optionalPositive,
});
export type GarminSleep = z.infer<typeof GarminSleepSchema>;

export const GarminHrvSchema = z.object({
  userId: z.string().min(1).optional(),
  summaryId: z.string().min(1),
  calendarDate: GarminDate.optional(),
  startTimeInSeconds: optionalEpochSeconds,
  startTimeOffsetInSeconds: z.number().int().optional(),
  durationInSeconds: optionalNonNegative,
  lastNightAvg: optionalPositive,
  lastNight5MinHigh: optionalPositive,
  status: z.string().nullable().optional(),
});
export type GarminHrv = z.infer<typeof GarminHrvSchema>;

export const GarminStressSchema = z.object({
  userId: z.string().min(1).optional(),
  summaryId: z.string().min(1),
  calendarDate: GarminDate.optional(),
  startTimeInSeconds: GarminEpochSeconds,
  startTimeOffsetInSeconds: z.number().int().optional(),
  durationInSeconds: optionalNonNegative,
  timeOffsetStressLevelValues: z.record(z.string(), z.number()).optional(),
  timeOffsetBodyBatteryValues: z.record(z.string(), z.number()).optional(),
});
export type GarminStress = z.infer<typeof GarminStressSchema>;

export const GarminBodyCompSchema = z.object({
  userId: z.string().min(1).optional(),
  summaryId: z.string().min(1),
  calendarDate: GarminDate.optional(),
  measurementTimeInSeconds: GarminEpochSeconds,
  measurementTimeOffsetInSeconds: z.number().int().optional(),
  weightInGrams: optionalNonNegative,
  bodyFatInPercent: optionalNonNegative,
});
export type GarminBodyComp = z.infer<typeof GarminBodyCompSchema>;

export const GarminUserMetricsSchema = z.object({
  userId: z.string().min(1).optional(),
  summaryId: z.string().min(1),
  calendarDate: GarminDate.optional(),
  startTimeInSeconds: optionalEpochSeconds,
  vo2Max: optionalPositive,
});
export type GarminUserMetrics = z.infer<typeof GarminUserMetricsSchema>;

export const GarminDeregistrationSchema = z.object({
  userId: z.string().min(1),
});
export type GarminDeregistration = z.infer<typeof GarminDeregistrationSchema>;

export const GarminUserPermissionsSchema = z.object({
  userId: z.string().min(1),
  permissions: z.array(z.string().min(1)).optional(),
});
export type GarminUserPermissions = z.infer<typeof GarminUserPermissionsSchema>;

/** Push notification envelope: Garmin batches items under data-type keys. */
export const GarminPushPayloadSchema = z.object({
  activities: z.array(GarminActivitySchema).optional(),
  dailies: z.array(GarminDailySchema).optional(),
  sleeps: z.array(GarminSleepSchema).optional(),
  hrv: z.array(GarminHrvSchema).optional(),
  stressDetails: z.array(GarminStressSchema).optional(),
  bodyComps: z.array(GarminBodyCompSchema).optional(),
  userMetrics: z.array(GarminUserMetricsSchema).optional(),
  deregistrations: z.array(GarminDeregistrationSchema).optional(),
  userPermissionsChange: z.array(GarminUserPermissionsSchema).optional(),
});
export type GarminPushPayload = z.infer<typeof GarminPushPayloadSchema>;

/**
 * Pull endpoints return a bare array or an object keyed by the data type.
 */
export function garminPullItemsSchema<T extends z.ZodType>(
  key: string,
  item: T,
): z.ZodType<T[] | Record<string, T[]>> {
  return z
    .union([z.array(item), z.record(z.string(), z.array(item))])
    .refine((value) => Array.isArray(value) || (value as Record<string, T[]>)[key] !== undefined, {
      error: `Expected an array or an object with a "${key}" array`,
    }) as unknown as z.ZodType<T[] | Record<string, T[]>>;
}
