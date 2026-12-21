import { createHash, randomBytes } from 'node:crypto';

import { Uuid, WorkoutSchema, type Sport, type Workout } from '@fuelstride/core';

import { FileImportError, MAX_FILE_BYTES } from './errors.js';
import type { HrZoneThresholdsBpm, ImportWorkoutFileInput } from './types.js';

export interface ParseContext {
  readonly userId: string;
  readonly contentHash: string;
  readonly hrZoneThresholdsBpm?: HrZoneThresholdsBpm;
}

export interface WorkoutDraft {
  readonly originApp?: string;
  readonly originDevice?: string;
  readonly sport: Sport;
  readonly startMs: number;
  readonly endMs: number;
  readonly movingS?: number;
  readonly distanceM?: number;
  readonly elevationGainM?: number;
  readonly energyKJ?: number;
  readonly avgHr?: number;
  readonly maxHr?: number;
  readonly avgPowerW?: number;
  readonly normPowerW?: number;
  readonly avgCadence?: number;
  readonly hrZoneSeconds?: readonly number[];
}

export function sha256Hex(content: Uint8Array): string {
  return createHash('sha256').update(content).digest('hex');
}

export function createParseContext(input: ImportWorkoutFileInput): ParseContext {
  if (input.content.byteLength > MAX_FILE_BYTES) {
    throw new FileImportError(
      'file_too_large',
      `The file is larger than ${String(MAX_FILE_BYTES / (1024 * 1024))} MB.`,
    );
  }
  if (!Uuid.safeParse(input.userId).success) {
    throw new FileImportError('invalid_input', 'The user id must be a UUID v7.');
  }
  if (input.hrZoneThresholdsBpm !== undefined) {
    validateThresholds(input.hrZoneThresholdsBpm);
  }
  const context: ParseContext = {
    userId: input.userId,
    contentHash: sha256Hex(input.content),
    ...(input.hrZoneThresholdsBpm === undefined
      ? {}
      : { hrZoneThresholdsBpm: input.hrZoneThresholdsBpm }),
  };
  return context;
}

function validateThresholds(thresholds: readonly number[]): void {
  if (
    thresholds.length !== 4 ||
    thresholds.some((value) => !Number.isFinite(value) || value <= 0) ||
    thresholds.some((value, index) => index > 0 && value <= (thresholds[index - 1] ?? 0))
  ) {
    throw new FileImportError(
      'invalid_input',
      'Heart-rate zone thresholds must be four increasing positive numbers.',
    );
  }
}

/** Generates an RFC 9562 UUID version 7 using the current millisecond timestamp. */
export function uuidv7(now = Date.now()): string {
  const bytes = randomBytes(16);
  const timestamp = BigInt(now);
  for (let index = 0; index < 6; index += 1) {
    const shift = BigInt(8 * (5 - index));
    bytes[index] = Number((timestamp >> shift) & 0xffn);
  }
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x70;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function finiteNumber(value: unknown): number | undefined {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : undefined;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed.length === 0) {
      return undefined;
    }
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

export function positiveNumber(value: unknown): number | undefined {
  const parsed = finiteNumber(value);
  return parsed !== undefined && parsed > 0 ? parsed : undefined;
}

export function nonNegativeNumber(value: unknown): number | undefined {
  const parsed = finiteNumber(value);
  return parsed !== undefined && parsed >= 0 ? parsed : undefined;
}

export function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function roundedMean(values: readonly number[]): number | undefined {
  if (values.length === 0) {
    return undefined;
  }
  const total = values.reduce((sum, value) => sum + value, 0);
  return Math.round(total / values.length);
}

export function maxValue(values: readonly number[]): number | undefined {
  if (values.length === 0) {
    return undefined;
  }
  return values.reduce((max, value) => (value > max ? value : max));
}

export function weightedMean(
  entries: readonly { value: number; weight: number }[],
): number | undefined {
  let total = 0;
  let weight = 0;
  for (const entry of entries) {
    total += entry.value * entry.weight;
    weight += entry.weight;
  }
  return weight > 0 ? Math.round(total / weight) : undefined;
}

/** Parses a timestamp from an XML string or a FIT `Date`, treating naive times as UTC. */
export function timestampMs(value: unknown): number | undefined {
  if (value instanceof Date) {
    const time = value.getTime();
    return Number.isFinite(time) ? time : undefined;
  }
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(trimmed)) {
    return undefined;
  }
  const hasZone = /(?:[zZ]|[+-]\d{2}:?\d{2})$/.test(trimmed);
  const time = Date.parse(hasZone ? trimmed : `${trimmed}Z`);
  return Number.isFinite(time) ? time : undefined;
}

const EARTH_RADIUS_M = 6_371_000;

