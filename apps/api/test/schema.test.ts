import { getTableConfig } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';

import { schema } from '../src/db/schema.js';

describe('database schema', () => {
  it('declares every table with its foreign keys and indexes', () => {
    const tableConfigs = Object.values(schema).map((table) => getTableConfig(table));
    expect(tableConfigs.map((config) => config.name).sort()).toEqual([
      'consents',
      'goals',
      'jobs',
      'meal_plans',
      'otp_codes',
      'profiles',
      'proposals',
      'recipes',
      'refresh_tokens',
      'users',
    ]);

    const goals = getTableConfig(schema.goals);
    expect(goals.foreignKeys).toHaveLength(1);
    expect(goals.indexes.map((index) => index.config.name)).toContain('goals_user_id_idx');

    const mealPlans = getTableConfig(schema.mealPlans);
    expect(mealPlans.foreignKeys).toHaveLength(1);
    expect(mealPlans.indexes.map((index) => index.config.name)).toEqual(
      expect.arrayContaining(['meal_plans_user_status_idx', 'meal_plans_one_active_per_user_idx']),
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

    const users = getTableConfig(schema.users);
    expect(users.columns.map((column) => column.name)).toEqual(['id', 'email', 'created_at']);
  });
});
