import { describe, expect, it } from 'vitest';

import {
  DailySummarySchema,
  METRIC_TYPES,
  MetricSampleSchema,
  MetricTypeSchema,
  READINESS_DRIVERS,
  READINESS_STATUSES,
  ReadinessDriverSchema,
  ReadinessSchema,
  SOURCE_IDS,
  SPORTS,
  SleepSessionSchema,
  SourceIdSchema,
  SportSchema,
  WorkoutSchema,
} from '../src/schemas/health.js';
import {
  dailySummaryExample,
  metricSampleExample,
  readinessDriverExample,
  readinessExample,
  sleepSessionExample,
  workoutExample,
} from '../src/examples/health.js';
import { accepts, rejects } from './helpers.js';

const USER_ID = '01936c8e-1c2a-7000-8000-000000000001';

describe('health enums', () => {
  it('exports the documented values as arrays', () => {
    expect([...SOURCE_IDS]).toEqual([
      'apple_health',
      'health_connect',
      'strava',
      'garmin',
      'oura',
      'whoop',
      'polar',
      'withings',
      'google_health',
      'file_import',
      'manual',
    ]);
    expect([...SPORTS]).toEqual([
      'run',
      'trail_run',
      'ride',
      'virtual_ride',
      'swim',
      'open_water_swim',
      'walk',
      'hike',
      'row',
      'strength',
      'yoga',
      'pilates',
      'hiit',
      'ski',
      'paddle',
      'team_sport',
      'other',
    ]);
    expect([...METRIC_TYPES]).toEqual([
      'steps',
      'active_energy_kj',
      'resting_energy_kj',
      'resting_hr',
      'heart_rate_bpm',
      'hrv_rmssd_ms',
      'hrv_sdnn_ms',
      'vo2max',
      'weight_kg',
      'body_fat_pct',
      'body_fat_mass_kg',
      'muscle_mass_kg',
      'bone_mass_kg',
      'respiratory_rate',
      'spo2_pct',
      'readiness_score',
      'recovery_score',
      'strain_score',
      'body_battery',
      'sleep_score',
      'skin_temp_delta_c',
    ]);
    expect([...READINESS_DRIVERS]).toEqual(['hrv', 'resting_hr', 'sleep', 'load']);
    expect([...READINESS_STATUSES]).toEqual(['insufficient_data', 'ok']);
  });

  it('accepts every listed value and rejects unknown values', () => {
    for (const value of SOURCE_IDS) accepts(SourceIdSchema, value);
    rejects(SourceIdSchema, 'fitbit');
    for (const value of SPORTS) accepts(SportSchema, value);
    rejects(SportSchema, 'quidditch');
    for (const value of METRIC_TYPES) accepts(MetricTypeSchema, value);
    rejects(MetricTypeSchema, 'blood_pressure');
  });
});

describe('WorkoutSchema', () => {
  const minimalWorkout = {
    id: '01936c8e-1c2a-7000-8000-000000000020',
    userId: USER_ID,
    source: 'manual',
    sourceRecordId: 'manual-1',
    sport: 'other',
    startTime: '2026-12-20T06:00:00Z',
    endTime: '2026-12-20T06:30:00Z',
    durationS: 0,
  };

  it('accepts the full example and a minimal workout', () => {
    accepts(WorkoutSchema, workoutExample);
    accepts(WorkoutSchema, minimalWorkout);
  });

  it('accepts partial heart-rate bounds', () => {
    accepts(WorkoutSchema, { ...minimalWorkout, avgHr: 140 });
    accepts(WorkoutSchema, { ...minimalWorkout, maxHr: 180 });
    accepts(WorkoutSchema, { ...minimalWorkout, avgHr: 150, maxHr: 150 });
  });

  it('rejects an end before the start', () => {
    rejects(WorkoutSchema, { ...minimalWorkout, endTime: '2026-12-20T05:59:59Z' });
  });

  it('rejects average heart rate above max and invalid optional fields', () => {
    rejects(WorkoutSchema, { ...minimalWorkout, avgHr: 181, maxHr: 180 });
    rejects(WorkoutSchema, { ...workoutExample, rpe: 0 });
    rejects(WorkoutSchema, { ...workoutExample, rpe: 11 });
    rejects(WorkoutSchema, { ...workoutExample, rpe: 5.5 });
    rejects(WorkoutSchema, { ...workoutExample, hrZoneSeconds: [600, 1200, 900, 300] });
    rejects(WorkoutSchema, { ...workoutExample, distanceM: -1 });
    rejects(WorkoutSchema, { ...workoutExample, energyKJ: -10 });
    rejects(WorkoutSchema, { ...workoutExample, source: 'fitbit' });
    rejects(WorkoutSchema, { ...workoutExample, sport: 'quidditch' });
    rejects(WorkoutSchema, { ...workoutExample, sourceRecordId: '' });
    rejects(WorkoutSchema, { ...workoutExample, notes: '' });
    rejects(WorkoutSchema, { ...workoutExample, extra: true });
    rejects(WorkoutSchema, { ...minimalWorkout, userId: undefined });
  });
});

