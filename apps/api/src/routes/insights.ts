import { WeeklyReviewQuerySchema } from '@fuelstride/core';
import type { Hono, MiddlewareHandler } from 'hono';
import type { z } from 'zod';

import { computeTrainingInsights } from '../data/insights.js';
import { loadContextFor } from '../data/loadContext.js';
import { selectForDisplay } from '../data/policy.js';
import { profileTimeZone } from '../data/store.js';
import { loadWeeklyReview } from '../data/weeklyReview.js';
import { ApiError } from '../errors.js';
import type { AppEnv } from '../http/app-env.js';
import type { AppDeps } from '../http/deps.js';
import { defineRoute } from '../http/route.js';
import { sessionUser } from '../http/session.js';

export type WeeklyReviewQuery = z.infer<typeof WeeklyReviewQuerySchema>;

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

  app.get(
    '/v1/insights/weekly-review',
    guard,
    defineRoute<undefined, WeeklyReviewQuery>('get-weekly-review', async ({ c, query }) => {
      const user = sessionUser(c);
      const review = await loadWeeklyReview(db, user.id, selectForDisplay, now(), query.weekStart);
      if (review === null) throw new ApiError('not_found', 'There is no review for that week yet.');
      return { status: 200, body: review };
    }),
  );
}
