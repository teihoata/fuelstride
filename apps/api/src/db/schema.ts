import type { CoachContentBlock } from '@fuelstride/ai';
import { PROVIDER_IDS } from '@fuelstride/connectors';
import {
  AISLES,
  METRIC_TYPES,
  PRICE_ORIGINS,
  QUANTITY_UNITS,
  RETAILERS,
  UNIT_PRICE_BASES,
  PLANNED_WORKOUT_STATUSES,
  SOURCE_IDS,
  SPORTS,
  TRAINING_PLAN_STATUSES,
  WORKOUT_INTENSITIES,
  type AccessTokenScope,
  type AiProvider,
  type DietaryPrefs,
  type ErrorCode,
  type Ingredient,
  type MealPlan,
  type Nutrition,
  type PlannedWorkout,
  type ProposalCreator,
  type ProposalKind,
  type ProposalStatus,
  type RecipeOrigin,
  type SourceId,
  type Sport,
  type TrainingPlanStatus,
  type WorkoutIntensity,
  type WorkoutStep,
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
  primaryKey,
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
  /** Google's stable account id, set once a person has signed in with Google. */
  googleSub: text('google_sub').unique(),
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

/** One encrypted personal AI provider key per person. */
export const personalAiKeys = pgTable('personal_ai_keys', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  provider: text('provider', { enum: ['anthropic', 'gemini'] })
    .$type<AiProvider>()
    .notNull(),
  /** Id of the key that encrypted the API key, retained so keys can be rotated. */
  tokenKeyId: text('token_key_id').notNull(),
  /** AES-256-GCM encrypted API key; the plaintext key is never stored. */
  encryptedApiKey: text('encrypted_api_key').notNull(),
  /** Last four characters only, safe to show back to the person. */
  keyHint: text('key_hint').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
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

export const accessTokens = pgTable(
  'access_tokens',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    /** SHA-256 hash of the secret shown once at creation; the secret is never stored. */
    tokenHash: text('token_hash').notNull(),
    scopes: jsonb('scopes').$type<AccessTokenScope[]>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true, mode: 'date' }),
  },
  (table) => [
    uniqueIndex('access_tokens_token_hash_idx').on(table.tokenHash),
    index('access_tokens_user_id_idx').on(table.userId),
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

export interface PlanWeekMetaRow {
  index: number;
  focus: string;
  plannedLoad: number;
}

export const trainingPlans = pgTable(
  'training_plans',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    goalId: uuid('goal_id')
      .notNull()
      .references(() => goals.id, { onDelete: 'cascade' }),
    status: text('status', { enum: TRAINING_PLAN_STATUSES })
      .$type<TrainingPlanStatus>()
      .notNull()
      .default('proposed'),
    startDate: date('start_date', { mode: 'string' }).notNull(),
    rationale: text('rationale').notNull(),
    generatedByModel: text('generated_by_model').notNull(),
    generatedByAt: timestamp('generated_by_at', { withTimezone: true, mode: 'date' }).notNull(),
    weeks: jsonb('weeks').$type<PlanWeekMetaRow[]>().notNull(),
    ...timestampColumns,
  },
  (table) => [
    index('training_plans_user_status_idx').on(table.userId, table.status),
    uniqueIndex('training_plans_one_active_per_user_idx')
      .on(table.userId)
      .where(sql`status = 'active'`),
  ],
);

