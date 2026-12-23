import { WorkoutListQuerySchema, dedupeWorkouts, type Workout } from '@fuelstride/core';
import { and, eq } from 'drizzle-orm';
import type { Hono, MiddlewareHandler } from 'hono';
import type { z } from 'zod';

import { isWithinRetention, selectForDisplay } from '../data/policy.js';
import { profileTimeZone, toWorkout } from '../data/store.js';
import { workouts } from '../db/schema.js';
import { ApiError } from '../errors.js';
import type { AppEnv } from '../http/app-env.js';
import type { AppDeps } from '../http/deps.js';
import { defineRoute } from '../http/route.js';
import { sessionUser } from '../http/session.js';

export type WorkoutListQuery = z.infer<typeof WorkoutListQuerySchema>;

const DEFAULT_WORKOUT_PAGE_SIZE = 50;

interface WorkoutCursor {
  startTime: string;
  id: string;
}

export function encodeWorkoutCursor(workout: Pick<Workout, 'startTime' | 'id'>): string {
  return Buffer.from(JSON.stringify([workout.startTime, workout.id]), 'utf8').toString('base64url');
}

function invalidCursor(message: string): ApiError {
  return new ApiError('validation_error', 'Invalid request', [
    { source: 'query', path: 'cursor', code: 'invalid_value', message },
  ]);
}

export function decodeWorkoutCursor(raw: string): WorkoutCursor {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
  } catch {
    throw invalidCursor('Cursor is not valid');
  }
  if (
    !Array.isArray(parsed) ||
    parsed.length !== 2 ||
    typeof parsed[0] !== 'string' ||
    typeof parsed[1] !== 'string' ||
    Number.isNaN(Date.parse(parsed[0])) ||
    parsed[1].length === 0
  ) {
    throw invalidCursor('Cursor is not valid');
  }
  return { startTime: parsed[0], id: parsed[1] };
}

function compareWorkout(a: WorkoutCursor, b: WorkoutCursor): number {
  if (a.startTime !== b.startTime) return a.startTime < b.startTime ? -1 : 1;
  if (a.id !== b.id) return a.id < b.id ? -1 : 1;
  return 0;
}

export function registerWorkoutRoutes(
  app: Hono<AppEnv>,
  deps: AppDeps,
  guard: MiddlewareHandler<AppEnv>,
): void {
  const { db, now } = deps;

  app.get(
    '/v1/workouts',
    guard,
    defineRoute<undefined, WorkoutListQuery>('list-workouts', async ({ c, query }) => {
      const user = sessionUser(c);
      const timeZone = await profileTimeZone(db, user.id);
      const data = await selectForDisplay(db, user.id, {
        now: now(),
        timeZone,
        ...(query.from === undefined ? {} : { from: query.from }),
        ...(query.to === undefined ? {} : { to: query.to }),
      });
      const filtered = data.workouts.filter(
        (workout) =>
          (query.source === undefined || workout.source === query.source) &&
          (query.sport === undefined || workout.sport === query.sport),
      );
      // Newest first, so the first page is the recent history and the cursor moves to older ones.
      const deduped = dedupeWorkouts(filtered).sort((a, b) => compareWorkout(b, a));
      const cursor = query.cursor === undefined ? undefined : decodeWorkoutCursor(query.cursor);
      const afterCursor =
        cursor === undefined
          ? deduped
          : deduped.filter((workout) => compareWorkout(workout, cursor) < 0);
      const limit = query.limit ?? DEFAULT_WORKOUT_PAGE_SIZE;
      const items = afterCursor.slice(0, limit);
      const last = items[items.length - 1];
      const nextCursor =
        afterCursor.length > limit && last !== undefined ? encodeWorkoutCursor(last) : null;
      return { status: 200, body: { items, nextCursor } };
    }),
  );

  app.get(
    '/v1/workouts/:id',
    guard,
    defineRoute<{ id: string }>('get-workout', async ({ c, params }) => {
      const user = sessionUser(c);
      const rows = await db
        .select()
        .from(workouts)
        .where(and(eq(workouts.id, params.id), eq(workouts.userId, user.id)))
        .limit(1);
      const row = rows[0];
      if (row === undefined) throw new ApiError('not_found', 'Workout not found.');
      if (!isWithinRetention(row.source, row.startTime.toISOString(), now())) {
        throw new ApiError('not_found', 'Workout not found.');
      }
      return { status: 200, body: toWorkout(row) };
    }),
  );
}
