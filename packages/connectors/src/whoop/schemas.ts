import { z } from 'zod';

/** WHOOP timestamps are ISO 8601 UTC strings or include an offset. */
export const WhoopDateTime = z.iso.datetime({ offset: true });

export const WhoopScoreStateSchema = z.enum(['SCORED', 'PENDING_SCORE', 'UNSCORABLE']);

export const WhoopTokenResponseSchema = z.object({
  token_type: z.string().min(1),
  access_token: z.string().min(1),
  refresh_token: z.string().min(1).optional(),
  expires_in: z.number().int().positive().optional(),
  scope: z.string().optional(),
});
export type WhoopTokenResponse = z.infer<typeof WhoopTokenResponseSchema>;

export const WhoopCycleScoreSchema = z.object({
  strain: z.number().nonnegative(),
  kilojoule: z.number().nonnegative(),
  average_heart_rate: z.number().int().positive(),
  max_heart_rate: z.number().int().positive(),
});

export const WhoopCycleSchema = z.object({
  id: z.number().int(),
  user_id: z.number().int(),
  created_at: WhoopDateTime,
  updated_at: WhoopDateTime,
  start: WhoopDateTime,
  end: WhoopDateTime.nullable().optional(),
  timezone_offset: z.string(),
  score_state: WhoopScoreStateSchema,
  score: WhoopCycleScoreSchema.nullable().optional(),
  step_count: z.number().int().nonnegative().nullable().optional(),
});
export type WhoopCycle = z.infer<typeof WhoopCycleSchema>;

export const WhoopRecoveryScoreSchema = z.object({
  user_calibrating: z.boolean(),
  recovery_score: z.number(),
  resting_heart_rate: z.number().positive(),
  hrv_rmssd_milli: z.number().nonnegative(),
  spo2_percentage: z.number().nullable().optional(),
  skin_temp_celsius: z.number().nullable().optional(),
});

export const WhoopRecoverySchema = z.object({
  cycle_id: z.number().int(),
  sleep_id: z.string().min(1),
  user_id: z.number().int(),
  created_at: WhoopDateTime,
  updated_at: WhoopDateTime,
  score_state: WhoopScoreStateSchema,
  score: WhoopRecoveryScoreSchema.nullable().optional(),
});
export type WhoopRecovery = z.infer<typeof WhoopRecoverySchema>;

export const WhoopSleepStageSummarySchema = z.object({
  total_in_bed_time_milli: z.number().int().nonnegative(),
  total_awake_time_milli: z.number().int().nonnegative(),
  total_no_data_time_milli: z.number().int().nonnegative(),
  total_light_sleep_time_milli: z.number().int().nonnegative(),
  total_slow_wave_sleep_time_milli: z.number().int().nonnegative(),
  total_rem_sleep_time_milli: z.number().int().nonnegative(),
  sleep_cycle_count: z.number().int().nonnegative(),
  disturbance_count: z.number().int().nonnegative(),
});

export const WhoopSleepNeededSchema = z.object({
  baseline_milli: z.number().int(),
  need_from_sleep_debt_milli: z.number().int(),
  need_from_recent_strain_milli: z.number().int(),
  need_from_recent_nap_milli: z.number().int(),
});

export const WhoopSleepScoreSchema = z.object({
  stage_summary: WhoopSleepStageSummarySchema,
  sleep_needed: WhoopSleepNeededSchema,
  respiratory_rate: z.number().positive().nullable().optional(),
  sleep_performance_percentage: z.number().min(0).max(100).nullable().optional(),
  sleep_consistency_percentage: z.number().min(0).max(100).nullable().optional(),
  sleep_efficiency_percentage: z.number().min(0).max(100).nullable().optional(),
});

export const WhoopSleepSchema = z.object({
  id: z.string().min(1),
  cycle_id: z.number().int(),
  user_id: z.number().int(),
  created_at: WhoopDateTime,
  updated_at: WhoopDateTime,
  start: WhoopDateTime,
  end: WhoopDateTime,
  timezone_offset: z.string(),
  nap: z.boolean(),
  score_state: WhoopScoreStateSchema,
  score: WhoopSleepScoreSchema.nullable().optional(),
});
export type WhoopSleep = z.infer<typeof WhoopSleepSchema>;

export const WhoopZoneDurationsSchema = z.object({
  zone_zero_milli: z.number().int().nonnegative().optional(),
  zone_one_milli: z.number().int().nonnegative().optional(),
  zone_two_milli: z.number().int().nonnegative().optional(),
  zone_three_milli: z.number().int().nonnegative().optional(),
  zone_four_milli: z.number().int().nonnegative().optional(),
  zone_five_milli: z.number().int().nonnegative().optional(),
});

export const WhoopWorkoutScoreSchema = z.object({
  strain: z.number().nonnegative(),
  average_heart_rate: z.number().int().positive(),
  max_heart_rate: z.number().int().positive(),
  kilojoule: z.number().nonnegative(),
  percent_recorded: z.number().min(0).max(100),
  distance_meter: z.number().nonnegative().nullable().optional(),
  altitude_gain_meter: z.number().nullable().optional(),
  altitude_change_meter: z.number().nullable().optional(),
  zone_durations: WhoopZoneDurationsSchema.nullable().optional(),
});

export const WhoopWorkoutSchema = z.object({
  id: z.string().min(1),
  user_id: z.number().int(),
  created_at: WhoopDateTime,
  updated_at: WhoopDateTime,
  start: WhoopDateTime,
  end: WhoopDateTime,
  timezone_offset: z.string(),
  sport_name: z.string().min(1),
  score_state: WhoopScoreStateSchema,
  score: WhoopWorkoutScoreSchema.nullable().optional(),
});
export type WhoopWorkout = z.infer<typeof WhoopWorkoutSchema>;

export function whoopCollectionSchema<T extends z.ZodType>(item: T) {
  return z.object({
    records: z.array(item),
    next_token: z.string().min(1).nullable().optional(),
  });
}

export const WhoopWebhookSchema = z.object({
  user_id: z.number().int(),
  id: z.union([z.string().min(1), z.number().int()]),
  type: z.enum([
    'workout.updated',
    'workout.deleted',
    'sleep.updated',
    'sleep.deleted',
    'recovery.updated',
    'recovery.deleted',
  ]),
  trace_id: z.string().min(1).optional(),
});
export type WhoopWebhookPayload = z.infer<typeof WhoopWebhookSchema>;
