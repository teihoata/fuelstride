import { Hono } from 'hono';
import type { Logger } from 'pino';

import type { Config, RateLimits } from './config.js';
import type { Database } from './db/client.js';
import { createEmailSender, type EmailSender } from './email.js';
import { ApiError, errorName, errorResponseBody, type ContentStatus } from './errors.js';
import type { AppEnv } from './http/app-env.js';
import type { AppDeps } from './http/deps.js';
import {
  ipRateLimit,
  requestBodyLimit,
  requestContext,
  requestLogger,
  requireAuth,
  securityHeaders,
  strictCors,
  type MiddlewareOptions,
} from './http/middleware.js';
import { FixedWindowRateLimiter } from './http/rateLimit.js';
import { registerAccountRoutes } from './routes/account.js';
import { registerAuthRoutes } from './routes/auth.js';
import { registerGoalRoutes } from './routes/goals.js';
import { registerSystemRoutes } from './routes/system.js';

export interface AppOptions {
  config: Config;
  logger: Logger;
  db: Database;
  emailSender?: EmailSender | null;
  now?: () => Date;
  rateLimits?: Partial<RateLimits>;
  trustProxy?: boolean;
  limiter?: FixedWindowRateLimiter;
}

/** The HTTP app, separate from the server so tests can call it in-process. */
export function createApp(options: AppOptions): Hono<AppEnv> {
  const { config, logger, db } = options;
  const now = options.now ?? (() => new Date());
  const rateLimits: RateLimits = { ...config.rateLimits, ...options.rateLimits };
  const emailSender =
    options.emailSender !== undefined ? options.emailSender : createEmailSender(config, logger);
  const deps: AppDeps = { config, logger, db, now, emailSender };
  const middlewareOptions: MiddlewareOptions = {
    config,
    db,
    logger,
    now,
    rateLimits,
    limiter: options.limiter ?? new FixedWindowRateLimiter(now),
    trustProxy: options.trustProxy ?? config.trustProxy,
  };

  const app = new Hono<AppEnv>();

  app.use('*', requestContext(logger, now));
  app.use('*', requestLogger(now));
  app.use('*', securityHeaders());
  app.use('*', strictCors(config.corsAllowedOrigins));
  app.use('*', requestBodyLimit(config.bodyLimitBytes));
  app.use('*', ipRateLimit(middlewareOptions));

  app.onError((error, c) => {
    if (error instanceof ApiError) {
      if (error.code === 'unauthorized') c.header('WWW-Authenticate', 'Bearer');
      return c.json(
        errorResponseBody(error.code, error.message, error.details),
        error.status as ContentStatus,
      );
    }
    c.get('logger').error(
      {
        requestId: c.get('requestId'),
        errorName: errorName(error),
      },
      'unhandled error',
    );
    return c.json(errorResponseBody('internal_error', 'Something went wrong.'), 500);
  });

  app.notFound((c) => c.json(errorResponseBody('not_found', 'Route not found.'), 404));

  const guard = requireAuth(middlewareOptions);

  registerAuthRoutes(app, deps);
  registerAccountRoutes(app, deps, guard);
  registerGoalRoutes(app, deps, guard);
  registerSystemRoutes(app, deps, guard);

  return app;
}
