import { describe, expect, it } from 'vitest';

import type { DietaryPrefs, Goal, Profile } from '../src/schemas/identity.js';
import type { Workout } from '../src/schemas/health.js';
import { NutritionTargetsSchema, type MealPlan, type Recipe } from '../src/schemas/nutrition.js';
import type { PlannedWorkout } from '../src/schemas/training.js';
import {
  dailyEnergy,
  determineDayType,
  effectiveIntensity,
  energyFloorKj,
  intensityFromRpe,
  nonExerciseEnergyKj,
  nutritionTargets,
  recipeNutrition,
  resolveDaySessions,
  restingEnergyKj,
  scaleRecipe,
  sessionEnergyKj,
  trainingEnergyKj,
  validateMealPlan,
  type FoodComposition,
  type MealPlanViolation,
  type NutritionDay,
  type ResolvedSession,
} from '../src/nutrition/index.js';
import { KJ_PER_KCAL } from '../src/units/conversions.js';

const USER_ID = '01936c8e-1c2a-7000-8000-000000000002';
const GOAL_ID = '01936c8e-1c2a-7000-8000-000000000001';
const DATE = '2026-12-21';

const baseProfile: Profile = {
  userId: USER_ID,
  birthYear: 1991,
  sex: 'male',
  heightCm: 180,
  weightKg: 80,
  timeZone: 'Pacific/Auckland',
  locale: 'en-NZ',
  energyUnit: 'kJ',
  dietary: {
    pattern: 'omnivore',
    allergens: [],
    dislikes: [],
    cookingSkill: 'confident',
    maxWeeknightMinutes: 30,
  },
  householdSize: 1,
};

const baseGoal: Goal = {
  id: GOAL_ID,
  userId: USER_ID,
  kind: 'general_fitness',
  title: 'Stay healthy',
  availability: {
    daysPerWeek: 4,
    minutesPerDay: [45, 0, 45, 0, 45, 0, 60],
  },
  constraints: [],
  status: 'active',
};

function profile(overrides: Partial<Profile> = {}): Profile {
  return { ...baseProfile, ...overrides };
}

function goal(overrides: Partial<Goal> = {}): Goal {
  return { ...baseGoal, ...overrides };
}

function dietary(overrides: Partial<DietaryPrefs> = {}): DietaryPrefs {
  return { ...baseProfile.dietary, ...overrides };
}

function planned(overrides: Partial<PlannedWorkout> = {}): PlannedWorkout {
  return {
    id: '01936c8e-1c2a-7000-8000-000000000020',
    date: DATE,
    sport: 'run',
    title: 'Easy run',
    purpose: 'Aerobic base',
    durationMin: 60,
    intensity: 'steady',
    steps: [{ description: 'Run', durationMin: 60 }],
    status: 'planned',
    ...overrides,
  };
}

function completed(overrides: Partial<Workout> = {}): Workout {
  return {
    id: '01936c8e-1c2a-7000-8000-000000000021',
    userId: USER_ID,
    source: 'manual',
    sourceRecordId: 'workout-1',
    sport: 'run',
    startTime: '2026-12-21T18:00:00Z',
    endTime: '2026-12-21T19:00:00Z',
    durationS: 3600,
    ...overrides,
  };
}

function day(overrides: Partial<NutritionDay> = {}): NutritionDay {
  return { date: DATE, ...overrides };
}

