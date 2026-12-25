import { describe, expect, it } from 'vitest';

import { RefuelGuidanceSchema, type RefuelMeal } from '../src/schemas/nutrition.js';
import type { Workout } from '../src/schemas/health.js';
import type { PlannedWorkout } from '../src/schemas/training.js';
import {
  REFUEL_REFERENCE_WEIGHT_KG,
  refuelEffort,
  refuelForAgents,
  refuelGuidance,
  type RefuelInput,
} from '../src/nutrition/refuel.js';

const TZ = 'Pacific/Auckland';
/** 5:00 pm on 23/12/2026 in Auckland. */
const FINISH = Date.parse('2026-12-23T04:00:00.000Z');
const at = (minutesAfter: number) => new Date(FINISH + minutesAfter * 60_000);
let n = 0;

function workout(minutes: number, over: Partial<Workout> = {}, endsAfter = 0): Workout {
  n += 1;
  const end = FINISH + endsAfter * 60_000;
  return {
    id: `01936c8e-1c2a-7000-8000-${String(n).padStart(12, '0')}`,
    userId: '01936c8e-1c2a-7000-8000-000000000001',
    source: 'apple_health',
    sourceRecordId: `w${String(n)}`,
    sport: 'run',
    startTime: new Date(end - minutes * 60_000).toISOString(),
    endTime: new Date(end).toISOString(),
    durationS: minutes * 60,
    ...over,
  };
}

function planned(over: Partial<PlannedWorkout> = {}): PlannedWorkout {
  return {
    id: '01936c8e-1c2a-7000-8000-0000000000aa',
    date: '2026-12-23',
    sport: 'ride',
    title: 'Evening intervals',
    purpose: 'Sharpen',
    durationMin: 60,
    intensity: 'threshold',
    steps: [],
    status: 'planned',
    ...over,
  };
}

function meal(slot: RefuelMeal['slot'], carbsG = 90, proteinG = 35): RefuelMeal {
  return {
    slot,
    recipeId: '01936c8e-1c2a-7000-8000-0000000000bb',
    title: `A ${slot}`,
    servings: 1,
    carbsG,
    proteinG,
  };
}

function refuel(workouts: Workout[], over: Partial<RefuelInput> = {}) {
  const result = refuelGuidance({
    workouts,
    weightKg: 70,
    timeZone: TZ,
    now: at(5),
    ...over,
  });
  if (result !== null) RefuelGuidanceSchema.parse(result);
  return result;
}

const targets = {
  date: '2026-12-23',
  dayType: 'hard' as const,
  energyKJ: 9000,
  proteinG: 130,
  carbsG: 180,
  fatG: 60,
  fibreG: 30,
  fluidMl: 3000,
};

