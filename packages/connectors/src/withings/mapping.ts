import {
  kcalToKj,
  MetricSampleSchema,
  SleepSessionSchema,
  type MetricSample,
  type MetricType,
  type SleepSession,
} from '@fuelstride/core';

import { deterministicUuidV7 } from '../ids.js';
import { parseProviderPayload } from '../parse.js';
import type { WithingsActivity, WithingsMeasureGroup, WithingsSleepSummary } from './schemas.js';

const WITHINGS_MEASURE_TYPES: Readonly<Record<number, MetricType>> = {
  1: 'weight_kg',
  6: 'body_fat_pct',
  8: 'body_fat_mass_kg',
  76: 'muscle_mass_kg',
  88: 'bone_mass_kg',
};

/**
 * Withings encodes each measure as `value × 10^unit` (for example 7500 with
 * unit -2 is 75.00 kg). Trims floating point noise from the exponent step.
 */
export function decodeWithingsMeasureValue(value: number, unit: number): number {
  const decoded = value * 10 ** unit;
  return Number(decoded.toPrecision(15));
}

/** Maps a Withings measurement type id to a core MetricType, or undefined when not supported. */
export function mapWithingsMeasureType(type: number): MetricType | undefined {
  return WITHINGS_MEASURE_TYPES[type];
}

function epochIso(seconds: number): string {
  return new Date(seconds * 1000).toISOString();
}

function dayPointUtc(date: string): string {
  return `${date}T00:00:00.000Z`;
}

function metricSample(
  userId: string,
  sourceRecordId: string,
  type: MetricType,
  value: number,
  startTime: string,
  endTime: string,
): MetricSample {
  return parseProviderPayload(
    MetricSampleSchema,
    {
      id: deterministicUuidV7(sourceRecordId),
      userId,
      source: 'withings',
      sourceRecordId,
      type,
      value,
      startTime,
      endTime,
    },
    `Withings metric ${sourceRecordId}`,
    'withings',
  );
}

export function mapWithingsMeasureGroup(
  group: WithingsMeasureGroup,
  userId: string,
): MetricSample[] {
  const time = epochIso(group.date);
  const samples: MetricSample[] = [];
  for (const measure of group.measures) {
    const type = mapWithingsMeasureType(measure.type);
    if (type === undefined) continue;
    samples.push(
      metricSample(
        userId,
        `withings:measure:${group.grpid}:${String(measure.type)}`,
        type,
        decodeWithingsMeasureValue(measure.value, measure.unit),
        time,
        time,
      ),
    );
  }
  return samples;
}

export function mapWithingsActivity(activity: WithingsActivity, userId: string): MetricSample[] {
  const time = dayPointUtc(activity.date);
  const samples: MetricSample[] = [];
  if (typeof activity.steps === 'number') {
    samples.push(
      metricSample(
        userId,
        `withings:activity:${activity.date}:steps`,
        'steps',
        activity.steps,
        time,
        time,
      ),
    );
  }
  if (typeof activity.calories === 'number') {
    samples.push(
      metricSample(
        userId,
        `withings:activity:${activity.date}:active_energy_kj`,
        'active_energy_kj',
        kcalToKj(activity.calories),
        time,
        time,
      ),
    );
  }
  return samples;
}

export interface MappedWithingsSleep {
  sleepSession: SleepSession;
  samples: MetricSample[];
}

function sleepStages(data: WithingsSleepSummary['data']): SleepSession['stagesS'] | undefined {
  if (data === undefined) return undefined;
  const awake = data.wakeupduration;
  const light = data.lightsleepduration;
  const deep = data.deepsleepduration;
  const rem = data.remsleepduration;
  if (
    typeof awake !== 'number' ||
    typeof light !== 'number' ||
    typeof deep !== 'number' ||
    typeof rem !== 'number'
  ) {
    return undefined;
  }
  return { awake, light, deep, rem };
}

export function mapWithingsSleepSummary(
  summary: WithingsSleepSummary,
  userId: string,
): MappedWithingsSleep {
  const startTime = epochIso(summary.startdate);
  const endTime = epochIso(summary.enddate);
  const sourceRecordId = `withings:sleep:${summary.id}`;
  const candidate: Record<string, unknown> = {
    id: deterministicUuidV7(sourceRecordId),
    userId,
    source: 'withings',
    sourceRecordId,
    startTime,
    endTime,
  };
  const stagesS = sleepStages(summary.data);
  if (stagesS !== undefined) candidate.stagesS = stagesS;
  const efficiency = summary.data?.sleep_efficiency;
  if (typeof efficiency === 'number' && Number.isFinite(efficiency)) {
    const percent = efficiency <= 1 ? efficiency * 100 : efficiency;
    candidate.efficiencyPct = Math.min(100, Math.max(0, Number(percent.toFixed(2))));
  }
  const sleepSession = parseProviderPayload(
    SleepSessionSchema,
    candidate,
    `Withings sleep ${summary.id}`,
    'withings',
  );
  const samples: MetricSample[] = [];
  const score = summary.data?.sleep_score;
  if (typeof score === 'number') {
    samples.push(
      metricSample(
        userId,
        `${sourceRecordId}:sleep_score`,
        'sleep_score',
        score,
        startTime,
        endTime,
      ),
    );
  }
  return { sleepSession, samples };
}