describe('resting and daily energy', () => {
  it.each([
    { sex: 'male' as const, expectedKcal: 1755 },
    { sex: 'female' as const, expectedKcal: 1589 },
    { sex: 'unspecified' as const, expectedKcal: 1672 },
    { sex: undefined, expectedKcal: 1672 },
  ])('Mifflin-St Jeor for $sex', ({ sex, expectedKcal }) => {
    const p = profile({ sex });
    expect(restingEnergyKj(p, DATE)).toBeCloseTo(expectedKcal * KJ_PER_KCAL, 8);
  });

  it('accepts exactly 18 and rejects under-18 and incomplete profiles', () => {
    expect(restingEnergyKj(profile({ birthYear: 2008 }), DATE)).toBeGreaterThan(0);
    expect(() => restingEnergyKj(profile({ birthYear: 2009 }), DATE)).toThrow(/18 and over/);
    expect(() => restingEnergyKj(profile({ birthYear: undefined }), DATE)).toThrow(/birthYear/);
    expect(() => restingEnergyKj(profile({ heightCm: undefined }), DATE)).toThrow(/heightCm/);
    expect(() => restingEnergyKj(profile({ weightKg: undefined }), DATE)).toThrow(/weightKg/);
    expect(() => restingEnergyKj(profile({ birthYear: 1991.5 }), DATE)).toThrow(/18 and over/);
    expect(() => restingEnergyKj(profile({ heightCm: 0 }), DATE)).toThrow(/heightCm/);
    expect(() => restingEnergyKj(profile({ weightKg: -1 }), DATE)).toThrow(/weightKg/);
  });

  it('rejects malformed and impossible local dates', () => {
    expect(() => restingEnergyKj(profile(), '21/12/2026')).toThrow(/YYYY-MM-DD/);
    expect(() => restingEnergyKj(profile(), '2026-02-29')).toThrow(/not a valid calendar/);
  });

  it('adds non-exercise activity at 30% of resting energy', () => {
    expect(nonExerciseEnergyKj(1000)).toBe(300);
    expect(nonExerciseEnergyKj(0)).toBe(0);
    expect(() => nonExerciseEnergyKj(-1)).toThrow(/negative/);
    expect(() => nonExerciseEnergyKj(Number.NaN)).toThrow(/finite/);
  });

  it('uses recorded workout energy or estimates from MET and intensity', () => {
    const run: ResolvedSession = {
      sport: 'run',
      durationMin: 60,
      intensity: 'steady',
      origin: 'planned',
    };
    expect(sessionEnergyKj(run, 80)).toBeCloseTo(756 * KJ_PER_KCAL, 8);
    expect(sessionEnergyKj({ ...run, energyKJ: 1234 }, 80)).toBe(1234);
    expect(sessionEnergyKj({ ...run, energyKJ: 0 }, 80)).toBe(0);
    expect(() => sessionEnergyKj({ ...run, energyKJ: -1 }, 80)).toThrow(/negative/);
    expect(() => sessionEnergyKj(run, 0)).toThrow(/greater than zero/);
    expect(() => sessionEnergyKj({ ...run, durationMin: -1 }, 80)).toThrow(/negative/);
  });

  it.each([
    { intensity: 'recovery' as const, factor: 0.5 },
    { intensity: 'easy' as const, factor: 0.75 },
    { intensity: 'steady' as const, factor: 1 },
    { intensity: 'tempo' as const, factor: 1.2 },
    { intensity: 'threshold' as const, factor: 1.3 },
    { intensity: 'vo2' as const, factor: 1.5 },
    { intensity: 'strength' as const, factor: 1 },
  ])('scales run energy for $intensity', ({ intensity, factor }) => {
    const session: ResolvedSession = {
      sport: 'run',
      durationMin: 60,
      intensity,
      origin: 'planned',
    };
    expect(sessionEnergyKj(session, 80)).toBeCloseTo(756 * factor * KJ_PER_KCAL, 8);
  });

  it.each([
    { rpe: 1, expected: 'recovery' },
    { rpe: 2, expected: 'recovery' },
    { rpe: 3, expected: 'easy' },
    { rpe: 4, expected: 'easy' },
    { rpe: 5, expected: 'steady' },
    { rpe: 6, expected: 'steady' },
    { rpe: 7, expected: 'tempo' },
    { rpe: 8, expected: 'tempo' },
    { rpe: 9, expected: 'vo2' },
    { rpe: 10, expected: 'vo2' },
  ])('maps RPE $rpe to $expected', ({ rpe, expected }) => {
    expect(intensityFromRpe(rpe)).toBe(expected);
  });

  it('resolves effective intensity from explicit value, RPE or sport default', () => {
    expect(
      effectiveIntensity({ sport: 'run', durationMin: 60, intensity: 'easy', origin: 'planned' }),
    ).toBe('easy');
    expect(effectiveIntensity({ sport: 'run', durationMin: 60, rpe: 8, origin: 'completed' })).toBe(
      'tempo',
    );
    expect(effectiveIntensity({ sport: 'hiit', durationMin: 30, origin: 'completed' })).toBe(
      'threshold',
    );
    expect(effectiveIntensity({ sport: 'strength', durationMin: 30, origin: 'completed' })).toBe(
      'strength',
    );
    expect(effectiveIntensity({ sport: 'other', durationMin: 30, origin: 'completed' })).toBe(
      'steady',
    );
  });

  it('resolves sessions without double counting or skipped sessions', () => {
    const completedId = '01936c8e-1c2a-7000-8000-000000000022';
    const sessions = resolveDaySessions(
      day({
        plannedWorkouts: [
          planned({ id: '01936c8e-1c2a-7000-8000-000000000023', status: 'skipped' }),
          planned({ id: '01936c8e-1c2a-7000-8000-000000000024', status: 'moved' }),
          planned({
            id: '01936c8e-1c2a-7000-8000-000000000025',
            status: 'done',
            completedWorkoutId: completedId,
          }),
          planned({
            id: '01936c8e-1c2a-7000-8000-000000000026',
            status: 'done',
            intensity: 'tempo',
          }),
          planned({
            id: '01936c8e-1c2a-7000-8000-000000000027',
            status: 'planned',
            intensity: 'easy',
          }),
        ],
        completedWorkouts: [completed({ id: completedId, durationS: 1800, sport: 'ride', rpe: 4 })],
      }),
    );
    expect(sessions).toHaveLength(3);
    expect(sessions[0]).toMatchObject({
      sport: 'ride',
      durationMin: 30,
      rpe: 4,
      origin: 'completed',
    });
    expect(sessions[1]).toMatchObject({ origin: 'planned', intensity: 'tempo' });
    expect(sessions[2]).toMatchObject({ origin: 'planned', intensity: 'easy' });
    expect(() =>
      resolveDaySessions(day({ completedWorkouts: [completed({ durationS: -1 })] })),
    ).toThrow(/negative/);
  });

  it('sums training energy and daily expenditure', () => {
    expect(trainingEnergyKj(day(), 80)).toBe(0);
    expect(() => trainingEnergyKj(day(), 0)).toThrow(/greater than zero/);
    const easyRunDay = day({ plannedWorkouts: [planned({ intensity: 'steady' })] });
    expect(trainingEnergyKj(easyRunDay, 80)).toBeCloseTo(756 * KJ_PER_KCAL, 8);

    const rest = dailyEnergy(profile(), day());
    expect(rest.restingKJ).toBeCloseTo(7342.92, 8);
    expect(rest.nonExerciseKJ).toBeCloseTo(2202.876, 8);
    expect(rest.trainingKJ).toBe(0);
    expect(rest.totalKJ).toBeCloseTo(9545.796, 8);

    const withRun = dailyEnergy(profile(), easyRunDay);
    expect(withRun.trainingKJ).toBeCloseTo(3163.104, 8);
    expect(withRun.totalKJ).toBeCloseTo(12708.9, 8);
  });
});

