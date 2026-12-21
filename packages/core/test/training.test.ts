import { describe, expect, it } from 'vitest';

import {
  PLANNED_WORKOUT_STATUSES,
  PlanWeekSchema,
  PlannedWorkoutSchema,
  PlannedWorkoutStatusSchema,
  TRAINING_PLAN_STATUSES,
  TrainingPlanSchema,
  TrainingPlanStatusSchema,
  WORKOUT_INTENSITIES,
  WorkoutIntensitySchema,
  WorkoutStepSchema,
} from '../src/schemas/training.js';
import {
  planWeekExample,
  plannedWorkoutExample,
  trainingPlanExample,
  workoutStepExample,
} from '../src/examples/training.js';
import { accepts, rejects } from './helpers.js';

describe('training enums', () => {
  it('exports the documented values as arrays', () => {
    expect([...TRAINING_PLAN_STATUSES]).toEqual(['proposed', 'active', 'archived']);
    expect([...WORKOUT_INTENSITIES]).toEqual([
      'recovery',
      'easy',
      'steady',
      'tempo',
      'threshold',
      'vo2',
      'strength',
    ]);
    expect([...PLANNED_WORKOUT_STATUSES]).toEqual(['planned', 'done', 'skipped', 'moved']);
  });

  it('accepts every listed value and rejects unknown values', () => {
    for (const value of TRAINING_PLAN_STATUSES) accepts(TrainingPlanStatusSchema, value);
    rejects(TrainingPlanStatusSchema, 'draft');
    for (const value of WORKOUT_INTENSITIES) accepts(WorkoutIntensitySchema, value);
    rejects(WorkoutIntensitySchema, 'sprint');
    for (const value of PLANNED_WORKOUT_STATUSES) accepts(PlannedWorkoutStatusSchema, value);
    rejects(PlannedWorkoutStatusSchema, 'cancelled');
  });
});

describe('WorkoutStepSchema', () => {
  it('accepts the example and duration-only or distance-only steps', () => {
    accepts(WorkoutStepSchema, workoutStepExample);
    accepts(WorkoutStepSchema, { description: 'Easy jog', durationMin: 15 });
    accepts(WorkoutStepSchema, { description: 'Strides', distanceM: 800 });
  });

  it('rejects steps with neither duration nor distance and bad fields', () => {
    rejects(WorkoutStepSchema, { description: 'Strides' });
    rejects(WorkoutStepSchema, { description: 'Strides', durationMin: 0 });
    rejects(WorkoutStepSchema, { description: 'Strides', distanceM: -5 });
    rejects(WorkoutStepSchema, { description: '', durationMin: 5 });
    rejects(WorkoutStepSchema, { description: 'Strides', durationMin: 5, repeats: 0 });
    rejects(WorkoutStepSchema, { description: 'Strides', durationMin: 5, repeats: 1.5 });
    rejects(WorkoutStepSchema, { description: 'Strides', durationMin: 5, extra: true });
  });
});

describe('PlannedWorkoutSchema', () => {
  const minimalPlanned = {
    id: '01936c8e-1c2a-7000-8000-000000000022',
    date: '2026-12-22',
    sport: 'run',
    title: 'Easy run',
    purpose: 'Recovery',
    durationMin: 30,
    intensity: 'easy',
    steps: [],
    status: 'planned',
  };

  it('accepts the example, a minimal session and a completed one', () => {
    accepts(PlannedWorkoutSchema, plannedWorkoutExample);
    accepts(PlannedWorkoutSchema, minimalPlanned);
    accepts(PlannedWorkoutSchema, {
      ...minimalPlanned,
      status: 'done',
      completedWorkoutId: '01936c8e-1c2a-7000-8000-000000000023',
    });
  });

  it('rejects bad dates, durations, enums and steps', () => {
    rejects(PlannedWorkoutSchema, { ...minimalPlanned, date: '2026-02-29' });
    rejects(PlannedWorkoutSchema, { ...minimalPlanned, durationMin: 0 });
    rejects(PlannedWorkoutSchema, { ...minimalPlanned, intensity: 'sprint' });
    rejects(PlannedWorkoutSchema, { ...minimalPlanned, sport: 'quidditch' });
    rejects(PlannedWorkoutSchema, { ...minimalPlanned, status: 'cancelled' });
    rejects(PlannedWorkoutSchema, { ...minimalPlanned, title: '' });
    rejects(PlannedWorkoutSchema, {
      ...minimalPlanned,
      steps: [{ description: 'No duration or distance' }],
    });
    rejects(PlannedWorkoutSchema, {
      ...minimalPlanned,
      completedWorkoutId: '550e8400-e29b-41d4-a716-446655440000',
    });
    rejects(PlannedWorkoutSchema, { ...minimalPlanned, extra: true });
  });
});

describe('PlanWeekSchema', () => {
  it('accepts the example', () => {
    accepts(PlanWeekSchema, planWeekExample);
  });

  it('rejects bad indexes, loads and days', () => {
    rejects(PlanWeekSchema, { ...planWeekExample, index: -1 });
    rejects(PlanWeekSchema, { ...planWeekExample, index: 1.5 });
    rejects(PlanWeekSchema, { ...planWeekExample, plannedLoad: -1 });
    rejects(PlanWeekSchema, { ...planWeekExample, focus: '' });
    rejects(PlanWeekSchema, { ...planWeekExample, days: [{ title: 'Missing fields' }] });
    rejects(PlanWeekSchema, { ...planWeekExample, extra: true });
  });
});

describe('TrainingPlanSchema', () => {
  it('accepts the example', () => {
    accepts(TrainingPlanSchema, trainingPlanExample);
  });

  it('rejects empty weeks, bad dates, status and generatedBy', () => {
    rejects(TrainingPlanSchema, { ...trainingPlanExample, weeks: [] });
    rejects(TrainingPlanSchema, { ...trainingPlanExample, startDate: '2026-02-29' });
    rejects(TrainingPlanSchema, { ...trainingPlanExample, status: 'draft' });
    rejects(TrainingPlanSchema, { ...trainingPlanExample, rationale: '' });
    rejects(TrainingPlanSchema, {
      ...trainingPlanExample,
      generatedBy: { model: 'claude-opus-5-5' },
    });
    rejects(TrainingPlanSchema, {
      ...trainingPlanExample,
      generatedBy: { model: 'claude-opus-5-5', at: '2026-12-20' },
    });
    rejects(TrainingPlanSchema, {
      ...trainingPlanExample,
      generatedBy: { model: 'claude-opus-5-5', at: '2026-12-20T09:00:00Z', extra: true },
    });
    rejects(TrainingPlanSchema, {
      ...trainingPlanExample,
      weeks: [{ index: 0, focus: 'Broken', plannedLoad: 0, days: [{ title: 'Bad' }] }],
    });
    rejects(TrainingPlanSchema, { ...trainingPlanExample, extra: true });
  });
});
