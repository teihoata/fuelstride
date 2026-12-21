import type { Consent, DietaryPrefs, Goal, Profile, User } from '../schemas/identity.js';

export const userExample = {
  id: '01936c8e-1c2a-7000-8000-000000000001',
  email: 'alex.tane@example.test',
  createdAt: '2026-12-01T08:00:00Z',
} satisfies User;

export const dietaryPrefsExample = {
  pattern: 'omnivore',
  allergens: ['peanuts'],
  dislikes: ['coriander'],
  cookingSkill: 'confident',
  maxWeeknightMinutes: 30,
} satisfies DietaryPrefs;

export const profileExample = {
  userId: userExample.id,
  displayName: 'Alex Tane',
  birthYear: 1990,
  sex: 'unspecified',
  heightCm: 175,
  weightKg: 72.5,
  timeZone: 'Pacific/Auckland',
  locale: 'en-NZ',
  energyUnit: 'kJ',
  dietary: dietaryPrefsExample,
  householdSize: 2,
  weeklyGroceryBudgetCents: 18000,
} satisfies Profile;

export const goalExample = {
  id: '01936c8e-1c2a-7000-8000-000000000002',
  userId: userExample.id,
  kind: 'event',
  title: 'Auckland Half Marathon',
  sport: 'run',
  targetDate: '2027-04-18',
  availability: {
    daysPerWeek: 4,
    minutesPerDay: [45, 0, 60, 0, 45, 90, 0],
  },
  constraints: ['No running on Mondays'],
  status: 'active',
} satisfies Goal;

export const consentExample = {
  userId: userExample.id,
  aiProcessing: true,
  aiSources: ['apple_health', 'oura'],
  grantedAt: '2026-12-01T08:05:00Z',
} satisfies Consent;
