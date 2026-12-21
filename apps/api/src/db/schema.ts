import {
  SPORTS,
  type DietaryPrefs,
  type ErrorCode,
  type Ingredient,
  type MealPlan,
  type Nutrition,
  type ProposalCreator,
  type ProposalKind,
  type ProposalStatus,
  type RecipeOrigin,
  type SourceId,
} from '@fuelstride/core';
import { sql } from 'drizzle-orm';
import {
  boolean,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

const timestampColumns = {
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
};

export const users = pgTable('users', {
  id: uuid('id').primaryKey(),
  email: text('email').notNull().unique(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
});

export const profiles = pgTable('profiles', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  displayName: text('display_name'),
  birthYear: integer('birth_year'),
  sex: text('sex', { enum: ['female', 'male', 'unspecified'] }),
  heightCm: doublePrecision('height_cm'),
  weightKg: doublePrecision('weight_kg'),
  timeZone: text('time_zone').notNull().default('Pacific/Auckland'),
  locale: text('locale').notNull().default('en-NZ'),
  energyUnit: text('energy_unit', { enum: ['kJ', 'kcal'] })
    .notNull()
    .default('kJ'),
  dietary: jsonb('dietary').$type<DietaryPrefs>().notNull(),
  householdSize: integer('household_size').notNull().default(1),
  weeklyGroceryBudgetCents: integer('weekly_grocery_budget_cents'),
  ...timestampColumns,
});

export const goals = pgTable(
  'goals',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind', {
      enum: ['event', 'weight', 'performance', 'general_fitness', 'strength'],
    }).notNull(),
    title: text('title').notNull(),
    sport: text('sport', { enum: SPORTS }),
    targetDate: date('target_date', { mode: 'string' }),
    targetValue: doublePrecision('target_value'),
    availability: jsonb('availability')
      .$type<{ daysPerWeek: number; minutesPerDay: number[] }>()
      .notNull(),
    constraints: jsonb('constraints').$type<string[]>().notNull(),
    status: text('status', { enum: ['active', 'achieved', 'archived'] })
      .notNull()
      .default('active'),
    ...timestampColumns,
  },
  (table) => [index('goals_user_id_idx').on(table.userId)],
);

export const consents = pgTable('consents', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  aiProcessing: boolean('ai_processing').notNull().default(false),
  aiSources: jsonb('ai_sources')
    .$type<SourceId[]>()
    .notNull()
    .default(sql`'[]'::jsonb`),
  grantedAt: timestamp('granted_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
});

export const otpCodes = pgTable(
  'otp_codes',
  {
    id: uuid('id').primaryKey(),
    email: text('email').notNull(),
    codeHash: text('code_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'date' }).notNull(),
    attempts: integer('attempts').notNull().default(0),
    consumedAt: timestamp('consumed_at', { withTimezone: true, mode: 'date' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [index('otp_codes_email_created_idx').on(table.email, table.createdAt)],
);

export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    familyId: uuid('family_id').notNull(),
    tokenHash: text('token_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'date' }).notNull(),
    rotatedAt: timestamp('rotated_at', { withTimezone: true, mode: 'date' }),
    revokedAt: timestamp('revoked_at', { withTimezone: true, mode: 'date' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('refresh_tokens_token_hash_idx').on(table.tokenHash),
    index('refresh_tokens_family_idx').on(table.familyId),
    index('refresh_tokens_user_idx').on(table.userId),
  ],
);

export interface JobErrorRow {
  code: ErrorCode;
  message: string;
  details?: unknown;
}

export const jobs = pgTable(
  'jobs',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    payload: jsonb('payload').$type<unknown>().notNull(),
    status: text('status', { enum: ['queued', 'running', 'succeeded', 'failed'] })
      .notNull()
      .default('queued'),
    attempts: integer('attempts').notNull().default(0),
    maxAttempts: integer('max_attempts').notNull().default(3),
    runAt: timestamp('run_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    startedAt: timestamp('started_at', { withTimezone: true, mode: 'date' }),
    finishedAt: timestamp('finished_at', { withTimezone: true, mode: 'date' }),
    error: jsonb('error').$type<JobErrorRow>(),
    result: jsonb('result').$type<unknown>(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [index('jobs_status_run_at_idx').on(table.status, table.runAt)],
);

export const recipes = pgTable('recipes', {
  id: uuid('id').primaryKey(),
  title: text('title').notNull(),
  servings: integer('servings').notNull(),
  timeMin: doublePrecision('time_min').notNull(),
  ingredients: jsonb('ingredients').$type<Ingredient[]>().notNull(),
  steps: jsonb('steps').$type<string[]>().notNull(),
  perServing: jsonb('per_serving').$type<Nutrition>().notNull(),
  tags: jsonb('tags').$type<string[]>().notNull(),
  origin: text('origin', { enum: ['ai', 'library', 'user'] })
    .$type<RecipeOrigin>()
    .notNull()
    .default('library'),
  ...timestampColumns,
});

export const mealPlans = pgTable(
  'meal_plans',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    weekStart: date('week_start', { mode: 'string' }).notNull(),
    status: text('status', { enum: ['proposed', 'active', 'archived'] })
      .notNull()
      .default('proposed'),
    days: jsonb('days').$type<MealPlan['days']>().notNull(),
    ...timestampColumns,
  },
  (table) => [
    index('meal_plans_user_status_idx').on(table.userId, table.status),
    uniqueIndex('meal_plans_one_active_per_user_idx')
      .on(table.userId)
      .where(sql`status = 'active'`),
  ],
);

export const proposals = pgTable(
  'proposals',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind', {
      enum: ['training_plan', 'meal_plan', 'grocery_list', 'plan_adjustment'],
    })
      .$type<ProposalKind>()
      .notNull(),
    payload: jsonb('payload').$type<unknown>().notNull(),
    summary: text('summary').notNull(),
    status: text('status', { enum: ['pending', 'accepted', 'rejected'] })
      .$type<ProposalStatus>()
      .notNull()
      .default('pending'),
    createdBy: text('created_by', { enum: ['coach', 'generator'] })
      .$type<ProposalCreator>()
      .notNull(),
    ...timestampColumns,
  },
  (table) => [
    index('proposals_user_kind_status_idx').on(table.userId, table.kind, table.status),
    index('proposals_user_created_idx').on(table.userId, table.createdAt),
  ],
);

export const schema = {
  users,
  profiles,
  goals,
  consents,
  otpCodes,
  refreshTokens,
  jobs,
  recipes,
  mealPlans,
  proposals,
};

export type UserRow = typeof users.$inferSelect;
export type ProfileRow = typeof profiles.$inferSelect;
export type GoalRow = typeof goals.$inferSelect;
export type ConsentRow = typeof consents.$inferSelect;
export type OtpCodeRow = typeof otpCodes.$inferSelect;
export type RefreshTokenRow = typeof refreshTokens.$inferSelect;
export type JobRow = typeof jobs.$inferSelect;
export type RecipeRow = typeof recipes.$inferSelect;
export type MealPlanRow = typeof mealPlans.$inferSelect;
export type ProposalRow = typeof proposals.$inferSelect;
