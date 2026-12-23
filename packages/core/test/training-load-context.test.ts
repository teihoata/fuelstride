import { describe, expect, it } from 'vitest';

import {
  DEFAULT_RESTING_HR,
  dedupeWorkouts,
  deriveLoadContext,
  sessionLoad,
  summariseRecentWeeks,
  validateTrainingPlan,
} from '../src/training/index.js';
import type { MetricSample } from '../src/schemas/health.js';
import { makeWorkout } from './training-helpers.js';

const now = new Date('2026-12-21T00:00:00Z');

function resting(value: number, date: string): MetricSample {
  const workout = makeWorkout();
  return {
    id: workout.id,
    userId: workout.userId,
    source: 'garmin',
    sourceRecordId: `rhr-${date}-${String(value)}`,
    type: 'resting_hr',
    value,
    startTime: `${date}T00:00:00Z`,
    endTime: `${date}T00:00:00Z`,
  };
}

const maxima = (...values: number[]) =>
  values.map((maxHr) => makeWorkout({ maxHr, startTime: '2026-12-01T00:00:00Z' }));

describe('deriveLoadContext', () => {
  it('uses documented defaults with no resting heart rate and no birth year', () => {
    expect(deriveLoadContext({ workouts: [], samples: [], now })).toEqual({
      restingHr: DEFAULT_RESTING_HR,
      maxHr: 180,
    });
  });

  it('takes the median recent resting heart rate', () => {
    const samples = [
      resting(48, '2026-12-01'),
      resting(50, '2026-12-02'),
      resting(90, '2026-12-03'),
      resting(40, '2026-01-01'),
      resting(200, '2026-12-04'),
    ];
    expect(deriveLoadContext({ workouts: [], samples, now }).restingHr).toBe(50);
    expect(deriveLoadContext({ workouts: [], samples: samples.slice(0, 2), now }).restingHr).toBe(
      49,
    );
  });

  it('takes the higher of the age estimate and recorded maxima, ignoring spikes', () => {
    const context = (workouts: ReturnType<typeof maxima>) =>
      deriveLoadContext({ workouts, samples: [], birthYear: 1986, sex: 'male', now });
    expect(context([]).maxHr).toBeCloseTo(180, 10);
    expect(context(maxima(150)).maxHr).toBeCloseTo(180, 10);
    expect(context(maxima(190)).maxHr).toBe(190);
    expect(context(maxima(240, 190)).maxHr).toBe(190);
    expect(context(maxima(204, 188, 186)).maxHr).toBe(188);
    expect(context([]).sex).toBe('male');
  });
});

describe('dedupeWorkouts', () => {
  it("does not carry WHOOP's strain onto another source's record", () => {
    const garmin = makeWorkout({ source: 'garmin', sourceRecordId: 'g', avgHr: 150 });
    const whoop = makeWorkout({ source: 'whoop', sourceRecordId: 'w', load: 15 });
    const [merged] = dedupeWorkouts([garmin, whoop]);
    expect(merged?.load).toBeUndefined();
    expect(sessionLoad(merged ?? garmin, { maxHr: 190, restingHr: 50 }).method).toBe('trimp');
  });
});

describe('summariseRecentWeeks', () => {
  it('counts sessions, minutes, distance and the longest run in each week', () => {
    const weeks = summariseRecentWeeks(
      [
        makeWorkout({
          sourceRecordId: 'a',
          sport: 'run',
          startTime: '2026-12-15T06:00:00Z',
          durationS: 3600,
          distanceM: 10_040,
        }),
        makeWorkout({
          sourceRecordId: 'b',
          sport: 'ride',
          startTime: '2026-12-16T06:00:00Z',
          durationS: 1800,
          distanceM: 15_000,
        }),
      ],
      { timeZone: 'UTC', today: '2026-12-21', weeks: 2 },
    );
    expect(weeks).toEqual([
      {
        from: '2026-12-07',
        to: '2026-12-13',
        sessions: 0,
        minutes: 0,
        distanceKm: 0,
        longestRunKm: 0,
        sports: [],
      },
      {
        from: '2026-12-14',
        to: '2026-12-20',
        sessions: 2,
        minutes: 90,
        distanceKm: 25,
        longestRunKm: 10,
        sports: ['ride', 'run'],
      },
    ]);
  });
});

describe('validateTrainingPlan ramp baseline', () => {
  it('builds on the four-week average after one light week', () => {
    const history = Array.from({ length: 28 }, (_, index) => ({
      date: new Date(Date.parse('2026-11-23T00:00:00Z') + index * 86_400_000)
        .toISOString()
        .slice(0, 10),
      load: index < 21 ? 40 : 0,
    }));
    const violations = validateTrainingPlan(
      {
        id: 'p',
        userId: 'u',
        goalId: 'g',
        status: 'proposed',
        startDate: '2026-12-21',
        weeks: [{ index: 0, focus: 'Build', plannedLoad: 230, days: [] }],
        rationale: 'r',
        generatedBy: { model: 'm', at: now.toISOString() },
      },
      {
        id: 'g',
        userId: 'u',
        kind: 'general_fitness',
        title: 'Fit',
        availability: { daysPerWeek: 3, minutesPerDay: [60, 60, 60, 60, 60, 60, 60] },
        constraints: [],
        status: 'active',
      },
      history,
    );
    // The four-week average is 210, so 230 is within 10%.
    expect(violations).toEqual([]);
  });
});
