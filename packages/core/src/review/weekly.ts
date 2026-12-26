import type { DailySummary, Workout } from '../schemas/health.js';
import type { Goal } from '../schemas/identity.js';
import type {
  ReviewFinding,
  ReviewFitness,
  ReviewGroceries,
  ReviewLoadWeek,
  ReviewMeals,
  ReviewReadiness,
  ReviewSuggestion,
  ReviewTraining,
  ReviewWeight,
  WeeklyReview,
} from '../schemas/review.js';
import type { PlannedWorkout } from '../schemas/training.js';
import type { LoadDay } from '../training/analytics.js';
import { addDays, daysBetween, localDateInTimeZone, weekdayMondayZero } from '../training/dates.js';
import { dedupeWorkouts } from '../training/dedupe.js';

/**
 * The weekly review (docs/DECISIONS.md D-53): what a finished week looked like, in up to four plain
 * findings picked by the fixed rules below, and one suggestion for the week after. Nothing here is
 * written by AI. The words are kind and make no medical claim: a missed week is never a failure,
 * and nothing counts streaks.
 */

/** Load within this of the usual week is steady. */
export const STEADY_LOAD_PCT = 10;
/** How many whole weeks before make up the usual week. */
const USUAL_WEEKS = 4;
const LOAD_CHART_WEEKS = 6;
/** Fitness is a 42-day average from zero: earlier than this it only shows that it is filling. */
const FITNESS_MIN_DAYS = 28;
/** Fewer scored days than this do not speak for a week. */
const READINESS_MIN_DAYS = 3;
const READINESS_GOOD = 70;
const READINESS_LOW = 50;
const STEADY_WEIGHT_KG = 0.2;
/** Fewer days of recovery data than this, and no training, is a quiet week. */
const QUIET_BELOW_DAYS = 3;
/** Shorter than this is not training: a walk to the shop that a watch noticed. */
const MIN_SESSION_MIN = 10;
const MOST_MEAL_DAYS = 5;
const MAX_FINDINGS = 4;

export interface WeeklyReviewInput {
  /** The Monday of a finished week. */
  weekStart: string;
  previousWeekStart?: string | undefined;
  nextWeekStart?: string | undefined;
  /** Workouts allowed by the caller's source policy; other weeks are ignored. */
  workouts: readonly Workout[];
  /** Dense daily load with fitness and fatigue, from the first workout on. */
  loadSeries: readonly LoadDay[];
  /** The week's own days. */
  days: readonly DailySummary[];
  /** Whether anything was recorded before this week. */
  hasEarlierData: boolean;
  /** Sessions the plan in force on each day held for this week. */
  planned: readonly PlannedWorkout[];
  /** The weight at the end of this week and of the week before, where both were measured. */
  weight?: { weightKg: number; previousKg: number } | undefined;
  goalKind?: Goal['kind'] | undefined;
  meals: ReviewMeals;
  groceries?: ReviewGroceries | undefined;
  /** What the week after already holds. Its plan can be adjusted only if sessions are to come. */
  ahead: { hasSessions: boolean; hasMeals: boolean };
  timeZone: string;
}

interface Ranked extends ReviewFinding {
  /** The higher, the more it says about the week. */
  rank: number;
}

const mondayOf = (date: string): string => addDays(date, -weekdayMondayZero(date));

