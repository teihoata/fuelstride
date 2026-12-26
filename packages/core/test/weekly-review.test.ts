import { describe, expect, it } from 'vitest';

import type { DailySummary, Workout } from '../src/schemas/health.js';
import { WeeklyReviewSchema, type WeeklyReview } from '../src/schemas/review.js';
import type { PlannedWorkout } from '../src/schemas/training.js';
import { loadMetricsSeries, type LoadDay } from '../src/training/analytics.js';
import { addDays, eachLocalDate } from '../src/training/dates.js';
import {
  weeklyReview,
  weeklyReviewForAgents,
  type WeeklyReviewInput,
} from '../src/review/weekly.js';

const WEEK = '2026-12-14';
const SUNDAY = '2026-12-20';
const id = (n: number) => `01936c8e-1c2a-7000-8000-${String(n).padStart(12, '0')}`;

/** Weekly loads up to the week reviewed, oldest first, spread over each Monday to Sunday. */
function series(...weeks: number[]): LoadDay[] {
  const first = addDays(WEEK, -7 * (weeks.length - 1));
  return loadMetricsSeries(
    eachLocalDate(first, SUNDAY).map((date, index) => ({
      date,
      load: (weeks[Math.floor(index / 7)] ?? 0) / 7,
    })),
  );
}

function session(day: number, minutes = 60): Workout {
  const start = Date.parse(`${addDays(WEEK, day)}T04:00:00.000Z`);
  return {
    id: id(day + 1),
    userId: id(999),
    source: 'apple_health',
    sourceRecordId: `w${String(day)}`,
    sport: 'run',
    startTime: new Date(start).toISOString(),
    endTime: new Date(start + minutes * 60_000).toISOString(),
    durationS: minutes * 60,
  };
}

function planned(day: number, status: PlannedWorkout['status'] = 'done'): PlannedWorkout {
  return {
    id: id(100 + day),
    date: addDays(WEEK, day),
    sport: 'run',
    title: 'Run',
    purpose: 'Base',
    durationMin: 60,
    intensity: 'easy',
    steps: [],
    status,
  };
}

function days(score?: number, count = 7): DailySummary[] {
  return eachLocalDate(WEEK, SUNDAY).map((date, index) => ({
    date,
    load: 0,
    ...(score === undefined || index >= count
      ? {}
      : { sleepS: 27_000, readiness: { status: 'ok' as const, score, drivers: [] } }),
  }));
}

function review(over: Partial<WeeklyReviewInput> = {}): WeeklyReview {
  const result = weeklyReview({
    weekStart: WEEK,
    workouts: [],
    loadSeries: [],
    days: days(),
    hasEarlierData: true,
    planned: [],
    meals: { plannedMeals: 0, plannedDays: 0 },
    ahead: { hasSessions: true, hasMeals: true },
    timeZone: 'Pacific/Auckland',
    ...over,
  });
  // Every result is a valid answer of the route, whatever the week was like.
  return WeeklyReviewSchema.parse(result);
}

const rules = (result: WeeklyReview) => result.findings.map((finding) => finding.rule);

const GREAT: Partial<WeeklyReviewInput> = {
  workouts: [0, 2, 4, 5].map((day) => session(day)),
  planned: [0, 2, 4, 5].map((day) => planned(day)),
  loadSeries: series(300, 300, 300, 300, 300, 315),
  days: days(76),
  meals: { plannedMeals: 21, plannedDays: 7 },
  groceries: { basis: 'receipts', cents: 14_250, unpricedItems: 0, budgetCents: 18_000 },
  weight: { weightKg: 72.4, previousKg: 72.7 },
};

const FORBIDDEN = /streak|fail|missed|should have|behind|only \d|illness|sick|overweight/i;

