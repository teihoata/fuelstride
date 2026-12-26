import type {
  DailyLoad,
  Goal,
  NutritionTargets,
  Profile,
  Readiness,
  Recipe,
} from '@fuelstride/core';

import type { CoachDataPort, CoachTrainingSummary } from '../src/index.js';

export const USER_ID = '01936c8e-1c2a-7000-8000-000000000001';
export const GOAL_ID = '01936c8e-1c2a-7000-8000-000000000002';
export const RECIPE_ID = '01936c8e-1c2a-7000-8000-000000000101';
export const UNKNOWN_RECIPE_ID = '01936c8e-1c2a-7000-8000-000000000102';

export const profile: Profile = {
  userId: USER_ID,
  displayName: 'Alex Tane',
  birthYear: 1990,
  sex: 'unspecified',
  heightCm: 175,
  weightKg: 72.5,
  timeZone: 'Pacific/Auckland',
  locale: 'en-NZ',
  energyUnit: 'kJ',
  dietary: {
    pattern: 'omnivore',
    allergens: ['peanuts'],
    dislikes: ['coriander'],
    cookingSkill: 'confident',
    maxWeeknightMinutes: 30,
  },
  householdSize: 2,
  weeklyGroceryBudgetCents: 18000,
};

export const goal: Goal = {
  id: GOAL_ID,
  userId: USER_ID,
  kind: 'general_fitness',
  title: 'Get fitter for summer',
  availability: {
    daysPerWeek: 4,
    minutesPerDay: [60, 60, 60, 60, 60, 60, 60],
  },
  constraints: ['Keep Sundays free'],
  status: 'active',
};

export const recipe: Recipe = {
  id: RECIPE_ID,
  title: 'Oats with banana',
  servings: 1,
  timeMin: 10,
  ingredients: [
    { name: 'Rolled oats', quantity: 80, unit: 'g', grams: 80, category: 'pantry' },
    { name: 'Banana', quantity: 1, unit: 'each', grams: 120, category: 'produce' },
  ],
  steps: ['Cook the oats with water.', 'Top with sliced banana.'],
  perServing: {
    energyKJ: 7000,
    proteinG: 100,
    carbsG: 200,
    fatG: 50,
    fibreG: 20,
  },
  tags: ['breakfast', 'high-carb'],
  origin: 'library',
};

export const dailyTargets: NutritionTargets[] = Array.from({ length: 7 }, (_, index) => ({
  date: `2026-12-${String(21 + index).padStart(2, '0')}`,
  dayType: 'easy' as const,
  energyKJ: 7000,
  proteinG: 100,
  carbsG: 200,
  fatG: 50,
  fibreG: 20,
  fluidMl: 2500,
}));

export const history: DailyLoad[] = [
  { date: '2026-12-14', load: 80 },
  { date: '2026-12-15', load: 0 },
];

export const readiness: Readiness = { status: 'insufficient_data' };

export const trainingSummary: CoachTrainingSummary = {
  from: '2026-11-09',
  to: '2026-12-20',
  dailyLoads: history,
  readiness,
};

const validTrainingWeek = {
  focus: 'Base building',
  plannedLoad: 80,
  days: [
    {
      date: '2026-12-21',
      sport: 'run',
      title: 'Easy run',
      purpose: 'Build an aerobic base',
      durationMin: 50,
      intensity: 'easy',
      steps: [{ description: 'Steady easy running', durationMin: 40 }],
    },
  ],
};

export const validTrainingDraft = {
  weeks: [validTrainingWeek],
  rationale: 'One easy run to start the week, with plenty of recovery.',
};

export const violatingTrainingDraft = {
  weeks: [
    {
      focus: 'Too much too soon',
      plannedLoad: 80,
      days: [
        {
          date: '2026-12-21',
          sport: 'run',
          title: 'Tempo run',
          purpose: 'Build threshold',
          durationMin: 40,
          intensity: 'tempo',
          steps: [{ description: 'Tempo intervals', durationMin: 30 }],
        },
        {
          date: '2026-12-22',
          sport: 'run',
          title: 'Threshold run',
          purpose: 'Build threshold again',
          durationMin: 40,
          intensity: 'threshold',
          steps: [{ description: 'Threshold blocks', durationMin: 30 }],
        },
      ],
    },
  ],
  rationale: 'Two hard days in a row.',
};

