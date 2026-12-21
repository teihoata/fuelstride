import type {
  DailySummary,
  MetricSample,
  Readiness,
  ReadinessDriver,
  SleepSession,
  Workout,
} from '../schemas/health.js';
import type { IngestDeletion } from '../api/ingest.js';
import { userExample } from './identity.js';

export const workoutExample = {
  id: '01936c8e-1c2a-7000-8000-000000000003',
  userId: userExample.id,
  source: 'garmin',
  sourceRecordId: 'garmin-activity-10001',
  originApp: 'Garmin Connect',
  originDevice: 'Forerunner 265',
  sport: 'run',
  startTime: '2026-12-20T06:00:00Z',
  endTime: '2026-12-20T06:52:00Z',
  durationS: 3120,
  movingS: 3060,
  distanceM: 10000,
  elevationGainM: 85,
  energyKJ: 2600,
  avgHr: 152,
  maxHr: 174,
  avgPowerW: 245,
  normPowerW: 252,
  avgCadence: 176,
  hrZoneSeconds: [600, 1200, 900, 300, 0],
  rpe: 6,
  load: 85,
  notes: 'Felt strong on the hills.',
} satisfies Workout;

export const metricSampleExample = {
  id: '01936c8e-1c2a-7000-8000-000000000004',
  userId: userExample.id,
  source: 'oura',
  sourceRecordId: 'oura-sleep-hrv-2026-12-20',
  type: 'hrv_rmssd_ms',
  value: 62,
  startTime: '2026-12-19T13:00:00Z',
  endTime: '2026-12-19T21:00:00Z',
} satisfies MetricSample;

export const sleepSessionExample = {
  id: '01936c8e-1c2a-7000-8000-000000000005',
  userId: userExample.id,
  source: 'oura',
  sourceRecordId: 'oura-sleep-2026-12-20',
  startTime: '2026-12-19T13:00:00Z',
  endTime: '2026-12-19T21:00:00Z',
  stagesS: {
    awake: 1800,
    light: 12600,
    deep: 7200,
    rem: 7200,
  },
  efficiencyPct: 92,
} satisfies SleepSession;

export const readinessDriverExample = {
  key: 'hrv',
  contribution: 15,
} satisfies ReadinessDriver;

export const readinessExample = {
  status: 'ok',
  score: 78,
  drivers: [
    readinessDriverExample,
    { key: 'resting_hr', contribution: 10 },
    { key: 'sleep', contribution: 8 },
    { key: 'load', contribution: -5 },
  ],
} satisfies Readiness;

export const ingestDeletionExample = {
  kind: 'sample',
  sourceRecordId: 'oura-sleep-hrv-2026-12-19',
} satisfies IngestDeletion;

export const dailySummaryExample = {
  date: '2026-12-20',
  sleepS: 28800,
  restingHr: 48,
  hrvMs: 62,
  steps: 8420,
  activeEnergyKJ: 3200,
  weightKg: 72.4,
  load: 85,
  readiness: readinessExample,
} satisfies DailySummary;
