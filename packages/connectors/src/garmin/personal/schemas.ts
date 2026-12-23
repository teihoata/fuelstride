/**
 * Garmin Connect Personal API responses, from Garmin's published OpenAPI document
 * (developer.garmin.com/gc-developer-program/personal/swagger-docs/). Every field is optional and
 * a value of an unexpected type is read as absent, so one odd field never fails a whole sync.
 */
import { z } from 'zod';

const number = z.number().nullish().catch(undefined);
const text = z.string().nullish().catch(undefined);
/** A timestamp that Garmin documents as date-time "in ms": epoch milliseconds or ISO text. */
const instant = z.union([z.number(), z.string()]).nullish().catch(undefined);

const group = <T extends z.ZodRawShape>(shape: T) => z.object(shape).nullish().catch(undefined);

export const ActivityIdSchema = z.object({
  activityId: z.union([z.number(), z.string().min(1)]),
});

export const ActivitySchema = ActivityIdSchema.extend({
  activityName: text,
  startTimeGMT: text,
  beginTimestamp: number,
  activityType: group({ typeKey: text }),
  distance: number,
  duration: number,
  elapsedDuration: number,
  movingDuration: number,
  elevationGain: number,
  calories: number,
  bmrCalories: number,
  averageHR: number,
  maxHR: number,
  avgPower: number,
  normPower: number,
  averageRunningCadenceInStepsPerMinute: number,
  averageBikingCadenceInRevPerMinute: number,
  averageSwimCadenceInStrokesPerMinute: number,
  hrTimeInZone_1: number,
  hrTimeInZone_2: number,
  hrTimeInZone_3: number,
  hrTimeInZone_4: number,
  hrTimeInZone_5: number,
});
export type PersonalActivity = z.infer<typeof ActivitySchema>;

export const ActivityListSchema = z.array(z.unknown());

export const DailySummarySchema = z.object({
  calendarDate: z.iso.date(),
  includesWellnessData: z.boolean().nullish().catch(undefined),
  movement: group({ steps: group({ value: number }) }),
  calories: group({ burnedActive: number, burnedResting: number }),
  heartRate: group({ restingValue: number }),
  respiration: group({ avgValue: number }),
  pulseOx: group({ avgValue: number }),
  bodyBattery: group({ latestValue: number }),
});
export type PersonalDailySummary = z.infer<typeof DailySummarySchema>;

export const DailySummaryListSchema = z.object({ data: z.array(z.unknown()).nullish() });

export const SleepSchema = z.object({
  calendarDate: z.iso.date(),
  sleepStartTimestampGMT: instant,
  sleepEndTimestampGMT: instant,
  deepSleepSeconds: number,
  lightSleepSeconds: number,
  remSleepSeconds: number,
  awakeSleepSeconds: number,
  sleepScores: group({ overall: group({ value: number }) }),
  dailyNapDTOS: z.array(z.unknown()).nullish().catch(undefined),
});
export type PersonalSleep = z.infer<typeof SleepSchema>;

export const NapSchema = z.object({
  napStartTimestampGMT: instant,
  napEndTimestampGMT: instant,
});

export const SleepListSchema = z.array(z.unknown());

export const HrvSchema = z.object({
  calendarDate: z.iso.date(),
  lastNightAvg: number,
});
export const HrvListSchema = z.object({ hrvSummaries: z.array(z.unknown()).nullish() });

const Vo2Schema = group({ calendarDate: text, vo2MaxPreciseValue: number, vo2MaxValue: number });
export const MaxMetSchema = z.object({ generic: Vo2Schema, cycling: Vo2Schema });
export const MaxMetListSchema = z.array(z.unknown());

export const WeightSchema = z.object({
  calendarDate: text,
  timestampGMT: number,
  weight: number,
  bodyFat: number,
  boneMass: number,
  muscleMass: number,
});
export type PersonalWeight = z.infer<typeof WeightSchema>;
export const WeightRangeSchema = z.object({
  dailyWeightSummaries: z
    .array(
      z.object({
        summaryDate: text,
        allWeightMetrics: z.array(z.unknown()).nullish().catch(undefined),
        latestWeight: z.unknown().optional(),
      }),
    )
    .nullish(),
});
