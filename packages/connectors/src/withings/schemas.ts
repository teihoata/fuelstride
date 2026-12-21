import { z } from 'zod';

/** Withings timestamps are in the response body; the outer envelope carries a numeric status. */
export const WithingsDate = z.iso.date();

export const WithingsEnvelopeSchema = z.object({
  status: z.number().int(),
  body: z.unknown().optional(),
});
export type WithingsEnvelope = z.infer<typeof WithingsEnvelopeSchema>;

const WithingsId = z
  .union([z.number().int(), z.string().min(1)])
  .transform((value) => String(value));

export const WithingsTokenBodySchema = z.object({
  userid: WithingsId.optional(),
  access_token: z.string().min(1),
  refresh_token: z.string().min(1).optional(),
  expires_in: z.number().int().positive().optional(),
  scope: z.string().optional(),
  token_type: z.string().min(1).optional(),
});
export type WithingsTokenBody = z.infer<typeof WithingsTokenBodySchema>;

export const WithingsMeasureSchema = z.object({
  value: z.number().int(),
  type: z.number().int(),
  unit: z.number().int(),
});
export type WithingsMeasure = z.infer<typeof WithingsMeasureSchema>;

export const WithingsMeasureGroupSchema = z.object({
  grpid: WithingsId,
  date: z.number().int().nonnegative(),
  measures: z.array(WithingsMeasureSchema).default([]),
});
export type WithingsMeasureGroup = z.infer<typeof WithingsMeasureGroupSchema>;

export const WithingsMeasureResponseSchema = z.object({
  measuregrps: z.array(WithingsMeasureGroupSchema).default([]),
  more: z.union([z.boolean(), z.number().int()]).optional(),
  offset: z.number().int().nonnegative().optional(),
  updatetime: z.union([z.string(), z.number()]).optional(),
  timezone: z.string().optional(),
});
export type WithingsMeasureResponse = z.infer<typeof WithingsMeasureResponseSchema>;

export const WithingsActivitySchema = z.object({
  date: z.iso.date(),
  timezone: z.string().optional(),
  steps: z.number().nonnegative().nullable().optional(),
  distance: z.number().nonnegative().nullable().optional(),
  elevation: z.number().nonnegative().nullable().optional(),
  calories: z.number().nonnegative().nullable().optional(),
  totalcalories: z.number().nonnegative().nullable().optional(),
  hr_average: z.number().nonnegative().nullable().optional(),
  hr_min: z.number().nonnegative().nullable().optional(),
  hr_max: z.number().nonnegative().nullable().optional(),
});
export type WithingsActivity = z.infer<typeof WithingsActivitySchema>;

export const WithingsActivityResponseSchema = z.object({
  activities: z.array(WithingsActivitySchema).default([]),
  more: z.union([z.boolean(), z.number().int()]).optional(),
  offset: z.number().int().nonnegative().optional(),
});
export type WithingsActivityResponse = z.infer<typeof WithingsActivityResponseSchema>;

export const WithingsSleepDataSchema = z.object({
  total_timeinbed: z.number().nonnegative().nullable().optional(),
  total_sleep_time: z.number().nonnegative().nullable().optional(),
  asleepduration: z.number().nonnegative().nullable().optional(),
  lightsleepduration: z.number().nonnegative().nullable().optional(),
  remsleepduration: z.number().nonnegative().nullable().optional(),
  deepsleepduration: z.number().nonnegative().nullable().optional(),
  wakeupduration: z.number().nonnegative().nullable().optional(),
  sleep_efficiency: z.number().nonnegative().nullable().optional(),
  sleep_score: z.number().nullable().optional(),
  hr_average: z.number().nonnegative().nullable().optional(),
  rmssd_start_avg: z.number().nonnegative().nullable().optional(),
  rmssd_end_avg: z.number().nonnegative().nullable().optional(),
});
export type WithingsSleepData = z.infer<typeof WithingsSleepDataSchema>;

export const WithingsSleepSummarySchema = z.object({
  id: WithingsId,
  timezone: z.string().optional(),
  startdate: z.number().int().nonnegative(),
  enddate: z.number().int().nonnegative(),
  date: z.iso.date().optional(),
  completed: z.boolean().optional(),
  data: WithingsSleepDataSchema.optional(),
});
export type WithingsSleepSummary = z.infer<typeof WithingsSleepSummarySchema>;

export const WithingsSleepResponseSchema = z.object({
  series: z.array(WithingsSleepSummarySchema).default([]),
  more: z.union([z.boolean(), z.number().int()]).optional(),
  offset: z.number().int().nonnegative().optional(),
});
export type WithingsSleepResponse = z.infer<typeof WithingsSleepResponseSchema>;

export const WithingsNonceResponseSchema = z.object({
  nonce: z.string().min(1),
});
export type WithingsNonceResponse = z.infer<typeof WithingsNonceResponseSchema>;
