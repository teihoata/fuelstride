import type { AiClient, CoachAgent } from '@fuelstride/ai';
import type { ProviderAdapter, ProviderId } from '@fuelstride/connectors';
import { Hono } from 'hono';
import type { Logger } from 'pino';

import type { FetchLike } from './auth/google.js';
import { createAiService, type AiKeyVerifier, type AiProviderFactory } from './ai/service.js';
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
import { createActivePlanReader } from './jobs/meals/activePlan.js';
import {
  createDefaultProviderAdapterRegistry,
  createProviderAdapterRegistry,
} from './jobs/sync/providers.js';
import { registerAccessTokenRoutes } from './routes/accessTokens.js';
import { registerAiSettingsRoutes } from './routes/aiSettings.js';
import { registerAccountRoutes } from './routes/account.js';
import { registerAuthRoutes } from './routes/auth.js';
import { registerCoachRoutes } from './routes/coach/index.js';
import { registerConnectionRoutes } from './routes/connections.js';
import { registerDailyRoutes } from './routes/daily.js';
import { registerExportRoutes } from './routes/export.js';
import { registerGoalRoutes } from './routes/goals.js';
import {
  appCallbackUrl,
  GOOGLE_CALLBACK_PATH,
  registerGoogleSignInRoutes,
} from './routes/googleSignIn.js';
import { registerGroceryRoutes } from './routes/grocery.js';
import { registerImportRoutes } from './routes/imports.js';
import { registerIngestRoutes } from './routes/ingest.js';
import { registerInsightRoutes } from './routes/insights.js';
import { registerLegalRoutes } from './routes/legal.js';
import { registerMcpRoutes } from './routes/mcp.js';
import { registerMealPlanRoutes } from './routes/mealPlans.js';
import { registerNutritionRoutes } from './routes/nutrition.js';
import { registerPantryRoutes } from './routes/pantry.js';
import { registerPlanRoutes } from './routes/plans.js';
import { registerPriceRoutes } from './routes/prices.js';
import { registerProposalRoutes } from './routes/proposals.js';
import { registerReceiptRoutes } from './routes/receipts.js';
import { registerRecipeRoutes } from './routes/recipes.js';
import { registerRetailerRoutes } from './routes/retailers.js';
import { registerSystemRoutes } from './routes/system.js';
import { registerWebhookRoutes } from './routes/webhooks.js';
import { registerWorkoutRoutes } from './routes/workouts.js';

export interface AppOptions {
  config: Config;
  logger: Logger;
  db: Database;
  emailSender?: EmailSender | null;
  /** Test hook: replace the calls to Google sign-in (token endpoint and public keys). */
  googleFetch?: FetchLike;
  now?: () => Date;
  rateLimits?: Partial<RateLimits>;
  trustProxy?: boolean;
  limiter?: FixedWindowRateLimiter;
  /** Test hook: inject a fake AI client, or `null` to keep AI generation off. */
  aiClient?: AiClient | null;
  /** Test hook: inject a fake coach agent, or `null` to keep the coach off. */
  coachAgent?: CoachAgent | null;
  /** Test hook: override the configured provider adapters. */
  adapters?: Partial<Record<ProviderId, ProviderAdapter>>;
  /** Test hook: replace the provider key check used by PUT /v1/settings/ai. */
  aiKeyVerifier?: AiKeyVerifier;
  /** Test hook: replace the per-provider AI client and coach factories. */
  aiFactory?: AiProviderFactory;
}

/** Build the process-wide dependencies shared by the HTTP app and background job handlers. */
export function createAppDeps(options: AppOptions): AppDeps {
  const { config, logger, db } = options;
  const now = options.now ?? (() => new Date());
  const emailSender =
    options.emailSender !== undefined ? options.emailSender : createEmailSender(config, logger);
  const ai = createAiService({
    db,
    config,
    overrides: {
      aiClient: { provided: options.aiClient !== undefined, value: options.aiClient ?? null },
      coachAgent: {
        provided: options.coachAgent !== undefined,
        value: options.coachAgent ?? null,
      },
    },
    ...(options.aiKeyVerifier === undefined ? {} : { keyVerifier: options.aiKeyVerifier }),
    ...(options.aiFactory === undefined ? {} : { factory: options.aiFactory }),
  });
  const adapters =
    options.adapters !== undefined
      ? createProviderAdapterRegistry(options.adapters)
      : createDefaultProviderAdapterRegistry(config, process.env);
  return {
    config,
    logger,
    db,
    now,
    emailSender,
    googleFetch: options.googleFetch ?? ((url, init) => fetch(url, init)),
    ai,
    readActivePlan: createActivePlanReader(db),
    adapters,
  };
}

/** The HTTP app, separate from the server so tests can call it in-process. */
export function createApp(options: AppOptions): Hono<AppEnv> {
  return createAppRuntime(options).app;
}

export function createAppRuntime(options: AppOptions): { app: Hono<AppEnv>; deps: AppDeps } {
  const { config, logger, db } = options;
  const now = options.now ?? (() => new Date());
  const rateLimits: RateLimits = { ...config.rateLimits, ...options.rateLimits };
  const deps = createAppDeps(options);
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
    // The sign-in callback is open in a browser sheet, which must always land back in the app.
    if (c.req.path === GOOGLE_CALLBACK_PATH) {
      c.get('logger').warn({ errorName: errorName(error) }, 'Google sign-in callback refused');
      c.header('Cache-Control', 'no-store');
      return c.redirect(appCallbackUrl({ error: 'failed' }), 302);
    }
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

  registerLegalRoutes(app, deps);
  registerAuthRoutes(app, deps);
  registerGoogleSignInRoutes(app, deps);
  registerAccountRoutes(app, deps, guard);
  registerExportRoutes(app, deps, guard);
  registerAccessTokenRoutes(app, deps, guard);
  registerAiSettingsRoutes(app, deps, guard);
  registerMcpRoutes(app, deps, middlewareOptions);
  registerGoalRoutes(app, deps, guard);
  registerIngestRoutes(app, deps, guard);
  registerImportRoutes(app, deps, guard);
  registerConnectionRoutes(app, deps, guard);
  registerWebhookRoutes(app, deps);
  registerWorkoutRoutes(app, deps, guard);
  registerDailyRoutes(app, deps, guard);
  registerInsightRoutes(app, deps, guard);
  registerNutritionRoutes(app, deps, guard);
  registerMealPlanRoutes(app, deps, guard);
  registerRecipeRoutes(app, deps, guard);
  registerGroceryRoutes(app, deps, guard);
  registerPantryRoutes(app, deps, guard);
  registerPlanRoutes(app, deps, guard);
  registerPriceRoutes(app, deps, guard);
  registerProposalRoutes(app, deps, guard);
  registerCoachRoutes(app, deps, guard);
  registerReceiptRoutes(app, deps, guard);
  registerRetailerRoutes(app, deps, guard);
  registerSystemRoutes(app, deps, guard);

  return { app, deps };
}