describe('weekly review', () => {
  it('leads a great week with every session done', () => {
    const result = review(GREAT);
    expect(rules(result)).toEqual([
      'all_sessions_done',
      'readiness_good',
      'load_steady',
      'meals_planned',
    ]);
    expect(result.findings[0]).toMatchObject({
      title: 'Every session done.',
      detail: '4 planned sessions, done. 4 h recorded in all.',
      figure: { value: 4, unit: 'sessions', outOf: 4 },
    });
    expect(result.training).toMatchObject({ usualLoad: 300, loadChangePct: 5, minutes: 240 });
    expect(result.fitness?.fitnessChange).toBeGreaterThan(0);
    expect(result.weight).toEqual({ weightKg: 72.4, changeKg: -0.3 });
    expect(result.loadWeeks).toHaveLength(6);
    expect(result.loadWeeks.at(-1)).toEqual({ weekStart: WEEK, load: 315 });
    expect(result.suggestion).toMatchObject({
      action: 'ask_coach',
      weekStart: '2026-12-21',
      title: 'Talk through this week.',
    });
  });

  it('is kind about a missed week and offers an easier start', () => {
    const result = review({
      planned: [0, 2, 4].map((day) => planned(day, day === 2 ? 'skipped' : 'planned')),
      loadSeries: series(300, 300, 300, 300, 0),
      days: days(62),
    });
    expect(rules(result)).toEqual(['training_paused', 'readiness_steady']);
    expect(result.quiet).toBe(false);
    expect(result.findings[0]?.figure).toBeUndefined();
    expect(result.suggestion).toMatchObject({ action: 'ask_coach', title: 'Ease back in.' });
  });

  it('says a sick week with no data was quiet, without listing what it missed', () => {
    const result = review({
      planned: [planned(0, 'planned'), planned(3, 'planned')],
      loadSeries: series(300, 300, 0),
      meals: { plannedMeals: 14, plannedDays: 7 },
    });
    expect(result.quiet).toBe(true);
    expect(rules(result)).toEqual(['quiet_week', 'meals_planned']);
    expect(result.findings[0]?.detail).toBe(
      'Not much was recorded, and that is fine. Anything that syncs late still fills it in.',
    );
    expect(result.suggestion?.title).toBe('Ease back in.');
  });

  it('makes no comparison in a first week', () => {
    const result = review({
      hasEarlierData: false,
      workouts: [session(3, 40), session(5, 45)],
      loadSeries: series(120),
      ahead: { hasSessions: false, hasMeals: false },
    });
    expect(rules(result)).toEqual(['first_week']);
    expect(result.findings[0]?.detail).toBe(
      '2 sessions recorded, 1 h 25 min in all. Comparisons start next week.',
    );
    expect(result.training.loadChangePct).toBeUndefined();
    expect(result.fitness).toBeUndefined();
    expect(result.suggestion).toMatchObject({ action: 'plan_meals', weekStart: '2026-12-21' });
    expect(result.suggestion?.message).toBeUndefined();
  });

  it('says so when a first week is empty', () => {
    const result = review({ hasEarlierData: false });
    expect(rules(result)).toEqual(['quiet_week']);
    expect(result.findings[0]?.detail).toContain('Reviews fill in');
    expect(result.loadWeeks).toEqual([]);
  });

  it('puts a jump in training before the sessions done', () => {
    const result = review({ ...GREAT, loadSeries: series(300, 300, 300, 300, 300, 700) });
    expect(rules(result).slice(0, 2)).toEqual(['load_jumped', 'all_sessions_done']);
    expect(result.findings[0]?.figure).toEqual({ value: 133, unit: 'percent_change' });
    expect(result.suggestion?.title).toBe('Take a little off.');
  });

  it('puts low readiness first and offers room to recover', () => {
    const result = review({ ...GREAT, days: days(41) });
    expect(rules(result)[0]).toBe('readiness_low');
    expect(result.suggestion?.title).toBe('Make room to recover.');
  });

  it('does not offer to change a plan with no sessions to come', () => {
    const result = review({
      ...GREAT,
      days: days(41),
      ahead: { hasSessions: false, hasMeals: false },
    });
    expect(result.suggestion?.action).toBe('plan_meals');
    expect(review({ ahead: { hasSessions: false, hasMeals: true } }).suggestion?.message).toBe(
      'How was my week, and what should I focus on this week?',
    );
  });

  it('needs three scored days before readiness speaks for a week', () => {
    const result = review({ ...GREAT, days: days(41, 2) });
    expect(result.readiness).toEqual({ average: 41, days: 2 });
    expect(rules(result)).not.toContain('readiness_low');
  });

  it.each([
    [[planned(0), planned(1), planned(2, 'planned')], 'most_sessions_done', '2 of 3 planned'],
    [[planned(0), planned(1, 'planned'), planned(2, 'planned')], 'some_sessions_done', '1 of 3'],
    [[planned(1, 'planned')], 'trained_off_plan', '1 session recorded that was not in the plan.'],
    [[], 'trained', '1 h recorded in all.'],
    [[planned(0), planned(1, 'moved')], 'all_sessions_done', '1 planned session, done.'],
  ] as const)('counts sessions against the plan: %#', (plan, rule, detail) => {
    const result = review({ planned: [...plan], workouts: [session(0)], days: days(60) });
    expect(result.findings[0]).toMatchObject({ rule });
    expect(result.findings[0]?.detail).toContain(detail);
  });

  it.each([
    [150, 'load_down', 'A lighter week.'],
    [345, 'load_up', 'A bigger week.'],
  ])('says which way a load of %d went', (load, rule, title) => {
    const result = review({
      workouts: [session(0)],
      loadSeries: series(300, 300, 300, 300, 300, load),
    });
    expect(result.findings).toContainEqual(expect.objectContaining({ rule, title }));
  });

  it('leaves out other weeks, repeats and sessions too short to count', () => {
    const result = review({
      workouts: [
        session(1),
        { ...session(1), id: id(50), source: 'garmin' },
        session(-3),
        session(8),
        session(4, 5),
      ],
    });
    expect(result.training).toMatchObject({ recordedSessions: 1, minutes: 60 });
  });

  it('does not judge against a first week that began part way through', () => {
    const partial = series(300, 300).slice(5);
    expect(review({ workouts: [session(0)], loadSeries: partial }).training.usualLoad).toBe(
      undefined,
    );
  });

  it('ranks weight higher for a weight goal and never leads with it', () => {
    const weight = { weightKg: 80.1, previousKg: 80.1 };
    const without = review({ ...GREAT, weight });
    const withGoal = review({ ...GREAT, weight, goalKind: 'weight' });
    expect(rules(without)).not.toContain('weight_steady');
    expect(rules(withGoal).indexOf('weight_steady')).toBe(2);
    expect(review({ ...GREAT, goalKind: 'weight' }).findings[2]?.title).toBe('Weight down 0.3 kg.');
  });

  it.each([
    [
      { basis: 'estimate', cents: 14_260, unpricedItems: 2 },
      'About $143 of groceries.',
      'An estimate for your list, without 2 items that have no price.',
    ],
    [
      { basis: 'receipts', cents: 20_000, unpricedItems: 0, budgetCents: 18_000 },
      '$200 of groceries.',
      'From the receipt prices you saved. $20 over your $180 budget.',
    ],
  ] as const)('words groceries: %#', (groceries, title, detail) => {
    expect(review({ groceries }).findings).toContainEqual(
      expect.objectContaining({ title, detail }),
    );
  });

  it('gives advice only on the newest review', () => {
    expect(review({ ...GREAT, nextWeekStart: '2026-12-21' }).suggestion).toBeUndefined();
  });

  it('never blames, whatever the week', () => {
    const weeks: Partial<WeeklyReviewInput>[] = [
      GREAT,
      {},
      { planned: [planned(0, 'planned')], days: days(30) },
      { ...GREAT, loadSeries: series(300, 300, 300, 300, 900) },
      { hasEarlierData: false },
    ];
    for (const week of weeks) {
      const { findings, suggestion } = review(week);
      expect(JSON.stringify([findings, suggestion])).not.toMatch(FORBIDDEN);
    }
  });

  it('refuses a week that does not start on a Monday', () => {
    expect(() => review({ weekStart: SUNDAY })).toThrow(RangeError);
  });

  it('gives agents the same review, or says there is none', () => {
    const result = review(GREAT);
    expect(weeklyReviewForAgents(result).review).toBe(result);
    expect(weeklyReviewForAgents(null)).toMatchObject({ review: null });
  });
});
