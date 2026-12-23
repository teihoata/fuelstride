import { serve, type ServerType } from '@hono/node-server';
import type { Logger } from 'pino';

import { createAppRuntime, type AppOptions } from './app.js';
import { loadConfig, type Config } from './config.js';
import { createDataJobHandlers, scheduleDailyPurge } from './data/jobs.js';
import { createPostgresDatabase, type PostgresDatabaseHandle } from './db/client.js';
import { errorName } from './errors.js';
import { JobRunner, type JobHandler, type JobHandlers } from './jobs/runner.js';
import { createMealJobHandlers } from './jobs/meals/index.js';
import { createPlanJobHandlers } from './jobs/plans/index.js';
import { seedRecipeLibrary } from './jobs/meals/seed.js';
import { createSyncJobHandlers } from './jobs/sync/index.js';
import { keyProviders } from './jobs/sync/providers.js';
import { scheduleConnectionSyncs } from './jobs/sync/schedule.js';
import { createLogger } from './logger.js';
import { createReceiptJobHandler, RECEIPT_JOB_KIND } from './routes/receipts.js';

export interface StartServerOptions {
  config?: Config;
  logger?: Logger;
  database?: PostgresDatabaseHandle;
  handlers?: JobHandlers;
  /** Test hook: stand-ins for the providers' adapters. */
  adapters?: AppOptions['adapters'];
  /** Test hook: 0 picks a free port. Defaults to config.port. */
  port?: number;
  hostname?: string;
  pollIntervalMs?: number;
  backoffBaseMs?: number;
}

export interface RunningServer {
  config: Config;
  logger: Logger;
  server: ServerType;
  port: number;
  close: () => Promise<void>;
}

export function logStartupWarnings(logger: Logger, config: Config): void {
  for (const warning of config.warnings) {
    logger.warn(warning);
  }
}

export async function startServer(options: StartServerOptions = {}): Promise<RunningServer> {
  const config = options.config ?? loadConfig();
  const logger = options.logger ?? createLogger(config.logLevel);
  logStartupWarnings(logger, config);

  const database = options.database ?? createPostgresDatabase(config.databaseUrl);
  try {
    await database.migrate();
    await seedRecipeLibrary(database.db);
  } catch (error) {
    await database.close();
    logger.error({ errorName: errorName(error) }, 'database migration failed');
    throw error;
  }

  const runtime = createAppRuntime({
    config,
    logger,
    db: database.db,
    ...(options.adapters === undefined ? {} : { adapters: options.adapters }),
  });
  const app = runtime.app;
  const handlers: JobHandlers = new Map<string, JobHandler>([
    ...createMealJobHandlers(runtime.deps),
    ...createPlanJobHandlers(runtime.deps),
    ...createDataJobHandlers(database.db),
    [
      RECEIPT_JOB_KIND,
      createReceiptJobHandler(database.db, (userId) => runtime.deps.ai.clientForUser(userId)),
    ],
    ...createSyncJobHandlers(runtime.deps),
    ...(options.handlers ?? []),
  ]);
  const runner = new JobRunner({
    db: database.db,
    logger,
    handlers,
    pollIntervalMs: options.pollIntervalMs,
    backoffBaseMs: options.backoffBaseMs,
  });
  const stopDailyPurge = scheduleDailyPurge({ db: database.db, logger });
  const stopConnectionSyncs = scheduleConnectionSyncs({
    db: database.db,
    logger,
    providers: keyProviders(runtime.deps.adapters),
  });

  const port = options.port ?? config.port;
  const hostname = options.hostname ?? config.host;
  const server = await new Promise<ServerType>((resolve, reject) => {
    const created = serve({ fetch: app.fetch, port, hostname }, (info) => {
      resolve(created);
      logger.info({ port: info.port, host: hostname }, 'Fuelstride API listening');
    });
    created.once('error', reject);
  });
  runner.start();

  let closing: Promise<void> | undefined;
  const close = (): Promise<void> => {
    if (closing !== undefined) return closing;
    closing = (async () => {
      await new Promise<void>((resolve) => {
        server.close(() => {
          resolve();
        });
        if ('closeIdleConnections' in server) {
          server.closeIdleConnections();
        }
      });
      await runner.stop();
      stopDailyPurge();
      stopConnectionSyncs();
      await database.close();
      logger.info('Fuelstride API stopped');
    })();
    return closing;
  };

  const address = server.address();
  const listeningPort = typeof address === 'object' && address !== null ? address.port : port;
  return { config, logger, server, port: listeningPort, close };
}
