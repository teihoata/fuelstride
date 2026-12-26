import {
  addDays,
  buildDailySummaries,
  effectiveWeight,
  localDateInTimeZone,
  startOfLocalDateInTimeZone,
  weekdayMondayZero,
  weeklyReview,
  type MealPlan,
  type PlannedWorkout,
  type Profile,
  type ReviewGroceries,
  type WeeklyReview,
} from '@fuelstride/core';
import { and, asc, desc, eq, gte, inArray, lt, lte, ne } from 'drizzle-orm';

import type { Database } from '../db/client.js';
import {
  groceryItems,
  groceryLists,
  mealPlans,
  plannedWorkouts,
  priceObservations,
  trainingPlans,
  users,
} from '../db/schema.js';
import { loadActiveGoal, loadProfile } from '../jobs/meals/data.js';
import { toPlannedWorkout } from '../routes/mappers.js';
import { estimateGroceryItems } from './groceryEstimate.js';
import { computeTrainingInsights } from './insights.js';
import { loadContextFor } from './loadContext.js';
import type { selectForDisplay } from './policy.js';
import type { HealthDataSet } from './store.js';

interface Week {
  start: string;
  end: string;
  timeZone: string;
}

const mondayOf = (date: string): string => addDays(date, -weekdayMondayZero(date));

/** The first local day with any record; undefined with none. */
function firstRecordedDate(data: HealthDataSet, timeZone: string): string | undefined {
  const instants = [
    ...data.workouts.map((workout) => workout.startTime),
    ...data.samples.map((sample) => sample.startTime),
    ...data.sleepSessions.map((session) => session.endTime),
  ].map((instant) => Date.parse(instant));
  // Not `Math.min(...)`: years of samples are more arguments than a call can take.
  const first = instants.reduce((least, instant) => Math.min(least, instant), Infinity);
  return first === Infinity
    ? undefined
    : localDateInTimeZone(new Date(first).toISOString(), timeZone);
}

/**
 * The sessions planned for the week by whichever plan was in force on each day. A plan is in force
 * from the day it was accepted until the day it was replaced or stopped; what was done counts
 * whenever it was done.
 */
async function sessionsInForce(
  db: Database,
  userId: string,
  week: Week,
): Promise<PlannedWorkout[]> {
  const rows = await db
    .select({ session: plannedWorkouts, plan: trainingPlans })
    .from(plannedWorkouts)
    .innerJoin(trainingPlans, eq(trainingPlans.id, plannedWorkouts.planId))
    .where(
      and(
        eq(trainingPlans.userId, userId),
        ne(trainingPlans.status, 'proposed'),
        gte(plannedWorkouts.date, week.start),
        lte(plannedWorkouts.date, week.end),
      ),
    )
    .orderBy(asc(plannedWorkouts.date), asc(plannedWorkouts.id));
  const localDate = (at: Date) => localDateInTimeZone(at.toISOString(), week.timeZone);
  return rows
    .filter(({ session, plan }) => {
      if (session.status === 'done') return true;
      if (session.date < localDate(plan.createdAt)) return false;
      return plan.status === 'active' || session.date < localDate(plan.updatedAt);
    })
    .map(({ session }) => toPlannedWorkout(session));
}

/** The accepted meals of each day of the week, and the plans they came from. */
async function mealsOfWeek(db: Database, userId: string, week: Week) {
  const rows = await db
    .select()
    .from(mealPlans)
    .where(
      and(
        eq(mealPlans.userId, userId),
        ne(mealPlans.status, 'proposed'),
        gte(mealPlans.weekStart, addDays(week.start, -6)),
        lte(mealPlans.weekStart, week.end),
      ),
    )
    .orderBy(asc(mealPlans.weekStart), asc(mealPlans.createdAt));
  // Where plans share a day the later week has taken over, and the later of two for one week.
  const byDate = new Map<string, { planId: string; meals: MealPlan['days'][number]['meals'] }>();
  for (const row of rows) {
    for (const day of row.days) {
      if (day.date < week.start || day.date > week.end || day.meals.length === 0) continue;
      byDate.set(day.date, { planId: row.id, meals: day.meals });
    }
  }
  const days = [...byDate.values()];
  return {
    planIds: [...new Set(days.map((day) => day.planId))],
    plannedMeals: days.reduce((sum, day) => sum + day.meals.length, 0),
    plannedDays: days.length,
  };
}