describe('day types', () => {
  const cases: {
    name: string;
    input: NutritionDay;
    expected: ReturnType<typeof determineDayType>;
  }[] = [
    { name: 'no sessions', input: day(), expected: 'rest' },
    {
      name: 'skipped hard session',
      input: day({ plannedWorkouts: [planned({ status: 'skipped', intensity: 'vo2' })] }),
      expected: 'rest',
    },
    {
      name: 'moved session',
      input: day({ plannedWorkouts: [planned({ status: 'moved', intensity: 'tempo' })] }),
      expected: 'rest',
    },
    {
      name: 'planned easy session',
      input: day({ plannedWorkouts: [planned({ intensity: 'easy' })] }),
      expected: 'easy',
    },
    {
      name: 'planned recovery session',
      input: day({ plannedWorkouts: [planned({ intensity: 'recovery' })] }),
      expected: 'easy',
    },
    {
      name: 'planned steady session',
      input: day({ plannedWorkouts: [planned({ intensity: 'steady' })] }),
      expected: 'easy',
    },
    {
      name: 'planned strength session',
      input: day({
        plannedWorkouts: [planned({ sport: 'strength', intensity: 'strength', durationMin: 45 })],
      }),
      expected: 'hard',
    },
    {
      name: 'planned tempo session',
      input: day({ plannedWorkouts: [planned({ intensity: 'tempo', durationMin: 45 })] }),
      expected: 'hard',
    },
    {
      name: 'planned threshold session',
      input: day({ plannedWorkouts: [planned({ intensity: 'threshold', durationMin: 40 })] }),
      expected: 'hard',
    },
    {
      name: 'completed Hiit session',
      input: day({ completedWorkouts: [completed({ sport: 'hiit', durationS: 1800 })] }),
      expected: 'hard',
    },
    {
      name: 'completed session with RPE 8',
      input: day({ completedWorkouts: [completed({ rpe: 8 })] }),
      expected: 'hard',
    },
    {
      name: 'planned session of exactly 90 minutes',
      input: day({ plannedWorkouts: [planned({ durationMin: 90, intensity: 'easy' })] }),
      expected: 'long',
    },
    {
      name: 'completed session of 89 minutes',
      input: day({
        completedWorkouts: [completed({ durationS: 89 * 60, rpe: 2 })],
      }),
      expected: 'easy',
    },
    {
      name: 'completed session of exactly 90 minutes',
      input: day({ completedWorkouts: [completed({ durationS: 90 * 60, rpe: 2 })] }),
      expected: 'long',
    },
    {
      name: 'planned done session without completed record',
      input: day({ plannedWorkouts: [planned({ status: 'done', intensity: 'tempo' })] }),
      expected: 'hard',
    },
    {
      name: 'planned done session matched to completed record',
      input: day({
        plannedWorkouts: [
          planned({
            status: 'done',
            intensity: 'vo2',
            completedWorkoutId: '01936c8e-1c2a-7000-8000-000000000021',
          }),
        ],
        completedWorkouts: [completed({ durationS: 30 * 60, rpe: 2 })],
      }),
      expected: 'easy',
    },
  ];

  it.each(cases)('$name is $expected', ({ input, expected }) => {
    expect(determineDayType(input)).toBe(expected);
  });
});

describe('nutrition targets', () => {
  it('builds a valid rest-day maintenance target for a man', () => {
    const result = nutritionTargets(profile(), goal(), day());
    expect(result).toEqual({
      date: DATE,
      dayType: 'rest',
      energyKJ: 9546,
      proteinG: 96,
      carbsG: 303,
      fatG: 76,
      fibreG: 30,
      fluidMl: 2600,
    });
    expect(() => NutritionTargetsSchema.parse(result)).not.toThrow();
  });

  it.each([
    {
      name: 'easy run',
      p: profile(),
      g: goal(),
      input: day({ plannedWorkouts: [planned({ intensity: 'steady' })] }),
      expected: {
        dayType: 'easy',
        energyKJ: 12709,
        proteinG: 112,
        carbsG: 420,
        fatG: 101,
        fibreG: 30,
        fluidMl: 3100,
      },
    },
    {
      name: 'hard run',
      p: profile(),
      g: goal(),
      input: day({ plannedWorkouts: [planned({ intensity: 'tempo' })] }),
      expected: {
        dayType: 'hard',
        energyKJ: 13342,
        proteinG: 128,
        carbsG: 469,
        fatG: 89,
        fibreG: 30,
        fluidMl: 3100,
      },
    },
    {
      name: 'long ride',
      p: profile(),
      g: goal(),
      input: day({
        plannedWorkouts: [planned({ sport: 'ride', durationMin: 120, intensity: 'easy' })],
      }),
      expected: {
        dayType: 'long',
        energyKJ: 13500,
        proteinG: 128,
        carbsG: 501,
        fatG: 79,
        fibreG: 30,
        fluidMl: 3600,
      },
    },
    {
      name: 'female rest day',
      p: profile({ sex: 'female', birthYear: 1996, heightCm: 165, weightKg: 60 }),
      g: goal(),
      input: day(),
      expected: {
        dayType: 'rest',
        energyKJ: 7181,
        proteinG: 72,
        carbsG: 229,
        fatG: 57,
        fibreG: 25,
        fluidMl: 2100,
      },
    },
    {
      name: 'unspecified sex rest day',
      p: profile({ sex: 'unspecified' }),
      g: goal(),
      input: day(),
      expected: {
        dayType: 'rest',
        energyKJ: 9094,
        proteinG: 96,
        carbsG: 285,
        fatG: 72,
        fibreG: 28,
        fluidMl: 2350,
      },
    },
    {
      name: 'strength goal hard day',
      p: profile(),
      g: goal({ kind: 'strength' }),
      input: day({
        plannedWorkouts: [planned({ sport: 'strength', intensity: 'strength', durationMin: 60 })],
      }),
      expected: {
        dayType: 'hard',
        energyKJ: 11303,
        proteinG: 160,
        carbsG: 347,
        fatG: 75,
        fibreG: 30,
        fluidMl: 3100,
      },
    },
  ])('periodises targets on $name', ({ p, g, input, expected }) => {
    const result = nutritionTargets(p, g, input);
    expect(result).toEqual({ date: DATE, ...expected });
    expect(() => NutritionTargetsSchema.parse(result)).not.toThrow();
  });

  const baseRunDay = day({ plannedWorkouts: [planned({ intensity: 'steady' })] });

  it('caps weight loss at 1% of body weight per week (0.8 kg for 80 kg)', () => {
    const result = nutritionTargets(
      profile(),
      goal({ kind: 'weight', targetValue: 76, targetDate: '2027-01-18' }),
      baseRunDay,
    );
    expect(result.energyKJ).toBe(9027);
  });

  it('slows weight loss when the target date is further away', () => {
    const result = nutritionTargets(
      profile(),
      goal({ kind: 'weight', targetValue: 76, targetDate: '2027-03-15' }),
      baseRunDay,
    );
    expect(result.energyKJ).toBe(11175);
  });

  it('uses a 0.5 kg/week deficit by default without a target date', () => {
    const result = nutritionTargets(
      profile(),
      goal({ kind: 'weight', targetValue: 76 }),
      baseRunDay,
    );
    expect(result.energyKJ).toBe(10408);
  });

  it('uses a 0.25 kg/week surplus by default and caps gain at 0.5 kg/week', () => {
    expect(
      nutritionTargets(profile(), goal({ kind: 'weight', targetValue: 84 }), baseRunDay).energyKJ,
    ).toBe(13860);
    expect(
      nutritionTargets(
        profile(),
        goal({ kind: 'weight', targetValue: 84, targetDate: '2027-01-18' }),
        baseRunDay,
      ).energyKJ,
    ).toBe(15010);
  });

  it('keeps maintenance when weight is unchanged or targetValue is absent', () => {
    expect(
      nutritionTargets(profile(), goal({ kind: 'weight', targetValue: 80 }), baseRunDay).energyKJ,
    ).toBe(12709);
    expect(nutritionTargets(profile(), goal({ kind: 'weight' }), baseRunDay).energyKJ).toBe(12709);
    expect(
      nutritionTargets(profile(), goal({ kind: 'performance', targetValue: 70 }), baseRunDay)
        .energyKJ,
    ).toBe(12709);
  });

  it('carries on at the default rate once the target date has arrived', () => {
    const atDate = goal({ kind: 'weight', targetValue: 76, targetDate: DATE });
    const undated = goal({ kind: 'weight', targetValue: 76 });
    expect(nutritionTargets(profile(), atDate, baseRunDay)).toEqual(
      nutritionTargets(profile(), undated, baseRunDay),
    );
  });

  it('rejects non-positive targets', () => {
    expect(() =>
      nutritionTargets(profile(), goal({ kind: 'weight', targetValue: 0 }), baseRunDay),
    ).toThrow(/greater than zero/);
  });

  it('enforces the absolute energy floor for a small woman', () => {
    const small = profile({
      sex: 'female',
      birthYear: 1966,
      heightCm: 155,
      weightKg: 45,
    });
    const result = nutritionTargets(small, goal({ kind: 'weight', targetValue: 40 }), day());
    expect(result.dayType).toBe('rest');
    expect(result.energyKJ).toBe(5000);
    expect(energyFloorKj(small, DATE)).toBe(5000);
    const verySmall = profile({
      sex: 'female',
      birthYear: 1966,
      heightCm: 140,
      weightKg: 35,
    });
    const maintenance = nutritionTargets(verySmall, goal(), day());
    expect(maintenance.dayType).toBe('rest');
    expect(maintenance.energyKJ).toBe(5000);
  });

  it('never drops below resting energy when resting energy is the higher floor', () => {
    const heavy = profile({ weightKg: 120 });
    const result = nutritionTargets(
      heavy,
      goal({ kind: 'weight', targetValue: 110, targetDate: '2027-01-18' }),
      day(),
    );
    expect(result.energyKJ).toBe(9017);
    expect(energyFloorKj(heavy, DATE)).toBeCloseTo(9016.52, 8);
  });

  it('caps very large protein targets to 35% of energy', () => {
    const veryHeavy = profile({ weightKg: 150 });
    const result = nutritionTargets(
      veryHeavy,
      goal({ kind: 'weight', targetValue: 140, targetDate: '2027-01-18' }),
      day(),
    );
    expect(result.energyKJ).toBe(10272);
    expect(result.proteinG).toBe(215);
    expect(result.proteinG).toBeLessThan(150 * 1.6);
  });
});

