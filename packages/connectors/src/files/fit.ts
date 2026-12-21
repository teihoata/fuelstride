import { Decoder, Stream } from '@garmin/fitsdk';
import type { FileIdMesg, FitMessages, RecordMesg, SessionMesg } from '@garmin/fitsdk';

import { FileImportError } from './errors.js';
import {
  buildWorkouts,
  createParseContext,
  elevationGainMetres,
  finiteNumber,
  hrZoneSeconds,
  maxValue,
  nonNegativeNumber,
  positiveNumber,
  roundedMean,
  timestampMs,
  type ParseContext,
  type WorkoutDraft,
} from './shared.js';
import { mapFitSport } from './sports.js';
import type { ImportWorkoutFileInput } from './types.js';

interface FitRecord {
  readonly timeMs: number;
  readonly heartRate?: number;
  readonly cadence?: number;
  readonly power?: number;
  readonly altitude?: number;
  readonly distance?: number;
}

export function looksLikeFit(content: Uint8Array): boolean {
  return (
    content.length >= 12 &&
    content[8] === 0x2e &&
    content[9] === 0x46 &&
    content[10] === 0x49 &&
    content[11] === 0x54
  );
}

function decodeFit(content: Uint8Array): FitMessages {
  if (!looksLikeFit(content)) {
    throw new FileImportError('unsupported_file_type', 'The file is not a FIT file.');
  }
  try {
    const integrity = new Decoder(Stream.fromByteArray(content)).checkIntegrity();
    if (!integrity) {
      throw new FileImportError('malformed_file', 'The FIT file is damaged or incomplete.');
    }
    const result = new Decoder(Stream.fromByteArray(content)).read({
      applyScaleAndOffset: true,
      expandSubFields: true,
      expandComponents: true,
      convertTypesToStrings: true,
      convertDateTimesToDates: true,
      mergeHeartRates: true,
    });
    if (result.errors.length > 0) {
      throw new FileImportError(
        'malformed_file',
        `The FIT file could not be decoded: ${result.errors.map((error) => error.message).join('; ')}.`,
      );
    }
    return result.messages;
  } catch (error) {
    if (error instanceof FileImportError) {
      throw error;
    }
    throw new FileImportError('malformed_file', 'The FIT file could not be decoded.', {
      cause: error,
    });
  }
}

function parseRecords(messages: readonly RecordMesg[] | undefined): FitRecord[] {
  if (messages === undefined) {
    return [];
  }
  const records: FitRecord[] = [];
  for (const message of messages) {
    const timeMs = timestampMs(message.timestamp);
    if (timeMs === undefined) {
      continue;
    }
    records.push({
      timeMs,
      heartRate: positiveNumber(message.heartRate),
      cadence: positiveNumber(message.cadence),
      power: positiveNumber(message.power),
      altitude: finiteNumber(message.altitude),
      distance: nonNegativeNumber(message.distance),
    });
  }
  records.sort((left, right) => left.timeMs - right.timeMs);
  return records;
}

