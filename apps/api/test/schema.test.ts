import { getTableConfig } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';

import { schema } from '../src/db/schema.js';

describe('database schema', () => {
  it('declares every table with its foreign keys and indexes', () => {
    const tableConfigs = Object.values(schema).map((table) => getTableConfig(table));
    expect(tableConfigs.map((config) => config.name).sort()).toEqual([
      'access_tokens',
      'coach_message_usage',
      'coach_messages',
      'coach_threads',
      'connections',
      'consents',
      'goals',
      'google_sign_in_attempts',
      'grocery_items',
      'grocery_lists',
      'ingest_idempotency_keys',
      'jobs',
      'meal_plans',
      'metric_samples',
      'national_average_prices',
      'oauth_states',
      'otp_codes',
      'pantry_items',
      'personal_ai_keys',
      'planned_workouts',
      'price_observations',
      'profiles',
      'proposals',
      'receipt_scans',
      'recipes',
      'refresh_tokens',
      'sleep_sessions',
      'training_plans',
      'users',
      'workouts',
    ]);

    const connectionTable = getTableConfig(schema.connections);
    expect(connectionTable.foreignKeys).toHaveLength(1);
    expect(connectionTable.indexes.map((index) => index.config.name)).toEqual(
      expect.arrayContaining(['connections_user_provider_idx', 'connections_provider_user_idx']),
    );
    expect(
      connectionTable.indexes.find((index) => index.config.name === 'connections_user_provider_idx')
        ?.config.unique,
    ).toBe(true);

    const oauthStateTable = getTableConfig(schema.oauthStates);
    expect(oauthStateTable.foreignKeys).toHaveLength(1);
    expect(
      oauthStateTable.indexes.find((index) => index.config.name === 'oauth_states_state_hash_idx')
        ?.config.unique,
    ).toBe(true);

    const goals = getTableConfig(schema.goals);
    expect(goals.foreignKeys).toHaveLength(1);
    expect(goals.indexes.map((index) => index.config.name)).toContain('goals_user_id_idx');

    const mealPlans = getTableConfig(schema.mealPlans);
    expect(mealPlans.foreignKeys).toHaveLength(1);
    expect(mealPlans.indexes.map((index) => index.config.name)).toEqual(
      expect.arrayContaining(['meal_plans_user_status_idx', 'meal_plans_one_active_per_week_idx']),
    );

    const proposals = getTableConfig(schema.proposals);
    expect(proposals.foreignKeys).toHaveLength(1);
    expect(proposals.indexes.map((index) => index.config.name)).toEqual([
      'proposals_user_kind_status_idx',
      'proposals_user_created_idx',
    ]);

    const recipes = getTableConfig(schema.recipes);
    expect(recipes.columns.map((column) => column.name)).toEqual([
      'id',
      'title',
      'servings',
      'time_min',
      'ingredients',
      'steps',
      'per_serving',
      'tags',
      'origin',
      'created_at',
      'updated_at',
    ]);

    const refreshTokens = getTableConfig(schema.refreshTokens);
    expect(refreshTokens.foreignKeys).toHaveLength(1);
    expect(refreshTokens.indexes).toHaveLength(3);

    const accessTokens = getTableConfig(schema.accessTokens);
    expect(accessTokens.foreignKeys).toHaveLength(1);
    expect(
      accessTokens.indexes.find((index) => index.config.name === 'access_tokens_token_hash_idx')
        ?.config.unique,
    ).toBe(true);

    const users = getTableConfig(schema.users);
    expect(users.columns.map((column) => column.name)).toEqual([
      'id',
      'email',
      'google_sub',
      'created_at',
    ]);

    const workouts = getTableConfig(schema.workouts);
    expect(
      workouts.indexes.find((index) => index.config.name === 'workouts_user_source_record_idx')
        ?.config.unique,
    ).toBe(true);
    expect(workouts.indexes.map((index) => index.config.name)).toContain(
      'workouts_user_start_time_idx',
    );

    const samples = getTableConfig(schema.metricSamples);
    expect(
      samples.indexes.find((index) => index.config.name === 'metric_samples_user_source_record_idx')
        ?.config.unique,
    ).toBe(true);

    const sleep = getTableConfig(schema.sleepSessions);
    expect(
      sleep.indexes.find((index) => index.config.name === 'sleep_sessions_user_source_record_idx')
        ?.config.unique,
    ).toBe(true);
    expect(sleep.indexes.map((index) => index.config.name)).toContain(
      'sleep_sessions_user_end_time_idx',
    );
  });
});
