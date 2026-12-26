import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import {
  LocalDate,
  addDays,
  buildDailySummaries,
  dailyLoadSeries,
  daysBetween,
  dedupeWorkouts,
  localDateInTimeZone,
  sessionLoad,
  McpRequestSchema,
  NO_PLAN_NOTE,
  nutritionDayKind,
  refuelForAgents,
  WEEKLY_REVIEW_TOOL_DESCRIPTION,
  WeeklyReviewQuerySchema,
  weekdayMondayZero,
  weeklyReviewForAgents,
  type AccessTokenScope,
  type DailyLoad,
  type DailySummary,
  type GroceryItem,
  type GroceryList,
  type MealPlan,
  type Profile,
  type Recipe,
  type TrainingPlan,
  type Workout,
} from '@fuelstride/core';
import { asc, desc, eq } from 'drizzle-orm';
import type { Context, Hono } from 'hono';
import { z } from 'zod';

import { loadContextFor } from '../data/loadContext.js';
import { selectForExternalAgents } from '../data/policy.js';
import { loadWeeklyReview } from '../data/weeklyReview.js';
import { profileTimeZone } from '../data/store.js';
import type { Database } from '../db/client.js';
import { loadMealWeeks } from '../data/mealPlans.js';
import { groceryItems, groceryLists } from '../db/schema.js';
import { ApiError } from '../errors.js';
import type { AppEnv } from '../http/app-env.js';
import type { AppDeps } from '../http/deps.js';
import { enforceRateLimit, type MiddlewareOptions } from '../http/middleware.js';
import {
  buildNutritionTargets,
  loadActiveGoalOrDefault,
  loadCompletedTraining,
  loadRecipes,
  loadWeightedProfile,
} from '../jobs/meals/data.js';
import { loadRefuel } from '../jobs/meals/refuel.js';
import { authenticateAccessToken, type AccessTokenIdentity } from './accessTokens.js';
import { toGroceryList, toMealPlan } from './mappers.js';

const SERVER_INFO = { name: 'fuelstride', version: '0.5.0' } as const;

