import { z } from 'zod';

/** Oura timestamps include a local offset, e.g. `2026-12-20T07:00:00+13:00`. */
export const OuraDateTime = z.iso.datetime({ offset: true });
export const OuraDate = z.iso.date();

export function collectionSchema<T extends z.ZodType>(item: T) {
  return z.object({
    data: z.array(item),
    next_token: z.string().min(1).nullable().optional(),
  });
}

export const OuraTokenResponseSchema = z.object({
  token_type: z.string().min(1),
  access_token: z.string().min(1),
  refresh_token: z.string().min(1).optional(),
  expires_in: z.number().int().positive().optional(),
  scope: z.string().optional(),
});
export type OuraTokenResponse = z.infer<typeof OuraTokenResponseSchema>;

export const OuraSleepSchema = z.object({
  id: z.string().min(1),
  day: OuraDate.optional(),
  bedtime_start: OuraDateTime,
  bedtime_end: OuraDateTime,
  type: z.string().nullable().optional(),
  average_hrv: z.number().nonnegative().nullable().optional(),
  lowest_heart_rate: z.number().positive().nullable().optional(),
  awake_time: z.number().nonnegative().nullable().optional(),
  light_sleep_duration: z.number().nonnegative().nullable().optional(),
  deep_sleep_duration: z.number().nonnegative().nullable().optional(),
  rem_sleep_duration: z.number().nonnegative().nullable().optional(),
  efficiency: z.number().nullable().optional(),
});
export type OuraSleep = z.infer<typeof OuraSleepSchema>;

export const OuraDailySleepSchema = z.object({
  id: z.string().min(1),
  day: OuraDate,
  timestamp: OuraDateTime.nullable().optional(),
  score: z.number().nullable().optional(),
});
export type OuraDailySleep = z.infer<typeof OuraDailySleepSchema>;

export const OuraDailyReadinessSchema = z.object({
  id: z.string().min(1),
  day: OuraDate,
  timestamp: OuraDateTime.nullable().optional(),
  score: z.number().nullable().optional(),
  temperature_deviation: z.number().nullable().optional(),
});
export type OuraDailyReadiness = z.infer<typeof OuraDailyReadinessSchema>;

export const OuraDailyActivitySchema = z.object({
  id: z.string().min(1),
  day: OuraDate,
  timestamp: OuraDateTime.nullable().optional(),
  steps: z.number().nonnegative().nullable().optional(),
  active_calories: z.number().nonnegative().nullable().optional(),
});
export type OuraDailyActivity = z.infer<typeof OuraDailyActivitySchema>;

export const OuraHeartRateSchema = z.object({
  timestamp: OuraDateTime,
  timestamp_unix: z.number().int().nonnegative(),
  bpm: z.number().positive(),
  source: z.string().min(1),
});
export type OuraHeartRate = z.infer<typeof OuraHeartRateSchema>;

export const OuraWorkoutSchema = z.object({
  id: z.string().min(1),
  activity: z.string().min(1),
  calories: z.number().nonnegative().nullable().optional(),
  distance: z.number().nonnegative().nullable().optional(),
  start_datetime: OuraDateTime,
  end_datetime: OuraDateTime,
  intensity: z.string().nullable().optional(),
  label: z.string().nullable().optional(),
  source: z.string().nullable().optional(),
});
export type OuraWorkout = z.infer<typeof OuraWorkoutSchema>;

export const OuraVo2MaxSchema = z.object({
  id: z.string().min(1),
  day: OuraDate,
  timestamp: OuraDateTime.nullable().optional(),
  vo2_max: z.number().positive(),
});
export type OuraVo2Max = z.infer<typeof OuraVo2MaxSchema>;

export const OuraWebhookEventSchema = z.object({
  event_type: z.enum(['create', 'update', 'delete']),
  data_type: z.string().min(1),
  object_id: z.string().min(1),
  event_time: OuraDateTime,
  user_id: z.string().min(1).optional(),
});
export type OuraWebhookEventPayload = z.infer<typeof OuraWebhookEventSchema>;
