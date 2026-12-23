import type { Hono, MiddlewareHandler } from 'hono';

import { computeTrainingInsights } from '../data/insights.js';
import { loadContextFor } from '../data/loadContext.js';
import { selectForDisplay } from '../data/policy.js';
import { profileTimeZone } from '../data/store.js';
import type { AppEnv } from '../http/app-env.js';
import type { AppDeps } from '../http/deps.js';
import { defineRoute } from '../http/route.js';
import { sessionUser } from '../http/session.js';

export function registerInsightRoutes(
  app: Hono<AppEnv>,
  deps: AppDeps,
  guard: MiddlewareHandler<AppEnv>,
): void {
  const { db, now } = deps;

  app.get(
    '/v1/insights/training',
    guard,
    defineRoute('get-training-insights', async ({ c }) => {
      const user = sessionUser(c);
      const at = now();
      const timeZone = await profileTimeZone(db, user.id);
      const data = await selectForDisplay(db, user.id, { now: at, timeZone });
      const insights = computeTrainingInsights(
        data,
        timeZone,
        at,
        await loadContextFor(db, user.id, selectForDisplay, at),
      );
      return {
        status: 200,
        body: {
          generatedAt: insights.generatedAt,
          averageWeeklyLoad: insights.averageWeeklyLoad,
          weeks: insights.weeks,
        },
      };
    }),
  );
}
