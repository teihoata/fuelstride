import { z } from 'zod';

export const StravaTokenResponseSchema = z.object({
  token_type: z.string().min(1).optional(),
  access_token: z.string().min(1),
  refresh_token: z.string().min(1).optional(),
  expires_at: z.number().int().positive().optional(),
  expires_in: z.number().int().nonnegative().optional(),
  scope: z.string().optional(),
  athlete: z
    .object({
      id: z.number().int().positive(),
    })
    .optional(),
});
export type StravaTokenResponse = z.infer<typeof StravaTokenResponseSchema>;

export const StravaActivitySchema = z.object({
  id: z.union([z.number().int().positive(), z.string().min(1)]),
  name: z.string().nullable().optional(),
  distance: z.number().nonnegative().nullable().optional(),
  moving_time: z.number().int().nonnegative().nullable().optional(),
  elapsed_time: z.number().int().nonnegative(),
  total_elevation_gain: z.number().nonnegative().nullable().optional(),
  sport_type: z.string().min(1).optional(),
  type: z.string().min(1).optional(),
  start_date: z.iso.datetime(),
  average_heartrate: z.number().nonnegative().nullable().optional(),
  max_heartrate: z.number().nonnegative().nullable().optional(),
  average_watts: z.number().nonnegative().nullable().optional(),
  weighted_average_watts: z.number().nonnegative().nullable().optional(),
  average_cadence: z.number().nonnegative().nullable().optional(),
  kilojoules: z.number().nonnegative().nullable().optional(),
  calories: z.number().nonnegative().nullable().optional(),
  suffer_score: z.number().nonnegative().nullable().optional(),
  device_name: z.string().nullable().optional(),
});
export type StravaActivity = z.infer<typeof StravaActivitySchema>;

export const StravaWebhookEventSchema = z.object({
  aspect_type: z.enum(['create', 'update', 'delete']),
  event_time: z.number().int().positive(),
  object_id: z.union([z.number().int().positive(), z.string().min(1)]),
  object_type: z.enum(['activity', 'athlete']),
  owner_id: z.number().int().positive(),
  subscription_id: z.number().int().positive(),
  updates: z.record(z.string(), z.union([z.string(), z.boolean()])).optional(),
});
export type StravaWebhookEventPayload = z.infer<typeof StravaWebhookEventSchema>;

export const StravaSubscriptionSchema = z.object({
  id: z.number().int().positive(),
});
export type StravaSubscription = z.infer<typeof StravaSubscriptionSchema>;

/** Viewing the single subscription returns an array; older responses may be one object. */
export const StravaSubscriptionResponseSchema = z.union([
  StravaSubscriptionSchema,
  z.array(StravaSubscriptionSchema),
]);
