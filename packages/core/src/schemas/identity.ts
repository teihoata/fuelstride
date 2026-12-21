import { z } from 'zod';

import {
  Cents,
  IsoDateTime,
  LocalDate,
  NonEmptyString,
  PositiveNumber,
  Uuid,
} from './primitives.js';
import { SourceIdSchema, SportSchema } from './health.js';

export const SEXES = ['female', 'male', 'unspecified'] as const;
export const SexSchema = z.enum(SEXES);
export type Sex = z.infer<typeof SexSchema>;

export const ENERGY_UNITS = ['kJ', 'kcal'] as const;
export const EnergyUnitSchema = z.enum(ENERGY_UNITS);
export type EnergyUnit = z.infer<typeof EnergyUnitSchema>;

export const DIETARY_PATTERNS = ['omnivore', 'vegetarian', 'vegan', 'pescatarian'] as const;
export const DietaryPatternSchema = z.enum(DIETARY_PATTERNS);
export type DietaryPattern = z.infer<typeof DietaryPatternSchema>;

/**
 * The allergens declared by the Australia New Zealand Food Standards Code
 * (Standard 1.2.3), using the common labelling names.
 */
export const ALLERGENS = [
  'gluten',
  'crustaceans',
  'egg',
  'fish',
  'peanuts',
  'soybeans',
  'milk',
  'tree_nuts',
  'sesame',
  'lupin',
  'molluscs',
  'sulphites',
] as const;
export const AllergenSchema = z.enum(ALLERGENS);
export type Allergen = z.infer<typeof AllergenSchema>;

export const COOKING_SKILLS = ['basic', 'confident', 'advanced'] as const;
export const CookingSkillSchema = z.enum(COOKING_SKILLS);
export type CookingSkill = z.infer<typeof CookingSkillSchema>;

export const GOAL_KINDS = [
  'event',
  'weight',
  'performance',
  'general_fitness',
  'strength',
] as const;
export const GoalKindSchema = z.enum(GOAL_KINDS);
export type GoalKind = z.infer<typeof GoalKindSchema>;

export const GOAL_STATUSES = ['active', 'achieved', 'archived'] as const;
export const GoalStatusSchema = z.enum(GOAL_STATUSES);
export type GoalStatus = z.infer<typeof GoalStatusSchema>;

export const UserSchema = z.strictObject({
  id: Uuid,
  email: z.email(),
  createdAt: IsoDateTime,
});
export type User = z.infer<typeof UserSchema>;

export const DietaryPrefsSchema = z.strictObject({
  pattern: DietaryPatternSchema,
  allergens: z.array(AllergenSchema),
  dislikes: z.array(NonEmptyString),
  cookingSkill: CookingSkillSchema,
  maxWeeknightMinutes: z.int().min(1),
});
export type DietaryPrefs = z.infer<typeof DietaryPrefsSchema>;

export const ProfileSchema = z.strictObject({
  userId: Uuid,
  displayName: NonEmptyString.optional(),
  birthYear: z.int().min(1900).max(2100).optional(),
  sex: SexSchema.optional(),
  heightCm: PositiveNumber.optional(),
  weightKg: PositiveNumber.optional(),
  timeZone: NonEmptyString,
  locale: NonEmptyString,
  energyUnit: EnergyUnitSchema,
  dietary: DietaryPrefsSchema,
  householdSize: z.int().min(1),
  weeklyGroceryBudgetCents: Cents.optional(),
});
export type Profile = z.infer<typeof ProfileSchema>;

export const GoalSchema = z.strictObject({
  id: Uuid,
  userId: Uuid,
  kind: GoalKindSchema,
  title: NonEmptyString,
  sport: SportSchema.optional(),
  targetDate: LocalDate.optional(),
  targetValue: PositiveNumber.optional(),
  availability: z.strictObject({
    daysPerWeek: z.int().min(1).max(7),
    minutesPerDay: z.array(z.int().min(0).max(1440)).length(7),
  }),
  constraints: z.array(NonEmptyString),
  status: GoalStatusSchema,
});
export type Goal = z.infer<typeof GoalSchema>;

export const ConsentSchema = z.strictObject({
  userId: Uuid,
  aiProcessing: z.boolean(),
  aiSources: z.array(SourceIdSchema),
  grantedAt: IsoDateTime,
});
export type Consent = z.infer<typeof ConsentSchema>;
