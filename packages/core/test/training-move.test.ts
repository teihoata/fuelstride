import { describe, expect, it } from 'vitest';

import { trainingPlanExample } from '../src/examples/training.js';
import type { PlannedWorkout, TrainingPlan } from '../src/schemas/training.js';
import { addDays } from '../src/training/dates.js';
import { moveOptions } from '../src/training/move.js';

const START = '2026-12-21';

function planWith(offsets: number[]): TrainingPlan {
  const template = trainingPlanExample.weeks[0]!.days[0]!;
  const days: PlannedWorkout[] = offsets.map((offset) => ({
    ...template,
    id: `session-${String(offset)}`,
    date: addDays(START, offset),
    intensity: 'easy',
    status: 'planned',
    completedWorkoutId: undefined,
  }));
  return {
    ...trainingPlanExample,
    startDate: START,
    weeks: [{ index: 1, focus: 'Build', plannedLoad: 100, days }],
  };
}

describe('moveOptions', () => {
  it('offers the only rest day, which leaves the old day free', () => {
    expect(moveOptions(planWith([0, 1, 2, 3, 4, 5]), 'session-0', START)).toEqual({
      dates: ['2026-12-27'],
    });
  });

  it('refuses a move that would leave no rest day', () => {
    const plan = planWith([0, 1, 2, 3, 4, 5]);
    plan.weeks[0]!.days.push({ ...plan.weeks[0]!.days[0]!, id: 'second-monday' });
    expect(moveOptions(plan, 'session-0', START).dates).toEqual([]);
  });

  it('says why when the week has no day left', () => {
    expect(moveOptions(planWith([6]), 'session-6', '2026-12-28')).toEqual({
      dates: [],
      message: 'No other day in this plan week is free for this session.',
    });
  });
});