describe('recipe nutrition and scaling', () => {
  const foods: FoodComposition[] = [
    {
      foodId: 'FOOD-001',
      name: 'Rolled oats',
      energyKJ: 1500,
      proteinG: 12,
      carbsG: 60,
      fatG: 7,
      fibreG: 10,
    },
    {
      foodId: 'FOOD-002',
      name: 'Milk',
      energyKJ: 250,
      proteinG: 3.2,
      carbsG: 4.8,
      fatG: 3.4,
      fibreG: 0,
    },
  ];

  const recipe: Recipe = {
    id: '01936c8e-1c2a-7000-8000-000000000010',
    title: 'Overnight oats',
    servings: 2,
    timeMin: 10,
    ingredients: [
      {
        name: 'Oats',
        quantity: 100,
        unit: 'g',
        grams: 100,
        category: 'pantry',
        foodId: 'FOOD-001',
      },
      {
        name: 'Milk',
        quantity: 400,
        unit: 'ml',
        grams: 400,
        category: 'dairy_eggs',
      },
    ],
    steps: ['Mix and chill'],
    perServing: { energyKJ: 0, proteinG: 0, carbsG: 0, fatG: 0, fibreG: 0 },
    tags: ['breakfast'],
    origin: 'library',
  };

  it('sums ingredient composition and divides by servings', () => {
    const result = recipeNutrition(recipe, foods);
    expect(result.energyKJ).toBeCloseTo(1250, 8);
    expect(result.proteinG).toBeCloseTo(12.4, 8);
    expect(result.carbsG).toBeCloseTo(39.6, 8);
    expect(result.fatG).toBeCloseTo(10.3, 8);
    expect(result.fibreG).toBeCloseTo(5, 8);
  });

  it('accepts a map of foods and falls back to the name when foodId is unknown', () => {
    const foodMap = new Map(foods.map((food) => [food.foodId, food]));
    expect(recipeNutrition(recipe, foodMap).energyKJ).toBeCloseTo(1250, 8);
    const renamed = {
      ...recipe,
      ingredients: [{ ...recipe.ingredients[0]!, foodId: 'MISSING', name: 'Rolled oats' }],
    };
    expect(recipeNutrition(renamed, foods).energyKJ).toBeCloseTo(750, 8);
  });

  it('rejects missing foods, bad servings and negative grams', () => {
    const missing: Recipe = {
      ...recipe,
      ingredients: [{ ...recipe.ingredients[0]!, name: 'Unobtainium', foodId: undefined }],
    };
    expect(() => recipeNutrition(missing, foods)).toThrow(/No food composition/);
    expect(() => recipeNutrition({ ...recipe, servings: 0 }, foods)).toThrow(/greater than zero/);
    expect(() => recipeNutrition({ ...recipe, servings: 1.5 }, foods)).toThrow(/integer/);
    const negativeGrams: Recipe = {
      ...recipe,
      ingredients: [{ ...recipe.ingredients[0]!, grams: -1 }],
    };
    expect(() => recipeNutrition(negativeGrams, foods)).toThrow(/negative/);
  });

  it('scales ingredients and grams without mutating the original', () => {
    const doubled = scaleRecipe(recipe, 4);
    expect(doubled.servings).toBe(4);
    expect(doubled.ingredients[0]).toMatchObject({ quantity: 200, grams: 200 });
    expect(doubled.ingredients[1]).toMatchObject({ quantity: 800, grams: 800 });
    expect(doubled.perServing).toEqual(recipe.perServing);
    expect(recipe.ingredients[0]!.quantity).toBe(100);
    const halved = scaleRecipe(recipe, 1);
    expect(halved.ingredients[0]).toMatchObject({ quantity: 50, grams: 50 });
    const same = scaleRecipe(recipe, 2);
    expect(same).not.toBe(recipe);
    expect(same.ingredients).toEqual(recipe.ingredients);
  });

  it('rejects invalid target servings', () => {
    expect(() => scaleRecipe(recipe, 0)).toThrow(/greater than zero/);
    expect(() => scaleRecipe(recipe, 2.5)).toThrow(/integer/);
    expect(() => scaleRecipe(recipe, Number.NaN)).toThrow(/finite/);
  });
});

