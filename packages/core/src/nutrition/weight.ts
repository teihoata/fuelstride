import type { MetricSample } from '../schemas/health.js';
import type { DayType } from '../schemas/nutrition.js';
import { addDays, localDateInTimeZone } from '../training/dates.js';

/** A synced reading older than this many days no longer stands for the person. */
export const SYNCED_WEIGHT_MAX_AGE_DAYS = 30;
/** How many of the most recent days with a reading the weight is the median of. */
const WEIGHT_MEDIAN_DAYS = 7;
/** Outside this range a reading is a unit or device error, not an adult's weight. */
const MIN_KG = 30;
const MAX_KG = 300;
/**
 * A reading further than this share from the profile weight is another unit (pounds are 120% over)
 * or another person. With fewer than {@link AGREEING_DAYS} days of readings the limit is tighter,
 * so one odd reading is never enough to move the targets far.
 */
const MAX_PROFILE_DIFFERENCE = 0.25;
const MAX_UNCONFIRMED_DIFFERENCE = 0.1;
const AGREEING_DAYS = 3;

export type EffectiveWeight =
  { basis: 'synced' | 'profile'; weightKg: number } | { basis: 'none'; weightKg?: undefined };

export interface EffectiveWeightInput {
  /** Samples already filtered by the caller's source policy; only `weight_kg` is read. */
  samples: readonly MetricSample[];
  /** The weight typed in the profile. It is never changed. */
  profileWeightKg?: number | undefined;
  timeZone: string;
  now: Date;
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const upper = sorted[middle] ?? 0;
  return sorted.length % 2 === 1 ? upper : ((sorted[middle - 1] ?? 0) + upper) / 2;
}

/**
 * The weight nutrition works from: the median of the last seven days with a believable synced
 * reading in the past 30 days, else the profile's. The median keeps targets steady through normal
 * day-to-day changes and ignores a single odd reading.
 */
export function effectiveWeight(input: EffectiveWeightInput): EffectiveWeight {
  const { samples, profileWeightKg: profile, timeZone, now } = input;
  const today = localDateInTimeZone(now.toISOString(), timeZone);
  const oldest = addDays(today, -SYNCED_WEIGHT_MAX_AGE_DAYS);
  const byDate = new Map<string, number[]>();
  for (const sample of samples) {
    if (sample.type !== 'weight_kg' || sample.value < MIN_KG || sample.value > MAX_KG) continue;
    if (Date.parse(sample.endTime) > now.getTime()) continue;
    if (
      profile !== undefined &&
      Math.abs(sample.value - profile) > profile * MAX_PROFILE_DIFFERENCE
    ) {
      continue;
    }
    const date = localDateInTimeZone(sample.endTime, timeZone);
    if (date < oldest) continue;
    byDate.set(date, [...(byDate.get(date) ?? []), sample.value]);
  }
  const days = [...byDate]
    .sort(([a], [b]) => b.localeCompare(a))
    .slice(0, WEIGHT_MEDIAN_DAYS)
    .map(([, values]) =>
      // Two people on one scale in a day: the reading nearest the profile is this person's.
      profile === undefined
        ? median(values)
        : values.reduce((best, value) =>
            Math.abs(value - profile) < Math.abs(best - profile) ? value : best,
          ),
    );
  if (days.length > 0) {
    const weightKg = Math.round(median(days) * 10) / 10;
    const confirmed =
      profile === undefined ||
      days.length >= AGREEING_DAYS ||
      Math.abs(weightKg - profile) <= profile * MAX_UNCONFIRMED_DIFFERENCE;
    if (confirmed) return { basis: 'synced', weightKg };
  }
  return profile === undefined ? { basis: 'none' } : { basis: 'profile', weightKg: profile };
}

/** A day's type as told to an AI: without a plan, a day with no training is not a rest day. */
export type NutritionDayKind = DayType | 'no_plan';

export function nutritionDayKind(dayType: DayType, hasActivePlan: boolean): NutritionDayKind {
  return dayType === 'rest' && !hasActivePlan ? 'no_plan' : dayType;
}

/** What the coach and MCP are told beside targets and plans when there is no active plan. */
export const NO_PLAN_NOTE =
  'No plan: there is no active training plan. A "no_plan" day is not a rest day and is not advice to rest. Its targets are the base: resting energy plus daily activity and any weight goal change, with no training added.';
