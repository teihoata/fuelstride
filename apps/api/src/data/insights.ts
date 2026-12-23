import {
  addDays,
  buildDailySummaries,
  dailyLoadSeries,
  localDateInTimeZone,
  weekdayMondayZero,
  type DailySummary,
  type LoadDay,
  type Readiness,
  type SessionLoadContext,
  type TrainingInsightWeek,
} from '@fuelstride/core';

import type { HealthDataSet } from './store.js';

export interface TrainingInsights {
  generatedAt: string;
  averageWeeklyLoad: number;
  weeks: TrainingInsightWeek[];
  /** Dense daily load with acute (fatigue), chronic (fitness), form and ACWR. */
  loadSeries: LoadDay[];
  /** Today's summary, with readiness. */
  dailySummaries: DailySummary[];
  /** Latest chronic (42-day EWMA) load: fitness. */
  fitness: number;
  /** Latest acute (7-day EWMA) load: fatigue. */
  fatigue: number;
  /** Latest training stress balance: form (fitness minus fatigue). */
  form: number;
  /** Latest readiness result, or insufficient data when history is short. */
  readiness: Readiness;
}

function currentMetrics(loadSeries: readonly LoadDay[]): {
  fitness: number;
  fatigue: number;
  form: number;
} {
  const latest = loadSeries[loadSeries.length - 1];
  if (latest === undefined) return { fitness: 0, fatigue: 0, form: 0 };
  return { fitness: latest.chronic, fatigue: latest.acute, form: latest.form };
}

function latestReadiness(daily: readonly DailySummary[]): Readiness {
  const latest = daily[daily.length - 1];
  return latest?.readiness ?? { status: 'insufficient_data' };
}

/**
 * Training load store for `/v1/insights/training`. All numbers come from the core training engine
 * in the user's local time zone; the HTTP route exposes the contract's weekly summary while the
 * full daily load series, fitness/fatigue/form and readiness stay available to other server code.
 */
export function computeTrainingInsights(
  data: HealthDataSet,
  timeZone: string,
  now: Date,
  loadContext: SessionLoadContext,
): TrainingInsights {
  const today = localDateInTimeZone(now.toISOString(), timeZone);
  // The series runs to today, so weeks without training since the last session still show.
  const recorded = dailyLoadSeries(data.workouts, { ...loadContext, timeZone });
  const first = recorded[0]?.date;
  const last = recorded.at(-1)?.date;
  const loadSeries =
    first === undefined || last === undefined || last >= today
      ? recorded
      : dailyLoadSeries(data.workouts, { ...loadContext, timeZone, from: first, to: today });
  const dailySummaries = buildDailySummaries({
    workouts: data.workouts,
    samples: data.samples,
    sleep: data.sleepSessions,
    timeZone,
    loadContext,
    from: today,
    to: today,
  });

  const weeklyLoad = new Map<string, number>();
  for (const day of loadSeries) {
    const weekStart = addDays(day.date, -weekdayMondayZero(day.date));
    weeklyLoad.set(weekStart, (weeklyLoad.get(weekStart) ?? 0) + day.load);
  }
  const weeks: TrainingInsightWeek[] = [...weeklyLoad.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([weekStart, load]) => ({ weekStart, load }));
  // The week in progress, and a first week the data starts part way through, would drag the
  // average down. With no whole week yet, the part weeks are all there is.
  const whole = weeks.filter(
    (week) => first !== undefined && week.weekStart >= first && addDays(week.weekStart, 6) < today,
  );
  const averaged = whole.length === 0 ? weeks : whole;
  const totalLoad = averaged.reduce((sum, week) => sum + week.load, 0);
  const averageWeeklyLoad = averaged.length === 0 ? 0 : totalLoad / averaged.length;

  return {
    generatedAt: now.toISOString(),
    averageWeeklyLoad,
    weeks,
    loadSeries,
    dailySummaries,
    ...currentMetrics(loadSeries),
    readiness: latestReadiness(dailySummaries),
  };
}
