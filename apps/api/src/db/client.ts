import { fileURLToPath } from 'node:url';

import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';

import { schema } from './schema.js';

/** The query surface shared by the Postgres driver and the PGlite test harness. */
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

export const MIGRATIONS_FOLDER = fileURLToPath(new URL('../../drizzle', import.meta.url));

export interface PostgresDatabaseHandle {
  db: Database;
  migrate: (migrationsFolder?: string) => Promise<void>;
  close: () => Promise<void>;
}

export function createPostgresDatabase(databaseUrl: string): PostgresDatabaseHandle {
  const pool = new Pool({ connectionString: databaseUrl });
  const db = drizzle(pool, { schema });
  const widened: Database = db;

  return {
    db: widened,
    migrate: (migrationsFolder = MIGRATIONS_FOLDER) => migrate(db, { migrationsFolder }),
    close: () => pool.end(),
  };
}