/** What receipts saved in the week add up to, else the estimate for the week's list. */
async function groceriesOfWeek(
  db: Database,
  profile: Profile,
  week: Week,
  planIds: readonly string[],
): Promise<ReviewGroceries | undefined> {
  const { userId } = profile;
  const budget =
    profile.weeklyGroceryBudgetCents === undefined
      ? {}
      : { budgetCents: profile.weeklyGroceryBudgetCents };
  const from = new Date(startOfLocalDateInTimeZone(week.start, week.timeZone));
  const until = new Date(startOfLocalDateInTimeZone(addDays(week.end, 1), week.timeZone));
  const receipts = await db
    .select({ priceCents: priceObservations.priceCents })
    .from(priceObservations)
    .where(
      and(
        eq(priceObservations.userId, userId),
        eq(priceObservations.origin, 'receipt'),
        gte(priceObservations.observedAt, from),
        lt(priceObservations.observedAt, until),
      ),
    );
  if (receipts.length > 0) {
    const cents = receipts.reduce((sum, line) => sum + line.priceCents, 0);
    return { basis: 'receipts', cents, unpricedItems: 0, ...budget };
  }

  // The list made from the week's meals, often on the weekend before; else one made in the week.
  const newest = [desc(groceryLists.createdAt), desc(groceryLists.id)];
  const [fromMeals] =
    planIds.length === 0
      ? []
      : await db
          .select({ id: groceryLists.id })
          .from(groceryLists)
          .where(
            and(eq(groceryLists.userId, userId), inArray(groceryLists.mealPlanId, [...planIds])),
          )
          .orderBy(...newest)
          .limit(1);
  const [madeInWeek] =
    fromMeals !== undefined
      ? []
      : await db
          .select({ id: groceryLists.id, mealPlanId: groceryLists.mealPlanId })
          .from(groceryLists)
          .where(
            and(
              eq(groceryLists.userId, userId),
              gte(groceryLists.createdAt, from),
              lt(groceryLists.createdAt, until),
            ),
          )
          .orderBy(...newest)
          .limit(1);
  // A list made this week from another week's meals is that week's shopping.
  const list = fromMeals ?? (madeInWeek?.mealPlanId === null ? madeInWeek : undefined);
  if (list === undefined) return undefined;
  const items = await db.select().from(groceryItems).where(eq(groceryItems.listId, list.id));
  const { items: priced } = await estimateGroceryItems(db, userId, items, {
    asOf: week.end,
    retailers: [],
  });
  const cents = priced.reduce((sum, item) => sum + item.estimate.cents, 0);
  if (cents === 0) return undefined;
  return {
    basis: 'estimate',
    cents,
    unpricedItems: priced.filter((item) => item.estimate.basis === 'none').length,
    ...budget,
  };
}

/** The weight at the end of the week and of the one before, when both weeks have readings. */
function weightOfWeek(data: HealthDataSet, profile: Profile, week: Week) {
  const at = (date: string) => {
    const end = new Date(startOfLocalDateInTimeZone(addDays(date, 1), week.timeZone));
    const from = Date.parse(startOfLocalDateInTimeZone(addDays(date, -6), week.timeZone));
    return effectiveWeight({
      samples: data.samples.filter((sample) => Date.parse(sample.endTime) >= from),
      profileWeightKg: profile.weightKg,
      timeZone: week.timeZone,
      now: new Date(end.getTime() - 1),
    });
  };
  const current = at(week.end);
  const previous = at(addDays(week.start, -1));
  return current.basis === 'synced' && previous.basis === 'synced'
    ? { weightKg: current.weightKg, previousKg: previous.weightKg }
    : undefined;
}

/**
 * The weekly review the app, the coach and MCP all read, worked out when asked so that a late sync
 * still counts. Health data comes through the caller's policy selector. Null when the week is not
 * over, or is from before the person's first record and account.
 */
export async function loadWeeklyReview(
  db: Database,
  userId: string,
  select: typeof selectForDisplay,
  now: Date,
  requested?: string,
): Promise<WeeklyReview | null> {
  const profile = await loadProfile(db, userId);
  const { timeZone } = profile;
  const today = localDateInTimeZone(now.toISOString(), timeZone);
  const newest = addDays(mondayOf(today), -7);
  const weekStart = requested ?? newest;
  if (weekStart > newest) return null;

  const [account] = await db
    .select({ createdAt: users.createdAt })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (account === undefined) return null;
  // All history: fitness, fatigue and readiness are judged against the weeks before.
  const data = await select(db, userId, { now, timeZone });
  const recorded = firstRecordedDate(data, timeZone);
  const joined = localDateInTimeZone(account.createdAt.toISOString(), timeZone);
  const oldest = mondayOf(recorded !== undefined && recorded < joined ? recorded : joined);
  if (weekStart < oldest) return null;

  const week: Week = { start: weekStart, end: addDays(weekStart, 6), timeZone };
  const ahead: Week = { start: addDays(weekStart, 7), end: addDays(weekStart, 13), timeZone };
  const loadContext = await loadContextFor(db, userId, select, now);
  const { planIds, ...meals } = await mealsOfWeek(db, userId, week);
  const goal = await loadActiveGoal(db, userId);
  const sessionsAhead = await sessionsInForce(db, userId, ahead);
  const mealsAhead = await mealsOfWeek(db, userId, ahead);
  return weeklyReview({
    weekStart,
    previousWeekStart: weekStart > oldest ? addDays(weekStart, -7) : undefined,
    nextWeekStart: weekStart < newest ? ahead.start : undefined,
    workouts: data.workouts,
    loadSeries: computeTrainingInsights(data, timeZone, now, loadContext).loadSeries,
    days: buildDailySummaries({
      workouts: data.workouts,
      samples: data.samples,
      sleep: data.sleepSessions,
      timeZone,
      loadContext,
      from: week.start,
      to: week.end,
    }),
    hasEarlierData: recorded !== undefined && recorded < weekStart,
    planned: await sessionsInForce(db, userId, week),
    weight: weightOfWeek(data, profile, week),
    goalKind: goal?.kind,
    meals,
    groceries: await groceriesOfWeek(db, profile, week, planIds),
    ahead: {
      hasSessions: sessionsAhead.some(
        (session) => session.status === 'planned' && session.date >= today,
      ),
      hasMeals: mealsAhead.plannedDays > 0,
    },
    timeZone,
  });
}
