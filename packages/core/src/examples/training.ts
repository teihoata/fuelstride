import type { PlanWeek, PlannedWorkout, TrainingPlan, WorkoutStep } from '../schemas/training.js';
import { goalExample, userExample } from './identity.js';

export const workoutStepExample = {
  description: 'Threshold intervals',
  durationMin: 8,
  distanceM: 1600,
  target: '4:20-4:30 /km',
  repeats: 4,
} satisfies WorkoutStep;

export const plannedWorkoutExample = {
  id: '01936c8e-1c2a-7000-8000-000000000007',
  date: '2026-12-22',
  sport: 'run',
  title: 'Threshold intervals',
  purpose: 'Build lactate threshold',
  durationMin: 50,
  intensity: 'threshold',
  steps: [workoutStepExample],
  status: 'planned',
} satisfies PlannedWorkout;

export const planWeekExample = {
  index: 1,
  focus: 'Base building',
  plannedLoad: 320,
  days: [plannedWorkoutExample],
} satisfies PlanWeek;

export const trainingPlanExample = {
  id: '01936c8e-1c2a-7000-8000-000000000006',
  userId: userExample.id,
  goalId: goalExample.id,
  status: 'active',
  startDate: '2026-12-21',
  weeks: [planWeekExample],
  rationale: 'A progressive four-week build with a cutback every fourth week.',
  generatedBy: {
    model: 'claude-opus-5-5',
    at: '2026-12-20T09:00:00Z',
  },
} satisfies TrainingPlan;
