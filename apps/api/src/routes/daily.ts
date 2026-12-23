import { DailyQuerySchema, buildDailySummaries } from '@fuelstride/core';
import type { Hono, MiddlewareHandler } from 'hono';
import type { z } from 'zod';

import { loadContextFor } from '../data/loadContext.js';
import { selectForDisplay } from '../data/policy.js';
import { profileTimeZone } from '../data/store.js';
import type { AppEnv } from '../http/app-env.js';
import type { AppDeps } from '../http/deps.js';
import { defineRoute } from '../http/route.js';
import { sessionUser } from '../http/session.js';

export type DailyQuery = z.infer<typeof DailyQuerySchema>;

export function registerDailyRoutes(
  app: Hono<AppEnv>,
  deps: AppDeps,
  guard: MiddlewareHandler<AppEnv>,
): void {
  const { db, now } = deps;

  app.get(
    '/v1/daily',
    guard,
    defineRoute<undefined, DailyQuery>('get-daily', async ({ c, query }) => {
      const user = sessionUser(c);
      const timeZone = await profileTimeZone(db, user.id);
      // Load the user's full displayable history: days before `from` feed readiness baselines.
      const at = now();
      const data = await selectForDisplay(db, user.id, { now: at, timeZone });
      const days = buildDailySummaries({
        workouts: data.workouts,
        samples: data.samples,
        sleep: data.sleepSessions,
        timeZone,
        from: query.from,
        to: query.to,
        loadContext: await loadContextFor(db, user.id, selectForDisplay, at),
      });
      return { status: 200, body: { from: query.from, to: query.to, days } };
    }),
  );
}