export function haversineMetres(
  fromLat: number,
  fromLon: number,
  toLat: number,
  toLon: number,
): number {
  const toRadians = (degrees: number): number => (degrees * Math.PI) / 180;
  const dLat = toRadians(toLat - fromLat);
  const dLon = toRadians(toLon - fromLon);
  const lat1 = toRadians(fromLat);
  const lat2 = toRadians(toLat);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export interface GeoPoint {
  readonly lat: number;
  readonly lon: number;
}

export function pathDistanceMetres(points: readonly GeoPoint[]): number {
  let total = 0;
  let previous: GeoPoint | undefined;
  for (const point of points) {
    if (previous !== undefined) {
      total += haversineMetres(previous.lat, previous.lon, point.lat, point.lon);
    }
    previous = point;
  }
  return round(total, 1);
}

/** Sums positive changes between consecutive elevation samples that are present. */
export function elevationGainMetres(values: readonly (number | undefined)[]): number | undefined {
  let previous: number | undefined;
  let total = 0;
  let sawElevation = false;
  for (const value of values) {
    if (value === undefined) {
      continue;
    }
    sawElevation = true;
    if (previous !== undefined && value > previous) {
      total += value - previous;
    }
    previous = value;
  }
  return sawElevation ? round(total, 1) : undefined;
}

export interface HrSample {
  readonly timeMs: number;
  readonly heartRate: number | undefined;
}

export function hrZoneSeconds(
  samples: readonly HrSample[],
  thresholds: HrZoneThresholdsBpm | undefined,
): number[] | undefined {
  if (thresholds === undefined) {
    return undefined;
  }
  const totals = [0, 0, 0, 0, 0];
  let sawInterval = false;
  for (let index = 0; index < samples.length - 1; index += 1) {
    const current = samples[index];
    const next = samples[index + 1];
    if (current === undefined || next === undefined) {
      continue;
    }
    const heartRate = current.heartRate;
    const deltaSeconds = (next.timeMs - current.timeMs) / 1000;
    if (heartRate === undefined || heartRate <= 0 || deltaSeconds <= 0) {
      continue;
    }
    const zone =
      heartRate < thresholds[0]
        ? 0
        : heartRate < thresholds[1]
          ? 1
          : heartRate < thresholds[2]
            ? 2
            : heartRate < thresholds[3]
              ? 3
              : 4;
    totals[zone] = (totals[zone] ?? 0) + deltaSeconds;
    sawInterval = true;
  }
  return sawInterval ? totals.map((value) => round(value, 1)) : undefined;
}

/** Sums per-segment zone arrays without bridging gaps between segments. */
export function sumHrZoneSeconds(
  parts: readonly (readonly number[] | undefined)[],
): number[] | undefined {
  const defined = parts.filter((part): part is readonly number[] => part !== undefined);
  if (defined.length === 0) {
    return undefined;
  }
  return [0, 1, 2, 3, 4].map((index) =>
    round(
      defined.reduce((sum, part) => sum + (part[index] ?? 0), 0),
      1,
    ),
  );
}

export function buildWorkouts(drafts: readonly WorkoutDraft[], context: ParseContext): Workout[] {
  if (drafts.length === 0) {
    throw new FileImportError('malformed_file', 'The file contains no workout activity.');
  }
  return drafts.map((draft, index) => {
    const fields: Record<string, unknown> = {
      originApp: draft.originApp,
      originDevice: draft.originDevice,
      movingS: draft.movingS === undefined ? undefined : round(draft.movingS, 3),
      distanceM: draft.distanceM === undefined ? undefined : round(draft.distanceM, 1),
      elevationGainM:
        draft.elevationGainM === undefined ? undefined : round(draft.elevationGainM, 1),
      energyKJ: draft.energyKJ,
      avgHr: draft.avgHr,
      maxHr: draft.maxHr,
      avgPowerW: draft.avgPowerW,
      normPowerW: draft.normPowerW,
      avgCadence: draft.avgCadence,
      hrZoneSeconds: draft.hrZoneSeconds,
    };
    const optional = Object.fromEntries(
      Object.entries(fields).filter(([, value]) => value !== undefined),
    );
    const candidate: unknown = {
      id: uuidv7(),
      userId: context.userId,
      source: 'file_import',
      sourceRecordId: `file:${context.contentHash}:${String(index)}`,
      sport: draft.sport,
      startTime: new Date(draft.startMs).toISOString(),
      endTime: new Date(draft.endMs).toISOString(),
      durationS: round((draft.endMs - draft.startMs) / 1000, 3),
      ...optional,
    };
    const parsed = WorkoutSchema.safeParse(candidate);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      throw new FileImportError(
        'malformed_file',
        `The file contains invalid workout data${issue === undefined ? '' : `: ${issue.message}`}.`,
      );
    }
    return parsed.data;
  });
}
