import { describe, expect, it } from 'vitest';

import {
  HARD_INTENSITIES,
  LOW_BASE_WEEKLY_LOAD,
  validateTrainingPlan,
  type TrainingPlanViolation,
} from '../src/training/index.js';
import { makeGoal, makePlan, makeWeek, sessions, uuid } from './training-helpers.js';

const START = '2026-12-21'; // Monday

function rampViolations(
  plan: ReturnType<typeof makePlan>,
  history: Parameters<typeof validateTrainingPlan>[2] = [],
) {
  return validateTrainingPlan(
    plan,
    makeGoal({
      availability: { daysPerWeek: 7, minutesPerDay: [120, 120, 120, 120, 120, 120, 120] },
    }),
    history,
  ).filter(
    (violation): violation is Extract<TrainingPlanViolation, { code: 'weekly_load_ramp' }> =>
      violation.code === 'weekly_load_ramp',
  );
}

describe('validateTrainingPlan', () => {
  it('accepts a valid plan and exports the hard intensities', () => {
    expect([...HARD_INTENSITIES]).toEqual(['tempo', 'threshold', 'vo2']);
    expect(LOW_BASE_WEEKLY_LOAD).toBe(100);
    const plan = makePlan({
      weeks: [
        makeWeek({
          plannedLoad: 100,
          days: sessions(START, [
            { dayOffset: 0, id: 1, intensity: 'easy' },
            { dayOffset: 2, id: 2, intensity: 'steady' },
            { dayOffset: 4, id: 3, intensity: 'easy' },
          ]),
        }),
        makeWeek({
          index: 1,
          plannedLoad: 110,
          days: sessions(START, [
            { dayOffset: 7, id: 4, intensity: 'easy' },
            { dayOffset: 9, id: 5, intensity: 'threshold' },
            { dayOffset: 11, id: 6, intensity: 'easy' },
          ]),
        }),
      ],
    });
    expect(validateTrainingPlan(plan, makeGoal())).toEqual([]);
  });

  describe('weekly load ramp', () => {
    it.each([
      { name: '10% boundary passes', previous: 100, planned: 110, violation: false },
      { name: 'above 10% fails', previous: 100, planned: 110.01, violation: true, allowedPct: 10 },
      { name: 'low base 15% boundary passes', previous: 50, planned: 57.5, violation: false },
      {
        name: 'low base above 15% fails',
        previous: 50,
        planned: 58,
        violation: true,
        allowedPct: 15,
      },
      { name: 'zero previous load skips the check', previous: 0, planned: 500, violation: false },
    ])('$name', ({ previous, planned, violation, allowedPct }) => {
      const plan = makePlan({
        weeks: [
          makeWeek({ plannedLoad: previous, days: [] }),
          makeWeek({ index: 1, plannedLoad: planned, days: [] }),
        ],
      });
      const found = rampViolations(plan);
      if (!violation) {
        expect(found).toEqual([]);
      } else {
        expect(found).toHaveLength(1);
        expect(found[0]).toMatchObject({
          week: 1,
          previousLoad: previous,
          plannedLoad: planned,
          allowedPct,
          allowedLoad: (previous * (100 + (allowedPct ?? 0))) / 100,
        });
      }
    });

    it('uses the trailing history week for week 0 when history exists', () => {
      const history = [
        // Seven days in the window 14/12..20/12 with total load 200.
        { date: '2026-12-14', load: 200 },
        { date: '2026-12-15', load: 0 },
        { date: '2026-12-16', load: 0 },
        { date: '2026-12-17', load: 0 },
        { date: '2026-12-18', load: 0 },
        { date: '2026-12-19', load: 0 },
        { date: '2026-12-20', load: 0 },
      ];
      const failing = makePlan({
        weeks: [makeWeek({ plannedLoad: 221, days: [] })],
      });
      expect(rampViolations(failing, history)).toEqual([
        {
          code: 'weekly_load_ramp',
          week: 0,
          previousLoad: 200,
          plannedLoad: 221,
          allowedPct: 10,
          allowedLoad: 220,
        },
      ]);
      const passing = makePlan({
        weeks: [makeWeek({ plannedLoad: 220, days: [] })],
      });
      expect(rampViolations(passing, history)).toEqual([]);
    });

    it('ignores history outside the trailing week and zero-load history', () => {
      const oldHistory = [{ date: '2026-12-10', load: 500 }];
      const plan = makePlan({ weeks: [makeWeek({ plannedLoad: 1000, days: [] })] });
      expect(rampViolations(plan, oldHistory)).toEqual([]);

      const zeroHistory = [{ date: '2026-12-15', load: 0 }];
      expect(rampViolations(plan, zeroHistory)).toEqual([]);
    });
  });

  describe('rest days and availability', () => {
    it('flags a week with a session on all seven days', () => {
      const plan = makePlan({
        weeks: [
          makeWeek({
            days: sessions(
              START,
              Array.from({ length: 7 }, (_, dayOffset) => ({
                dayOffset,
                id: dayOffset + 1,
                intensity: 'easy' as const,
                durationMin: 30,
              })),
            ),
          }),
        ],
      });
      const violations = validateTrainingPlan(
        plan,
        makeGoal({ availability: { daysPerWeek: 7, minutesPerDay: [60, 60, 60, 60, 60, 60, 60] } }),
      );
      expect(violations).toContainEqual({ code: 'no_rest_day', week: 0 });
    });

    it.each(['skipped', 'moved'] as const)(
      'ignores %s sessions when checking rest days',
      (status) => {
        const days = sessions(
          START,
          Array.from({ length: 7 }, (_, dayOffset) => ({
            dayOffset,
            id: dayOffset + 1,
            intensity: 'easy' as const,
            durationMin: 30,
            ...(dayOffset === 6 ? { status } : {}),
          })),
        );
        const plan = makePlan({ weeks: [makeWeek({ days })] });
        expect(
          validateTrainingPlan(
            plan,
            makeGoal({
              availability: { daysPerWeek: 7, minutesPerDay: [60, 60, 60, 60, 60, 60, 60] },
            }),
          ),
        ).toEqual([]);
      },
    );

    it('limits distinct training days per week, not sessions', () => {
      const tooMany = makePlan({
        weeks: [
          makeWeek({
            days: sessions(START, [
              { dayOffset: 0, id: 1, intensity: 'easy' },
              { dayOffset: 1, id: 2, intensity: 'easy' },
              { dayOffset: 3, id: 3, intensity: 'easy' },
              { dayOffset: 5, id: 4, intensity: 'easy' },
            ]),
          }),
        ],
      });
      expect(
        validateTrainingPlan(
          tooMany,
          makeGoal({
            availability: { daysPerWeek: 3, minutesPerDay: [60, 60, 60, 60, 60, 60, 60] },
          }),
        ),
      ).toContainEqual({
        code: 'availability_days_exceeded',
        week: 0,
        plannedDays: 4,
        allowedDays: 3,
      });

      const sameDay = makePlan({
        weeks: [
          makeWeek({
            days: sessions(START, [
              { dayOffset: 0, id: 1, intensity: 'easy', durationMin: 20 },
              { dayOffset: 0, id: 2, intensity: 'easy', durationMin: 20 },
              { dayOffset: 1, id: 3, intensity: 'easy' },
              { dayOffset: 3, id: 4, intensity: 'easy' },
            ]),
          }),
        ],
      });
      expect(
        validateTrainingPlan(
          sameDay,
          makeGoal({
            availability: { daysPerWeek: 3, minutesPerDay: [60, 60, 60, 60, 60, 60, 60] },
          }),
        ),
      ).toEqual([]);
    });

    it('limits daily minutes by weekday with Monday = 0 and ignores skipped sessions', () => {
      const plan = makePlan({
        weeks: [
          makeWeek({
            days: sessions(START, [
              { dayOffset: 0, id: 1, intensity: 'easy', durationMin: 30 },
              { dayOffset: 0, id: 2, intensity: 'easy', durationMin: 20 },
              { dayOffset: 1, id: 3, intensity: 'easy', durationMin: 61 },
              { dayOffset: 2, id: 4, intensity: 'easy', durationMin: 30, status: 'skipped' },
              { dayOffset: 6, id: 5, intensity: 'easy', durationMin: 60 },
            ]),
          }),
        ],
      });
      const goal = makeGoal({
        availability: { daysPerWeek: 5, minutesPerDay: [0, 45, 60, 60, 60, 60, 60] },
      });
      const violations = validateTrainingPlan(plan, goal);
      expect(violations).toContainEqual({
        code: 'availability_minutes_exceeded',
        date: '2026-12-21',
        weekday: 0,
        plannedMinutes: 50,
        allowedMinutes: 0,
      });
      expect(violations).toContainEqual({
        code: 'availability_minutes_exceeded',
        date: '2026-12-22',
        weekday: 1,
        plannedMinutes: 61,
        allowedMinutes: 45,
      });
      expect(
        violations.some((violation) => 'date' in violation && violation.date === '2026-12-23'),
      ).toBe(false);
      expect(
        violations.some((violation) => 'date' in violation && violation.date === '2026-12-27'),
      ).toBe(false);
    });

    it('does not flag an activity when the allowed minutes array value is absent', () => {
      const plan = makePlan({
        weeks: [
          makeWeek({
            days: sessions(START, [{ dayOffset: 0, id: 1, intensity: 'easy', durationMin: 10 }]),
          }),
        ],
      });
      const goal = makeGoal({
        availability: {
          daysPerWeek: 5,
          // Deliberately malformed runtime input to cover the defensive fallback.
          minutesPerDay: [] as unknown as number[],
        },
      });
      expect(validateTrainingPlan(plan, goal)).toContainEqual({
        code: 'availability_minutes_exceeded',
        date: '2026-12-21',
        weekday: 0,
        plannedMinutes: 10,
        allowedMinutes: 0,
      });
    });
  });

  describe('hard sessions back to back', () => {
    it.each([
      {
        name: 'tempo then threshold',
        items: [
          { dayOffset: 0, id: 1, intensity: 'tempo' as const },
          { dayOffset: 1, id: 2, intensity: 'threshold' as const },
        ],
        count: 1,
      },
      {
        name: 'threshold then vo2',
        items: [
          { dayOffset: 0, id: 1, intensity: 'threshold' as const },
          { dayOffset: 1, id: 2, intensity: 'vo2' as const },
        ],
        count: 1,
      },
      {
        name: 'non-adjacent hard days',
        items: [
          { dayOffset: 0, id: 1, intensity: 'tempo' as const },
          { dayOffset: 2, id: 2, intensity: 'vo2' as const },
        ],
        count: 0,
      },
      {
        name: 'strength is not in the hard set',
        items: [
          { dayOffset: 0, id: 1, intensity: 'tempo' as const },
          { dayOffset: 1, id: 2, intensity: 'strength' as const },
        ],
        count: 0,
      },
      {
        name: 'two hard sessions on the same day only',
        items: [
          { dayOffset: 0, id: 1, intensity: 'tempo' as const },
          { dayOffset: 0, id: 2, intensity: 'vo2' as const },
        ],
        count: 0,
      },
      {
        name: 'a skipped hard session breaks the chain',
        items: [
          { dayOffset: 0, id: 1, intensity: 'tempo' as const },
          { dayOffset: 1, id: 2, intensity: 'vo2' as const, status: 'skipped' as const },
          { dayOffset: 2, id: 3, intensity: 'threshold' as const },
        ],
        count: 0,
      },
      {
        name: 'three hard days in a row yields two violations',
        items: [
          { dayOffset: 0, id: 5, intensity: 'tempo' as const },
          { dayOffset: 1, id: 3, intensity: 'threshold' as const },
          { dayOffset: 2, id: 4, intensity: 'vo2' as const },
        ],
        count: 2,
      },
    ])('$name', ({ items, count }) => {
      const plan = makePlan({
        weeks: [makeWeek({ days: sessions(START, items) })],
      });
      const goal = makeGoal({
        availability: { daysPerWeek: 7, minutesPerDay: [120, 120, 120, 120, 120, 120, 120] },
      });
      const violations = validateTrainingPlan(plan, goal).filter(
        (violation) => violation.code === 'hard_sessions_back_to_back',
      );
      expect(violations).toHaveLength(count);
    });

    it('reports adjacent dates and the first workout id in sorted order', () => {
      const plan = makePlan({
        weeks: [
          makeWeek({
            days: [
              ...sessions(START, [
                { dayOffset: 0, id: 9, intensity: 'tempo' },
                { dayOffset: 0, id: 2, intensity: 'threshold' },
              ]),
              ...sessions(START, [
                { dayOffset: 1, id: 8, intensity: 'vo2' },
                { dayOffset: 1, id: 4, intensity: 'tempo' },
              ]),
            ],
          }),
        ],
      });
      const violations = validateTrainingPlan(
        plan,
        makeGoal({
          availability: { daysPerWeek: 7, minutesPerDay: [120, 120, 120, 120, 120, 120, 120] },
        }),
      ).filter((violation) => violation.code === 'hard_sessions_back_to_back');
      expect(violations).toEqual([
        {
          code: 'hard_sessions_back_to_back',
          dates: ['2026-12-21', '2026-12-22'],
          workoutIds: [uuid(2), uuid(4)],
        },
      ]);
    });
  });

  describe('taper before an event', () => {
    const eventGoal = (targetDate?: string) =>
      makeGoal({
        kind: 'event',
        ...(targetDate === undefined ? {} : { targetDate }),
        availability: { daysPerWeek: 7, minutesPerDay: [120, 120, 120, 120, 120, 120, 120] },
      });

    it('requires the event week to be at most 80% of the previous peak', () => {
      const plan = makePlan({
        weeks: [
          makeWeek({ plannedLoad: 100, days: [] }),
          makeWeek({ index: 1, plannedLoad: 81, days: [] }),
        ],
      });
      const violations = validateTrainingPlan(plan, eventGoal('2027-01-03'));
      expect(violations).toEqual([
        {
          code: 'taper_missing',
          eventDate: '2027-01-03',
          week: 1,
          plannedLoad: 81,
          peakLoad: 100,
          allowedLoad: 80,
        },
      ]);

      const passing = makePlan({
        weeks: [
          makeWeek({ plannedLoad: 100, days: [] }),
          makeWeek({ index: 1, plannedLoad: 80, days: [] }),
        ],
      });
      expect(validateTrainingPlan(passing, eventGoal('2027-01-03'))).toEqual([]);
    });

    it('uses the highest earlier week as the peak', () => {
      const plan = makePlan({
        weeks: [
          makeWeek({ plannedLoad: 90, days: [] }),
          makeWeek({ index: 1, plannedLoad: 100, days: [] }),
          makeWeek({ index: 2, plannedLoad: 81, days: [] }),
        ],
      });
      const violations = validateTrainingPlan(plan, eventGoal('2027-01-10'));
      expect(violations).toContainEqual({
        code: 'taper_missing',
        eventDate: '2027-01-10',
        week: 2,
        plannedLoad: 81,
        peakLoad: 100,
        allowedLoad: 80,
      });
    });

    it('uses trailing history when the event is in week 0 and skips without a peak', () => {
      const plan = makePlan({
        weeks: [makeWeek({ plannedLoad: 85, days: [] })],
      });
      const history = [{ date: '2026-12-15', load: 100 }];
      expect(validateTrainingPlan(plan, eventGoal('2026-12-24'), history)).toEqual([
        {
          code: 'taper_missing',
          eventDate: '2026-12-24',
          week: 0,
          plannedLoad: 85,
          peakLoad: 100,
          allowedLoad: 80,
        },
      ]);
      expect(validateTrainingPlan(plan, eventGoal('2026-12-24'), [])).toEqual([]);
      const zeroPeak = makePlan({ weeks: [makeWeek({ plannedLoad: 10, days: [] })] });
      expect(validateTrainingPlan(zeroPeak, eventGoal('2026-12-24'), [])).toEqual([]);
    });

    it('does not check non-event goals, missing target dates or events outside the plan', () => {
      const plan = makePlan({
        weeks: [
          makeWeek({ plannedLoad: 100, days: [] }),
          makeWeek({ index: 1, plannedLoad: 100, days: [] }),
        ],
      });
      expect(validateTrainingPlan(plan, makeGoal({ kind: 'performance' }))).toEqual([]);
      expect(validateTrainingPlan(plan, eventGoal())).toEqual([]);
      expect(validateTrainingPlan(plan, eventGoal('2026-12-20'))).toEqual([]);
      expect(validateTrainingPlan(plan, eventGoal('2027-01-04'))).toEqual([]);
    });
  });
});