function mean(values: readonly number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function round1(value: number): number {
  // `+ 0` turns a rounded -0 into 0.
  return Math.round(value * 10) / 10 + 0;
}

const plural = (count: number, noun: string): string =>
  `${String(count)} ${noun}${count === 1 ? '' : 's'}`;

function dollars(cents: number): string {
  return `$${String(Math.round(cents / 100))}`;
}

function duration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${String(rest)} min`;
  return rest === 0 ? `${String(hours)} h` : `${String(hours)} h ${String(rest)} min`;
}

function weeklyLoads(input: WeeklyReviewInput): ReviewLoadWeek[] {
  const first = input.loadSeries[0]?.date;
  if (first === undefined || first > addDays(input.weekStart, 6)) return [];
  const byWeek = new Map<string, number>();
  for (const day of input.loadSeries) {
    const week = mondayOf(day.date);
    byWeek.set(week, (byWeek.get(week) ?? 0) + day.load);
  }
  return Array.from({ length: LOAD_CHART_WEEKS }, (_, index) =>
    addDays(input.weekStart, (index + 1 - LOAD_CHART_WEEKS) * 7),
  )
    .filter((weekStart) => weekStart >= mondayOf(first))
    .map((weekStart) => ({ weekStart, load: Math.round(byWeek.get(weekStart) ?? 0) }));
}

function trainingOf(
  input: WeeklyReviewInput,
  loadWeeks: readonly ReviewLoadWeek[],
): ReviewTraining {
  const weekEnd = addDays(input.weekStart, 6);
  const sessions = dedupeWorkouts(input.workouts).filter((workout) => {
    const date = localDateInTimeZone(workout.startTime, input.timeZone);
    return date >= input.weekStart && date <= weekEnd && workout.durationS >= MIN_SESSION_MIN * 60;
  });
  // A moved session is counted where it was moved to, once it is done.
  const planned = input.planned.filter((session) => session.status !== 'moved');
  const load = loadWeeks.at(-1)?.load ?? 0;
  // A first week that began part way through would make the usual week look light.
  const first = input.loadSeries[0]?.date;
  const before = loadWeeks
    .slice(0, -1)
    .filter((week) => first !== undefined && week.weekStart >= first)
    .slice(-USUAL_WEEKS);
  const usual = before.length === 0 ? 0 : Math.round(mean(before.map((week) => week.load)));
  return {
    plannedSessions: planned.length,
    doneSessions: planned.filter((session) => session.status === 'done').length,
    recordedSessions: sessions.length,
    minutes: Math.round(sessions.reduce((sum, workout) => sum + workout.durationS, 0) / 60),
    load,
    ...(usual === 0
      ? {}
      : { usualLoad: usual, loadChangePct: Math.round((load / usual - 1) * 100) + 0 }),
  };
}

function fitnessOf(input: WeeklyReviewInput): ReviewFitness | undefined {
  const weekEnd = addDays(input.weekStart, 6);
  const first = input.loadSeries.find((day) => day.load > 0)?.date;
  if (first === undefined || daysBetween(first, weekEnd) < FITNESS_MIN_DAYS) return undefined;
  const byDate = new Map(input.loadSeries.map((day) => [day.date, day]));
  const end = byDate.get(weekEnd);
  const start = byDate.get(addDays(input.weekStart, -1));
  if (end === undefined || start === undefined) return undefined;
  return {
    fitness: round1(end.chronic),
    fitnessChange: round1(end.chronic - start.chronic),
    fatigue: round1(end.acute),
  };
}

function sessionFinding(training: ReviewTraining, isFirstWeek: boolean): Ranked | undefined {
  const { plannedSessions: planned, doneSessions: done, recordedSessions: recorded } = training;
  const time = training.minutes > 0 ? ` ${duration(training.minutes)} recorded in all.` : '';
  const area = 'training' as const;
  const figure = { value: done, unit: 'sessions' as const, outOf: planned };
  if (planned > 0 && done === planned) {
    return {
      rule: 'all_sessions_done',
      rank: 80,
      area,
      title: planned === 1 ? 'Session done.' : 'Every session done.',
      detail: `${plural(done, 'planned session')}, done.${time}`,
      figure,
    };
  }
  if (done > 0) {
    const most = done * 2 >= planned;
    return {
      rule: most ? 'most_sessions_done' : 'some_sessions_done',
      rank: most ? 60 : 50,
      area,
      title: most ? 'Most of it done.' : 'Some training done.',
      detail: `${String(done)} of ${plural(planned, 'planned session')}.${time}`,
      figure,
    };
  }
  if (planned > 0 && recorded === 0) {
    return {
      rule: 'training_paused',
      rank: 55,
      area,
      title: 'Training took a break.',
      detail: `${plural(planned, 'session')} planned, none recorded. Weeks like this happen. Pick up from where you are.`,
    };
  }
  if (recorded === 0) return undefined;
  if (planned > 0) {
    return {
      rule: 'trained_off_plan',
      rank: 58,
      area,
      title: 'You trained your own way.',
      detail: `${plural(recorded, 'session')} recorded that ${recorded === 1 ? 'was' : 'were'} not in the plan.${time}`,
      figure: { value: recorded, unit: 'sessions' },
    };
  }
  return {
    rule: isFirstWeek ? 'first_week' : 'trained',
    rank: isFirstWeek ? 85 : 60,
    area,
    title: isFirstWeek
      ? 'Your first week.'
      : recorded === 1
        ? 'You trained once.'
        : `You trained ${String(recorded)} times.`,
    detail: isFirstWeek
      ? `${plural(recorded, 'session')} recorded, ${duration(training.minutes)} in all. Comparisons start next week.`
      : `${duration(training.minutes)} recorded in all.`,
    figure: { value: recorded, unit: 'sessions' },
  };
}

function loadFinding(training: ReviewTraining, ramping: boolean): Ranked | undefined {
  const { loadChangePct: change } = training;
  if (change === undefined || training.load === 0) return undefined;
  const figure = { value: change, unit: 'percent_change' as const };
  const area = 'training' as const;
  const size = `${String(Math.abs(change))}%`;
  if (ramping && change > STEADY_LOAD_PCT) {
    return {
      rule: 'load_jumped',
      rank: 90,
      area,
      title: 'Training jumped.',
      detail: `Your training load was ${size} above your recent weeks. A few easier days would balance it.`,
      figure,
    };
  }
  if (change > STEADY_LOAD_PCT) {
    return {
      rule: 'load_up',
      rank: 45,
      area,
      title: 'A bigger week.',
      detail: `Your training load was ${size} above your recent weeks.`,
      figure,
    };
  }
  if (change < -STEADY_LOAD_PCT) {
    return {
      rule: 'load_down',
      rank: 40,
      area,
      title: 'A lighter week.',
      detail: `Your training load was ${size} below your recent weeks.`,
      figure,
    };
  }
  return {
    rule: 'load_steady',
    rank: 35,
    area,
    title: 'Steady training.',
    detail: 'Your training load was close to your recent weeks.',
    figure,
  };
}

function readinessFinding(readiness: ReviewReadiness | undefined): Ranked | undefined {
  if (readiness === undefined || readiness.days < READINESS_MIN_DAYS) return undefined;
  const { average, days } = readiness;
  const low = average < READINESS_LOW;
  const good = average >= READINESS_GOOD;
  return {
    rule: low ? 'readiness_low' : good ? 'readiness_good' : 'readiness_steady',
    rank: low ? 82 : good ? 48 : 30,
    area: 'recovery',
    title: low ? 'A tiring week.' : good ? 'You recovered well.' : 'Recovery held steady.',
    detail: `Readiness averaged ${String(average)} out of 100 over ${String(days)} days.`,
    figure: { value: average, unit: 'points' },
  };
}

function weightFinding(
  weight: ReviewWeight | undefined,
  goalKind: Goal['kind'] | undefined,
): Ranked | undefined {
  if (weight === undefined) return undefined;
  const { changeKg, weightKg } = weight;
  const steady = Math.abs(changeKg) < STEADY_WEIGHT_KG;
  const direction = changeKg < 0 ? 'down' : 'up';
  return {
    rule: steady ? 'weight_steady' : 'weight_changed',
    rank: goalKind === 'weight' ? 42 : 20,
    area: 'recovery',
    title: steady ? 'Weight steady.' : `Weight ${direction} ${Math.abs(changeKg).toFixed(1)} kg.`,
    detail: `${weightKg.toFixed(1)} kg at the end of the week, the middle of your recent readings.`,
    figure: { value: changeKg, unit: 'kg_change' },
  };
}

function groceryFinding(groceries: ReviewGroceries | undefined): Ranked | undefined {
  if (groceries === undefined) return undefined;
  const { cents, budgetCents: budget, basis, unpricedItems } = groceries;
  const fromReceipts = basis === 'receipts';
  const source = fromReceipts
    ? 'From the receipt prices you saved.'
    : `An estimate for your list${unpricedItems > 0 ? `, without ${plural(unpricedItems, 'item')} that ${unpricedItems === 1 ? 'has' : 'have'} no price` : ''}.`;
  const against =
    budget === undefined || budget === 0
      ? ''
      : cents <= budget
        ? ` Inside your ${dollars(budget)} budget.`
        : ` ${dollars(cents - budget)} over your ${dollars(budget)} budget.`;
  return {
    rule: fromReceipts ? 'groceries_receipts' : 'groceries_estimate',
    rank: 25,
    area: 'food',
    title: fromReceipts
      ? `${dollars(cents)} of groceries.`
      : `About ${dollars(cents)} of groceries.`,
    detail: `${source}${against}`,
    figure: { value: cents, unit: 'cents' },
  };
}

function mealFinding(meals: ReviewMeals): Ranked | undefined {
  const { plannedDays: days, plannedMeals } = meals;
  if (days === 0) return undefined;
  const most = days >= MOST_MEAL_DAYS;
  return {
    rule: most ? 'meals_planned' : 'some_meals_planned',
    rank: most ? 28 : 22,
    area: 'food',
    title: most ? 'Meals were sorted.' : 'Some meals planned.',
    detail: `${plural(plannedMeals, 'meal')} planned across ${plural(days, 'day')}.`,
    figure: { value: days, unit: 'days' },
  };
}

function quietFinding(hasEarlierData: boolean): Ranked {
  return {
    rule: 'quiet_week',
    rank: 100,
    area: 'recovery',
    title: 'A quiet week.',
    detail: hasEarlierData
      ? 'Not much was recorded, and that is fine. Anything that syncs late still fills it in.'
      : 'There is not much here yet. Reviews fill in as your training and sleep arrive.',
  };
}

function suggestionFor(
  input: WeeklyReviewInput,
  headlineRules: ReadonlySet<string>,
): ReviewSuggestion {
  const weekStart = addDays(input.weekStart, 7);
  const { hasSessions, hasMeals } = input.ahead;
  const ask = (title: string, detail: string, message: string): ReviewSuggestion => ({
    action: 'ask_coach',
    title,
    detail,
    weekStart,
    message,
  });
  if (hasSessions && (headlineRules.has('quiet_week') || headlineRules.has('training_paused'))) {
    return ask(
      'Ease back in.',
      'The coach can suggest a gentler start to this week. You decide whether to use it.',
      'Last week was quiet for me. Can you suggest an easier start to this week’s plan?',
    );
  }
  if (hasSessions && headlineRules.has('load_jumped')) {
    return ask(
      'Take a little off.',
      'The coach can suggest a lighter version of this week. You decide whether to use it.',
      'My training load jumped last week. Can you suggest a lighter version of this week’s plan?',
    );
  }
  if (hasSessions && headlineRules.has('readiness_low')) {
    return ask(
      'Make room to recover.',
      'The coach can suggest a lighter version of this week. You decide whether to use it.',
      'My readiness was low last week. Can you suggest a lighter version of this week’s plan?',
    );
  }
  if (!hasMeals) {
    return {
      action: 'plan_meals',
      title: 'Plan this week’s meals.',
      detail: 'This week has no meals yet. They can be planned around your training.',
      weekStart,
    };
  }
  return ask(
    'Talk through this week.',
    hasSessions
      ? 'Your training and meals are planned. The coach can check they still fit.'
      : 'Your meals are planned. The coach can help with the rest.',
    hasSessions
      ? 'How was my week, and should anything in this week’s plan change?'
      : 'How was my week, and what should I focus on this week?',
  );
}

export function weeklyReview(input: WeeklyReviewInput): WeeklyReview {
  const { weekStart } = input;
  if (weekdayMondayZero(weekStart) !== 0) throw new RangeError('weekStart must be a Monday');
  const weekEnd = addDays(weekStart, 6);
  const loadWeeks = weeklyLoads(input);
  const training = trainingOf(input, loadWeeks);
  const fitness = fitnessOf(input);
  const readinessDays = input.days.flatMap(({ date, readiness }) =>
    readiness?.status === 'ok' ? [{ date, score: readiness.score }] : [],
  );
  const readiness =
    readinessDays.length === 0
      ? undefined
      : {
          average: Math.round(mean(readinessDays.map((day) => day.score))),
          days: readinessDays.length,
        };
  const weight =
    input.weight === undefined
      ? undefined
      : {
          weightKg: input.weight.weightKg,
          changeKg: round1(input.weight.weightKg - input.weight.previousKg),
        };
  const recoveryDays = input.days.filter(
    (day) => day.sleepS !== undefined || day.hrvMs !== undefined || day.restingHr !== undefined,
  ).length;
  const quiet =
    training.recordedSessions === 0 &&
    training.doneSessions === 0 &&
    recoveryDays < QUIET_BELOW_DAYS;
  const ramping = input.loadSeries.find((day) => day.date === weekEnd)?.rampingTooFast ?? false;

  // A quiet week is not also told which sessions it missed.
  const health = quiet
    ? [quietFinding(input.hasEarlierData)]
    : [
        sessionFinding(training, !input.hasEarlierData),
        loadFinding(training, ramping),
        readinessFinding(readiness),
      ];
  const ranked = [
    ...health,
    weightFinding(weight, input.goalKind),
    mealFinding(input.meals),
    groceryFinding(input.groceries),
  ]
    .filter((finding) => finding !== undefined)
    .sort((a, b) => b.rank - a.rank);
  // Recovery data but no training, meals or enough scores: there is still something kind to say.
  if (ranked.length === 0) ranked.push(quietFinding(input.hasEarlierData));
  const findings = ranked
    .slice(0, MAX_FINDINGS)
    .map(({ rule, area, title, detail, figure }): ReviewFinding => ({
      rule,
      area,
      title,
      detail,
      ...(figure === undefined ? {} : { figure }),
    }));

  return {
    weekStart,
    weekEnd,
    ...(input.previousWeekStart === undefined
      ? {}
      : { previousWeekStart: input.previousWeekStart }),
    ...(input.nextWeekStart === undefined ? {} : { nextWeekStart: input.nextWeekStart }),
    quiet,
    findings,
    ...(input.nextWeekStart === undefined
      ? { suggestion: suggestionFor(input, new Set(findings.map((finding) => finding.rule))) }
      : {}),
    training,
    ...(fitness === undefined ? {} : { fitness }),
    ...(readiness === undefined ? {} : { readiness }),
    ...(weight === undefined ? {} : { weight }),
    meals: input.meals,
    ...(input.groceries === undefined ? {} : { groceries: input.groceries }),
    loadWeeks,
    readinessDays,
  };
}

/** The same words for the coach's tool and MCP's. */
export const WEEKLY_REVIEW_TOOL_DESCRIPTION =
  'Read the review of a finished Monday-to-Sunday week, the same one the app shows: up to four findings with their numbers, training against the plan, load, fitness and fatigue, readiness, weight, meals planned and groceries. Use it for "how was my week?". The newest finished week when weekStart (a Monday) is left out.';

/** The review as the coach and external agents read it. */
export function weeklyReviewForAgents(review: WeeklyReview | null) {
  if (review === null) {
    return { review: null, note: 'No finished week to review yet. Say so plainly.' };
  }
  return {
    review,
    note: 'The findings and numbers the app shows for this finished week, which is not the week in progress. Lead with the first finding, keep to these facts, and never add blame, streaks or medical claims. Groceries are what the prices saved or estimated add up to, not a bank record.',
  };
}
