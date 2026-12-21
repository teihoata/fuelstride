import { z } from 'zod';

/** Polar timestamps include an offset or are plain local/UTC values handled in mapping. */
export const PolarDateTime = z.iso.datetime({ offset: true });
export const PolarDate = z.iso.date();
export const PolarPlainDateTime = z.string().min(1);
export const PolarDuration = z.string().min(1);

export const PolarTokenResponseSchema = z.object({
  access_token: z.string().min(1),
  token_type: z.string().min(1),
  expires_in: z.number().int().positive().optional(),
  x_user_id: z.number().int().optional(),
});
export type PolarTokenResponse = z.infer<typeof PolarTokenResponseSchema>;

export const PolarUserSchema = z.object({
  'polar-user-id': z.number().int(),
  'member-id': z.string().min(1),
  'registration-date': z.string().optional(),
  'first-name': z.string().optional(),
  'last-name': z.string().optional(),
});
export type PolarUser = z.infer<typeof PolarUserSchema>;

export const PolarHeartRateSchema = z.object({
  average: z.number().int().positive().nullable().optional(),
  maximum: z.number().int().positive().nullable().optional(),
});

export const PolarExerciseSchema = z.object({
  id: z.string().min(1),
  upload_time: z.string().nullable().optional(),
  polar_user: z.string().nullable().optional(),
  device: z.string().nullable().optional(),
  device_id: z.string().nullable().optional(),
  start_time: PolarPlainDateTime,
  start_time_utc_offset: z.number().int().optional(),
  duration: PolarDuration.optional(),
  calories: z.number().int().nonnegative().nullable().optional(),
  distance: z.number().nonnegative().nullable().optional(),
  heart_rate: PolarHeartRateSchema.nullable().optional(),
  training_load: z.number().nonnegative().nullable().optional(),
  sport: z.string().nullable().optional(),
  detailed_sport_info: z.string().nullable().optional(),
});
export type PolarExercise = z.infer<typeof PolarExerciseSchema>;

export const PolarSleepSchema = z.object({
  date: PolarDate,
  sleep_start_time: PolarDateTime,
  sleep_end_time: PolarDateTime,
  device_id: z.string().nullable().optional(),
  continuity: z.number().nullable().optional(),
  continuity_class: z.number().int().nullable().optional(),
  light_sleep: z.number().int().nonnegative().nullable().optional(),
  deep_sleep: z.number().int().nonnegative().nullable().optional(),
  rem_sleep: z.number().int().nonnegative().nullable().optional(),
  unrecognized_sleep_stage: z.number().int().nonnegative().nullable().optional(),
  total_interruption_duration: z.number().int().nonnegative().nullable().optional(),
  sleep_score: z.number().int().min(0).max(100).nullable().optional(),
});
export type PolarSleep = z.infer<typeof PolarSleepSchema>;

export const PolarSleepListSchema = z.object({
  nights: z.array(PolarSleepSchema),
});

export const PolarNightlyRechargeSchema = z.object({
  date: PolarDate,
  heart_rate_avg: z.number().int().positive().nullable().optional(),
  beat_to_beat_avg: z.number().int().nonnegative().nullable().optional(),
  heart_rate_variability_avg: z.number().int().nonnegative().nullable().optional(),
  breathing_rate_avg: z.number().positive().nullable().optional(),
  nightly_recharge_status: z.number().int().min(1).max(6).nullable().optional(),
  ans_charge: z.number().min(-10).max(10).nullable().optional(),
  ans_charge_status: z.number().int().min(1).max(5).nullable().optional(),
});
export type PolarNightlyRecharge = z.infer<typeof PolarNightlyRechargeSchema>;

export const PolarRechargeListSchema = z.object({
  recharges: z.array(PolarNightlyRechargeSchema),
});

export const PolarActivitySchema = z.object({
  start_time: PolarPlainDateTime,
  end_time: PolarPlainDateTime,
  active_duration: PolarDuration.nullable().optional(),
  inactive_duration: PolarDuration.nullable().optional(),
  daily_activity: z.number().nullable().optional(),
  calories: z.number().int().nonnegative().nullable().optional(),
  active_calories: z.number().int().nonnegative().nullable().optional(),
  steps: z.number().int().nonnegative().nullable().optional(),
  inactivity_alert_count: z.number().int().nonnegative().nullable().optional(),
  distance_from_steps: z.number().nonnegative().nullable().optional(),
});
export type PolarActivity = z.infer<typeof PolarActivitySchema>;

export const PolarActivityListSchema = z.array(PolarActivitySchema);

export const PolarCardioLoadSchema = z.object({
  date: PolarDate,
  cardio_load_status: z.string().min(1).nullable().optional(),
  cardio_load: z.number().nonnegative().nullable().optional(),
  strain: z.number().nonnegative().nullable().optional(),
  tolerance: z.number().nonnegative().nullable().optional(),
  cardio_load_ratio: z.number().nullable().optional(),
  cardio_load_level: z.record(z.string(), z.number()).nullable().optional(),
});
export type PolarCardioLoad = z.infer<typeof PolarCardioLoadSchema>;

export const PolarCardioLoadListSchema = z.array(PolarCardioLoadSchema);

export const POLAR_WEBHOOK_EVENTS = [
  'PING',
  'EXERCISE',
  'SLEEP',
  'CONTINUOUS_HEART_RATE',
  'SLEEP_WISE_CIRCADIAN_BEDTIME',
  'SLEEP_WISE_ALERTNESS',
  'ACTIVITY_SUMMARY',
  'PHYSICAL_INFORMATION',
  'NIGHTLY_RECHARGE',
] as const;

export const PolarWebhookSchema = z.object({
  event: z.enum(POLAR_WEBHOOK_EVENTS),
  timestamp: PolarDateTime,
  user_id: z.number().int().optional(),
  entity_id: z.string().min(1).optional(),
  date: z.string().min(1).optional(),
  url: z.string().min(1).optional(),
  from: z.string().min(1).optional(),
  to: z.string().min(1).optional(),
});
export type PolarWebhookPayload = z.infer<typeof PolarWebhookSchema>;
