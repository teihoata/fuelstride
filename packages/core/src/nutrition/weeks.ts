import { addDays, weekdayMondayZero } from '../training/dates.js';

const mondayOf = (date: string): string => addDays(date, -weekdayMondayZero(date));

/** Whether two meal plans start in the same Monday-to-Sunday week. */
export function sameWeek(firstStart: string, secondStart: string): boolean {
  return mondayOf(firstStart) === mondayOf(secondStart);
}

/**
 * Which accepted plan is current on `today` (the person's local date), and which follows it.
 * Current is the latest-starting plan that covers today, so a new week takes over on its first day
 * even when the one before started mid-week and runs on. Else the next one to start, else the last
 * one to end: an old plan stays on screen until there is a newer one, as when only one was kept.
 */
export function currentAndNextWeek<Plan extends { readonly weekStart: string }>(
  plans: readonly Plan[],
  today: string,
): { current: Plan | null; next: Plan | null } {
  const sorted = [...plans].sort((a, b) => a.weekStart.localeCompare(b.weekStart));
  const current =
    sorted.findLast((plan) => plan.weekStart <= today && today <= addDays(plan.weekStart, 6)) ??
    sorted.find((plan) => plan.weekStart > today) ??
    sorted.at(-1) ??
    null;
  const next =
    current === null ? null : (sorted.find((plan) => plan.weekStart > current.weekStart) ?? null);
  return { current, next };
}
