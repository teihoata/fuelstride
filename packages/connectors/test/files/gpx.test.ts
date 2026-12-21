import { createHash } from 'node:crypto';

import { WorkoutSchema } from '@fuelstride/core';
import { describe, expect, it } from 'vitest';

import { FileImportError, importWorkoutFile, parseGpx } from '../../src/files/index.js';
import { USER_ID, readFixture, utf8 } from './fixtures.js';

const ZONES = [145, 155, 165, 175] as const;

describe('GPX import', () => {
  it('parses the invented sample into a schema-valid run workout', () => {
    const content = readFixture('sample.gpx');
    const result = importWorkoutFile({
      userId: USER_ID,
      content,
      hrZoneThresholdsBpm: ZONES,
    });

    expect(result.format).toBe('gpx');
    expect(result.contentHash).toBe(createHash('sha256').update(content).digest('hex'));
    expect(result.workouts).toHaveLength(1);
    const workout = WorkoutSchema.parse(result.workouts[0]);
    expect(workout.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(workout.userId).toBe(USER_ID);
    expect(workout.source).toBe('file_import');
    expect(workout.sourceRecordId).toBe(`file:${result.contentHash}:0`);
    expect(workout.originApp).toBe('Fuelstride Test Writer');
    expect(workout.originDevice).toBeUndefined();
    expect(workout.sport).toBe('run');
    expect(workout.startTime).toBe('2026-12-20T06:00:00.000Z');
    expect(workout.endTime).toBe('2026-12-20T06:02:00.000Z');
    expect(workout.durationS).toBe(120);
    expect(workout.movingS).toBeUndefined();
    expect(workout.distanceM).toBeCloseTo(222.4, 0);
    expect(workout.elevationGainM).toBe(12);
    expect(workout.avgHr).toBe(151);
    expect(workout.maxHr).toBe(160);
    expect(workout.avgPowerW).toBe(220);
    expect(workout.normPowerW).toBeUndefined();
    expect(workout.avgCadence).toBe(174);
    expect(workout.energyKJ).toBeUndefined();
    expect(workout.hrZoneSeconds).toEqual([30, 30, 60, 0, 0]);
  });

  it('omits zones when thresholds are not supplied', () => {
    const result = importWorkoutFile({ userId: USER_ID, content: readFixture('sample.gpx') });
    expect(result.workouts[0]?.hrZoneSeconds).toBeUndefined();
  });

  it('lists every workout of a multi-track file', () => {
    const result = importWorkoutFile({ userId: USER_ID, content: readFixture('sample.gpx') });
    const again = importWorkoutFile({
      userId: USER_ID,
      content: readFixture('sample.gpx'),
    });
    expect(again.workouts[0]?.sourceRecordId).toBe(result.workouts[0]?.sourceRecordId);
  });

  it('parses routes, metadata type and sparse points through the standalone parser', () => {
    const content = utf8(`<?xml version="1.0"?>
      <gpx version="1.1" creator="Route Writer" xmlns="http://www.topografix.com/GPX/1/1">
        <metadata><type>hiking</type></metadata>
        <rte>
          <rtept lat="-36.8500" lon="174.7600"><time>2026-12-20T07:00:00Z</time></rtept>
          <rtept lat="-36.8490" lon="174.7600"><time>2026-12-20T07:01:00Z</time></rtept>
        </rte>
      </gpx>`);
    const workouts = parseGpx(content, { userId: USER_ID });
    expect(workouts).toHaveLength(1);
    const workout = WorkoutSchema.parse(workouts[0]);
    expect(workout.sport).toBe('hike');
    expect(workout.originApp).toBe('Route Writer');
    expect(workout.durationS).toBe(60);
    expect(workout.distanceM).toBeCloseTo(111.2, 0);
    expect(workout.elevationGainM).toBeUndefined();
    expect(workout.avgHr).toBeUndefined();
    expect(workout.maxHr).toBeUndefined();
    expect(workout.avgPowerW).toBeUndefined();
    expect(workout.avgCadence).toBeUndefined();
  });

  it('uses a route type when present and handles direct extension tags', () => {
    const content = utf8(`<gpx version="1.1" creator="Route Writer">
        <rte>
          <type>cycling</type>
          <rtept lat="0" lon="0"><time>2026-12-20T07:00:00Z</time>
            <extensions><hr>120</hr><cad>80</cad><watts>150</watts></extensions>
          </rtept>
          <rtept lat="0" lon="0"><time>2026-12-20T07:00:10Z</time>
            <extensions><TrackPointExtension><hr>140</hr><cad>90</cad><power>170</power></TrackPointExtension></extensions>
          </rtept>
        </rte>
      </gpx>`);
    const result = importWorkoutFile({
      userId: USER_ID,
      content,
      hrZoneThresholdsBpm: ZONES,
    });
    const workout = WorkoutSchema.parse(result.workouts[0]);
    expect(workout.sport).toBe('ride');
    expect(workout.avgHr).toBe(130);
    expect(workout.maxHr).toBe(140);
    expect(workout.avgCadence).toBe(85);
    expect(workout.avgPowerW).toBe(160);
    expect(workout.distanceM).toBeUndefined();
    expect(workout.hrZoneSeconds).toEqual([10, 0, 0, 0, 0]);
  });

  it('does not bridge distance, elevation or zone time between track segments', () => {
    const content = utf8(`<gpx version="1.1" creator="Segments Writer">
        <trk>
          <trkseg>
            <trkpt lat="0" lon="0"><ele>10</ele><time>2026-12-20T06:00:00Z</time>
              <extensions><hr>140</hr></extensions>
            </trkpt>
            <trkpt lat="0" lon="0.001"><ele>15</ele><time>2026-12-20T06:00:30Z</time>
              <extensions><hr>150</hr></extensions>
            </trkpt>
          </trkseg>
          <trkseg>
            <trkpt lat="0" lon="0.5"><ele>100</ele><time>2026-12-20T06:10:00Z</time>
              <extensions><hr>160</hr></extensions>
            </trkpt>
            <trkpt lat="0" lon="0.501"><ele>120</ele><time>2026-12-20T06:10:30Z</time>
              <extensions><hr>160</hr></extensions>
            </trkpt>
          </trkseg>
        </trk>
      </gpx>`);
    const result = importWorkoutFile({
      userId: USER_ID,
      content,
      hrZoneThresholdsBpm: ZONES,
    });
    const workout = WorkoutSchema.parse(result.workouts[0]);
    expect(workout.startTime).toBe('2026-12-20T06:00:00.000Z');
    expect(workout.endTime).toBe('2026-12-20T06:10:30.000Z');
    expect(workout.durationS).toBe(630);
    expect(workout.distanceM).toBeCloseTo(222.4, 0);
    expect(workout.elevationGainM).toBe(25);
    expect(workout.avgHr).toBe(153);
    expect(workout.maxHr).toBe(160);
    expect(workout.hrZoneSeconds).toEqual([30, 0, 30, 0, 0]);
  });

  it('rejects malformed and out-of-order tracks with a typed error', () => {
    const cases = [
      `<gpx><trk>`,
      `<gpx version="1.1"><trk><trkseg></trkseg></trk></gpx>`,
      `<gpx version="1.1"><rte></rte></gpx>`,
      `<gpx version="1.1"><trk><trkseg><trkpt lat="999" lon="0"><time>2026-12-20T06:00:00Z</time></trkpt></trkseg></trk></gpx>`,
      `<gpx version="1.1"><trk><trkseg><trkpt lat="0" lon="0"></trkpt></trkseg></trk></gpx>`,
      `<gpx version="1.1"><trk><trkseg>
        <trkpt lat="0" lon="0"><time>2026-12-20T06:01:00Z</time></trkpt>
        <trkpt lat="0" lon="1"><time>2026-12-20T06:00:00Z</time></trkpt>
      </trkseg></trk></gpx>`,
      `<gpx version="1.1"><trk><trkseg>
        <trkpt lat="0" lon="0"><time>not-a-time</time></trkpt>
      </trkseg></trk></gpx>`,
    ];
    for (const text of cases) {
      expect(() => importWorkoutFile({ userId: USER_ID, content: utf8(text) })).toThrow(
        FileImportError,
      );
      try {
        importWorkoutFile({ userId: USER_ID, content: utf8(text) });
      } catch (error) {
        expect(error).toBeInstanceOf(FileImportError);
        expect((error as FileImportError).code).toBe('malformed_file');
      }
    }
  });
});
