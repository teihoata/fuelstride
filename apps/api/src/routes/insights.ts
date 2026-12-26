import { DailyQuerySchema, WeeklyReviewQuerySchema } from '@fuelstride/core';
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

export type FitnessTrendQuery = z.infer<typeof DailyQuerySchema>;

export function registerInsightRoutes(
  app: Hono<AppEnv>,
  deps: AppDeps,
  guard: MiddlewareHandler<AppEnv>,
): void {
  const { db, now } = deps;

  async function insightsFor(userId: string) {
    const at = now();
    const timeZone = await profileTimeZone(db, userId);
    const data = await selectForDisplay(db, userId, { now: at, timeZone });
    return computeTrainingInsights(
      data,
      timeZone,
      at,
      await loadContextFor(db, userId, selectForDisplay, at),
    );
  }

  // A route of its own: installed apps refuse a training response with a field they do not know.
  app.get(
    '/v1/insights/fitness',
    guard,
    defineRoute<undefined, FitnessTrendQuery>('get-fitness-trend', async ({ c, query }) => {
      const { loadSeries } = await insightsFor(sessionUser(c).id);
      // The averages run from the first recorded workout; only the days asked for are sent.
      const days = loadSeries
        .filter((day) => day.date >= query.from && day.date <= query.to)
        .map((day) => ({
          date: day.date,
          fitness: day.chronic,
          fatigue: day.acute,
          form: day.form,
        }));
      return { status: 200, body: { from: query.from, to: query.to, days } };
    }),
  );

  app.get(
    '/v1/insights/training',
    guard,
    defineRoute('get-training-insights', async ({ c }) => {
      const insights = await insightsFor(sessionUser(c).id);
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
