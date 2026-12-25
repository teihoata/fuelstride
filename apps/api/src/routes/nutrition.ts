import type { Hono, MiddlewareHandler } from 'hono';
import type { z } from 'zod';

import { NutritionTargetsQuerySchema } from '@fuelstride/core';

import { selectForDisplay } from '../data/policy.js';
import { ApiError } from '../errors.js';
import type { AppEnv } from '../http/app-env.js';
import type { AppDeps } from '../http/deps.js';
import { defineRoute } from '../http/route.js';
import { sessionUser } from '../http/session.js';
import {
  buildNutritionTargets,
  loadActiveGoalOrDefault,
  loadCompletedTraining,
  loadWeightedProfile,
} from '../jobs/meals/data.js';
import { loadRefuel } from '../jobs/meals/refuel.js';

export type NutritionTargetsQuery = z.infer<typeof NutritionTargetsQuerySchema>;

export function registerNutritionRoutes(
  app: Hono<AppEnv>,
  deps: AppDeps,
  guard: MiddlewareHandler<AppEnv>,
): void {
  const { db, readActivePlan, now } = deps;

  app.get(
    '/v1/nutrition/targets',
    guard,
    defineRoute<undefined, NutritionTargetsQuery>('get-nutrition-targets', async ({ c, query }) => {
      const user = sessionUser(c);
      const profile = await loadWeightedProfile(db, user.id, selectForDisplay, now());
      const goal = await loadActiveGoalOrDefault(db, user.id);
      const plan = await readActivePlan(user.id);
      const completed = await loadCompletedTraining(
        db,
        user.id,
        selectForDisplay,
        profile.timeZone,
        { from: query.from, to: query.to, now: now() },
      );
      let targets;
      try {
        targets = buildNutritionTargets(profile, goal, plan, query.from, query.to, completed);
      } catch (error) {
        if (error instanceof RangeError) {
          throw new ApiError('validation_error', error.message);
        }
        throw error;
      }
      return {
        status: 200,
        body: { from: query.from, to: query.to, targets },
      };
    }),
  );

  app.get(
    '/v1/nutrition/refuel',
    guard,
    defineRoute('get-refuel', async ({ c }) => {
      const user = sessionUser(c);
      const plan = () => readActivePlan(user.id);
      const { guidance } = await loadRefuel(db, user.id, selectForDisplay, plan, now());
      if (guidance === null) throw new ApiError('not_found', 'Nothing to refuel after right now.');
      return { status: 200, body: guidance };
    }),
  );
}
