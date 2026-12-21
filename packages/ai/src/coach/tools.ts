import { z } from 'zod';

import {
  addDays,
  AisleSchema,
  daysBetween,
  LocalDate,
  localDateInTimeZone,
  MealSlotSchema,
  NonEmptyString,
  PositiveNumber,
  ProposalSchema,
  QuantityUnitSchema,
  Uuid,
  weekdayMondayZero,
  WorkoutIntensitySchema,
  WorkoutStepSchema,
  type CoachStreamEvent,
  type DailySummary,
  type GroceryItem,
  type MealPlan,
  type NutritionTargets,
  type PantryItem,
  type Proposal,
  type Recipe,
  type TrainingPlan,
  type Workout,
} from '@fuelstride/core';

import { sanitiseGoal, sanitiseProfile } from '../inputs.js';
import type { CoachDataPort } from '../ports.js';
import type { CoachModelTool } from './model.js';

export interface CoachToolContext {
  port: CoachDataPort;
  /** Today's local date in the person's time zone, `YYYY-MM-DD`. */
  today: string;
  /** The person's IANA time zone, when supplied by the caller. */
  timeZone?: string | undefined;
  newId: () => string;
  emit: (event: CoachStreamEvent) => void;
}

function round(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function compact(value: unknown): string {
  return JSON.stringify(value);
}

function weekStartOf(date: string): string {
  return addDays(date, -weekdayMondayZero(date));
}

function localDateOf(instant: string, timeZone: string | undefined): string {
  return timeZone === undefined ? instant.slice(0, 10) : localDateInTimeZone(instant, timeZone);
}

function convertOptionalNumber(
  value: number | undefined,
  convert: (value: number) => number,
): number | undefined {
  return value === undefined ? undefined : convert(value);
}

function cleanPayload(value: unknown): Proposal['payload'] {
  return JSON.parse(JSON.stringify(value)) as Proposal['payload'];
}

function requireRange(from: string, to: string, label: string): void {
  if (from > to) {
    throw new Error(`The ${label} must start on or before it ends.`);
  }
}

interface ToolOutcome {
  content: string;
  proposal?: Proposal;
}

interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: z.ZodType;
  started: string;
  completed: string;
  failed: string;
  run: (input: unknown) => Promise<ToolOutcome>;
}

function createTool(def: ToolDefinition, context: CoachToolContext): CoachModelTool {
  return {
    name: def.name,
    description: def.description,
    inputSchema: def.inputSchema,
    async run(input: unknown): Promise<string> {
      context.emit({
        type: 'tool_activity',
        tool: def.name,
        status: 'started',
        summary: def.started,
      });
      try {
        const outcome = await def.run(input);
        context.emit({
          type: 'tool_activity',
          tool: def.name,
          status: 'completed',
          summary: def.completed,
        });
        if (outcome.proposal !== undefined) {
          context.emit({ type: 'proposal', proposal: outcome.proposal });
        }
        return outcome.content;
      } catch (error) {
        context.emit({
          type: 'tool_activity',
          tool: def.name,
          status: 'completed',
          summary: def.failed,
        });
        throw error;
      }
    },
  };
}

