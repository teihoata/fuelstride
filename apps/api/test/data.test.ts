import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { eq } from 'drizzle-orm';

import { profiles, workouts } from '../src/db/schema.js';
import {
  apiRequest,
  createHarness,
  readJson,
  signUp,
  type SignedUpUser,
  type TestHarness,
} from './harness.js';
import { id, ingestOk, makeSample, makeSleep, makeWorkout } from './health-fixtures.js';

interface ErrorBody {
  error: { code: string; message: string; details?: unknown };
}

interface WorkoutBody {
  id: string;
  source: string;
  sourceRecordId: string;
  sport: string;
  startTime: string;
  distanceM?: number;
  avgHr?: number;
  notes?: string;
  load?: number;
}

interface PageBody<T> {
  items: T[];
  nextCursor: string | null;
}

interface DailyBody {
  from: string;
  to: string;
  days: {
    date: string;
    load: number;
    steps?: number;
    sleepS?: number;
    hrvMs?: number;
    restingHr?: number;
    readiness?: { status: string; score?: number };
  }[];
}

interface InsightsBody {
  generatedAt: string;
  averageWeeklyLoad: number;
  weeks: { weekStart: string; load: number }[];
}

describe('data routes', () => {
  let harness: TestHarness;
  let user: SignedUpUser;

  beforeEach(async () => {
    harness = await createHarness();
    user = await signUp(harness);
  });

  afterEach(async () => {
    await harness.close();
  });

  describe('GET /v1/workouts', () => {
    it('dedupes the same session across sources using source priority and field fill', async () => {
      const garmin = makeWorkout(user.userId, {
        n: 1,
        source: 'garmin',
        sourceRecordId: 'garmin-1',
        startTime: '2026-12-20T06:00:00Z',
        endTime: '2026-12-20T06:45:00Z',
        durationS: 2700,
        distanceM: 10000,
        avgHr: 150,
      });
      const strava = makeWorkout(user.userId, {
        n: 2,
        source: 'strava',
        sourceRecordId: 'strava-1',
        startTime: '2026-12-20T06:00:30Z',
        endTime: '2026-12-20T06:44:30Z',
        durationS: 2640,
        distanceM: 10500,
        avgHr: 160,
        notes: 'From Strava',
      });
      const ride = makeWorkout(user.userId, {
        n: 3,
        source: 'oura',
        sourceRecordId: 'oura-1',
        sport: 'ride',
        startTime: '2026-12-19T06:00:00Z',
        endTime: '2026-12-19T07:00:00Z',
        durationS: 3600,
      });
      await ingestOk(harness, user.accessToken, { workouts: [garmin, strava, ride] });

      const response = await apiRequest(harness.app, '/v1/workouts', {
        token: user.accessToken,
      });
      expect(response.status).toBe(200);
      const page = await readJson<PageBody<WorkoutBody>>(response);
      expect(page.items).toHaveLength(2);
      const merged = page.items.find((item) => item.sport === 'run');
      expect(merged).toMatchObject({
        id: garmin.id,
        source: 'garmin',
        distanceM: 10000,
        avgHr: 150,
        notes: 'From Strava',
      });

      const stravaOnly = await apiRequest(harness.app, '/v1/workouts?source=strava', {
        token: user.accessToken,
      });
      const stravaPage = await readJson<PageBody<WorkoutBody>>(stravaOnly);
      expect(stravaPage.items.map((item) => item.id)).toEqual([strava.id]);

      const rides = await apiRequest(harness.app, '/v1/workouts?sport=ride', {
        token: user.accessToken,
      });
      const ridePage = await readJson<PageBody<WorkoutBody>>(rides);
      expect(ridePage.items.map((item) => item.id)).toEqual([ride.id]);
    });

    it('cursor paginates newest first without duplicates', async () => {
      const items = Array.from({ length: 5 }, (_, index) =>
        makeWorkout(user.userId, {
          n: index + 1,
          startTime: `2026-12-${String(15 + index)}T06:00:00Z`,
          endTime: `2026-12-${String(15 + index)}T06:30:00Z`,
        }),
      );
      await ingestOk(harness, user.accessToken, { workouts: items });

      const seen: string[] = [];
      let cursor: string | null = null;
      for (let page = 0; page < 3; page += 1) {
        const query: string = cursor === null ? '?limit=2' : `?limit=2&cursor=${cursor}`;
        const response = await apiRequest(harness.app, `/v1/workouts${query}`, {
          token: user.accessToken,
        });
        expect(response.status).toBe(200);
        const body = await readJson<PageBody<WorkoutBody>>(response);
        seen.push(...body.items.map((item) => item.id));
        cursor = body.nextCursor;
        if (cursor === null) break;
      }
      expect(seen).toEqual(items.map((item) => item.id).reverse());
    });

    it('pages newest first through more than 50 workouts, with equal start times', async () => {
      // Three sports share each start time, so none of them merge and ties cross page boundaries.
      const sports = ['run', 'ride', 'swim'] as const;
      const first = Date.parse('2026-01-05T06:00:00Z');
      const items = Array.from({ length: 120 }, (_, index) => {
        const start = first + Math.floor(index / 3) * 7 * 86_400_000;
        return makeWorkout(user.userId, {
          n: index + 1,
          sport: sports[index % 3],
          startTime: new Date(start).toISOString(),
          endTime: new Date(start + 2_700_000).toISOString(),
        });
      });
      await ingestOk(harness, user.accessToken, { workouts: items });
      // Newer start times first; ids descending where the start time is the same.
      const expected = items.map((item) => item.id).reverse();

      for (const limit of [undefined, 7]) {
        const seen: string[] = [];
        let cursor: string | null = null;
        do {
          const params = new URLSearchParams();
          if (limit !== undefined) params.set('limit', String(limit));
          if (cursor !== null) params.set('cursor', cursor);
          const response = await apiRequest(harness.app, `/v1/workouts?${params.toString()}`, {
            token: user.accessToken,
          });
          expect(response.status).toBe(200);
          const body: PageBody<WorkoutBody> = await readJson<PageBody<WorkoutBody>>(response);
          seen.push(...body.items.map((item) => item.id));
          cursor = body.nextCursor;
        } while (cursor !== null && seen.length <= items.length);
        expect(seen).toEqual(expected);
      }
    });

    it('leaves out a zero distance, sent now or stored before', async () => {
      const strength = makeWorkout(user.userId, {
        n: 1,
        source: 'garmin',
        sourceRecordId: 'garmin-strength',
        sport: 'strength',
        distanceM: 0,
      });
      await ingestOk(harness, user.accessToken, { workouts: [strength] });
      const [row] = await harness.db.select().from(workouts);
      expect(row?.distanceM).toBeNull();

      // A row written before zero was dropped on the way in.
      await harness.db.update(workouts).set({ distanceM: 0 });
      for (const path of ['/v1/workouts', `/v1/workouts/${strength.id}`]) {
        const response = await apiRequest(harness.app, path, { token: user.accessToken });
        expect(response.status).toBe(200);
        expect(JSON.stringify(await response.json())).not.toContain('distanceM');
      }
    });

    it('takes a real distance from a duplicate over a stored zero', async () => {
      const watch = makeWorkout(user.userId, { n: 1, source: 'garmin', sourceRecordId: 'g-1' });
      const file = makeWorkout(user.userId, {
        n: 2,
        source: 'file_import',
        sourceRecordId: 'f-1',
        distanceM: 5000,
      });
      await ingestOk(harness, user.accessToken, { workouts: [watch, file] });
      await harness.db.update(workouts).set({ distanceM: 0 }).where(eq(workouts.id, watch.id));

      const response = await apiRequest(harness.app, '/v1/workouts', { token: user.accessToken });
      const page = await readJson<PageBody<WorkoutBody>>(response);
      expect(page.items).toHaveLength(1);
      expect(page.items[0]).toMatchObject({ id: watch.id, distanceM: 5000 });
    });

    it('filters by local date range in the user time zone', async () => {
      const beforeMidnight = makeWorkout(user.userId, {
        n: 1,
        startTime: '2026-12-20T10:30:00Z',
        endTime: '2026-12-20T10:45:00Z',
        durationS: 900,
      });
      const afterMidnight = makeWorkout(user.userId, {
        n: 2,
        startTime: '2026-12-20T11:30:00Z',
        endTime: '2026-12-20T11:45:00Z',
        durationS: 900,
      });
      await ingestOk(harness, user.accessToken, {
        workouts: [beforeMidnight, afterMidnight],
      });

      const day20 = await apiRequest(harness.app, '/v1/workouts?from=2026-12-20&to=2026-12-20', {
        token: user.accessToken,
      });
      const day20Body = await readJson<PageBody<WorkoutBody>>(day20);
      expect(day20Body.items.map((item) => item.id)).toEqual([beforeMidnight.id]);

      const day21 = await apiRequest(harness.app, '/v1/workouts?from=2026-12-21&to=2026-12-21', {
        token: user.accessToken,
      });
      const day21Body = await readJson<PageBody<WorkoutBody>>(day21);
      expect(day21Body.items.map((item) => item.id)).toEqual([afterMidnight.id]);

      // The same instants are on the 20th in UTC.
      await harness.db
        .update(profiles)
        .set({ timeZone: 'UTC' })
        .where(eq(profiles.userId, user.userId));
      const utcDay20 = await apiRequest(harness.app, '/v1/workouts?from=2026-12-20&to=2026-12-20', {
        token: user.accessToken,
      });
      const utcPage = await readJson<PageBody<WorkoutBody>>(utcDay20);
      expect(utcPage.items.map((item) => item.id)).toEqual([afterMidnight.id, beforeMidnight.id]);
    });

    it('returns 400 for an invalid cursor or query', async () => {
      for (const query of [
        '?cursor=not-a-cursor',
        '?limit=0',
        '?limit=101',
        '?from=2026-12-21&to=2026-12-20',
        '?from=20-12-2026',
        '?source=nope',
        '?unknown=1',
      ]) {
        const response = await apiRequest(harness.app, `/v1/workouts${query}`, {
          token: user.accessToken,
        });
        expect(response.status, query).toBe(400);
        const body = await readJson<ErrorBody>(response);
        expect(body.error.code).toBe('validation_error');
      }
    });

    it('returns an empty page for another user and requires auth', async () => {
      await ingestOk(harness, user.accessToken, {
        workouts: [makeWorkout(user.userId, { n: 1 })],
      });
      const other = await signUp(harness, 'other@example.test');
      const response = await apiRequest(harness.app, '/v1/workouts', {
        token: other.accessToken,
      });
      await expect(readJson<PageBody<WorkoutBody>>(response)).resolves.toEqual({
        items: [],
        nextCursor: null,
      });

      const noAuth = await apiRequest(harness.app, '/v1/workouts');
      expect(noAuth.status).toBe(401);
    });
  });

  describe('GET /v1/workouts/:id', () => {
    it('returns one workout for its owner and 404 for anyone else', async () => {
      const workout = makeWorkout(user.userId, { n: 1, notes: 'Easy' });
      await ingestOk(harness, user.accessToken, { workouts: [workout] });

      const response = await apiRequest(harness.app, `/v1/workouts/${workout.id}`, {
        token: user.accessToken,
      });
      expect(response.status).toBe(200);
      await expect(readJson<WorkoutBody>(response)).resolves.toMatchObject({
        id: workout.id,
        sourceRecordId: workout.sourceRecordId,
        notes: 'Easy',
      });

      const other = await signUp(harness, 'other@example.test');
      const forbidden = await apiRequest(harness.app, `/v1/workouts/${workout.id}`, {
        token: other.accessToken,
      });
      expect(forbidden.status).toBe(404);

      const missing = await apiRequest(harness.app, `/v1/workouts/${id(999)}`, {
        token: user.accessToken,
      });
      expect(missing.status).toBe(404);
      const missingBody = await readJson<ErrorBody>(missing);
      expect(missingBody.error.code).toBe('not_found');

      const badId = await apiRequest(harness.app, '/v1/workouts/not-a-uuid', {
        token: user.accessToken,
      });
      expect(badId.status).toBe(400);

      const noAuth = await apiRequest(harness.app, `/v1/workouts/${workout.id}`);
      expect(noAuth.status).toBe(401);
    });

    it('hides a Strava row older than seven days', async () => {
      const old = makeWorkout(user.userId, {
        n: 1,
        source: 'strava',
        sourceRecordId: 'strava-old',
        startTime: '2026-12-10T06:00:00Z',
        endTime: '2026-12-10T06:45:00Z',
      });
      await ingestOk(harness, user.accessToken, { workouts: [old] });
      const response = await apiRequest(harness.app, `/v1/workouts/${old.id}`, {
        token: user.accessToken,
      });
      expect(response.status).toBe(404);
    });
  });

  describe('GET /v1/daily', () => {
    it('assigns workouts, samples and sleep to local days in the user time zone', async () => {
      await ingestOk(harness, user.accessToken, {
        workouts: [
          makeWorkout(user.userId, {
            n: 1,
            startTime: '2026-12-20T11:30:00Z',
            endTime: '2026-12-20T12:15:00Z',
            durationS: 2700,
            load: 80,
          }),
        ],
        samples: [
          makeSample(user.userId, {
            n: 2,
            type: 'steps',
            value: 1000,
            startTime: '2026-12-20T11:30:00Z',
            endTime: '2026-12-20T12:00:00Z',
          }),
          makeSample(user.userId, {
            n: 3,
            type: 'steps',
            value: 500,
            startTime: '2026-12-20T10:30:00Z',
            endTime: '2026-12-20T11:00:00Z',
          }),
          makeSample(user.userId, {
            n: 4,
            type: 'hrv_rmssd_ms',
            value: 62,
            startTime: '2026-12-20T18:00:00Z',
            endTime: '2026-12-20T18:00:00Z',
          }),
        ],
        sleep: [
          makeSleep(user.userId, {
            n: 5,
            startTime: '2026-12-20T13:00:00Z',
            endTime: '2026-12-20T21:00:00Z',
            stagesS: { awake: 1800, light: 12600, deep: 7200, rem: 7200 },
          }),
        ],
      });

      const response = await apiRequest(harness.app, '/v1/daily?from=2026-12-20&to=2026-12-21', {
        token: user.accessToken,
      });
      expect(response.status).toBe(200);
      const body = await readJson<DailyBody>(response);
      expect(body.from).toBe('2026-12-20');
      expect(body.to).toBe('2026-12-21');
      expect(body.days).toHaveLength(2);
      const day20 = body.days[0];
      const day21 = body.days[1];
      expect(day20).toMatchObject({ date: '2026-12-20', load: 0, steps: 500 });
      expect(day20?.sleepS).toBeUndefined();
      expect(day21).toMatchObject({
        date: '2026-12-21',
        load: 80,
        steps: 1000,
        hrvMs: 62,
      });
      expect(day21?.sleepS).toBe(12600 + 7200 + 7200);
      expect(day21?.readiness?.status).toBe('insufficient_data');
    });

    it('returns ready readiness once seven days of history exist', async () => {
      const samples = Array.from({ length: 8 }, (_, index) =>
        makeSample(user.userId, {
          n: index + 1,
          type: 'hrv_rmssd_ms',
          value: 60 + index,
          startTime: `2026-12-${String(12 + index)}T18:00:00Z`,
          endTime: `2026-12-${String(12 + index)}T18:00:00Z`,
        }),
      );
      await ingestOk(harness, user.accessToken, { samples });
      const response = await apiRequest(harness.app, '/v1/daily?from=2026-12-19&to=2026-12-19', {
        token: user.accessToken,
      });
      const body = await readJson<DailyBody>(response);
      expect(body.days[0]?.readiness?.status).toBe('ok');
      expect(body.days[0]?.readiness?.score).toBeGreaterThanOrEqual(0);
    });

    it('validates the date range and isolates users', async () => {
      for (const query of [
        '',
        '?from=2026-12-20',
        '?to=2026-12-20',
        '?from=2026-12-21&to=2026-12-20',
        '?from=bad&to=2026-12-20',
      ]) {
        const response = await apiRequest(harness.app, `/v1/daily${query}`, {
          token: user.accessToken,
        });
        expect(response.status, query).toBe(400);
      }

      const other = await signUp(harness, 'other@example.test');
      await ingestOk(harness, other.accessToken, {
        samples: [
          makeSample(other.userId, {
            n: 1,
            value: 4000,
            startTime: '2026-12-20T00:00:00Z',
            endTime: '2026-12-20T01:00:00Z',
          }),
        ],
      });
      const response = await apiRequest(harness.app, '/v1/daily?from=2026-12-20&to=2026-12-20', {
        token: user.accessToken,
      });
      const body = await readJson<DailyBody>(response);
      expect(body.days[0]?.steps).toBeUndefined();
    });
  });

  describe('GET /v1/insights/training', () => {
    it('returns weekly training load and the average across weeks', async () => {
      await ingestOk(harness, user.accessToken, {
        workouts: [
          makeWorkout(user.userId, {
            n: 1,
            startTime: '2026-12-14T06:00:00Z',
            endTime: '2026-12-14T07:00:00Z',
            durationS: 3600,
            load: 60,
          }),
          makeWorkout(user.userId, {
            n: 2,
            startTime: '2026-12-16T06:00:00Z',
            endTime: '2026-12-16T07:00:00Z',
            durationS: 3600,
            load: 40,
          }),
          makeWorkout(user.userId, {
            n: 3,
            startTime: '2026-12-22T06:00:00Z',
            endTime: '2026-12-22T07:00:00Z',
            durationS: 3600,
            load: 50,
          }),
        ],
      });

      const response = await apiRequest(harness.app, '/v1/insights/training', {
        token: user.accessToken,
      });
      expect(response.status).toBe(200);
      const body = await readJson<InsightsBody>(response);
      expect(body).toEqual({
        generatedAt: '2026-12-21T00:00:00.000Z',
        // Only the whole week: the one in progress is not part of the average.
        averageWeeklyLoad: 100,
        weeks: [
          { weekStart: '2026-12-14', load: 100 },
          { weekStart: '2026-12-21', load: 50 },
        ],
      });
    });

    it('returns an empty insight with no data and requires auth', async () => {
      const response = await apiRequest(harness.app, '/v1/insights/training', {
        token: user.accessToken,
      });
      await expect(readJson<InsightsBody>(response)).resolves.toEqual({
        generatedAt: '2026-12-21T00:00:00.000Z',
        averageWeeklyLoad: 0,
        weeks: [],
      });
      const noAuth = await apiRequest(harness.app, '/v1/insights/training');
      expect(noAuth.status).toBe(401);
    });
  });

  describe('GET /v1/insights/fitness', () => {
    interface FitnessBody {
      from: string;
      to: string;
      days: { date: string; fitness: number; fatigue: number; form: number }[];
    }

    const workoutOn = (n: number, date: string, load: number) =>
      makeWorkout(user.userId, {
        n,
        startTime: `${date}T00:00:00Z`,
        endTime: `${date}T01:00:00Z`,
        durationS: 3600,
        load,
      });

    const fitness = async (from: string, to: string) => {
      const response = await apiRequest(harness.app, `/v1/insights/fitness?from=${from}&to=${to}`, {
        token: user.accessToken,
      });
      expect(response.status).toBe(200);
      return readJson<FitnessBody>(response);
    };

    /** The averages the iPhone used to work out itself (D-20): from zero, over the days it had. */
    const fromZero = (loads: number[], timeConstant: number) => {
      let value = 0;
      return loads.map((load) => (value += (1 - Math.exp(-1 / timeConstant)) * (load - value)));
    };

    it('matches the averages of daily load when all training is inside the range', async () => {
      await ingestOk(harness, user.accessToken, {
        workouts: [workoutOn(1, '2026-12-15', 60), workoutOn(2, '2026-12-18', 90)],
      });
      const daily = await apiRequest(harness.app, '/v1/daily?from=2026-11-10&to=2026-12-21', {
        token: user.accessToken,
      });
      const loads = (await readJson<DailyBody>(daily)).days.map((day) => day.load);
      const body = await fitness('2026-11-10', '2026-12-21');

      // Nothing before the first workout, then every day to today.
      expect(body.days.map((day) => day.date)[0]).toBe('2026-12-15');
      expect(body.days.at(-1)?.date).toBe('2026-12-21');
      expect(body.days).toHaveLength(7);
      const expectedFitness = fromZero(loads, 42).slice(-7);
      const expectedFatigue = fromZero(loads, 7).slice(-7);
      body.days.forEach((day, index) => {
        expect(day.fitness).toBeCloseTo(expectedFitness[index] ?? Number.NaN, 8);
        expect(day.fatigue).toBeCloseTo(expectedFatigue[index] ?? Number.NaN, 8);
        expect(day.form).toBeCloseTo(day.fitness - day.fatigue, 8);
      });
    });

    it('counts training from before the range', async () => {
      await ingestOk(harness, user.accessToken, {
        workouts: [workoutOn(1, '2026-09-01', 500)],
      });
      const body = await fitness('2026-12-20', '2026-12-21');
      expect(body.days.map((day) => day.date)).toEqual(['2026-12-20', '2026-12-21']);
      expect(body.days[0]?.fitness).toBeGreaterThan(0);
    });

    it('sends no days without training, and requires a session and a range', async () => {
      await expect(fitness('2026-12-01', '2026-12-21')).resolves.toEqual({
        from: '2026-12-01',
        to: '2026-12-21',
        days: [],
      });
      const noAuth = await apiRequest(
        harness.app,
        '/v1/insights/fitness?from=2026-12-01&to=2026-12-21',
      );
      expect(noAuth.status).toBe(401);
      const noRange = await apiRequest(harness.app, '/v1/insights/fitness', {
        token: user.accessToken,
      });
      expect(noRange.status).toBe(400);
    });
  });
});
