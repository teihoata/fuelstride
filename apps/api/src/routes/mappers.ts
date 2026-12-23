import {
  TrainingPlanSchema,
  numberPlanWeeksFromOne,
  type Consent,
  type DietaryPrefs,
  type Goal,
  type GroceryItem,
  type GroceryList,
  type Job,
  type MealPlan,
  type PantryItem,
  type PlannedWorkout,
  type PriceObservation,
  type Profile,
  type Proposal,
  type Recipe,
  type TrainingPlan,
  type User,
} from '@fuelstride/core';

import type {
  ConsentRow,
  GoalRow,
  GroceryItemRow,
  GroceryListRow,
  JobRow,
  MealPlanRow,
  PantryItemRow,
  PlannedWorkoutRow,
  PriceObservationRow,
  ProfileRow,
  ProposalRow,
  RecipeRow,
  TrainingPlanRow,
  UserRow,
} from '../db/schema.js';

export const DEFAULT_DIETARY: DietaryPrefs = {
  pattern: 'omnivore',
  allergens: [],
  dislikes: [],
  cookingSkill: 'basic',
  maxWeeknightMinutes: 30,
};

export function toUser(row: Pick<UserRow, 'id' | 'email' | 'createdAt'>): User {
  return { id: row.id, email: row.email, createdAt: row.createdAt.toISOString() };
}

export function toProfile(row: ProfileRow): Profile {
  const profile: Profile = {
    userId: row.userId,
    timeZone: row.timeZone,
    locale: row.locale,
    energyUnit: row.energyUnit,
    dietary: row.dietary,
    householdSize: row.householdSize,
  };
  if (row.displayName !== null) profile.displayName = row.displayName;
  if (row.birthYear !== null) profile.birthYear = row.birthYear;
  if (row.sex !== null) profile.sex = row.sex;
  if (row.heightCm !== null) profile.heightCm = row.heightCm;
  if (row.weightKg !== null) profile.weightKg = row.weightKg;
  if (row.weeklyGroceryBudgetCents !== null) {
    profile.weeklyGroceryBudgetCents = row.weeklyGroceryBudgetCents;
  }
  return profile;
}

export function toConsent(row: ConsentRow): Consent {
  return {
    userId: row.userId,
    aiProcessing: row.aiProcessing,
    aiSources: row.aiSources,
    grantedAt: row.grantedAt.toISOString(),
  };
}

export function toGoal(row: GoalRow): Goal {
  const goal: Goal = {
    id: row.id,
    userId: row.userId,
    kind: row.kind,
    title: row.title,
    availability: row.availability,
    constraints: row.constraints,
    status: row.status,
  };
  if (row.sport !== null) goal.sport = row.sport;
  if (row.targetDate !== null) goal.targetDate = row.targetDate;
  if (row.targetValue !== null) goal.targetValue = row.targetValue;
  return goal;
}

export function toJob(row: JobRow): Job {
  const job: Job = {
    id: row.id,
    kind: row.kind,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
  };
  if (row.startedAt !== null) job.startedAt = row.startedAt.toISOString();
  if (row.finishedAt !== null) job.finishedAt = row.finishedAt.toISOString();
  if (row.error !== null) {
    const error: NonNullable<Job['error']> = { code: row.error.code, message: row.error.message };
    if (row.error.details !== undefined) {
      error.details = row.error.details as unknown as NonNullable<Job['error']>['details'];
    }
    job.error = error;
  }
  if (row.result !== null) {
    job.result = row.result as unknown as NonNullable<Job['result']>;
  }
  return job;
}

export function toRecipe(row: RecipeRow): Recipe {
  return {
    id: row.id,
    title: row.title,
    servings: row.servings,
    timeMin: row.timeMin,
    ingredients: row.ingredients,
    steps: row.steps,
    perServing: row.perServing,
    tags: row.tags,
    origin: row.origin,
  };
}

export function toPlannedWorkout(row: PlannedWorkoutRow): PlannedWorkout {
  const workout: PlannedWorkout = {
    id: row.id,
    date: row.date,
    sport: row.sport,
    title: row.title,
    purpose: row.purpose,
    durationMin: row.durationMin,
    intensity: row.intensity,
    steps: row.steps,
    status: row.status,
  };
  if (row.completedWorkoutId !== null) workout.completedWorkoutId = row.completedWorkoutId;
  return workout;
}