export const plannedWorkouts = pgTable(
  'planned_workouts',
  {
    id: uuid('id').primaryKey(),
    planId: uuid('plan_id')
      .notNull()
      .references(() => trainingPlans.id, { onDelete: 'cascade' }),
    weekPosition: integer('week_position').notNull(),
    dayPosition: integer('day_position').notNull(),
    date: date('date', { mode: 'string' }).notNull(),
    sport: text('sport', { enum: SPORTS }).$type<Sport>().notNull(),
    title: text('title').notNull(),
    purpose: text('purpose').notNull(),
    durationMin: doublePrecision('duration_min').notNull(),
    intensity: text('intensity', { enum: WORKOUT_INTENSITIES }).$type<WorkoutIntensity>().notNull(),
    steps: jsonb('steps').$type<WorkoutStep[]>().notNull(),
    status: text('status', { enum: PLANNED_WORKOUT_STATUSES })
      .$type<PlannedWorkout['status']>()
      .notNull()
      .default('planned'),
    completedWorkoutId: uuid('completed_workout_id'),
    /** The day the session was last moved from, so the move can be undone. */
    movedFrom: date('moved_from', { mode: 'string' }),
    ...timestampColumns,
  },
  (table) => [
    index('planned_workouts_plan_date_idx').on(table.planId, table.date),
    index('planned_workouts_plan_position_idx').on(
      table.planId,
      table.weekPosition,
      table.dayPosition,
    ),
    index('planned_workouts_completed_workout_idx').on(table.completedWorkoutId),
  ],
);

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
    // Active means accepted and not replaced: this week's plan and next week's can both be.
    uniqueIndex('meal_plans_one_active_per_week_idx')
      .on(table.userId, table.weekStart)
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

export const workouts = pgTable(
  'workouts',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    source: text('source', { enum: SOURCE_IDS }).notNull(),
    sourceRecordId: text('source_record_id').notNull(),
    originApp: text('origin_app'),
    originDevice: text('origin_device'),
    sport: text('sport', { enum: SPORTS }).notNull(),
    startTime: timestamp('start_time', { withTimezone: true, mode: 'date' }).notNull(),
    endTime: timestamp('end_time', { withTimezone: true, mode: 'date' }).notNull(),
    durationS: doublePrecision('duration_s').notNull(),
    movingS: doublePrecision('moving_s'),
    distanceM: doublePrecision('distance_m'),
    elevationGainM: doublePrecision('elevation_gain_m'),
    energyKJ: doublePrecision('energy_kj'),
    avgHr: doublePrecision('avg_hr'),
    maxHr: doublePrecision('max_hr'),
    avgPowerW: doublePrecision('avg_power_w'),
    normPowerW: doublePrecision('norm_power_w'),
    avgCadence: doublePrecision('avg_cadence'),
    hrZoneSeconds: jsonb('hr_zone_seconds').$type<number[]>(),
    rpe: integer('rpe'),
    load: doublePrecision('load'),
    notes: text('notes'),
    ...timestampColumns,
  },
  (table) => [
    uniqueIndex('workouts_user_source_record_idx').on(
      table.userId,
      table.source,
      table.sourceRecordId,
    ),
    index('workouts_user_start_time_idx').on(table.userId, table.startTime),
    index('workouts_user_source_start_time_idx').on(table.userId, table.source, table.startTime),
  ],
);

export const metricSamples = pgTable(
  'metric_samples',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    source: text('source', { enum: SOURCE_IDS }).notNull(),
    sourceRecordId: text('source_record_id').notNull(),
    type: text('type', { enum: METRIC_TYPES }).notNull(),
    value: doublePrecision('value').notNull(),
    startTime: timestamp('start_time', { withTimezone: true, mode: 'date' }).notNull(),
    endTime: timestamp('end_time', { withTimezone: true, mode: 'date' }).notNull(),
    ...timestampColumns,
  },
  (table) => [
    uniqueIndex('metric_samples_user_source_record_idx').on(
      table.userId,
      table.source,
      table.sourceRecordId,
    ),
    index('metric_samples_user_start_time_idx').on(table.userId, table.startTime),
    index('metric_samples_user_type_start_time_idx').on(table.userId, table.type, table.startTime),
    index('metric_samples_user_source_start_time_idx').on(
      table.userId,
      table.source,
      table.startTime,
    ),
  ],
);

export interface SleepStagesRow {
  awake: number;
  light: number;
  deep: number;
  rem: number;
}