describe('refuelGuidance', () => {
  it('leaves a short easy run to the next meal', () => {
    const result = refuel([workout(30, { rpe: 3 })], { meals: [meal('dinner')] });
    expect(result?.amounts).toBeUndefined();
    expect(result).toMatchObject({
      effort: 'easy',
      nextMealCovers: true,
      nextMeal: { slot: 'dinner' },
    });
  });

  it('gives a hard hour 1 g/kg of carbohydrate, protein and fluid within two hours', () => {
    const result = refuel([workout(60, { rpe: 8 })]);
    expect(result).toMatchObject({
      effort: 'hard',
      durationMin: 60,
      amounts: { carbsG: 70, proteinG: 20, fluidMl: 700 },
      weightKnown: true,
      anotherSessionToday: false,
      eatBy: at(120).toISOString(),
      nextMealCovers: false,
    });
  });

  it('gives a long easy ride more than an easy hour, and caps the fluid', () => {
    const hour = refuel([workout(60, { sport: 'ride', rpe: 3 })]);
    const long = refuel([workout(180, { sport: 'ride', rpe: 3 })]);
    expect(hour?.amounts?.carbsG).toBe(35);
    expect(long?.amounts).toEqual({ carbsG: 50, proteinG: 20, fluidMl: 1000 });
  });

  it('refuels faster and with more when a demanding session is still planned today', () => {
    const result = refuel([workout(50, { rpe: 6 })], { plannedToday: [planned()] });
    expect(result).toMatchObject({
      anotherSessionToday: true,
      amounts: { carbsG: 85 },
      eatBy: at(60).toISOString(),
    });
  });

  it('counts a done, skipped or short easy session as nothing still to come', () => {
    for (const other of [
      planned({ status: 'done' }),
      planned({ status: 'skipped' }),
      planned({ intensity: 'easy', durationMin: 30 }),
    ]) {
      expect(refuel([workout(60, { rpe: 8 })], { plannedToday: [other] })).toMatchObject({
        anotherSessionToday: false,
      });
    }
    expect(
      refuel([workout(60, { rpe: 8 })], {
        plannedToday: [planned({ intensity: 'easy', durationMin: 75 })],
      })?.anotherSessionToday,
    ).toBe(true);
  });

  it('says nothing after a light session while the planned one is still to come', () => {
    expect(refuel([workout(20, { sport: 'walk' })], { plannedToday: [planned()] })).toBeNull();
  });

  it('uses a typical weight and says so when none is known', () => {
    const result = refuel([workout(60, { rpe: 8 })], { weightKg: undefined });
    expect(result?.weightKnown).toBe(false);
    expect(result?.amounts?.carbsG).toBe(REFUEL_REFERENCE_WEIGHT_KG);
  });

  it('keeps small and large people inside the floor and the cap', () => {
    expect(refuel([workout(60, { rpe: 8 })], { weightKg: 45 })?.amounts?.proteinG).toBe(20);
    expect(refuel([workout(120, { rpe: 8 })], { weightKg: 150 })?.amounts).toEqual({
      carbsG: 120,
      proteinG: 40,
      fluidMl: 1000,
    });
    expect(
      refuel([workout(60, { rpe: 3, sport: 'ride' })], { weightKg: 40 })?.amounts?.carbsG,
    ).toBe(25);
  });

  it("stays within a third of the day's targets", () => {
    expect(refuel([workout(100, { rpe: 8 })], { targets })?.amounts?.carbsG).toBe(60);
  });

  it('gives nobody under 18 any guidance', () => {
    expect(refuel([workout(60, { rpe: 8 })], { age: 17 })).toBeNull();
    expect(refuel([workout(60, { rpe: 8 })], { age: 18 })).not.toBeNull();
  });

  it('ends when the window closes', () => {
    const run = [workout(60, { rpe: 8 })];
    expect(refuel(run, { now: at(119) })).not.toBeNull();
    expect(refuel(run, { now: at(120) })).toBeNull();
    expect(refuel(run, { plannedToday: [planned()], now: at(60) })).toBeNull();
    expect(refuel([])).toBeNull();
  });

  it('ignores a workout that ends in the future or lasts a few minutes', () => {
    expect(refuel([workout(60, { rpe: 8 }, 30)])).toBeNull();
    expect(refuel([workout(8, { sport: 'walk' })])).toBeNull();
    expect(refuel([workout(0)])).toBeNull();
  });

  it('adds up a ride and the run straight after it', () => {
    const result = refuel([workout(60, { sport: 'ride', rpe: 5 }, -35), workout(30, { rpe: 7 })]);
    expect(result).toMatchObject({ sport: 'ride', durationMin: 90, effort: 'hard' });
    expect(result?.amounts?.carbsG).toBe(85);
  });

  it('counts two overlapping records of one session once', () => {
    const result = refuel([workout(60, { rpe: 8 }), workout(45, { source: 'strava', rpe: 8 })]);
    expect(result?.durationMin).toBe(60);
  });

  it('keeps the run when a stretch follows an hour later', () => {
    const run = workout(60, { rpe: 8 });
    const result = refuel([run, workout(15, { sport: 'yoga' }, 60)], { now: at(65) });
    expect(result?.workoutId).toBe(run.id);
  });

  describe('the next planned meal', () => {
    const hard = () => [workout(60, { rpe: 8 })];

    it('covers it when it is big enough and inside the window', () => {
      expect(refuel(hard(), { meals: [meal('lunch'), meal('dinner')] })).toMatchObject({
        nextMeal: { slot: 'dinner' },
        nextMealCovers: true,
      });
    });

    it('is named but does not cover it when short of either', () => {
      expect(refuel(hard(), { meals: [meal('dinner', 40)] })).toMatchObject({
        nextMeal: { slot: 'dinner' },
        nextMealCovers: false,
      });
      expect(refuel(hard(), { meals: [meal('dinner', 90, 10)] })?.nextMealCovers).toBe(false);
    });

    it('is left out when it is too late in the day to help', () => {
      // Finished at 2:00 pm: dinner starts after the window closes.
      const result = refuel([workout(60, { rpe: 8 }, -180)], {
        meals: [meal('dinner')],
        now: at(-175),
      });
      expect(result?.nextMeal).toBeUndefined();
      expect(result?.nextMealCovers).toBe(false);
    });

    it('is a late dinner when the window runs past midnight', () => {
      const night = refuelGuidance({
        workouts: [workout(60, { rpe: 8 }, 230)],
        weightKg: 70,
        meals: [meal('dinner')],
        timeZone: TZ,
        now: at(235),
      });
      expect(night?.nextMeal?.slot).toBe('dinner');
      const late = refuel([workout(60, { rpe: 8 }, 330)], {
        meals: [meal('dinner')],
        now: at(335),
      });
      expect(late?.nextMeal).toBeUndefined();
    });
  });
});

describe('refuelEffort', () => {
  const heart = { maxHr: 190, restingHr: 50 };

  it('reads heart-rate load an hour', () => {
    expect(refuelEffort(workout(60, { avgHr: 125 }), heart)).toBe('easy');
    expect(refuelEffort(workout(60, { avgHr: 145 }), heart)).toBe('moderate');
    expect(refuelEffort(workout(60, { avgHr: 165 }), heart)).toBe('hard');
  });

  it('falls back to the sport when nothing was measured', () => {
    expect(refuelEffort(workout(40))).toBe('moderate');
    expect(refuelEffort(workout(40, { sport: 'hiit' }))).toBe('hard');
    expect(refuelEffort(workout(40, { sport: 'yoga' }))).toBe('easy');
  });

  it('never reads lifting as easy, and gives it less carbohydrate', () => {
    const lift = workout(60, { sport: 'strength', avgHr: 100 });
    expect(refuelEffort(lift, heart)).toBe('moderate');
    expect(refuel([lift], { loadContext: heart })?.amounts).toMatchObject({
      carbsG: 35,
      proteinG: 20,
    });
  });
});

describe('refuelForAgents', () => {
  it('gives local times and says when nothing extra is needed', () => {
    const hard = refuelForAgents(refuel([workout(60, { rpe: 8 })]), TZ);
    expect(hard.refuel).toMatchObject({ finishedAtLocal: '17:00', eatByLocal: '19:00' });
    const light = refuelForAgents(refuel([workout(30, { rpe: 3 })]), TZ);
    expect(light.note).toContain('next meal covers it');
    expect(refuelForAgents(null, TZ)).toMatchObject({ refuel: null });
  });
});
