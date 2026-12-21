import type { Hono, MiddlewareHandler } from 'hono';

import type { AppEnv } from '../../http/app-env.js';
import type { AppDeps } from '../../http/deps.js';
import { registerCoachMessageRoutes } from './messages.js';
import { registerCoachThreadRoutes } from './threads.js';

export function registerCoachRoutes(
  app: Hono<AppEnv>,
  deps: AppDeps,
  guard: MiddlewareHandler<AppEnv>,
): void {
  registerCoachThreadRoutes(app, deps, guard);
  registerCoachMessageRoutes(app, deps, guard);
}