const mealPlanDates = [
  '2026-12-21',
  '2026-12-22',
  '2026-12-23',
  '2026-12-24',
  '2026-12-25',
  '2026-12-26',
  '2026-12-27',
];

export const validMealDraft = {
  days: mealPlanDates.map((date) => ({
    date,
    meals: [{ slot: 'breakfast', recipeId: RECIPE_ID, servings: 1 }],
  })),
};

export const unknownRecipeMealDraft = {
  days: mealPlanDates.map((date) => ({
    date,
    meals: [{ slot: 'breakfast', recipeId: UNKNOWN_RECIPE_ID, servings: 1 }],
  })),
};

export const incompleteMealDraft = {
  days: [
    { date: '2026-12-21', meals: [{ slot: 'breakfast', recipeId: RECIPE_ID, servings: 1 }] },
    { date: '2026-12-21', meals: [{ slot: 'breakfast', recipeId: RECIPE_ID, servings: 1 }] },
    { date: '2026-12-28', meals: [{ slot: 'breakfast', recipeId: RECIPE_ID, servings: 1 }] },
  ],
};

export const wrongShapeTrainingDraft = {
  weeks: [
    validTrainingWeek,
    {
      focus: 'Extra week',
      plannedLoad: 85,
      days: [
        {
          date: '2027-01-05',
          sport: 'run',
          title: 'Outside its week',
          purpose: 'Show the date check',
          durationMin: 30,
          intensity: 'easy',
          steps: [{ description: 'Easy run', durationMin: 20 }],
        },
      ],
    },
  ],
  rationale: 'Wrong number of weeks and a date outside its week.',
};

export const validReceiptDraft = {
  retailer: 'new_world',
  storeName: 'New World Victoria Park',
  lines: [
    {
      name: 'Rolled oats',
      brand: 'Harraways',
      barcode: '9400000000012',
      packSize: 1000,
      packUnit: 'g',
      priceCents: 549,
      memberPriceCents: 499,
      multiBuy: { quantity: 2, totalCents: 980 },
      isSpecial: true,
      validFrom: '2026-12-16',
      validTo: '2026-12-22',
    },
  ],
};

export const invalidPackUnitReceiptDraft = {
  lines: [
    {
      name: 'Rolled oats',
      packSize: 1,
      packUnit: 'furlong',
      priceCents: 549,
      isSpecial: false,
    },
  ],
};

export const emptyReceiptDraft = { lines: [] };

export const invalidObservationReceiptDraft = {
  lines: [
    {
      name: 'Milk',
      packSize: 2,
      packUnit: 'l',
      priceCents: 399,
      isSpecial: false,
      validFrom: '2026-02-30',
      validTo: '2026-03-01',
    },
  ],
};

export function fakePort(overrides: Partial<CoachDataPort> = {}): CoachDataPort {
  return {
    getProfileAndGoal: () => Promise.resolve({ profile, goal }),
    getTrainingSummary: () => Promise.resolve(trainingSummary),
    listWorkouts: () => Promise.resolve([]),
    getRecoveryTrend: () => Promise.resolve([]),
    getActivePlan: () => Promise.resolve(null),
    getNutritionTargets: () => Promise.resolve(dailyTargets),
    getWeeklyReview: () => Promise.resolve(null),
    getRefuel: () => Promise.resolve({ guidance: null, timeZone: 'Pacific/Auckland' }),
    getMealPlan: () => Promise.resolve(null),
    getNextMealPlan: () => Promise.resolve(null),
    getGroceryList: () => Promise.resolve(null),
    getPantry: () => Promise.resolve([]),
    listRecipes: () => Promise.resolve([recipe]),
    createProposal: (draft) =>
      Promise.resolve({
        id: '01936c8e-1c2a-7000-8000-000000000299',
        userId: USER_ID,
        kind: draft.kind,
        payload: draft.payload,
        summary: draft.summary,
        status: 'pending',
        createdBy: 'coach',
      }),
    ...overrides,
  };
}