export function toTrainingPlan(
  row: TrainingPlanRow,
  workoutRows: readonly PlannedWorkoutRow[],
): TrainingPlan {
  const daysByWeek = new Map<number, PlannedWorkout[]>();
  for (const workout of workoutRows) {
    const days = daysByWeek.get(workout.weekPosition) ?? [];
    days.push(toPlannedWorkout(workout));
    daysByWeek.set(workout.weekPosition, days);
  }
  return {
    id: row.id,
    userId: row.userId,
    goalId: row.goalId,
    status: row.status,
    startDate: row.startDate,
    weeks: numberPlanWeeksFromOne(row.weeks).map((week, position) => ({
      index: week.index,
      focus: week.focus,
      plannedLoad: week.plannedLoad,
      days: daysByWeek.get(position) ?? [],
    })),
    rationale: row.rationale,
    generatedBy: { model: row.generatedByModel, at: row.generatedByAt.toISOString() },
  };
}

export function toMealPlan(row: MealPlanRow): MealPlan {
  return {
    id: row.id,
    userId: row.userId,
    weekStart: row.weekStart,
    status: row.status,
    days: row.days,
  };
}

/** A stored plan proposal may number its weeks from 0; it is served numbered from 1. */
function proposalPayload(row: ProposalRow): Proposal['payload'] {
  const payload = row.payload as Proposal['payload'];
  if (row.kind !== 'training_plan') return payload;
  const plan = TrainingPlanSchema.safeParse(payload);
  if (!plan.success) return payload;
  return { ...plan.data, weeks: numberPlanWeeksFromOne(plan.data.weeks) };
}

export function toProposal(row: ProposalRow): Proposal {
  return {
    id: row.id,
    userId: row.userId,
    kind: row.kind,
    payload: proposalPayload(row),
    summary: row.summary,
    status: row.status,
    createdBy: row.createdBy,
  };
}

export function toGroceryItem(row: GroceryItemRow): GroceryItem {
  const item: GroceryItem = {
    id: row.id,
    name: row.name,
    quantity: row.quantity,
    unit: row.unit,
    aisle: row.aisle,
    checked: row.checked,
    fromRecipeIds: row.fromRecipeIds,
    version: row.version,
  };
  if (row.grams !== null) item.grams = row.grams;
  return item;
}

export function toGroceryList(row: GroceryListRow, items: readonly GroceryItemRow[]): GroceryList {
  const list: GroceryList = {
    id: row.id,
    userId: row.userId,
    title: row.title,
    items: items.map(toGroceryItem),
  };
  if (row.mealPlanId !== null) list.mealPlanId = row.mealPlanId;
  if (row.retailer !== null) list.retailer = row.retailer;
  return list;
}

export function toPantryItem(row: PantryItemRow): PantryItem {
  const item: PantryItem = {
    id: row.id,
    userId: row.userId,
    name: row.name,
    quantity: row.quantity,
    unit: row.unit,
  };
  if (row.expiresOn !== null) item.expiresOn = row.expiresOn;
  return item;
}

export function toPriceObservation(row: PriceObservationRow): PriceObservation {
  const observation: PriceObservation = {
    id: row.id,
    name: row.name,
    retailer: row.retailer,
    packSize: row.packSize,
    packUnit: row.packUnit,
    priceCents: row.priceCents,
    unitPriceCents: row.unitPriceCents,
    unitPriceBasis: row.unitPriceBasis,
    isSpecial: row.isSpecial,
    observedAt: row.observedAt.toISOString(),
    origin: row.origin,
  };
  if (row.userId !== null) observation.userId = row.userId;
  if (row.brand !== null) observation.brand = row.brand;
  if (row.barcode !== null) observation.barcode = row.barcode;
  if (row.storeName !== null) observation.storeName = row.storeName;
  if (row.memberPriceCents !== null) observation.memberPriceCents = row.memberPriceCents;
  if (row.multiBuy !== null) observation.multiBuy = row.multiBuy;
  if (row.validFrom !== null) observation.validFrom = row.validFrom;
  if (row.validTo !== null) observation.validTo = row.validTo;
  return observation;
}
