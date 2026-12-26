import {
  NutritionTargetsResponseSchema,
  PlannedWorkoutMoveOptionsResponseSchema,
  PlannedWorkoutSchema,
  TrainingPlanSchema,
  addDays,
  type PlannedWorkout,
  type TrainingPlan,
  type WorkoutIntensity,
} from '@fuelstride/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createCoachDataPort } from '../src/ai/coachDataPort.js';
import { uuidv7 } from '../src/crypto.js';
import { insertTrainingPlan } from '../src/jobs/plans/store.js';
import {
  apiRequest,
  createHarness,
  GOAL_BODY,
  readJson,
  signUp,
  type SignedUpUser,
  type TestHarness,
} from './harness.js';
import { ingestOk, makeWorkout } from './health-fixtures.js';

// The test clock is Monday 21/12/2026 at 1 pm in Auckland, and the plan starts that day.
const MONDAY = '2026-12-21';
const day = (offset: number): string => addDays(MONDAY, offset);

function session(
  offset: number,
  intensity: WorkoutIntensity,
  overrides: Partial<PlannedWorkout> = {},
): PlannedWorkout {
  return {
    id: uuidv7(),
    date: day(offset),
    sport: 'run',
    title: `${intensity} run`,
    purpose: 'Training',
    durationMin: 60,
    intensity,
    steps: [{ description: 'Run', durationMin: 60 }],
    status: 'planned',
    ...overrides,
  };
}

interface Fixture {
  plan: TrainingPlan;
  easy: PlannedWorkout;
  tempo: PlannedWorkout;
  long: PlannedWorkout;
  done: PlannedWorkout;
  skipped: PlannedWorkout;
  nextWeek: PlannedWorkout;
}