export const sleepSessions = pgTable(
  'sleep_sessions',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    source: text('source', { enum: SOURCE_IDS }).notNull(),
    sourceRecordId: text('source_record_id').notNull(),
    startTime: timestamp('start_time', { withTimezone: true, mode: 'date' }).notNull(),
    endTime: timestamp('end_time', { withTimezone: true, mode: 'date' }).notNull(),
    stagesS: jsonb('stages_s').$type<SleepStagesRow>(),
    efficiencyPct: doublePrecision('efficiency_pct'),
    ...timestampColumns,
  },
  (table) => [
    uniqueIndex('sleep_sessions_user_source_record_idx').on(
      table.userId,
      table.source,
      table.sourceRecordId,
    ),
    index('sleep_sessions_user_start_time_idx').on(table.userId, table.startTime),
    index('sleep_sessions_user_end_time_idx').on(table.userId, table.endTime),
    index('sleep_sessions_user_source_end_time_idx').on(table.userId, table.source, table.endTime),
  ],
);

export const ingestIdempotencyKeys = pgTable(
  'ingest_idempotency_keys',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    idempotencyKey: text('idempotency_key').notNull(),
    requestHash: text('request_hash').notNull(),
    response: jsonb('response')
      .$type<{ workouts: number; samples: number; sleep: number }>()
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('ingest_idempotency_keys_user_key_idx').on(table.userId, table.idempotencyKey),
    index('ingest_idempotency_keys_user_created_idx').on(table.userId, table.createdAt),
  ],
);

export const coachThreads = pgTable(
  'coach_threads',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    ...timestampColumns,
  },
  (table) => [index('coach_threads_user_id_idx').on(table.userId, table.id)],
);

/**
 * One stored conversation message. Visible rows are the messages returned by the API; hidden rows
 * are tool-call and tool-result turns kept so the full content blocks can be replayed to the model.
 */
export const coachMessages = pgTable(
  'coach_messages',
  {
    id: uuid('id').primaryKey(),
    threadId: uuid('thread_id')
      .notNull()
      .references(() => coachThreads.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    role: text('role', { enum: ['user', 'assistant'] }).notNull(),
    content: text('content').notNull(),
    blocks: jsonb('blocks').$type<CoachContentBlock[]>().notNull(),
    visible: boolean('visible').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('coach_messages_thread_position_idx').on(table.threadId, table.position),
    index('coach_messages_user_created_idx').on(table.userId, table.createdAt),
  ],
);

/** Per-user local-day count of coach messages sent, including failed or disconnected turns. */
export const coachMessageUsage = pgTable(
  'coach_message_usage',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    localDate: date('local_date', { mode: 'string' }).notNull(),
    count: integer('count').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.localDate] })],
);

export const groceryLists = pgTable(
  'grocery_lists',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    mealPlanId: uuid('meal_plan_id'),
    title: text('title').notNull(),
    retailer: text('retailer', { enum: RETAILERS }),
    ...timestampColumns,
  },
  (table) => [index('grocery_lists_user_id_idx').on(table.userId)],
);

export const groceryItems = pgTable(
  'grocery_items',
  {
    id: uuid('id').primaryKey(),
    listId: uuid('list_id')
      .notNull()
      .references(() => groceryLists.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    name: text('name').notNull(),
    quantity: doublePrecision('quantity').notNull(),
    unit: text('unit', { enum: QUANTITY_UNITS }).notNull(),
    grams: doublePrecision('grams'),
    aisle: text('aisle', { enum: AISLES }).notNull(),
    checked: boolean('checked').notNull().default(false),
    fromRecipeIds: jsonb('from_recipe_ids')
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    version: integer('version').notNull().default(1),
    ...timestampColumns,
  },
  (table) => [index('grocery_items_list_id_idx').on(table.listId)],
);

export const pantryItems = pgTable(
  'pantry_items',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    quantity: doublePrecision('quantity').notNull(),
    unit: text('unit', { enum: QUANTITY_UNITS }).notNull(),
    expiresOn: date('expires_on', { mode: 'string' }),
    ...timestampColumns,
  },
  (table) => [index('pantry_items_user_id_idx').on(table.userId)],
);

