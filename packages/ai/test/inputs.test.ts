import type { Goal, Profile } from '@fuelstride/core';
import { describe, expect, it } from 'vitest';

import {
  buildMealPlanInput,
  buildTrainingPlanInput,
  sanitiseGoal,
  sanitiseProfile,
} from '../src/index.js';
import { fakePort, goal, profile, recipe, trainingSummary, USER_ID } from './fixtures.js';

describe('input builders', () => {
  it('builds training input from the policy-filtered port without name, email or exact birth date', async () => {
    const leaked = {
      ...profile,
      displayName: 'Alex Tane',
      email: 'alex.tane@example.test',
      birthDate: '1990-05-04',
    } as Profile;
    let requestedRange = { from: '', to: '' };
    const port = fakePort({
      getProfileAndGoal: () => Promise.resolve({ profile: leaked, goal }),
      getTrainingSummary: (range) => {
        requestedRange = range;
        return Promise.resolve(trainingSummary);
      },
    });
    const input = await buildTrainingPlanInput(port, { today: '2026-12-21' });
    expect(requestedRange).toEqual({ from: '2026-11-09', to: '2026-12-20' });
    expect(input).toMatchObject({
      userId: USER_ID,
      goalId: goal.id,
      today: '2026-12-21',
      startDate: '2026-12-21',
      weeks: 4,
      history: trainingSummary.dailyLoads,
      readiness: { status: 'insufficient_data' },
    });
    expect(input.profile.birthYear).toBe(1990);
    const serialised = JSON.stringify(input);
    expect(serialised).not.toContain('Alex Tane');
    expect(serialised).not.toContain('alex.tane@example.test');
    expect(serialised).not.toContain('1990-05-04');
    expect(serialised).not.toContain('displayName');
    expect(serialised).not.toContain('birthDate');
  });

  it('honours custom training dates, week count and history window', async () => {
    let requestedRange = { from: '', to: '' };
    const port = fakePort({
      getTrainingSummary: (range) => {
        requestedRange = range;
        return Promise.resolve(trainingSummary);
      },
    });
    const input = await buildTrainingPlanInput(port, {
      today: '2026-12-20',
      startDate: '2027-01-04',
      weeks: 6,
      historyDays: 14,
    });
    expect(input.today).toBe('2026-12-20');
    expect(input.startDate).toBe('2027-01-04');
    expect(input.weeks).toBe(6);
    expect(requestedRange).toEqual({ from: '2026-12-21', to: '2027-01-03' });
  });

  it('supports a zero-day history window', async () => {
    const input = await buildTrainingPlanInput(fakePort(), {
      today: '2026-12-21',
      historyDays: 0,
    });
    expect(input.history).toEqual(trainingSummary.dailyLoads);
  });

  it('rejects invalid training options and missing profile or goal', async () => {
    await expect(buildTrainingPlanInput(fakePort(), { today: '2026-02-30' })).rejects.toThrow(
      /options\.today/,
    );
    await expect(
      buildTrainingPlanInput(fakePort(), { today: '2026-12-21', startDate: '21/12/2026' }),
    ).rejects.toThrow(/options\.startDate/);
    await expect(
      buildTrainingPlanInput(fakePort(), { today: '2026-12-21', weeks: 0 }),
    ).rejects.toThrow(/options\.weeks/);
    await expect(
      buildTrainingPlanInput(fakePort(), { today: '2026-12-21', weeks: 1.5 }),
    ).rejects.toThrow(/options\.weeks/);
    await expect(
      buildTrainingPlanInput(fakePort(), { today: '2026-12-21', historyDays: -1 }),
    ).rejects.toThrow(/options\.historyDays/);
    await expect(
      buildTrainingPlanInput(fakePort(), { today: '2026-12-21', historyDays: 1.5 }),
    ).rejects.toThrow(/options\.historyDays/);
    await expect(
      buildTrainingPlanInput(
        fakePort({ getProfileAndGoal: () => Promise.resolve({ profile: null, goal }) }),
        { today: '2026-12-21' },
      ),
    ).rejects.toThrow('needs a profile');
    await expect(
      buildTrainingPlanInput(
        fakePort({ getProfileAndGoal: () => Promise.resolve({ profile, goal: null }) }),
        { today: '2026-12-21' },
      ),
    ).rejects.toThrow('needs a goal');
  });

  it('builds meal input for the week with targets and recipes and no personal details', async () => {
    const leaked = {
      ...profile,
      displayName: 'Alex Tane',
      email: 'alex.tane@example.test',
      birthDate: '1990-05-04',
    } as Profile;
    let requestedRange = { from: '', to: '' };
    const port = fakePort({
      getProfileAndGoal: () => Promise.resolve({ profile: leaked, goal }),
      getNutritionTargets: (range) => {
        requestedRange = range;
        return Promise.resolve([
          {
            date: '2026-12-21',
            dayType: 'easy',
            energyKJ: 7000,
            proteinG: 100,
            carbsG: 200,
            fatG: 50,
            fibreG: 20,
            fluidMl: 2500,
          },
        ]);
      },
      listRecipes: () => Promise.resolve([recipe]),
    });
    const input = await buildMealPlanInput(port, { weekStart: '2026-12-21' });
    expect(requestedRange).toEqual({ from: '2026-12-21', to: '2026-12-27' });
    expect(input.userId).toBe(USER_ID);
    expect(input.weekStart).toBe('2026-12-21');
    expect(input.targets).toHaveLength(1);
    expect(input.recipes).toHaveLength(1);
    expect(input.recipes[0]!.id).toBe(recipe.id);
    expect(input.goal?.id).toBe(goal.id);
    const serialised = JSON.stringify(input);
    expect(serialised).not.toContain('Alex Tane');
    expect(serialised).not.toContain('alex.tane@example.test');
    expect(serialised).not.toContain('1990-05-04');
    expect(serialised).not.toContain('displayName');
    expect(serialised).not.toContain('birthDate');
  });

  it('allows a meal plan without a goal and validates the week start and profile', async () => {
    const input = await buildMealPlanInput(
      fakePort({ getProfileAndGoal: () => Promise.resolve({ profile, goal: null }) }),
      { weekStart: '2026-12-21' },
    );
    expect(input.goal).toBeNull();
    await expect(buildMealPlanInput(fakePort(), { weekStart: '2026-12-32' })).rejects.toThrow(
      /options\.weekStart/,
    );
    await expect(
      buildMealPlanInput(
        fakePort({ getProfileAndGoal: () => Promise.resolve({ profile: null, goal: null }) }),
        { weekStart: '2026-12-21' },
      ),
    ).rejects.toThrow('needs a profile');
  });

  it('omits optional profile and goal fields when they are missing', () => {
    const minimalProfile: Profile = {
      userId: USER_ID,
      timeZone: 'Pacific/Auckland',
      locale: 'en-NZ',
      energyUnit: 'kJ',
      dietary: {
        pattern: 'vegan',
        allergens: [],
        dislikes: [],
        cookingSkill: 'basic',
        maxWeeknightMinutes: 20,
      },
      householdSize: 1,
    };
    const safeProfile = sanitiseProfile(minimalProfile);
    expect(safeProfile).not.toHaveProperty('sex');
    expect(safeProfile).not.toHaveProperty('birthYear');
    expect(safeProfile).not.toHaveProperty('heightCm');
    expect(safeProfile).not.toHaveProperty('weightKg');
    expect(safeProfile).not.toHaveProperty('weeklyGroceryBudgetCents');

    const minimalGoal: Goal = {
      id: goal.id,
      userId: USER_ID,
      kind: 'general_fitness',
      title: 'Keep moving',
      availability: { daysPerWeek: 2, minutesPerDay: [30, 0, 30, 0, 0, 0, 0] },
      constraints: [],
      status: 'active',
    };
    const safeGoal = sanitiseGoal(minimalGoal);
    expect(safeGoal).not.toHaveProperty('sport');
    expect(safeGoal).not.toHaveProperty('targetDate');
    expect(safeGoal).not.toHaveProperty('targetValue');
  });
});
