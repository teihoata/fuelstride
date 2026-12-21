import type { MetricSample, SleepSession, Workout } from '../src/schemas/health.js';
import type {
  PlanWeek,
  PlannedWorkout,
  TrainingPlan,
  WorkoutIntensity,
} from '../src/schemas/training.js';
import type { Goal } from '../src/schemas/identity.js';

export const USER_ID = '01936c8e-1c2a-7000-8000-000000000001';
export const GOAL_ID = '01936c8e-1c2a-7000-8000-000000000002';
export const PLAN_ID = '01936c8e-1c2a-7000-8000-000000000006';

export function uuid(n: number): string {
  return `01936c8e-1c2a-7000-8000-${String(n).padStart(12, '0')}`;
}

export function makeWorkout(overrides: Partial<Workout> = {}): Workout {
  return {
    id: uuid(100),
    userId: USER_ID,
    source: 'manual',
    sourceRecordId: 'manual-1',
    sport: 'run',
    startTime: '2026-12-20T06:00:00Z',
    endTime: '2026-12-20T06:45:00Z',
    durationS: 2700,
    ...overrides,
  };
}

export function makeSample(overrides: Partial<MetricSample> = {}): MetricSample {
  return {
    id: uuid(200),
    userId: USER_ID,
    source: 'oura',
    sourceRecordId: 'oura-sample-1',
    type: 'steps',
    value: 1000,
    startTime: '2026-12-19T11:00:00Z',
    endTime: '2026-12-19T12:00:00Z',
    ...overrides,
  };
}

export function makeSleep(overrides: Partial<SleepSession> = {}): SleepSession {
  return {
    id: uuid(300),
    userId: USER_ID,
    source: 'oura',
    sourceRecordId: 'oura-sleep-1',
    startTime: '2026-12-19T12:00:00Z',
    endTime: '2026-12-19T20:00:00Z',
    ...overrides,
  };
}

export function makePlannedWorkout(overrides: Partial<PlannedWorkout> = {}): PlannedWorkout {
  return {
    id: uuid(400),
    date: '2026-12-21',
    sport: 'run',
    title: 'Easy run',
    purpose: 'Aerobic base',
    durationMin: 40,
    intensity: 'easy',
    steps: [],
    status: 'planned',
    ...overrides,
  };
}

export function makeWeek(overrides: Partial<PlanWeek> = {}): PlanWeek {
  return {
    index: 0,
    focus: 'Base',
    plannedLoad: 100,
    days: [],
    ...overrides,
  };
}

export function makePlan(overrides: Partial<TrainingPlan> = {}): TrainingPlan {
  return {
    id: PLAN_ID,
    userId: USER_ID,
    goalId: GOAL_ID,
    status: 'proposed',
    startDate: '2026-12-21',
    weeks: [makeWeek({ days: [makePlannedWorkout()] })],
    rationale: 'Test plan',
    generatedBy: { model: 'test-model', at: '2026-12-20T09:00:00Z' },
    ...overrides,
  };
}

export function makeGoal(overrides: Partial<Goal> = {}): Goal {
  return {
    id: GOAL_ID,
    userId: USER_ID,
    kind: 'general_fitness',
    title: 'Get fitter',
    availability: {
      daysPerWeek: 5,
      minutesPerDay: [60, 60, 60, 60, 60, 60, 60],
    },
    constraints: [],
    status: 'active',
    ...overrides,
  };
}

export function sessions(
  startDate: string,
  items: readonly {
    dayOffset: number;
    id: number;
    intensity: WorkoutIntensity;
    durationMin?: number;
    status?: PlannedWorkout['status'];
  }[],
): PlannedWorkout[] {
  const base = Date.parse(`${startDate}T00:00:00Z`);
  return items.map((item) =>
    makePlannedWorkout({
      id: uuid(item.id),
      date: new Date(base + item.dayOffset * 86_400_000).toISOString().slice(0, 10),
      intensity: item.intensity,
      durationMin: item.durationMin ?? 40,
      ...(item.status === undefined ? {} : { status: item.status }),
    }),
  );
}