export const priceObservations = pgTable(
  'price_observations',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    brand: text('brand'),
    barcode: text('barcode'),
    retailer: text('retailer', { enum: RETAILERS }).notNull(),
    storeName: text('store_name'),
    packSize: doublePrecision('pack_size').notNull(),
    packUnit: text('pack_unit').notNull(),
    priceCents: integer('price_cents').notNull(),
    unitPriceCents: integer('unit_price_cents').notNull(),
    unitPriceBasis: text('unit_price_basis', { enum: UNIT_PRICE_BASES }).notNull(),
    memberPriceCents: integer('member_price_cents'),
    multiBuy: jsonb('multi_buy').$type<{ quantity: number; totalCents: number }>(),
    isSpecial: boolean('is_special').notNull().default(false),
    validFrom: date('valid_from', { mode: 'string' }),
    validTo: date('valid_to', { mode: 'string' }),
    observedAt: timestamp('observed_at', { withTimezone: true, mode: 'date' }).notNull(),
    origin: text('origin', { enum: PRICE_ORIGINS }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [
    index('price_observations_user_id_idx').on(table.userId),
    index('price_observations_name_idx').on(table.name),
  ],
);

export const nationalAveragePrices = pgTable(
  'national_average_prices',
  {
    id: uuid('id').primaryKey(),
    name: text('name').notNull(),
    unitPriceCents: integer('unit_price_cents').notNull(),
    unitPriceBasis: text('unit_price_basis', { enum: UNIT_PRICE_BASES }).notNull(),
    observedAt: timestamp('observed_at', { withTimezone: true, mode: 'date' }),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('national_average_prices_name_basis_idx').on(table.name, table.unitPriceBasis),
  ],
);

/** Temporary receipt upload staging row. Deleted as soon as the receipt has been read. */
export const receiptScans = pgTable(
  'receipt_scans',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    jobId: uuid('job_id'),
    mediaType: text('media_type', {
      enum: ['image/jpeg', 'image/png', 'image/webp'],
    }).notNull(),
    imageBase64: text('image_base64').notNull(),
    retailer: text('retailer', { enum: RETAILERS }),
    storeName: text('store_name'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [index('receipt_scans_user_id_idx').on(table.userId)],
);

export const CONNECTION_ROW_STATUSES = [
  'connected',
  'disconnected',
  'error',
  'needs_reauth',
] as const;
export type ConnectionRowStatus = (typeof CONNECTION_ROW_STATUSES)[number];

export const connections = pgTable(
  'connections',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    provider: text('provider', { enum: PROVIDER_IDS }).notNull(),
    status: text('status', { enum: CONNECTION_ROW_STATUSES }).notNull().default('connected'),
    /** Provider-side account identifier, used to route webhooks. Not a secret. */
    providerUserId: text('provider_user_id'),
    /** Id of the key that encrypted the token blob, retained so keys can be rotated. */
    tokenKeyId: text('token_key_id').notNull(),
    /** AES-256-GCM encrypted OAuth token set; plaintext tokens are never stored. */
    encryptedTokens: text('encrypted_tokens').notNull(),
    /** Opaque adapter cursor for the next `fetchSince` call. */
    cursor: text('cursor'),
    connectedAt: timestamp('connected_at', { withTimezone: true, mode: 'date' }).notNull(),
    lastSyncedAt: timestamp('last_synced_at', { withTimezone: true, mode: 'date' }),
    /** When the server next syncs this connection itself (personal key providers only). */
    nextSyncAt: timestamp('next_sync_at', { withTimezone: true, mode: 'date' }),
    /** Scheduled syncs that have failed in a row, for backoff. */
    syncFailures: integer('sync_failures').notNull().default(0),
    ...timestampColumns,
  },
  (table) => [
    uniqueIndex('connections_user_provider_idx').on(table.userId, table.provider),
    index('connections_provider_user_idx').on(table.provider, table.providerUserId),
  ],
);

export const oauthStates = pgTable(
  'oauth_states',
  {
    id: uuid('id').primaryKey(),
    /** SHA-256 of the OAuth state value; the state itself is never stored. */
    stateHash: text('state_hash').notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    provider: text('provider', { enum: PROVIDER_IDS }).notNull(),
    tokenKeyId: text('token_key_id').notNull(),
    /** AES-256-GCM encrypted PKCE code verifier. */
    encryptedCodeVerifier: text('encrypted_code_verifier').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'date' }).notNull(),
    consumedAt: timestamp('consumed_at', { withTimezone: true, mode: 'date' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('oauth_states_state_hash_idx').on(table.stateHash),
    index('oauth_states_user_provider_idx').on(table.userId, table.provider),
  ],
);

/** One Google sign-in in progress. Only hashes of the state and one-time code are stored. */
export const googleSignInAttempts = pgTable(
  'google_sign_in_attempts',
  {
    id: uuid('id').primaryKey(),
    stateHash: text('state_hash').notNull(),
    /** The app's PKCE challenge, which its verifier must match at the end. */
    codeChallenge: text('code_challenge').notNull(),
    tokenKeyId: text('token_key_id').notNull(),
    /** AES-256-GCM encrypted PKCE verifier for the exchange with Google. */
    encryptedCodeVerifier: text('encrypted_code_verifier').notNull(),
    nonce: text('nonce').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'date' }).notNull(),
    stateConsumedAt: timestamp('state_consumed_at', { withTimezone: true, mode: 'date' }),
    codeHash: text('code_hash'),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
    codeExpiresAt: timestamp('code_expires_at', { withTimezone: true, mode: 'date' }),
    codeConsumedAt: timestamp('code_consumed_at', { withTimezone: true, mode: 'date' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('google_sign_in_attempts_state_hash_idx').on(table.stateHash),
    uniqueIndex('google_sign_in_attempts_code_hash_idx').on(table.codeHash),
  ],
);

export const schema = {
  googleSignInAttempts,
  users,
  profiles,
  goals,
  consents,
  personalAiKeys,
  otpCodes,
  refreshTokens,
  accessTokens,
  jobs,
  recipes,
  trainingPlans,
  plannedWorkouts,
  mealPlans,
  proposals,
  coachThreads,
  coachMessages,
  coachMessageUsage,
  workouts,
  metricSamples,
  sleepSessions,
  ingestIdempotencyKeys,
  groceryLists,
  groceryItems,
  pantryItems,
  priceObservations,
  nationalAveragePrices,
  receiptScans,
  connections,
  oauthStates,
};

export type UserRow = typeof users.$inferSelect;
export type ProfileRow = typeof profiles.$inferSelect;
export type GoalRow = typeof goals.$inferSelect;
export type ConsentRow = typeof consents.$inferSelect;
export type PersonalAiKeyRow = typeof personalAiKeys.$inferSelect;
export type OtpCodeRow = typeof otpCodes.$inferSelect;
export type RefreshTokenRow = typeof refreshTokens.$inferSelect;
export type AccessTokenRow = typeof accessTokens.$inferSelect;
export type JobRow = typeof jobs.$inferSelect;
export type RecipeRow = typeof recipes.$inferSelect;
export type TrainingPlanRow = typeof trainingPlans.$inferSelect;
export type PlannedWorkoutRow = typeof plannedWorkouts.$inferSelect;
export type MealPlanRow = typeof mealPlans.$inferSelect;
export type ProposalRow = typeof proposals.$inferSelect;
export type CoachThreadRow = typeof coachThreads.$inferSelect;
export type CoachMessageRow = typeof coachMessages.$inferSelect;
export type CoachMessageUsageRow = typeof coachMessageUsage.$inferSelect;
export type WorkoutRow = typeof workouts.$inferSelect;
export type MetricSampleRow = typeof metricSamples.$inferSelect;
export type SleepSessionRow = typeof sleepSessions.$inferSelect;
export type IngestIdempotencyKeyRow = typeof ingestIdempotencyKeys.$inferSelect;
export type GroceryListRow = typeof groceryLists.$inferSelect;
export type GroceryItemRow = typeof groceryItems.$inferSelect;
export type PantryItemRow = typeof pantryItems.$inferSelect;
export type PriceObservationRow = typeof priceObservations.$inferSelect;
export type NationalAveragePriceRow = typeof nationalAveragePrices.$inferSelect;
export type ReceiptScanRow = typeof receiptScans.$inferSelect;
export type ConnectionRow = typeof connections.$inferSelect;
export type OauthStateRow = typeof oauthStates.$inferSelect;