const RECIPE_BREAKFAST_ID = '01936c8e-1c2a-7000-8000-000000000101';
const RECIPE_LUNCH_ID = '01936c8e-1c2a-7000-8000-000000000102';
const RECIPE_DINNER_ID = '01936c8e-1c2a-7000-8000-000000000103';
const RECIPE_DINNER_2_ID = '01936c8e-1c2a-7000-8000-000000000104';
const RECIPE_SNACK_ID = '01936c8e-1c2a-7000-8000-000000000105';

function recipe(overrides: Partial<Recipe> = {}): Recipe {
  return {
    id: RECIPE_BREAKFAST_ID,
    title: 'Oats',
    servings: 1,
    timeMin: 10,
    ingredients: [{ name: 'Rolled oats', quantity: 60, unit: 'g', grams: 60, category: 'pantry' }],
    steps: ['Cook'],
    perServing: { energyKJ: 2000, proteinG: 25, carbsG: 60, fatG: 20, fibreG: 8 },
    tags: [],
    origin: 'library',
    ...overrides,
  };
}

const basicRecipes: Recipe[] = [
  recipe({ id: RECIPE_BREAKFAST_ID }),
  recipe({
    id: RECIPE_LUNCH_ID,
    title: 'Sandwich',
    timeMin: 15,
    ingredients: [
      { name: 'Wholegrain bread', quantity: 2, unit: 'each', grams: 80, category: 'bakery' },
      { name: 'Cheese', quantity: 40, unit: 'g', grams: 40, category: 'dairy_eggs' },
    ],
    perServing: { energyKJ: 2500, proteinG: 30, carbsG: 70, fatG: 25, fibreG: 9 },
  }),
  recipe({
    id: RECIPE_DINNER_ID,
    title: 'Chicken and rice',
    timeMin: 25,
    ingredients: [
      { name: 'Chicken breast', quantity: 150, unit: 'g', grams: 150, category: 'meat_seafood' },
      { name: 'Rice', quantity: 80, unit: 'g', grams: 80, category: 'pantry' },
    ],
    perServing: { energyKJ: 3000, proteinG: 45, carbsG: 80, fatG: 20, fibreG: 10 },
  }),
  recipe({
    id: RECIPE_DINNER_2_ID,
    title: 'Salmon and kumara',
    timeMin: 25,
    ingredients: [
      { name: 'Salmon fillet', quantity: 150, unit: 'g', grams: 150, category: 'meat_seafood' },
      { name: 'Kumara', quantity: 200, unit: 'g', grams: 200, category: 'produce' },
    ],
    perServing: { energyKJ: 3000, proteinG: 45, carbsG: 80, fatG: 20, fibreG: 10 },
  }),
  recipe({
    id: RECIPE_SNACK_ID,
    title: 'Yoghurt',
    timeMin: 5,
    ingredients: [
      { name: 'Plain yoghurt', quantity: 150, unit: 'g', grams: 150, category: 'dairy_eggs' },
    ],
    perServing: { energyKJ: 1000, proteinG: 10, carbsG: 30, fatG: 5, fibreG: 4 },
  }),
];

function mealPlan(days: MealPlan['days'], overrides: Partial<MealPlan> = {}): MealPlan {
  return {
    id: '01936c8e-1c2a-7000-8000-000000000201',
    userId: USER_ID,
    weekStart: DATE,
    status: 'active',
    days,
    ...overrides,
  };
}

const fullDay = {
  date: DATE,
  meals: [
    { slot: 'breakfast' as const, recipeId: RECIPE_BREAKFAST_ID, servings: 1 },
    { slot: 'lunch' as const, recipeId: RECIPE_LUNCH_ID, servings: 1 },
    { slot: 'dinner' as const, recipeId: RECIPE_DINNER_ID, servings: 1 },
    { slot: 'snack' as const, recipeId: RECIPE_SNACK_ID, servings: 1 },
  ],
};

const fullTarget = {
  date: DATE,
  dayType: 'rest' as const,
  energyKJ: 8500,
  proteinG: 110,
  carbsG: 240,
  fatG: 70,
  fibreG: 31,
  fluidMl: 2600,
};

function typesOf(violations: readonly MealPlanViolation[]): string[] {
  return violations.map((violation) => violation.type);
}

