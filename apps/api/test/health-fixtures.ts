import type { MetricSample, SleepSession, Workout } from '@fuelstride/core';

import { apiRequest, readJson, type TestHarness } from './harness.js';

export function id(n: number): string {
  return `01936c8e-1c2a-7000-8000-${String(n).padStart(12, '0')}`;
}

export function makeWorkout(userId: string, overrides: Partial<Workout> & { n: number }): Workout {
  const { n, ...rest } = overrides;
  return {
    id: id(n),
    userId,
    source: 'manual',
    sourceRecordId: `manual-workout-${String(n)}`,
    sport: 'run',
    startTime: '2026-12-20T06:00:00Z',
    endTime: '2026-12-20T06:45:00Z',
    durationS: 2700,
    ...rest,
  };
}

export function makeSample(
  userId: string,
  overrides: Partial<MetricSample> & { n: number },
): MetricSample {
  const { n, ...rest } = overrides;
  return {
    id: id(n),
    userId,
    source: 'oura',
    sourceRecordId: `oura-sample-${String(n)}`,
    type: 'steps',
    value: 1000,
    startTime: '2026-12-19T11:00:00Z',
    endTime: '2026-12-19T12:00:00Z',
    ...rest,
  };
}

export function makeSleep(
  userId: string,
  overrides: Partial<SleepSession> & { n: number },
): SleepSession {
  const { n, ...rest } = overrides;
  return {
    id: id(n),
    userId,
    source: 'oura',
    sourceRecordId: `oura-sleep-${String(n)}`,
    startTime: '2026-12-19T12:00:00Z',
    endTime: '2026-12-19T20:00:00Z',
    stagesS: { awake: 1800, light: 12600, deep: 7200, rem: 7200 },
    ...rest,
  };
}

export interface BatchBody {
  workouts?: Workout[];
  samples?: MetricSample[];
  sleep?: SleepSession[];
  deletions?: { kind: 'workout' | 'sample' | 'sleep'; sourceRecordId: string }[];
}

export async function postBatch(
  harness: TestHarness,
  token: string,
  body: BatchBody,
  headers: Record<string, string> = {},
): Promise<Response> {
  return apiRequest(harness.app, '/v1/ingest/batch', {
    method: 'POST',
    token,
    body,
    headers,
  });
}

export async function ingestOk(
  harness: TestHarness,
  token: string,
  body: BatchBody,
  headers: Record<string, string> = {},
): Promise<{ workouts: number; samples: number; sleep: number }> {
  const response = await postBatch(harness, token, body, headers);
  if (response.status !== 200) {
    throw new Error(
      `ingest failed with ${String(response.status)}: ${JSON.stringify(await readJson(response))}`,
    );
  }
  return readJson(response);
}