function weeklyTrainingSummary(summary: Awaited<ReturnType<CoachDataPort['getTrainingSummary']>>) {
  interface WeekAccumulator {
    weekStart: string;
    load: number;
    days: number;
    daysTrained: number;
    maxDayLoad: number;
  }
  const weeks = new Map<string, WeekAccumulator>();
  for (const day of summary.dailyLoads) {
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
  return {
    from: summary.from,
    to: summary.to,
    readiness: summary.readiness,
    weeks: [...weeks.values()].map((week) => ({
      weekStart: week.weekStart,
      load: round(week.load, 1),
      daysTrained: week.daysTrained,
      averageDayLoad: round(week.load / week.days, 1),
      maxDayLoad: round(week.maxDayLoad, 1),
    })),
  };
}

function compactWorkout(workout: Workout, timeZone: string | undefined) {
  return {
    id: workout.id,
    date: localDateOf(workout.startTime, timeZone),
    startedAt: workout.startTime,
    sport: workout.sport,
    durationMin: round(workout.durationS / 60, 1),
    distanceKm: convertOptionalNumber(workout.distanceM, (metres) => round(metres / 1000, 2)),
    energyKJ: convertOptionalNumber(workout.energyKJ, (kj) => round(kj, 0)),
    avgHr: workout.avgHr,
    load: convertOptionalNumber(workout.load, (load) => round(load, 1)),
    rpe: workout.rpe,
    source: workout.source,
  };
}

function weeklyRecoveryTrend(days: readonly DailySummary[]) {
  interface WeekAccumulator {
    weekStart: string;
    dayCount: number;
    sleepS: { sum: number; count: number };
    restingHr: { sum: number; count: number };
    hrvMs: { sum: number; count: number };
    steps: { sum: number; count: number };
    activeEnergyKJ: { sum: number; count: number };
    load: { sum: number; count: number };
    readiness: { sum: number; count: number };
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
    const add = (bucket: { sum: number; count: number }, value: number | undefined) => {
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
  const mean = (bucket: { sum: number; count: number }, decimals: number): number | undefined =>
    bucket.count === 0 ? undefined : round(bucket.sum / bucket.count, decimals);
  return [...weeks.values()].map((week) => {
    const sleepHoursRounded =
      week.sleepS.count === 0 ? undefined : round(week.sleepS.sum / week.sleepS.count / 3600, 1);
    const restingHr = mean(week.restingHr, 1);
    const hrvMs = mean(week.hrvMs, 1);
    const steps = mean(week.steps, 0);
    const activeEnergyKJ = mean(week.activeEnergyKJ, 0);
    const load = mean(week.load, 1);
    const readinessScore = mean(week.readiness, 1);
    return {
      weekStart: week.weekStart,
      days: week.dayCount,
      averageSleepHours: sleepHoursRounded,
      averageRestingHr: restingHr,
      averageHrvMs: hrvMs,
      averageSteps: steps,
      averageActiveEnergyKJ: activeEnergyKJ,
      averageLoad: load,
      averageReadinessScore: readinessScore,
      readinessDays: week.readiness.count === 0 ? undefined : week.readiness.count,
    };
  });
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
      meals: day.meals.map((meal) => {
        const title = titles.get(meal.recipeId);
        return {
          slot: meal.slot,
          recipeId: meal.recipeId,
          recipeTitle: title,
          servings: meal.servings,
        };
      }),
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

function compactPantryItem(item: PantryItem) {
  return {
    id: item.id,
    name: item.name,
    quantity: item.quantity,
    unit: item.unit,
    expiresOn: item.expiresOn,
  };
}

const EmptyInputSchema = z.strictObject({});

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

const PlanAdjustmentChangeSchema = z
  .strictObject({
    workoutId: Uuid,
    status: z.enum(['planned', 'skipped', 'moved']).optional(),
    date: LocalDate.optional(),
    title: NonEmptyString.optional(),
    purpose: NonEmptyString.optional(),
    durationMin: PositiveNumber.optional(),
    intensity: WorkoutIntensitySchema.optional(),
    steps: z.array(WorkoutStepSchema).optional(),
  })
  .refine(
    (change) =>
      (['status', 'date', 'title', 'purpose', 'durationMin', 'intensity', 'steps'] as const).some(
        (field) => change[field] !== undefined,
      ),
    {
      error: 'Each change needs at least one field to change besides workoutId',
      path: ['workoutId'],
    },
  );

const ProposePlanAdjustmentInputSchema = z.strictObject({
  summary: NonEmptyString,
  rationale: NonEmptyString,
  changes: z.array(PlanAdjustmentChangeSchema).min(1).max(20),
});

const ProposeMealSwapInputSchema = z.strictObject({
  summary: NonEmptyString,
  date: LocalDate,
  slot: MealSlotSchema,
  recipeId: Uuid,
  servings: PositiveNumber.optional(),
});

const GroceryChangeSchema = z.union([
  z.strictObject({
    action: z.literal('add'),
    name: NonEmptyString,
    quantity: PositiveNumber,
    unit: QuantityUnitSchema,
    aisle: AisleSchema.optional(),
  }),
  z.strictObject({
    action: z.literal('remove'),
    itemId: Uuid,
  }),
  z
    .strictObject({
      action: z.literal('update'),
      itemId: Uuid,
      name: NonEmptyString.optional(),
      quantity: PositiveNumber.optional(),
      unit: QuantityUnitSchema.optional(),
    })
    .refine(
      (change) =>
        (['name', 'quantity', 'unit'] as const).some((field) => change[field] !== undefined),
      { error: 'An update needs name, quantity or unit', path: ['itemId'] },
    ),
]);

const ProposeGroceryChangeInputSchema = z.strictObject({
  summary: NonEmptyString,
  changes: z.array(GroceryChangeSchema).min(1).max(30),
});

function asProposal(proposal: Proposal): Proposal {
  const parsed = ProposalSchema.safeParse(proposal);
  if (!parsed.success) {
    throw new Error('The proposal could not be created.');
  }
  return parsed.data;
}

async function createProposal(
  context: CoachToolContext,
  draft: Parameters<CoachDataPort['createProposal']>[0],
) {
  return asProposal(await context.port.createProposal(draft));
}

function proposalContent(proposal: Proposal) {
  return compact({
    proposalId: proposal.id,
    kind: proposal.kind,
    status: proposal.status,
    summary: proposal.summary,
  });
}

/** Build the coach's stable, ordered tool list for one turn. */
export function createCoachTools(context: CoachToolContext): CoachModelTool[] {
  const definitions: ToolDefinition[] = [
    {
      name: 'get_profile_and_goal',
      description:
        "Read the person's profile (without name, email or exact birth date), dietary preferences and active goal.",
      inputSchema: EmptyInputSchema,
      started: 'Looking at your profile and goal',
      completed: 'Read your profile and goal',
      failed: 'Could not read your profile and goal',
      async run() {
        const { profile, goal } = await context.port.getProfileAndGoal();
        return {
          content: compact({
            profile: profile === null ? null : sanitiseProfile(profile),
            goal: goal === null ? null : sanitiseGoal(goal),
          }),
        };
      },
    },
    {
      name: 'get_training_summary',
      description:
        'Read weekly training load summaries for the recent weeks, plus the current readiness.',
      inputSchema: GetTrainingSummaryInputSchema,
      started: 'Looking at your recent training',
      completed: 'Read your recent training',
      failed: 'Could not read your recent training',
      async run(raw) {
        const input = GetTrainingSummaryInputSchema.parse(raw);
        const weeks = input.weeks ?? 4;
        const from = addDays(context.today, -(weeks * 7 - 1));
        const summary = await context.port.getTrainingSummary({ from, to: context.today });
        return { content: compact(weeklyTrainingSummary(summary)) };
      },
    },
    {
      name: 'list_workouts',
      description:
        'List recent workouts as compact summaries (duration, distance, load, heart rate), not raw samples. Defaults to the last 28 days.',
      inputSchema: ListWorkoutsInputSchema,
      started: 'Looking at your workouts',
      completed: 'Read your workouts',
      failed: 'Could not read your workouts',
      async run(raw) {
        const input = ListWorkoutsInputSchema.parse(raw);
        const from = input.from ?? addDays(context.today, -27);
        const to = input.to ?? context.today;
        requireRange(from, to, 'workout date range');
        const limit = input.limit ?? 20;
        const workouts = await context.port.listWorkouts({ from, to, limit });
        const listed = workouts.slice(0, limit).map((w) => compactWorkout(w, context.timeZone));
        return {
          content: compact({ from, to, count: listed.length, workouts: listed }),
        };
      },
    },
    {
      name: 'get_recovery_trend',
      description:
        'Read a weekly trend of sleep, resting heart rate, HRV, steps, active energy, load and readiness for recent days. Defaults to 14 days.',
      inputSchema: GetRecoveryTrendInputSchema,
      started: 'Looking at your recovery trend',
      completed: 'Read your recovery trend',
      failed: 'Could not read your recovery trend',
      async run(raw) {
        const input = GetRecoveryTrendInputSchema.parse(raw);
        const days = input.days ?? 14;
        const from = addDays(context.today, -(days - 1));
        const summaries = await context.port.getRecoveryTrend({ from, to: context.today });
        return {
          content: compact({
            from,
            to: context.today,
            weeks: weeklyRecoveryTrend(summaries),
          }),
        };
      },
    },
    {
      name: 'get_active_plan',
      description:
        "Read the person's active training plan with its weeks, planned workouts and rationale.",
      inputSchema: EmptyInputSchema,
      started: 'Looking at your active plan',
      completed: 'Read your active plan',
      failed: 'Could not read your active plan',
      async run() {
        const plan = await context.port.getActivePlan();
        return {
          content: compact({ activePlan: plan === null ? null : compactActivePlan(plan) }),
        };
      },
    },
    {
      name: 'get_nutrition_targets',
      description:
        'Read daily nutrition targets (energy, protein, carbohydrate, fat, fibre, fluid and day type). Defaults to the next 7 days.',
      inputSchema: GetNutritionTargetsInputSchema,
      started: 'Looking at your nutrition targets',
      completed: 'Read your nutrition targets',
      failed: 'Could not read your nutrition targets',
      async run(raw) {
        const input = GetNutritionTargetsInputSchema.parse(raw);
        const from = input.from ?? context.today;
        const to = input.to ?? addDays(context.today, 6);
        requireRange(from, to, 'nutrition target date range');
        if (daysBetween(from, to) > 30) {
          throw new Error('Request at most 31 days of nutrition targets at a time.');
        }
        const targets: readonly NutritionTargets[] = await context.port.getNutritionTargets({
          from,
          to,
        });
        return { content: compact({ from, to, targets }) };
      },
    },
    {
      name: 'get_meal_plan',
      description: 'Read the current meal plan, including recipe titles for each meal.',
      inputSchema: EmptyInputSchema,
      started: 'Looking at your meal plan',
      completed: 'Read your meal plan',
      failed: 'Could not read your meal plan',
      async run() {
        const plan = await context.port.getMealPlan();
        if (plan === null) return { content: compact({ mealPlan: null }) };
        const recipes = await context.port.listRecipes();
        return { content: compact({ mealPlan: compactMealPlan(plan, recipes) }) };
      },
    },
    {
      name: 'get_grocery_list',
      description:
        'Read the current grocery list with its items grouped-ready by aisle field and estimates.',
      inputSchema: EmptyInputSchema,
      started: 'Looking at your grocery list',
      completed: 'Read your grocery list',
      failed: 'Could not read your grocery list',
      async run() {
        const list = await context.port.getGroceryList();
        if (list === null) return { content: compact({ groceryList: null }) };
        return {
          content: compact({
            groceryList: {
              id: list.id,
              title: list.title,
              mealPlanId: list.mealPlanId,
              retailer: list.retailer,
              items: list.items.map(compactGroceryItem),
            },
          }),
        };
      },
    },
    {
      name: 'get_pantry',
      description: 'Read what the person already has in their pantry.',
      inputSchema: EmptyInputSchema,
      started: 'Looking at your pantry',
      completed: 'Read your pantry',
      failed: 'Could not read your pantry',
      async run() {
        const items = await context.port.getPantry();
        return { content: compact({ items: items.map(compactPantryItem) }) };
      },
    },
    {
      name: 'propose_plan_adjustment',
      description:
        'Create a pending proposal to adjust workouts in the active training plan. Never changes the plan directly; the person must accept the proposal.',
      inputSchema: ProposePlanAdjustmentInputSchema,
      started: 'Preparing a plan adjustment',
      completed: 'Prepared a plan adjustment',
      failed: 'Could not prepare a plan adjustment',
      async run(raw) {
        const input = ProposePlanAdjustmentInputSchema.parse(raw);
        const plan = await context.port.getActivePlan();
        if (plan === null) {
          throw new Error('There is no active training plan to adjust.');
        }
        const knownIds = new Set(
          plan.weeks.flatMap((week) => week.days.map((workout) => workout.id)),
        );
        const seen = new Set<string>();
        for (const change of input.changes) {
          if (!knownIds.has(change.workoutId)) {
            throw new Error(`Planned workout ${change.workoutId} is not in the active plan.`);
          }
          if (seen.has(change.workoutId)) {
            throw new Error(`Planned workout ${change.workoutId} is changed more than once.`);
          }
          seen.add(change.workoutId);
        }
        const changes = input.changes.map((change) => ({
          workoutId: change.workoutId,
          status: change.status,
          date: change.date,
          title: change.title,
          purpose: change.purpose,
          durationMin: change.durationMin,
          intensity: change.intensity,
          steps: change.steps,
        }));
        const proposal = await createProposal(context, {
          kind: 'plan_adjustment',
          summary: input.summary,
          payload: cleanPayload({
            planId: plan.id,
            goalId: plan.goalId,
            rationale: input.rationale,
            changes,
          }),
        });
        return { content: proposalContent(proposal), proposal };
      },
    },
    {
      name: 'propose_meal_swap',
      description:
        'Create a pending proposal to swap one meal in the current meal plan for another recipe from the library. Never changes the meal plan directly.',
      inputSchema: ProposeMealSwapInputSchema,
      started: 'Preparing a meal swap',
      completed: 'Prepared a meal swap',
      failed: 'Could not prepare a meal swap',
      async run(raw) {
        const input = ProposeMealSwapInputSchema.parse(raw);
        const plan = await context.port.getMealPlan();
        if (plan === null) {
          throw new Error('There is no meal plan to swap a meal in.');
        }
        const day = plan.days.find((planDay) => planDay.date === input.date);
        if (day === undefined) {
          throw new Error(`The meal plan has no meals for ${input.date}.`);
        }
        const dayIndex = plan.days.indexOf(day);
        const mealIndex = day.meals.findIndex((meal) => meal.slot === input.slot);
        if (mealIndex === -1) {
          throw new Error(`There is no ${input.slot} meal on ${input.date} to swap.`);
        }
        const recipes = await context.port.listRecipes();
        const recipe = recipes.find((candidate) => candidate.id === input.recipeId);
        if (recipe === undefined) {
          throw new Error(`Recipe ${input.recipeId} is not in the recipe library.`);
        }
        const days = plan.days.map((planDay, index) =>
          index === dayIndex
            ? {
                date: planDay.date,
                meals: planDay.meals.map((meal, mealPosition) =>
                  mealPosition === mealIndex
                    ? {
                        slot: meal.slot,
                        recipeId: input.recipeId,
                        servings: input.servings ?? meal.servings,
                      }
                    : { slot: meal.slot, recipeId: meal.recipeId, servings: meal.servings },
                ),
              }
            : {
                date: planDay.date,
                meals: planDay.meals.map((meal) => ({
                  slot: meal.slot,
                  recipeId: meal.recipeId,
                  servings: meal.servings,
                })),
              },
        );
        const proposal = await createProposal(context, {
          kind: 'meal_plan',
          summary: input.summary,
          payload: cleanPayload({
            id: plan.id,
            userId: plan.userId,
            weekStart: plan.weekStart,
            status: 'proposed',
            days,
          }),
        });
        return { content: proposalContent(proposal), proposal };
      },
    },
    {
      name: 'propose_grocery_change',
      description:
        'Create a pending proposal to add, remove or update items on the current grocery list. Never changes the list directly.',
      inputSchema: ProposeGroceryChangeInputSchema,
      started: 'Preparing a grocery list change',
      completed: 'Prepared a grocery list change',
      failed: 'Could not prepare a grocery list change',
      async run(raw) {
        const input = ProposeGroceryChangeInputSchema.parse(raw);
        const list = await context.port.getGroceryList();
        if (list === null) {
          throw new Error('There is no grocery list to change.');
        }
        const items: GroceryItem[] = list.items.map((item) => ({ ...item }));
        for (const change of input.changes) {
          if (change.action === 'add') {
            items.push({
              id: context.newId(),
              name: change.name,
              quantity: change.quantity,
              unit: change.unit,
              aisle: change.aisle ?? 'other',
              checked: false,
              fromRecipeIds: [],
              version: 1,
            });
            continue;
          }
          const index = items.findIndex((item) => item.id === change.itemId);
          const existing = items[index];
          if (existing === undefined) {
            throw new Error(`Grocery item ${change.itemId} is not on the list.`);
          }
          if (change.action === 'remove') {
            items.splice(index, 1);
            continue;
          }
          const updated: GroceryItem = {
            ...existing,
            name: change.name ?? existing.name,
            quantity: change.quantity ?? existing.quantity,
            unit: change.unit ?? existing.unit,
            ...(change.unit !== undefined && change.unit !== existing.unit
              ? { grams: undefined }
              : {}),
          };
          items[index] = updated;
        }
        const proposal = await createProposal(context, {
          kind: 'grocery_list',
          summary: input.summary,
          payload: cleanPayload({
            id: list.id,
            userId: list.userId,
            mealPlanId: list.mealPlanId,
            title: list.title,
            retailer: list.retailer,
            items,
          }),
        });
        return { content: proposalContent(proposal), proposal };
      },
    },
  ];

  return definitions.map((definition) => createTool(definition, context));
}

/** Stable tool names in the order sent to the model. */
export const COACH_TOOL_NAMES = [
  'get_profile_and_goal',
  'get_training_summary',
  'list_workouts',
  'get_recovery_trend',
  'get_active_plan',
  'get_nutrition_targets',
  'get_meal_plan',
  'get_grocery_list',
  'get_pantry',
  'propose_plan_adjustment',
  'propose_meal_swap',
  'propose_grocery_change',
] as const;
