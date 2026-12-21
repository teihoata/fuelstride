import { loadConfig } from '../../config.js';
import { createPostgresDatabase } from '../../db/client.js';
import { createLogger } from '../../logger.js';
import { seedRecipeLibrary } from './seed.js';

/** Command-line entry point for seeding the recipe library: `npm run seed:recipes -w @fuelstride/api`. */
async function main(): Promise<void> {
  const config = loadConfig();
  const logger = createLogger(config.logLevel);
  const database = createPostgresDatabase(config.databaseUrl);
  try {
    await database.migrate();
    const count = await seedRecipeLibrary(database.db);
    logger.info({ recipes: count }, 'Seeded recipe library');
  } finally {
    await database.close();
  }
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
