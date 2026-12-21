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
      'otp_codes',
      'profiles',
      'refresh_tokens',
      'users',
    ]);

    const goals = getTableConfig(schema.goals);
    expect(goals.foreignKeys).toHaveLength(1);
    expect(goals.indexes.map((index) => index.config.name)).toContain('goals_user_id_idx');

    const refreshTokens = getTableConfig(schema.refreshTokens);
    expect(refreshTokens.foreignKeys).toHaveLength(1);
    expect(refreshTokens.indexes).toHaveLength(3);

    const users = getTableConfig(schema.users);
    expect(users.columns.map((column) => column.name)).toEqual(['id', 'email', 'created_at']);
  });
});