function fitEnumName(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

function fitOriginDevice(fileId: FileIdMesg | undefined): string | undefined {
  if (fileId === undefined) {
    return undefined;
  }
  const productName = fitEnumName(fileId.productName);
  if (productName !== undefined) {
    return productName;
  }
  return fitEnumName(fileId.manufacturer);
}

function recordDistance(records: readonly FitRecord[]): number | undefined {
  for (let index = records.length - 1; index >= 0; index -= 1) {
    const record = records[index];
    if (record?.distance !== undefined) {
      return record.distance;
    }
  }
  return undefined;
}

function recordsInWindow(
  records: readonly FitRecord[],
  startMs: number,
  endMs: number,
): FitRecord[] {
  return records.filter((record) => record.timeMs >= startMs && record.timeMs <= endMs);
}

function draftFromRecords(
  records: readonly FitRecord[],
  sport: WorkoutDraft['sport'],
  originDevice: string | undefined,
  context: ParseContext,
): WorkoutDraft {
  const first = records[0];
  const last = records[records.length - 1];
  if (first === undefined || last === undefined) {
    throw new FileImportError('malformed_file', 'The FIT file contains no activity.');
  }
  const heartRates = records
    .map((record) => record.heartRate)
    .filter((value): value is number => value !== undefined);
  const cadences = records
    .map((record) => record.cadence)
    .filter((value): value is number => value !== undefined);
  const powers = records
    .map((record) => record.power)
    .filter((value): value is number => value !== undefined);
  return {
    originDevice,
    sport,
    startMs: first.timeMs,
    endMs: last.timeMs,
    distanceM: positiveNumber(recordDistance(records)),
    elevationGainM: elevationGainMetres(records.map((record) => record.altitude)),
    avgHr: roundedMean(heartRates),
    maxHr: maxValue(heartRates),
    avgPowerW: roundedMean(powers),
    avgCadence: roundedMean(cadences),
    hrZoneSeconds: hrZoneSeconds(
      records.map((record) => ({ timeMs: record.timeMs, heartRate: record.heartRate })),
      context.hrZoneThresholdsBpm,
    ),
  };
}

function draftFromSession(
  session: SessionMesg,
  records: readonly FitRecord[],
  originDevice: string | undefined,
  context: ParseContext,
): WorkoutDraft {
  const elapsedS = nonNegativeNumber(session.totalElapsedTime);
  const timerS = nonNegativeNumber(session.totalTimerTime);
  const sessionEnd = timestampMs(session.timestamp);
  let startMs = timestampMs(session.startTime);
  if (startMs === undefined) {
    const knownDuration = elapsedS ?? timerS;
    if (sessionEnd !== undefined && knownDuration !== undefined) {
      startMs = sessionEnd - knownDuration * 1000;
    } else {
      startMs = records[0]?.timeMs;
    }
  }
  if (startMs === undefined) {
    throw new FileImportError('malformed_file', 'A FIT session has no start time.');
  }
  let endMs: number;
  if (elapsedS !== undefined) {
    endMs = startMs + elapsedS * 1000;
  } else if (timerS !== undefined) {
    endMs = startMs + timerS * 1000;
  } else if (sessionEnd !== undefined && sessionEnd >= startMs) {
    endMs = sessionEnd;
  } else {
    const lastRecord = records[records.length - 1];
    if (lastRecord === undefined || lastRecord.timeMs < startMs) {
      throw new FileImportError('malformed_file', 'A FIT session has no duration.');
    }
    endMs = lastRecord.timeMs;
  }
  if (endMs < startMs) {
    throw new FileImportError('malformed_file', 'A FIT session ends before it starts.');
  }
  const sessionRecords = recordsInWindow(records, startMs, endMs);
  const heartRates = sessionRecords
    .map((record) => record.heartRate)
    .filter((value): value is number => value !== undefined);
  const cadences = sessionRecords
    .map((record) => record.cadence)
    .filter((value): value is number => value !== undefined);
  const powers = sessionRecords
    .map((record) => record.power)
    .filter((value): value is number => value !== undefined);
  const calories = positiveNumber(session.totalCalories);
  return {
    originDevice,
    sport: mapFitSport(fitEnumName(session.sport), fitEnumName(session.subSport)),
    startMs,
    endMs,
    movingS: timerS !== undefined && timerS > 0 ? timerS : undefined,
    distanceM:
      positiveNumber(session.totalDistance) ?? positiveNumber(recordDistance(sessionRecords)),
    elevationGainM:
      positiveNumber(session.totalAscent) ??
      elevationGainMetres(sessionRecords.map((record) => record.altitude)),
    energyKJ: calories === undefined ? undefined : Math.round(calories * 4.184),
    avgHr: positiveNumber(session.avgHeartRate) ?? roundedMean(heartRates),
    maxHr: positiveNumber(session.maxHeartRate) ?? maxValue(heartRates),
    avgPowerW: positiveNumber(session.avgPower) ?? roundedMean(powers),
    normPowerW: positiveNumber(session.normalizedPower),
    avgCadence: positiveNumber(session.avgCadence) ?? roundedMean(cadences),
    hrZoneSeconds: hrZoneSeconds(
      sessionRecords.map((record) => ({ timeMs: record.timeMs, heartRate: record.heartRate })),
      context.hrZoneThresholdsBpm,
    ),
  };
}

export function parseFitContent(content: Uint8Array, context: ParseContext) {
  const messages = decodeFit(content);
  const records = parseRecords(messages.recordMesgs);
  const originDevice = fitOriginDevice(messages.fileIdMesgs?.[0]);
  const sessions = messages.sessionMesgs ?? [];
  const drafts =
    sessions.length > 0
      ? sessions.map((session) => draftFromSession(session, records, originDevice, context))
      : [draftFromRecords(records, 'other', originDevice, context)];
  return buildWorkouts(drafts, context);
}

export function parseFit(content: Uint8Array, input: Omit<ImportWorkoutFileInput, 'content'>) {
  return parseFitContent(content, createParseContext({ ...input, content }));
}