function round(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function weekStartOf(date: string): string {
  return addDays(date, -weekdayMondayZero(date));
}

function textResult(value: unknown): { content: { type: 'text'; text: string }[] } {
  return { content: [{ type: 'text', text: JSON.stringify(value) }] };
}

function requireScope(scopes: readonly AccessTokenScope[], scope: AccessTokenScope, tool: string) {
  if (!scopes.includes(scope)) {
    throw new Error(`This access token does not have the ${scope} scope required by ${tool}.`);
  }
}

function compactWorkout(workout: Workout, timeZone: string) {
  return {
    id: workout.id,
    date: localDateInTimeZone(workout.startTime, timeZone),
    startedAt: workout.startTime,
    sport: workout.sport,
    durationMin: round(workout.durationS / 60, 1),
    distanceKm: workout.distanceM === undefined ? undefined : round(workout.distanceM / 1000, 2),
    energyKJ: workout.energyKJ === undefined ? undefined : round(workout.energyKJ, 0),
    avgHr: workout.avgHr,
    load: workout.load === undefined ? undefined : round(workout.load, 1),
    rpe: workout.rpe,
    source: workout.source,
  };
}

function compactActivePlan(plan: TrainingPlan) {
  return {
    id: plan.id,
    goalId: plan.goalId,
    status: plan.status,
    startDate: plan.startDate,
    rationale: plan.rationale,
    generatedBy: plan.generatedBy,
    weeks: plan.weeks.map((week) => ({
      index: week.index,
      focus: week.focus,
      plannedLoad: week.plannedLoad,
      days: week.days.map((day) => ({
        id: day.id,
        date: day.date,
        sport: day.sport,
        title: day.title,
        purpose: day.purpose,
        durationMin: day.durationMin,
        intensity: day.intensity,
        status: day.status,
        completedWorkoutId: day.completedWorkoutId,
        steps: day.steps,
      })),
    })),
  };
}

function compactMealPlan(plan: MealPlan, recipes: readonly Recipe[]) {
  const titles = new Map(recipes.map((recipe) => [recipe.id, recipe.title]));
  return {
    id: plan.id,
    weekStart: plan.weekStart,
    status: plan.status,
    days: plan.days.map((day) => ({
      date: day.date,
      meals: day.meals.map((meal) => ({
        slot: meal.slot,
        recipeId: meal.recipeId,
        recipeTitle: titles.get(meal.recipeId),
        servings: meal.servings,
      })),
    })),
  };
}

function compactGroceryItem(item: GroceryItem) {
  return {
    id: item.id,
    name: item.name,
    quantity: item.quantity,
    unit: item.unit,
    aisle: item.aisle,
    checked: item.checked,
    estimate: item.estimate,
  };
}

function compactGroceryList(list: GroceryList) {
  return {
    id: list.id,
    title: list.title,
    mealPlanId: list.mealPlanId,
    retailer: list.retailer,
    items: list.items.map(compactGroceryItem),
  };
}

function weeklyTrainingSummary(dailyLoads: readonly DailyLoad[]) {
  interface WeekAccumulator {
    weekStart: string;
    load: number;
    days: number;
    daysTrained: number;
    maxDayLoad: number;
  }
  const weeks = new Map<string, WeekAccumulator>();
  for (const day of dailyLoads) {
    const weekStart = weekStartOf(day.date);
    const current = weeks.get(weekStart) ?? {
      weekStart,
      load: 0,
      days: 0,
      daysTrained: 0,
      maxDayLoad: 0,
    };
    current.load += day.load;
    current.days += 1;
    if (day.load > 0) current.daysTrained += 1;
    current.maxDayLoad = Math.max(current.maxDayLoad, day.load);
    weeks.set(weekStart, current);
  }
  return [...weeks.values()].map((week) => ({
    weekStart: week.weekStart,
    days: week.days,
    load: round(week.load, 1),
    daysTrained: week.daysTrained,
    averageDayLoad: round(week.load / week.days, 1),
    maxDayLoad: round(week.maxDayLoad, 1),
  }));
}

function weeklyRecoveryTrend(days: readonly DailySummary[]) {
  interface Bucket {
    sum: number;
    count: number;
  }
  interface WeekAccumulator {
    weekStart: string;
    dayCount: number;
    sleepS: Bucket;
    restingHr: Bucket;
    hrvMs: Bucket;
    steps: Bucket;
    activeEnergyKJ: Bucket;
    load: Bucket;
    readiness: Bucket;
  }
  const weeks = new Map<string, WeekAccumulator>();
  for (const day of days) {
    const weekStart = weekStartOf(day.date);
    const current = weeks.get(weekStart) ?? {
      weekStart,
      dayCount: 0,
      sleepS: { sum: 0, count: 0 },
      restingHr: { sum: 0, count: 0 },
      hrvMs: { sum: 0, count: 0 },
      steps: { sum: 0, count: 0 },
      activeEnergyKJ: { sum: 0, count: 0 },
      load: { sum: 0, count: 0 },
      readiness: { sum: 0, count: 0 },
    };
    current.dayCount += 1;
    const add = (bucket: Bucket, value: number | undefined) => {
      if (value === undefined) return;
      bucket.sum += value;
      bucket.count += 1;
    };
    add(current.sleepS, day.sleepS);
    add(current.restingHr, day.restingHr);
    add(current.hrvMs, day.hrvMs);
    add(current.steps, day.steps);
    add(current.activeEnergyKJ, day.activeEnergyKJ);
    add(current.load, day.load);
    if (day.readiness?.status === 'ok') add(current.readiness, day.readiness.score);
    weeks.set(weekStart, current);
  }
  const mean = (bucket: Bucket, decimals: number): number | undefined =>
    bucket.count === 0 ? undefined : round(bucket.sum / bucket.count, decimals);
  return [...weeks.values()].map((week) => ({
    weekStart: week.weekStart,
    days: week.dayCount,
    averageSleepHours:
      week.sleepS.count === 0 ? undefined : round(week.sleepS.sum / week.sleepS.count / 3600, 1),
    averageRestingHr: mean(week.restingHr, 1),
    averageHrvMs: mean(week.hrvMs, 1),
    averageSteps: mean(week.steps, 0),
    averageActiveEnergyKJ: mean(week.activeEnergyKJ, 0),
    averageLoad: mean(week.load, 1),
    averageReadinessScore: mean(week.readiness, 1),
    readinessDays: week.readiness.count === 0 ? undefined : week.readiness.count,
  }));
}

const WEEKLY_REVIEW_SCOPES: readonly AccessTokenScope[] = [
  'read:training',
  'read:recovery',
  'read:nutrition',
  'read:grocery',
];

const EmptyInputSchema = z.strictObject({});

const DEFAULT_TRAINING_SUMMARY_WEEKS = 4;
const DEFAULT_WORKOUT_LIMIT = 20;
const DEFAULT_RECOVERY_TREND_DAYS = 14;
const DEFAULT_NUTRITION_TARGET_DAYS = 7;

const GetTrainingSummaryInputSchema = z.strictObject({
  weeks: z.int().min(1).max(12).optional(),
});

const ListWorkoutsInputSchema = z.strictObject({
  from: LocalDate.optional(),
  to: LocalDate.optional(),
  limit: z.int().min(1).max(50).optional(),
});

const GetRecoveryTrendInputSchema = z.strictObject({
  days: z.int().min(1).max(42).optional(),
});

const GetNutritionTargetsInputSchema = z.strictObject({
  from: LocalDate.optional(),
  to: LocalDate.optional(),
});

interface ToolContext {
  db: Database;
  deps: AppDeps;
  userId: string;
  scopes: readonly AccessTokenScope[];
  now: Date;
}

function buildServer(context: ToolContext): McpServer {
  const { db, deps, userId, scopes, now } = context;
  const server = new McpServer(SERVER_INFO);

  async function timeZoneOf(): Promise<string> {
    return profileTimeZone(db, userId);
  }

  const tools = {
    get_training_summary: () =>
      server.registerTool(
        'get_training_summary',
        {
          description: `Read weekly training load summaries for the recent weeks (default ${String(DEFAULT_TRAINING_SUMMARY_WEEKS)}, at most 12).`,
          inputSchema: GetTrainingSummaryInputSchema,
        },
        async (input) => {
          requireScope(scopes, 'read:training', 'get_training_summary');
          const timeZone = await timeZoneOf();
          const today = localDateInTimeZone(now.toISOString(), timeZone);
          const weeks = input.weeks ?? DEFAULT_TRAINING_SUMMARY_WEEKS;
          // That many whole weeks, then the week in progress: only it is short, and `days` says so.
          const from = addDays(today, -(weekdayMondayZero(today) + weeks * 7));
          const data = await selectForExternalAgents(db, userId, {
            now,
            timeZone,
            from,
            to: today,
          });
          const loadContext = await loadContextFor(db, userId, selectForExternalAgents, now);
          const loads = dailyLoadSeries(data.workouts, {
            ...loadContext,
            timeZone,
            from,
            to: today,
          });
          return textResult({ from, to: today, weeks: weeklyTrainingSummary(loads) });
        },
      ),
    get_weekly_review: () =>
      server.registerTool(
        'get_weekly_review',
        { description: WEEKLY_REVIEW_TOOL_DESCRIPTION, inputSchema: WeeklyReviewQuerySchema },
        async ({ weekStart }) => {
          // It draws on all four, so a token that may not read one may not read it here either.
          for (const scope of WEEKLY_REVIEW_SCOPES) {
            requireScope(scopes, scope, 'get_weekly_review');
          }
          const review = await loadWeeklyReview(
            db,
            userId,
            selectForExternalAgents,
            now,
            weekStart,
          );
          return textResult(weeklyReviewForAgents(review));
        },
      ),
    list_workouts: () =>
      server.registerTool(
        'list_workouts',
        {
          description:
            'List recent workouts as compact summaries (duration, distance, load, heart rate). Defaults to the last 28 days, latest first.',
          inputSchema: ListWorkoutsInputSchema,
        },
        async (input) => {
          requireScope(scopes, 'read:training', 'list_workouts');
          const timeZone = await timeZoneOf();
          const today = localDateInTimeZone(now.toISOString(), timeZone);
          const from = input.from ?? addDays(today, -27);
          const to = input.to ?? today;
          if (from > to) {
            throw new Error('The workout date range must start on or before it ends.');
          }
          const data = await selectForExternalAgents(db, userId, {
            now,
            timeZone,
            from,
            to,
          });
          const limit = input.limit ?? DEFAULT_WORKOUT_LIMIT;
          const loadContext = await loadContextFor(db, userId, selectForExternalAgents, now);
          const workouts = dedupeWorkouts(data.workouts)
            .slice()
            .sort((a, b) => {
              const byStart = b.startTime.localeCompare(a.startTime);
              return byStart !== 0 ? byStart : b.id.localeCompare(a.id);
            })
            .slice(0, limit)
            .map((workout) =>
              compactWorkout(
                { ...workout, load: sessionLoad(workout, loadContext).load },
                timeZone,
              ),
            );
          return textResult({ from, to, count: workouts.length, workouts });
        },
      ),
    get_recovery_trend: () =>
      server.registerTool(
        'get_recovery_trend',
        {
          description: `Read a weekly trend of sleep, resting heart rate, HRV, steps, active energy, load and readiness for the recent days (default ${String(DEFAULT_RECOVERY_TREND_DAYS)}, at most 42).`,
          inputSchema: GetRecoveryTrendInputSchema,
        },
        async (input) => {
          requireScope(scopes, 'read:recovery', 'get_recovery_trend');
          const timeZone = await timeZoneOf();
          const today = localDateInTimeZone(now.toISOString(), timeZone);
          const days = input.days ?? DEFAULT_RECOVERY_TREND_DAYS;
          const from = addDays(today, -(days - 1));
          const data = await selectForExternalAgents(db, userId, { now, timeZone });
          const summaries = buildDailySummaries({
            workouts: data.workouts,
            samples: data.samples,
            sleep: data.sleepSessions,
            timeZone,
            from,
            to: today,
            loadContext: await loadContextFor(db, userId, selectForExternalAgents, now),
          });
          return textResult({ from, to: today, weeks: weeklyRecoveryTrend(summaries) });
        },
      ),
    get_active_plan: () =>
      server.registerTool(
        'get_active_plan',
        {
          description:
            "Read the person's active training plan with its weeks, planned workouts and rationale.",
          inputSchema: EmptyInputSchema,
        },
        async () => {
          requireScope(scopes, 'read:training', 'get_active_plan');
          const timeZone = await timeZoneOf();
          await selectForExternalAgents(db, userId, { now, timeZone });
          const plan = await deps.readActivePlan(userId);
          return textResult(
            plan === null
              ? { activePlan: null, note: NO_PLAN_NOTE }
              : { activePlan: compactActivePlan(plan) },
          );
        },
      ),
    get_nutrition_targets: () =>
      server.registerTool(
        'get_nutrition_targets',
        {
          description: `Read daily nutrition targets (energy, protein, carbohydrate, fat, fibre, fluid and day type; "no_plan" means no active training plan, not rest). Defaults to the next ${String(DEFAULT_NUTRITION_TARGET_DAYS)} days.`,
          inputSchema: GetNutritionTargetsInputSchema,
        },
        async (input) => {
          requireScope(scopes, 'read:nutrition', 'get_nutrition_targets');
          const timeZone = await timeZoneOf();
          const today = localDateInTimeZone(now.toISOString(), timeZone);
          const from = input.from ?? today;
          const to = input.to ?? addDays(today, DEFAULT_NUTRITION_TARGET_DAYS - 1);
          if (from > to) {
            throw new Error('The nutrition target date range must start on or before it ends.');
          }
          if (daysBetween(from, to) > 30) {
            throw new Error('Request at most 31 days of nutrition targets at a time.');
          }
          const profile: Profile = await loadWeightedProfile(
            db,
            userId,
            selectForExternalAgents,
            now,
          );
          const completed = await loadCompletedTraining(
            db,
            userId,
            selectForExternalAgents,
            timeZone,
            { from, to, now },
          );
          const goal = await loadActiveGoalOrDefault(db, userId);
          const plan = await deps.readActivePlan(userId);
          const targets = buildNutritionTargets(profile, goal, plan, from, to, completed);
          return textResult({
            from,
            to,
            ...(plan === null ? { note: NO_PLAN_NOTE } : {}),
            targets: targets.map((target) => ({
              ...target,
              dayType: nutritionDayKind(target.dayType, plan !== null),
            })),
          });
        },
      ),
    get_refuel: () =>
      server.registerTool(
        'get_refuel',
        {
          description:
            'Read what to eat and drink after the workout just finished: carbohydrate, protein, fluid, by when, and whether the next planned meal covers it. Null when nothing needs refuelling now.',
          inputSchema: EmptyInputSchema,
        },
        async () => {
          requireScope(scopes, 'read:nutrition', 'get_refuel');
          // It names the workout, so it needs the training scope too.
          requireScope(scopes, 'read:training', 'get_refuel');
          const { guidance, timeZone } = await loadRefuel(
            db,
            userId,
            selectForExternalAgents,
            () => deps.readActivePlan(userId),
            now,
          );
          return textResult(refuelForAgents(guidance, timeZone));
        },
      ),
    get_meal_plan: () =>
      server.registerTool(
        'get_meal_plan',
        {
          description:
            'Read the current meal plan and, when one is accepted, the following week, with recipe titles.',
          inputSchema: EmptyInputSchema,
        },
        async () => {
          requireScope(scopes, 'read:nutrition', 'get_meal_plan');
          const timeZone = await timeZoneOf();
          await selectForExternalAgents(db, userId, { now, timeZone });
          const { current, next } = await loadMealWeeks(db, userId, now);
          if (current === null) return textResult({ mealPlan: null });
          const recipes = await loadRecipes(db);
          return textResult({
            mealPlan: compactMealPlan(toMealPlan(current), recipes),
            ...(next === null ? {} : { nextMealPlan: compactMealPlan(toMealPlan(next), recipes) }),
          });
        },
      ),
    get_grocery_list: () =>
      server.registerTool(
        'get_grocery_list',
        {
          description: 'Read the current grocery list with its items, aisles and tick-off state.',
          inputSchema: EmptyInputSchema,
        },
        async () => {
          requireScope(scopes, 'read:grocery', 'get_grocery_list');
          const timeZone = await timeZoneOf();
          await selectForExternalAgents(db, userId, { now, timeZone });
          const rows = await db
            .select()
            .from(groceryLists)
            .where(eq(groceryLists.userId, userId))
            .orderBy(desc(groceryLists.createdAt), desc(groceryLists.id))
            .limit(1);
          const row = rows[0];
          if (row === undefined) return textResult({ groceryList: null });
          const items = await db
            .select()
            .from(groceryItems)
            .where(eq(groceryItems.listId, row.id))
            .orderBy(asc(groceryItems.position), asc(groceryItems.id));
          return textResult({ groceryList: compactGroceryList(toGroceryList(row, items)) });
        },
      ),
  };

  // Register every tool up front so the server advertises the same stable list per request.
  for (const register of Object.values(tools)) {
    register();
  }
  return server;
}

function methodNotAllowed(): Response {
  return new Response(
    JSON.stringify({
      jsonrpc: '2.0',
      error: { code: -32000, message: 'Method not allowed.' },
      id: null,
    }),
    {
      status: 405,
      headers: { 'Content-Type': 'application/json', Allow: 'POST' },
    },
  );
}

export function registerMcpRoutes(
  app: Hono<AppEnv>,
  deps: AppDeps,
  options: Pick<MiddlewareOptions, 'limiter' | 'rateLimits'>,
): void {
  async function authenticateRequest(c: Context<AppEnv>): Promise<AccessTokenIdentity> {
    const authorization = c.req.header('authorization');
    const match = authorization === undefined ? null : /^Bearer\s+(.+)$/i.exec(authorization);
    const secret = match?.[1];
    if (secret === undefined) {
      throw new ApiError('unauthorized', 'Provide a personal access token to use this endpoint.');
    }
    const identity = await authenticateAccessToken(
      deps.db,
      secret,
      deps.now(),
      deps.config.allowedEmails,
    );
    if (identity === null) {
      throw new ApiError('unauthorized', 'The personal access token is not valid.');
    }
    enforceRateLimit(
      c,
      options.limiter,
      `user:${identity.userId}`,
      options.rateLimits.windowMs,
      options.rateLimits.userMax,
    );
    return identity;
  }

  async function validateBody(c: Context<AppEnv>): Promise<void> {
    const text = await c.req.raw.clone().text();
    let parsed: unknown;
    if (text.trim().length === 0) {
      parsed = undefined;
    } else {
      try {
        parsed = JSON.parse(text) as unknown;
      } catch {
        throw new ApiError('validation_error', 'Request body must be valid JSON', [
          {
            source: 'body',
            path: '(root)',
            code: 'invalid_json',
            message: 'Body is not valid JSON',
          },
        ]);
      }
    }
    const result = McpRequestSchema.safeParse(parsed);
    if (!result.success) {
      throw new ApiError(
        'validation_error',
        'Invalid request',
        result.error.issues.map((issue) => ({
          source: 'body',
          path: issue.path.length > 0 ? issue.path.map(String).join('.') : '(root)',
          code: issue.code,
          message: issue.message,
        })),
      );
    }
  }

  app.post('/mcp', async (c) => {
    const identity = await authenticateRequest(c);
    await validateBody(c);
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    const server = buildServer({
      db: deps.db,
      deps,
      userId: identity.userId,
      scopes: identity.scopes,
      now: deps.now(),
    });
    await server.connect(transport);
    try {
      return await transport.handleRequest(c.req.raw);
    } finally {
      await server.close();
    }
  });

  app.get('/mcp', async (c) => {
    await authenticateRequest(c);
    return methodNotAllowed();
  });

  app.delete('/mcp', async (c) => {
    await authenticateRequest(c);
    return methodNotAllowed();
  });
}