describe('validateMealPlan', () => {
  it('returns no violations for a valid day', () => {
    const violations = validateMealPlan(mealPlan([fullDay]), fullTarget, dietary(), basicRecipes);
    expect(violations).toEqual([]);
  });

  it('accepts a map of recipes and per-day targets matched by date', () => {
    const recipeMap = new Map(basicRecipes.map((r) => [r.id, r]));
    const violations = validateMealPlan(mealPlan([fullDay]), [fullTarget], dietary(), recipeMap);
    expect(violations).toEqual([]);
  });

  it('reports a missing target when a per-day target has no date match', () => {
    const violations = validateMealPlan(
      mealPlan([fullDay]),
      [{ ...fullTarget, date: '2026-12-22' }],
      dietary(),
      basicRecipes,
    );
    expect(violations).toEqual([{ type: 'missing_target', date: DATE }]);
  });

  it.each([
    { name: 'at +10%', energyKJ: 11000, ok: true },
    { name: 'just above +10%', energyKJ: 11001, ok: false },
    { name: 'at -10%', energyKJ: 9000, ok: true },
    { name: 'just below -10%', energyKJ: 8999, ok: false },
  ])('checks daily energy $name', ({ energyKJ, ok }) => {
    const recipes = [
      recipe({
        ingredients: [{ name: 'Oats', quantity: 100, unit: 'g', grams: 100, category: 'pantry' }],
        perServing: { energyKJ, proteinG: 100, carbsG: 0, fatG: 0, fibreG: 0 },
      }),
    ];
    const plan = mealPlan([
      { date: DATE, meals: [{ slot: 'breakfast', recipeId: RECIPE_BREAKFAST_ID, servings: 1 }] },
    ]);
    const target = { ...fullTarget, energyKJ: 10000, proteinG: 100 };
    const violations = validateMealPlan(plan, target, dietary(), recipes);
    expect(typesOf(violations)).toEqual(ok ? [] : ['energy_out_of_range']);
    if (!ok) {
      expect(violations[0]).toEqual({
        type: 'energy_out_of_range',
        date: DATE,
        actualKJ: energyKJ,
        targetKJ: 10000,
      });
    }
  });

  it.each([
    { name: 'below range', proteinG: 89, ok: false },
    { name: 'at lower bound', proteinG: 90, ok: true },
    { name: 'at upper bound', proteinG: 125, ok: true },
    { name: 'above range', proteinG: 126, ok: false },
  ])('checks daily protein $name', ({ proteinG, ok }) => {
    const recipes = [
      recipe({
        ingredients: [{ name: 'Oats', quantity: 100, unit: 'g', grams: 100, category: 'pantry' }],
        perServing: { energyKJ: 6000, proteinG, carbsG: 0, fatG: 0, fibreG: 0 },
      }),
    ];
    const plan = mealPlan([
      { date: DATE, meals: [{ slot: 'breakfast', recipeId: RECIPE_BREAKFAST_ID, servings: 1 }] },
    ]);
    const target = { ...fullTarget, energyKJ: 6000, proteinG: 100 };
    const violations = validateMealPlan(plan, target, dietary(), recipes);
    expect(typesOf(violations)).toEqual(ok ? [] : ['protein_out_of_range']);
    if (!ok) {
      expect(violations[0]).toMatchObject({
        type: 'protein_out_of_range',
        date: DATE,
        actualG: proteinG,
        minG: 90,
        maxG: 125,
      });
    }
  });

  it('flags energy below the absolute floor even when within 10% of target', () => {
    const recipes = [
      recipe({
        ingredients: [{ name: 'Oats', quantity: 100, unit: 'g', grams: 100, category: 'pantry' }],
        perServing: { energyKJ: 4800, proteinG: 100, carbsG: 0, fatG: 0, fibreG: 0 },
      }),
    ];
    const plan = mealPlan([
      { date: DATE, meals: [{ slot: 'breakfast', recipeId: RECIPE_BREAKFAST_ID, servings: 1 }] },
    ]);
    const target = { ...fullTarget, energyKJ: 5000, proteinG: 100 };
    const violations = validateMealPlan(plan, target, dietary(), recipes);
    expect(violations).toEqual([
      { type: 'energy_below_floor', date: DATE, actualKJ: 4800, floorKJ: 5000 },
    ]);
  });

  it('multiplies recipe nutrition by meal servings', () => {
    const recipes = [
      recipe({
        ingredients: [{ name: 'Oats', quantity: 100, unit: 'g', grams: 100, category: 'pantry' }],
        perServing: { energyKJ: 3000, proteinG: 20, carbsG: 30, fatG: 10, fibreG: 2 },
      }),
    ];
    const plan = mealPlan([
      { date: DATE, meals: [{ slot: 'breakfast', recipeId: RECIPE_BREAKFAST_ID, servings: 2 }] },
    ]);
    const target = { ...fullTarget, energyKJ: 6000, proteinG: 40 };
    expect(validateMealPlan(plan, target, dietary(), recipes)).toEqual([]);
  });

  it('reports unknown recipes without crashing', () => {
    const plan = mealPlan([
      {
        date: DATE,
        meals: [{ slot: 'dinner', recipeId: RECIPE_DINNER_ID, servings: 1 }],
      },
    ]);
    const target = { ...fullTarget, energyKJ: 0, proteinG: 0 };
    const violations = validateMealPlan(plan, target, dietary(), []);
    expect(typesOf(violations)).toContain('unknown_recipe');
    expect(typesOf(violations)).toContain('energy_below_floor');
  });

  it('flags declared allergens by ingredient and by tag', () => {
    const plan = mealPlan([
      {
        date: DATE,
        meals: [
          { slot: 'breakfast', recipeId: RECIPE_BREAKFAST_ID, servings: 1 },
          { slot: 'lunch', recipeId: RECIPE_LUNCH_ID, servings: 1 },
        ],
      },
    ]);
    const target = { ...fullTarget, energyKJ: 4500, proteinG: 55 };
    const violations = validateMealPlan(plan, target, dietary({ allergens: ['milk'] }), [
      recipe({
        id: RECIPE_BREAKFAST_ID,
        ingredients: [
          { name: 'Milk', quantity: 200, unit: 'ml', grams: 200, category: 'dairy_eggs' },
        ],
      }),
      basicRecipes[1]!,
    ]);
    expect(violations.filter((v) => v.type === 'allergen')).toEqual([
      expect.objectContaining({
        type: 'allergen',
        date: DATE,
        slot: 'breakfast',
        recipeId: RECIPE_BREAKFAST_ID,
        allergen: 'milk',
        ingredient: 'Milk',
      }),
      expect.objectContaining({
        type: 'allergen',
        date: DATE,
        slot: 'lunch',
        recipeId: RECIPE_LUNCH_ID,
        allergen: 'milk',
        ingredient: 'Cheese',
      }),
    ]);

    const tagRecipe = recipe({
      id: RECIPE_BREAKFAST_ID,
      ingredients: [{ name: 'Oats', quantity: 60, unit: 'g', grams: 60, category: 'pantry' }],
      tags: ['contains:milk'],
    });
    const tagViolations = validateMealPlan(
      mealPlan([
        {
          date: DATE,
          meals: [{ slot: 'breakfast', recipeId: RECIPE_BREAKFAST_ID, servings: 1 }],
        },
      ]),
      fullTarget,
      dietary({ allergens: ['milk'] }),
      [tagRecipe],
    );
    expect(tagViolations).toContainEqual(
      expect.objectContaining({
        type: 'allergen',
        allergen: 'milk',
        ingredient: 'tag:contains:milk',
      }),
    );
  });

  it.each([
    { allergen: 'gluten' as const, ingredient: 'Wholegrain bread', found: true },
    { allergen: 'soybeans' as const, ingredient: 'Firm tofu', found: true },
    { allergen: 'peanuts' as const, ingredient: 'Peanut butter', found: true },
    { allergen: 'tree_nuts' as const, ingredient: 'Roasted almonds', found: true },
    { allergen: 'sesame' as const, ingredient: 'Tahini', found: true },
    { allergen: 'lupin' as const, ingredient: 'Lupin flour', found: true },
    { allergen: 'crustaceans' as const, ingredient: 'Prawns', found: true },
    { allergen: 'molluscs' as const, ingredient: 'Green mussels', found: true },
    { allergen: 'sulphites' as const, ingredient: 'Dried apricots with sulphites', found: true },
    { allergen: 'fish' as const, ingredient: 'Tuna', found: true },
    { allergen: 'egg' as const, ingredient: 'Mayonnaise', found: true },
    { allergen: 'milk' as const, ingredient: 'Buttermilk', found: true },
    { allergen: 'milk' as const, ingredient: 'Chocolate milkshake', found: true },
    { allergen: 'soybeans' as const, ingredient: 'Soybeans, cooked', found: true },
    { allergen: 'soybeans' as const, ingredient: 'Soymilk', found: true },
    { allergen: 'milk' as const, ingredient: 'Coconut milk', found: false },
    { allergen: 'milk' as const, ingredient: 'Peanut butter', found: false },
    { allergen: 'milk' as const, ingredient: 'Butter beans', found: false },
    { allergen: 'milk' as const, ingredient: 'Rice milk', found: false },
    { allergen: 'milk' as const, ingredient: 'Oats', found: false },
  ])('detects $allergen in "$ingredient": $found', ({ allergen, ingredient, found }) => {
    const recipes = [
      recipe({
        ingredients: [
          { name: ingredient, quantity: 100, unit: 'g', grams: 100, category: 'pantry' },
        ],
      }),
    ];
    const violations = validateMealPlan(
      mealPlan([
        {
          date: DATE,
          meals: [{ slot: 'breakfast', recipeId: RECIPE_BREAKFAST_ID, servings: 1 }],
        },
      ]),
      fullTarget,
      dietary({ allergens: [allergen] }),
      recipes,
    );
    expect(violations.some((v) => v.type === 'allergen')).toBe(found);
  });

  it('supports allergen tag aliases and ignores non-allergen tags', () => {
    const recipes = [
      recipe({
        tags: ['contains:dairy', 'high-protein'],
      }),
    ];
    const violations = validateMealPlan(
      mealPlan([
        {
          date: DATE,
          meals: [{ slot: 'breakfast', recipeId: RECIPE_BREAKFAST_ID, servings: 1 }],
        },
      ]),
      fullTarget,
      dietary({ allergens: ['milk'] }),
      recipes,
    );
    expect(violations).toContainEqual(
      expect.objectContaining({
        type: 'allergen',
        allergen: 'milk',
        ingredient: 'tag:contains:dairy',
      }),
    );
  });

  it('flags excluded foods by whole-word match and does not match inside longer words', () => {
    const recipes = [
      recipe({
        ingredients: [
          { name: 'Mushrooms, sliced', quantity: 50, unit: 'g', grams: 50, category: 'produce' },
          { name: 'Peanuts', quantity: 20, unit: 'g', grams: 20, category: 'pantry' },
        ],
      }),
    ];
    const plan = mealPlan([
      {
        date: DATE,
        meals: [{ slot: 'breakfast', recipeId: RECIPE_BREAKFAST_ID, servings: 1 }],
      },
    ]);
    const violations = validateMealPlan(
      plan,
      fullTarget,
      dietary({ dislikes: ['mushroom', 'pea'] }),
      recipes,
    );
    expect(violations.filter((v) => v.type === 'excluded_food')).toEqual([
      {
        type: 'excluded_food',
        date: DATE,
        slot: 'breakfast',
        recipeId: RECIPE_BREAKFAST_ID,
        food: 'mushroom',
        ingredient: 'Mushrooms, sliced',
      },
    ]);
  });

  it('reports the same dislike only once per meal', () => {
    const recipes = [
      recipe({
        ingredients: [
          { name: 'Red onion', quantity: 50, unit: 'g', grams: 50, category: 'produce' },
          { name: 'Spring onions', quantity: 20, unit: 'g', grams: 20, category: 'produce' },
        ],
      }),
    ];
    const violations = validateMealPlan(
      mealPlan([
        {
          date: DATE,
          meals: [{ slot: 'breakfast', recipeId: RECIPE_BREAKFAST_ID, servings: 1 }],
        },
      ]),
      fullTarget,
      dietary({ dislikes: ['onion', 'onions'] }),
      recipes,
    );
    // 'onion' matches red onion; 'onions' matches spring onions (different dislike strings).
    expect(violations.filter((v) => v.type === 'excluded_food')).toHaveLength(2);
  });

  const patternCases: {
    pattern: DietaryPrefs['pattern'];
    ingredient: string;
    tags?: string[];
    violation: boolean;
  }[] = [
    { pattern: 'omnivore', ingredient: 'Beef mince', violation: false },
    { pattern: 'vegetarian', ingredient: 'Chicken breast', violation: true },
    { pattern: 'vegetarian', ingredient: 'Salmon fillet', violation: true },
    { pattern: 'vegetarian', ingredient: 'Milk', violation: false },
    { pattern: 'vegetarian', ingredient: 'Egg', violation: false },
    { pattern: 'vegetarian', ingredient: 'Lentils', tags: ['contains:meat'], violation: true },
    { pattern: 'vegan', ingredient: 'Milk', violation: true },
    { pattern: 'vegan', ingredient: 'Egg', violation: true },
    { pattern: 'vegan', ingredient: 'Honey', violation: true },
    { pattern: 'vegan', ingredient: 'Beef', violation: true },
    { pattern: 'vegan', ingredient: 'Peanut butter', violation: false },
    { pattern: 'vegan', ingredient: 'Coconut milk', violation: false },
    { pattern: 'vegan', ingredient: 'Tofu', violation: false },
    { pattern: 'pescatarian', ingredient: 'Beef', violation: true },
    { pattern: 'pescatarian', ingredient: 'Tuna', violation: false },
    { pattern: 'pescatarian', ingredient: 'Cheese', violation: false },
  ];

  it.each(patternCases)(
    '$pattern with "$ingredient"$tags -> violation $violation',
    ({ pattern, ingredient, tags, violation }) => {
      const recipes = [
        recipe({
          ingredients: [
            { name: ingredient, quantity: 100, unit: 'g', grams: 100, category: 'pantry' },
          ],
          tags: tags ?? [],
        }),
      ];
      const violations = validateMealPlan(
        mealPlan([
          {
            date: DATE,
            meals: [{ slot: 'breakfast', recipeId: RECIPE_BREAKFAST_ID, servings: 1 }],
          },
        ]),
        fullTarget,
        dietary({ pattern }),
        recipes,
      );
      expect(violations.some((v) => v.type === 'dietary_pattern')).toBe(violation);
    },
  );

  it('reports a dietary pattern violation with its source ingredient', () => {
    const recipes = [
      recipe({
        ingredients: [
          { name: 'Beef mince', quantity: 150, unit: 'g', grams: 150, category: 'meat_seafood' },
        ],
      }),
    ];
    const violations = validateMealPlan(
      mealPlan([
        {
          date: DATE,
          meals: [{ slot: 'breakfast', recipeId: RECIPE_BREAKFAST_ID, servings: 1 }],
        },
      ]),
      fullTarget,
      dietary({ pattern: 'vegetarian' }),
      recipes,
    );
    expect(violations).toContainEqual({
      type: 'dietary_pattern',
      date: DATE,
      slot: 'breakfast',
      recipeId: RECIPE_BREAKFAST_ID,
      pattern: 'vegetarian',
      ingredient: 'Beef mince',
    });
  });

  it('flags a long dinner on a weeknight but not at the weekend or at lunch', () => {
    const slowDinner = recipe({
      id: RECIPE_DINNER_ID,
      timeMin: 45,
      ingredients: [
        { name: 'Chicken breast', quantity: 150, unit: 'g', grams: 150, category: 'meat_seafood' },
      ],
      perServing: { energyKJ: 6000, proteinG: 100, carbsG: 0, fatG: 0, fibreG: 0 },
    });
    const target = { ...fullTarget, energyKJ: 6000, proteinG: 100 };
    const monday = validateMealPlan(
      mealPlan([
        {
          date: '2026-12-21',
          meals: [{ slot: 'dinner', recipeId: RECIPE_DINNER_ID, servings: 1 }],
        },
      ]),
      target,
      dietary({ maxWeeknightMinutes: 30 }),
      [slowDinner],
    );
    expect(typesOf(monday)).toEqual(['weeknight_time_limit']);
    expect(monday[0]).toEqual({
      type: 'weeknight_time_limit',
      date: '2026-12-21',
      slot: 'dinner',
      recipeId: RECIPE_DINNER_ID,
      timeMin: 45,
      limitMin: 30,
    });

    const saturday = validateMealPlan(
      mealPlan([
        {
          date: '2026-12-26',
          meals: [{ slot: 'dinner', recipeId: RECIPE_DINNER_ID, servings: 1 }],
        },
      ]),
      target,
      dietary({ maxWeeknightMinutes: 30 }),
      [slowDinner],
    );
    expect(saturday).toEqual([]);

    const longLunch = validateMealPlan(
      mealPlan([
        {
          date: '2026-12-21',
          meals: [
            {
              slot: 'lunch',
              recipeId: RECIPE_BREAKFAST_ID,
              servings: 1,
            },
          ],
        },
      ]),
      target,
      dietary({ maxWeeknightMinutes: 30 }),
      [{ ...slowDinner, id: RECIPE_BREAKFAST_ID }],
    );
    expect(longLunch).toEqual([]);
  });

  it('flags the same dinner twice in a week but allows different dinners and a new week', () => {
    const dinnerPlan = mealPlan([
      {
        date: '2026-12-21',
        meals: [{ slot: 'dinner', recipeId: RECIPE_DINNER_ID, servings: 1 }],
      },
      {
        date: '2026-12-22',
        meals: [{ slot: 'dinner', recipeId: RECIPE_DINNER_ID, servings: 1 }],
      },
      {
        date: '2026-12-28',
        meals: [{ slot: 'dinner', recipeId: RECIPE_DINNER_ID, servings: 1 }],
      },
    ]);
    const dinnerRecipes = [
      recipe({
        id: RECIPE_DINNER_ID,
        ingredients: [{ name: 'Rice', quantity: 80, unit: 'g', grams: 80, category: 'pantry' }],
        perServing: { energyKJ: 6000, proteinG: 100, carbsG: 0, fatG: 0, fibreG: 0 },
      }),
    ];
    const target = { ...fullTarget, energyKJ: 6000, proteinG: 100 };
    const violations = validateMealPlan(dinnerPlan, target, dietary(), dinnerRecipes);
    expect(violations).toEqual([
      {
        type: 'duplicate_dinner',
        date: '2026-12-22',
        recipeId: RECIPE_DINNER_ID,
        previousDate: '2026-12-21',
      },
    ]);

    const differentDinners = validateMealPlan(
      mealPlan([
        {
          date: '2026-12-21',
          meals: [{ slot: 'dinner', recipeId: RECIPE_DINNER_ID, servings: 1 }],
        },
        {
          date: '2026-12-22',
          meals: [{ slot: 'dinner', recipeId: RECIPE_DINNER_2_ID, servings: 1 }],
        },
      ]),
      target,
      dietary(),
      [dinnerRecipes[0]!, { ...dinnerRecipes[0]!, id: RECIPE_DINNER_2_ID }],
    );
    expect(differentDinners).toEqual([]);
  });

  it('rejects an invalid date in a meal plan', () => {
    const plan = mealPlan([
      {
        date: '2026-02-30',
        meals: [{ slot: 'breakfast', recipeId: RECIPE_BREAKFAST_ID, servings: 1 }],
      },
    ]);
    expect(() => validateMealPlan(plan, fullTarget, dietary(), basicRecipes)).toThrow(
      /not a valid calendar/,
    );
  });
});
