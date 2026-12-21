import { Uuid, WorkoutSchema } from '@fuelstride/core';
import { describe, expect, it } from 'vitest';

import {
  FileImportError,
  MAX_FILE_BYTES,
  importWorkoutFile,
  parseFit,
  parseGpx,
  parseTcx,
  uuidv7,
} from '../../src/files/index.js';
import { readFixture, USER_ID, utf8 } from './fixtures.js';

describe('workout file detection and rejection', () => {
  it('detects content by bytes, not names, and produces stable source ids from the content hash', () => {
    const gpx = readFixture('sample.gpx');
    const first = importWorkoutFile({ userId: USER_ID, content: gpx });
    const second = importWorkoutFile({ userId: USER_ID, content: gpx });
    expect(first.format).toBe('gpx');
    expect(second.contentHash).toBe(first.contentHash);
    expect(second.workouts[0]?.sourceRecordId).toBe(first.workouts[0]?.sourceRecordId);
    expect(first.workouts[0]?.sourceRecordId).toContain(first.contentHash);

    const changed = utf8(
      new TextDecoder().decode(gpx).replace('Invented easy run', 'Invented easy run!'),
    );
    const third = importWorkoutFile({ userId: USER_ID, content: changed });
    expect(third.contentHash).not.toBe(first.contentHash);
    expect(third.workouts[0]?.sourceRecordId).not.toBe(first.workouts[0]?.sourceRecordId);
  });

  it('validates every sample as a core workout', () => {
    for (const name of ['sample.fit', 'sample.gpx', 'sample.tcx'] as const) {
      const result = importWorkoutFile({ userId: USER_ID, content: readFixture(name) });
      expect(result.workouts.length).toBeGreaterThan(0);
      for (const workout of result.workouts) {
        expect(() => WorkoutSchema.parse(workout)).not.toThrow();
      }
    }
  });

  it('rejects files over 25 MB', () => {
    const oversized = new Uint8Array(MAX_FILE_BYTES + 1);
    try {
      importWorkoutFile({ userId: USER_ID, content: oversized });
      expect.unreachable('oversized file should be rejected');
    } catch (error) {
      expect(error).toBeInstanceOf(FileImportError);
      expect((error as FileImportError).code).toBe('file_too_large');
    }
  });

  it('rejects invalid user ids and heart-rate zone thresholds', () => {
    const content = readFixture('sample.gpx');
    const badInputs = [
      { userId: 'not-a-uuid', content },
      { userId: USER_ID, content, hrZoneThresholdsBpm: [140, 150, 160] },
      { userId: USER_ID, content, hrZoneThresholdsBpm: [140, 150, 160, 165, 170] },
      { userId: USER_ID, content, hrZoneThresholdsBpm: [0, 150, 160, 170] },
      { userId: USER_ID, content, hrZoneThresholdsBpm: [140, 140, 160, 170] },
      { userId: USER_ID, content, hrZoneThresholdsBpm: [140, Number.NaN, 160, 170] },
    ] as unknown as Parameters<typeof importWorkoutFile>[0][];
    for (const input of badInputs) {
      try {
        importWorkoutFile(input);
        expect.unreachable('invalid input should be rejected');
      } catch (error) {
        expect(error).toBeInstanceOf(FileImportError);
        expect((error as FileImportError).code).toBe('invalid_input');
      }
    }
  });

  it('rejects unsupported file types', () => {
    const cases: Uint8Array[] = [
      new Uint8Array(),
      utf8('{"sport":"run"}'),
      utf8('plain text'),
      utf8('<?xml version="1.0"?><html><body>not a workout</body></html>'),
      utf8('<root><child/></root>'),
      new Uint8Array([0xff, 0xfe, 0x00, 0x01]),
    ];
    for (const content of cases) {
      try {
        importWorkoutFile({ userId: USER_ID, content });
        expect.unreachable('unsupported content should be rejected');
      } catch (error) {
        expect(error).toBeInstanceOf(FileImportError);
        expect((error as FileImportError).code).toBe('unsupported_file_type');
      }
    }
  });

  it('rejects malformed XML with a typed error', () => {
    for (const text of ['<gpx', '<gpx><trk></gpx>', '<?xml version="1.0"?>']) {
      try {
        importWorkoutFile({ userId: USER_ID, content: utf8(text) });
        expect.unreachable('malformed XML should be rejected');
      } catch (error) {
        expect(error).toBeInstanceOf(FileImportError);
        expect((error as FileImportError).code).toBe('malformed_file');
      }
    }
  });

  it('standalone parsers reject the wrong format', () => {
    expect(() => parseGpx(readFixture('sample.tcx'), { userId: USER_ID })).toThrow(FileImportError);
    expect(() => parseTcx(readFixture('sample.gpx'), { userId: USER_ID })).toThrow(FileImportError);
    expect(() => parseFit(readFixture('sample.gpx'), { userId: USER_ID })).toThrow(FileImportError);
    try {
      parseGpx(readFixture('sample.tcx'), { userId: USER_ID });
    } catch (error) {
      expect((error as FileImportError).code).toBe('unsupported_file_type');
    }
    try {
      parseTcx(readFixture('sample.gpx'), { userId: USER_ID });
    } catch (error) {
      expect((error as FileImportError).code).toBe('unsupported_file_type');
    }
    try {
      parseFit(readFixture('sample.gpx'), { userId: USER_ID });
    } catch (error) {
      expect((error as FileImportError).code).toBe('unsupported_file_type');
    }
  });

  it('generates UUID v7 workout ids', () => {
    const generated = uuidv7(1_700_000_000_000);
    expect(Uuid.safeParse(generated).success).toBe(true);
    expect(generated.startsWith('018bcfe5-6800-7')).toBe(true);
  });
});
