import { addDays, daysBetween } from '../training/dates.js';

/** Whether two seven-day meal plans share a day. */
export function weeksOverlap(firstStart: string, secondStart: string): boolean {
  return Math.abs(daysBetween(firstStart, secondStart)) < 7;
}

/**
 * Which accepted plan is current on `today` (the person's local date), and which follows it.
 * Current is the plan covering today, else the next one to start, else the last one to end: an old
 * plan stays on screen until there is a newer one, as it did when only one plan was kept.
 */
export function currentAndNextWeek<Plan extends { readonly weekStart: string }>(
  plans: readonly Plan[],
  today: string,
): { current: Plan | null; next: Plan | null } {
  const sorted = [...plans].sort((a, b) => a.weekStart.localeCompare(b.weekStart));
  const live = sorted.filter((plan) => addDays(plan.weekStart, 6) >= today);
  if (live.length === 0) return { current: sorted.at(-1) ?? null, next: null };
  return { current: live[0] ?? null, next: live[1] ?? null };
}