describe('moving a planned session', () => {
  let harness: TestHarness;
  let user: SignedUpUser;
  let fixture: Fixture;

  beforeEach(async () => {
    harness = await createHarness();
    user = await signUp(harness);
    await apiRequest(harness.app, '/v1/me', {
      method: 'PATCH',
      token: user.accessToken,
      body: { birthYear: 1990, sex: 'female', heightCm: 168, weightKg: 65 },
    });
    const goalResponse = await apiRequest(harness.app, '/v1/goals', {
      method: 'POST',
      token: user.accessToken,
      body: GOAL_BODY,
    });
    const goal = await readJson<{ id: string }>(goalResponse);
    // Week 1: easy Mon, tempo Tue, done Wed, long Sat, skipped Sun.
    const easy = session(0, 'easy');
    const tempo = session(1, 'tempo');
    const done = session(2, 'steady', { status: 'done' });
    const long = session(5, 'threshold');
    const skipped = session(6, 'easy', { status: 'skipped' });
    const nextWeek = session(7, 'easy');
    const plan: TrainingPlan = {
      id: uuidv7(),
      userId: user.userId,
      goalId: goal.id,
      status: 'active',
      startDate: MONDAY,
      weeks: [
        { index: 1, focus: 'Build', plannedLoad: 200, days: [easy, tempo, done, long, skipped] },
        { index: 2, focus: 'Hold', plannedLoad: 210, days: [nextWeek] },
      ],
      rationale: 'Two weeks.',
      generatedBy: { model: 'test', at: '2026-12-20T00:00:00Z' },
    };
    await insertTrainingPlan(harness.db, plan, 'active', harness.clock.now());
    fixture = { plan, easy, tempo, long, done, skipped, nextWeek };
  });

  afterEach(async () => {
    await harness.close();
  });

  /** Move the clock on and sign in again, since the first session has expired by then. */
  async function at(time: string): Promise<void> {
    harness.clock.set(time);
    user = await signUp(harness);
  }

  const path = (workout: PlannedWorkout) => `/v1/plans/${fixture.plan.id}/workouts/${workout.id}`;

  async function options(workout: PlannedWorkout) {
    const response = await apiRequest(harness.app, `${path(workout)}/move-options`, {
      token: user.accessToken,
    });
    expect(response.status).toBe(200);
    return PlannedWorkoutMoveOptionsResponseSchema.parse(await readJson(response));
  }

  function move(workout: PlannedWorkout, date: string) {
    return apiRequest(harness.app, path(workout), {
      method: 'PATCH',
      token: user.accessToken,
      body: { date },
    });
  }

  async function activePlan(): Promise<TrainingPlan> {
    const response = await apiRequest(harness.app, '/v1/plans/active', {
      token: user.accessToken,
    });
    return TrainingPlanSchema.parse(await readJson(response));
  }

  it('offers the free days of the plan week, and no others', async () => {
    // Tue and Wed are taken; Sat is taken; Sun was skipped so it is free.
    expect((await options(fixture.easy)).dates).toEqual([day(3), day(4), day(6)]);
    // A hard session may not sit next to another: Thu and Sun are either side of Sat's.
    expect((await options(fixture.tempo)).dates).toEqual([day(3)]);
  });

  it.each([
    ['onto a day that has a session', () => day(1)],
    ['onto a day with a session already done', () => day(2)],
    ['past the plan week', () => day(8)],
    ['past the end of the plan', () => day(20)],
    ['into the past', () => day(-1)],
  ])('refuses a move %s and leaves it where it was', async (_name, target) => {
    const response = await move(fixture.easy, target());
    expect(response.status).toBe(409);
    const plan = await activePlan();
    expect(plan.weeks[0]!.days[0]!.date).toBe(MONDAY);
  });

  it('refuses to put two hard sessions back to back', async () => {
    expect((await move(fixture.tempo, day(4))).status).toBe(409);
  });

  it('refuses a session already done or skipped', async () => {
    for (const workout of [fixture.done, fixture.skipped]) {
      const offered = await options(workout);
      expect(offered.dates).toEqual([]);
      expect(offered.message).toBe('Only a session still to come can be moved.');
      expect((await move(workout, day(3))).status).toBe(409);
    }
  });

  it('moves the session, keeps the week load and moves the fuel targets with it', async () => {
    const targets = async () => {
      const response = await apiRequest(
        harness.app,
        `/v1/nutrition/targets?from=${day(0)}&to=${day(3)}`,
        { token: user.accessToken },
      );
      expect(response.status).toBe(200);
      return NutritionTargetsResponseSchema.parse(await readJson(response)).targets;
    };
    const before = await targets();

    const response = await move(fixture.easy, day(3));
    expect(response.status).toBe(200);
    const moved = PlannedWorkoutSchema.parse(await readJson(response));
    expect(moved).toMatchObject({ date: day(3), status: 'planned' });

    const plan = await activePlan();
    expect(plan.weeks.map((week) => week.plannedLoad)).toEqual([200, 210]);
    expect(plan.weeks[0]!.days.find((d) => d.id === fixture.easy.id)!.date).toBe(day(3));

    const after = await targets();
    expect(after[0]!.energyKJ).toBeLessThan(before[0]!.energyKJ);
    expect(after[3]!.energyKJ).toBeGreaterThan(before[3]!.energyKJ);
  });

  it('shows the new day to the coach at once', async () => {
    // MCP reads the plan with the same uncached loader as this port.
    const port = createCoachDataPort(harness.db, user.userId, harness.clock.now);
    const range = { from: day(3), to: day(3) };
    const before = await port.getNutritionTargets(range);

    expect((await move(fixture.easy, day(3))).status).toBe(200);

    const plan = await port.getActivePlan();
    expect(plan!.weeks[0]!.days.find((d) => d.id === fixture.easy.id)!.date).toBe(day(3));
    expect((await port.getNutritionTargets(range))[0]!.energyKJ).toBeGreaterThan(
      before[0]!.energyKJ,
    );
  });

  it('undoes a move, even back to a day now in the past', async () => {
    await at('2026-12-22T00:00:00Z');
    // Monday's session was missed: it can go later in the week, then back again.
    expect((await move(fixture.easy, day(3))).status).toBe(200);
    const undone = await move(fixture.easy, MONDAY);
    expect(undone.status).toBe(200);
    expect(PlannedWorkoutSchema.parse(await readJson(undone)).date).toBe(MONDAY);
  });

  it('does not undo onto a day another session has since moved to', async () => {
    expect((await move(fixture.easy, day(3))).status).toBe(200);
    expect((await move(fixture.tempo, MONDAY)).status).toBe(200);
    expect((await move(fixture.easy, MONDAY)).status).toBe(409);
  });

  it('marks a session done when it moves onto today and today already has the training', async () => {
    await at('2026-12-24T08:00:00Z'); // Thursday evening, a free day.
    const run = makeWorkout(user.userId, {
      n: 701,
      startTime: '2026-12-24T05:00:00Z',
      endTime: '2026-12-24T06:00:00Z',
      durationS: 3600,
    });
    await ingestOk(harness, user.accessToken, { workouts: [run] });
    const response = await move(fixture.easy, day(3));
    expect(response.status).toBe(200);
    expect(PlannedWorkoutSchema.parse(await readJson(response))).toMatchObject({
      status: 'done',
      completedWorkoutId: run.id,
    });
  });

  it('is private to its owner', async () => {
    const other = await signUp(harness, 'other-move@example.test');
    const response = await apiRequest(harness.app, `${path(fixture.easy)}/move-options`, {
      token: other.accessToken,
    });
    expect(response.status).toBe(404);
  });
});
