import { describe, expect, it } from 'vitest';

import {
  ALLERGENS,
  AllergenSchema,
  COOKING_SKILLS,
  ConsentSchema,
  CookingSkillSchema,
  DIETARY_PATTERNS,
  DietaryPatternSchema,
  DietaryPrefsSchema,
  ENERGY_UNITS,
  EnergyUnitSchema,
  GOAL_KINDS,
  GOAL_STATUSES,
  GoalKindSchema,
  GoalSchema,
  GoalStatusSchema,
  ProfileSchema,
  SEXES,
  SexSchema,
  UserSchema,
} from '../src/schemas/identity.js';
import {
  consentExample,
  dietaryPrefsExample,
  goalExample,
  profileExample,
  userExample,
} from '../src/examples/identity.js';
import { accepts, rejects } from './helpers.js';

describe('identity enums', () => {
  it('exports the documented values as arrays', () => {
    expect([...SEXES]).toEqual(['female', 'male', 'unspecified']);
    expect([...ENERGY_UNITS]).toEqual(['kJ', 'kcal']);
    expect([...DIETARY_PATTERNS]).toEqual(['omnivore', 'vegetarian', 'vegan', 'pescatarian']);
    expect([...ALLERGENS]).toContain('peanuts');
    expect([...ALLERGENS]).toContain('gluten');
    expect([...COOKING_SKILLS]).toEqual(['basic', 'confident', 'advanced']);
    expect([...GOAL_KINDS]).toEqual([
      'event',
      'weight',
      'performance',
      'general_fitness',
      'strength',
    ]);
    expect([...GOAL_STATUSES]).toEqual(['active', 'achieved', 'archived']);
  });

  it('accepts every listed value and rejects unknown values', () => {
    for (const value of SEXES) accepts(SexSchema, value);
    rejects(SexSchema, 'robot');
    for (const value of ENERGY_UNITS) accepts(EnergyUnitSchema, value);
    rejects(EnergyUnitSchema, 'cal');
    for (const value of DIETARY_PATTERNS) accepts(DietaryPatternSchema, value);
    rejects(DietaryPatternSchema, 'kosher');
    for (const value of ALLERGENS) accepts(AllergenSchema, value);
    rejects(AllergenSchema, 'pollen');
    for (const value of COOKING_SKILLS) accepts(CookingSkillSchema, value);
    rejects(CookingSkillSchema, 'chef');
    for (const value of GOAL_KINDS) accepts(GoalKindSchema, value);
    rejects(GoalKindSchema, 'eventual');
    for (const value of GOAL_STATUSES) accepts(GoalStatusSchema, value);
    rejects(GoalStatusSchema, 'paused');
  });
});

describe('UserSchema', () => {
  it('accepts the example', () => {
    accepts(UserSchema, userExample);
  });

  it('rejects bad identity fields and extra fields', () => {
    rejects(UserSchema, { ...userExample, email: 'not-an-email' });
    rejects(UserSchema, { ...userExample, id: '550e8400-e29b-41d4-a716-446655440000' });
    rejects(UserSchema, { ...userExample, createdAt: '2026-12-01 08:00' });
    rejects(UserSchema, { ...userExample, nickname: 'Alex' });
    rejects(UserSchema, { id: userExample.id, email: userExample.email });
  });
});

describe('DietaryPrefsSchema', () => {
  it('accepts the example', () => {
    accepts(DietaryPrefsSchema, dietaryPrefsExample);
  });

  it('rejects unknown patterns, allergens and bad numbers', () => {
    rejects(DietaryPrefsSchema, { ...dietaryPrefsExample, pattern: 'kosher' });
    rejects(DietaryPrefsSchema, { ...dietaryPrefsExample, allergens: ['pollen'] });
    rejects(DietaryPrefsSchema, { ...dietaryPrefsExample, dislikes: [''] });
    rejects(DietaryPrefsSchema, { ...dietaryPrefsExample, maxWeeknightMinutes: 0 });
    rejects(DietaryPrefsSchema, { ...dietaryPrefsExample, maxWeeknightMinutes: 12.5 });
    rejects(DietaryPrefsSchema, { ...dietaryPrefsExample, extra: true });
  });
});

describe('ProfileSchema', () => {
  it('accepts the example', () => {
    accepts(ProfileSchema, profileExample);
  });

  it('rejects out-of-range measurements and unknown nested values', () => {
    rejects(ProfileSchema, { ...profileExample, birthYear: 1899 });
    rejects(ProfileSchema, { ...profileExample, birthYear: 2101 });
    rejects(ProfileSchema, { ...profileExample, householdSize: 0 });
    rejects(ProfileSchema, { ...profileExample, heightCm: 0 });
    rejects(ProfileSchema, { ...profileExample, weightKg: -70 });
    rejects(ProfileSchema, { ...profileExample, energyUnit: 'cal' });
    rejects(ProfileSchema, { ...profileExample, weeklyGroceryBudgetCents: -1 });
    rejects(ProfileSchema, { ...profileExample, timeZone: '' });
    rejects(ProfileSchema, { ...profileExample, userId: 'not-a-uuid' });
    rejects(ProfileSchema, { ...profileExample, extra: true });
    rejects(ProfileSchema, { ...profileExample, dietary: { ...dietaryPrefsExample, cook: 1 } });
  });
});

describe('GoalSchema', () => {
  it('accepts the example and a weight goal with a target value', () => {
    accepts(GoalSchema, goalExample);
    accepts(GoalSchema, {
      ...goalExample,
      kind: 'weight',
      targetValue: 70,
      sport: undefined,
    });
  });

  it('rejects invalid availability, dates and enums', () => {
    rejects(GoalSchema, { ...goalExample, kind: 'eventual' });
    rejects(GoalSchema, { ...goalExample, status: 'paused' });
    rejects(GoalSchema, { ...goalExample, sport: 'quidditch' });
    rejects(GoalSchema, { ...goalExample, targetDate: '2027-02-30' });
    rejects(GoalSchema, { ...goalExample, targetValue: 0 });
    rejects(GoalSchema, { ...goalExample, title: '' });
    rejects(GoalSchema, { ...goalExample, constraints: [''] });
    rejects(GoalSchema, {
      ...goalExample,
      availability: { ...goalExample.availability, daysPerWeek: 0 },
    });
    rejects(GoalSchema, {
      ...goalExample,
      availability: { ...goalExample.availability, daysPerWeek: 8 },
    });
    rejects(GoalSchema, {
      ...goalExample,
      availability: { ...goalExample.availability, minutesPerDay: [45, 0, 60] },
    });
    rejects(GoalSchema, {
      ...goalExample,
      availability: { ...goalExample.availability, minutesPerDay: [1441, 0, 0, 0, 0, 0, 0] },
    });
    rejects(GoalSchema, { ...goalExample, extra: true });
  });
});

describe('ConsentSchema', () => {
  it('accepts the example', () => {
    accepts(ConsentSchema, consentExample);
  });

  it('rejects unknown sources and wrong field types', () => {
    rejects(ConsentSchema, { ...consentExample, aiProcessing: 'yes' });
    rejects(ConsentSchema, { ...consentExample, aiSources: ['fitbit'] });
    rejects(ConsentSchema, { ...consentExample, grantedAt: '2026-12-01' });
    rejects(ConsentSchema, { userId: consentExample.userId, aiProcessing: true });
    rejects(ConsentSchema, { ...consentExample, extra: true });
  });
});