describe('MetricSampleSchema', () => {
  it('accepts the example and a negative temperature delta', () => {
    accepts(MetricSampleSchema, metricSampleExample);
    accepts(MetricSampleSchema, {
      ...metricSampleExample,
      type: 'skin_temp_delta_c',
      value: -0.4,
    });
  });

  it('rejects bad ranges, types and missing fields', () => {
    rejects(MetricSampleSchema, {
      ...metricSampleExample,
      endTime: '2026-12-19T12:59:59Z',
    });
    rejects(MetricSampleSchema, { ...metricSampleExample, type: 'blood_pressure' });
    rejects(MetricSampleSchema, { ...metricSampleExample, value: Number.POSITIVE_INFINITY });
    rejects(MetricSampleSchema, { ...metricSampleExample, sourceRecordId: '' });
    rejects(MetricSampleSchema, { ...metricSampleExample, extra: true });
    rejects(MetricSampleSchema, { id: metricSampleExample.id, userId: USER_ID });
  });
});

describe('SleepSessionSchema', () => {
  const minimalSleep = {
    id: '01936c8e-1c2a-7000-8000-000000000021',
    userId: USER_ID,
    source: 'apple_health',
    sourceRecordId: 'sleep-1',
    startTime: '2026-12-19T13:00:00Z',
    endTime: '2026-12-19T21:00:00Z',
  };

  it('accepts the example and a session without stages or efficiency', () => {
    accepts(SleepSessionSchema, sleepSessionExample);
    accepts(SleepSessionSchema, minimalSleep);
  });

  it('rejects bad timings, stages and efficiency', () => {
    rejects(SleepSessionSchema, { ...minimalSleep, endTime: '2026-12-19T12:00:00Z' });
    rejects(SleepSessionSchema, {
      ...sleepSessionExample,
      stagesS: { ...sleepSessionExample.stagesS, deep: -1 },
    });
    rejects(SleepSessionSchema, {
      ...sleepSessionExample,
      stagesS: { awake: 10, light: 20, deep: 30 },
    });
    rejects(SleepSessionSchema, {
      ...sleepSessionExample,
      stagesS: { ...sleepSessionExample.stagesS, rem: 1, other: 2 },
    });
    rejects(SleepSessionSchema, { ...sleepSessionExample, efficiencyPct: 101 });
    rejects(SleepSessionSchema, { ...sleepSessionExample, efficiencyPct: -1 });
    rejects(SleepSessionSchema, { ...sleepSessionExample, extra: true });
  });
});

describe('ReadinessSchema', () => {
  it('accepts the example, insufficient data and each driver key', () => {
    accepts(ReadinessDriverSchema, readinessDriverExample);
    accepts(ReadinessSchema, readinessExample);
    accepts(ReadinessSchema, { status: 'insufficient_data' });
    accepts(ReadinessSchema, {
      status: 'ok',
      score: 0,
      drivers: READINESS_DRIVERS.map((key) => ({ key, contribution: 0 })),
    });
  });

  it('rejects bad drivers and scores', () => {
    rejects(ReadinessDriverSchema, { ...readinessDriverExample, key: 'steps' });
    rejects(ReadinessDriverSchema, {
      ...readinessDriverExample,
      contribution: Number.NaN,
    });
    rejects(ReadinessDriverSchema, { contribution: 5 });
    rejects(ReadinessSchema, { status: 'ok', score: 101, drivers: [] });
    rejects(ReadinessSchema, { status: 'ok', score: -1, drivers: [] });
    rejects(ReadinessSchema, { status: 'ok', score: 79.5, drivers: [] });
    rejects(ReadinessSchema, { status: 'ok', score: 78 });
    rejects(ReadinessSchema, { status: 'unknown' });
    rejects(ReadinessSchema, { ...readinessExample, extra: true });
  });
});

describe('DailySummarySchema', () => {
  it('accepts the example and a minimal summary', () => {
    accepts(DailySummarySchema, dailySummaryExample);
    accepts(DailySummarySchema, { date: '2026-12-20', load: 0 });
  });

  it('rejects bad dates, steps, measurements and extra fields', () => {
    rejects(DailySummarySchema, { date: '2026-02-29', load: 0 });
    rejects(DailySummarySchema, { date: '2026-12-20', load: -1 });
    rejects(DailySummarySchema, { date: '2026-12-20', load: 0, steps: -1 });
    rejects(DailySummarySchema, { date: '2026-12-20', load: 0, steps: 10.5 });
    rejects(DailySummarySchema, { date: '2026-12-20', load: 0, restingHr: 0 });
    rejects(DailySummarySchema, { date: '2026-12-20', load: 0, weightKg: -70 });
    rejects(DailySummarySchema, { date: '2026-12-20' });
    rejects(DailySummarySchema, { ...dailySummaryExample, extra: true });
  });
});
