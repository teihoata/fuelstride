import { WorkoutSchema } from '@fuelstride/core';
import { describe, expect, it } from 'vitest';

import { FileImportError, importWorkoutFile, parseFit } from '../../src/files/index.js';
import { encodeFit, USER_ID, readFixture } from './fixtures.js';

const ZONES = [145, 155, 165, 175] as const;

describe('FIT import', () => {
  it('parses the invented sample into a schema-valid run workout', () => {
    const result = importWorkoutFile({
      userId: USER_ID,
      content: readFixture('sample.fit'),
      hrZoneThresholdsBpm: ZONES,
    });

    expect(result.format).toBe('fit');
    expect(result.workouts).toHaveLength(1);
    const workout = WorkoutSchema.parse(result.workouts[0]);
    expect(workout.source).toBe('file_import');
    expect(workout.sourceRecordId).toBe(`file:${result.contentHash}:0`);
    expect(workout.originDevice).toBe('Forerunner Test');
    expect(workout.originApp).toBeUndefined();
    expect(workout.sport).toBe('run');
    expect(workout.startTime).toBe('2026-12-20T06:00:00.000Z');
    expect(workout.endTime).toBe('2026-12-20T06:02:00.000Z');
    expect(workout.durationS).toBe(120);
    expect(workout.movingS).toBe(110);
    expect(workout.distanceM).toBe(500);
    expect(workout.elevationGainM).toBe(18);
    expect(workout.energyKJ).toBe(167);
    expect(workout.avgHr).toBe(151);
    expect(workout.maxHr).toBe(170);
    expect(workout.avgPowerW).toBe(230);
    expect(workout.normPowerW).toBe(240);
    expect(workout.avgCadence).toBe(176);
    expect(workout.hrZoneSeconds).toEqual([30, 30, 60, 0, 0]);
  });

  it('omits zones when thresholds are not supplied', () => {
    const result = importWorkoutFile({ userId: USER_ID, content: readFixture('sample.fit') });
    expect(result.workouts[0]?.hrZoneSeconds).toBeUndefined();
  });

  it('parses multiple sessions, fills missing session fields from records, and keeps records in their own session', () => {
    const start = new Date('2026-12-20T06:00:00Z');
    const otherStart = new Date('2026-12-20T07:00:00Z');
    const content = encodeFit([
      { mesgNum: 0, type: 'activity', manufacturer: 'garmin', timeCreated: start },
      {
        mesgNum: 18,
        timestamp: new Date(start.getTime() + 60_000),
        startTime: start,
        sport: 'running',
        subSport: 'trail',
        totalElapsedTime: 60,
        totalTimerTime: 0,
        totalDistance: 0,
        totalAscent: 0,
        totalCalories: 0,
      },
      {
        mesgNum: 18,
        timestamp: new Date(otherStart.getTime() + 40_000),
        sport: 'cycling',
        subSport: 'indoorCycling',
        totalElapsedTime: 40,
      },
      {
        mesgNum: 20,
        timestamp: start,
        heartRate: 150,
        altitude: 5,
        distance: 10,
        power: 200,
        cadence: 170,
      },
      {
        mesgNum: 20,
        timestamp: new Date(start.getTime() + 30_000),
        heartRate: 160,
        altitude: 10,
        distance: 80,
        power: 220,
        cadence: 174,
      },
      { mesgNum: 20, timestamp: new Date(start.getTime() + 60_000), altitude: 8, distance: 150 },
      {
        mesgNum: 20,
        timestamp: otherStart,
        heartRate: 130,
        altitude: 2,
        distance: 5,
        power: 100,
        cadence: 80,
      },
      {
        mesgNum: 20,
        timestamp: new Date(otherStart.getTime() + 40_000),
        heartRate: 140,
        altitude: 7,
        distance: 45,
        power: 120,
        cadence: 84,
      },
      { mesgNum: 20, heartRate: 199 },
    ]);

    const result = importWorkoutFile({
      userId: USER_ID,
      content,
      hrZoneThresholdsBpm: ZONES,
    });
    expect(result.format).toBe('fit');
    expect(result.workouts).toHaveLength(2);
    const [trail, virtualRide] = result.workouts.map((workout) => WorkoutSchema.parse(workout));
    expect(trail?.originDevice).toBe('garmin');
    expect(trail?.sport).toBe('trail_run');
    expect(trail?.startTime).toBe('2026-12-20T06:00:00.000Z');
    expect(trail?.endTime).toBe('2026-12-20T06:01:00.000Z');
    expect(trail?.durationS).toBe(60);
    expect(trail?.movingS).toBeUndefined();
    expect(trail?.distanceM).toBe(150);
    expect(trail?.elevationGainM).toBe(5);
    expect(trail?.energyKJ).toBeUndefined();
    expect(trail?.avgHr).toBe(155);
    expect(trail?.maxHr).toBe(160);
    expect(trail?.avgPowerW).toBe(210);
    expect(trail?.avgCadence).toBe(172);
    expect(trail?.hrZoneSeconds).toEqual([0, 30, 30, 0, 0]);
    expect(virtualRide?.sport).toBe('virtual_ride');
    expect(virtualRide?.startTime).toBe('2026-12-20T07:00:00.000Z');
    expect(virtualRide?.endTime).toBe('2026-12-20T07:00:40.000Z');
    expect(virtualRide?.durationS).toBe(40);
    expect(virtualRide?.distanceM).toBe(45);
    expect(virtualRide?.elevationGainM).toBe(5);
    expect(virtualRide?.avgHr).toBe(135);
    expect(virtualRide?.maxHr).toBe(140);
    expect(virtualRide?.avgPowerW).toBe(110);
    expect(virtualRide?.avgCadence).toBe(82);
  });

  it('uses session timestamp and timer time as fallbacks for the end', () => {
    const start = new Date('2026-12-20T06:00:00Z');
    const timerOnly = encodeFit([
      {
        mesgNum: 18,
        startTime: start,
        sport: 'swimming',
        subSport: 'openWater',
        totalTimerTime: 45,
      },
      { mesgNum: 20, timestamp: new Date(start.getTime() + 20_000), heartRate: 120 },
      { mesgNum: 20, timestamp: new Date(start.getTime() + 45_000), heartRate: 130 },
    ]);
    const timerResult = parseFit(timerOnly, { userId: USER_ID });
    const timerWorkout = WorkoutSchema.parse(timerResult[0]);
    expect(timerWorkout.sport).toBe('open_water_swim');
    expect(timerWorkout.durationS).toBe(45);
    expect(timerWorkout.movingS).toBe(45);

    const timestampOnly = encodeFit([
      {
        mesgNum: 18,
        startTime: start,
        timestamp: new Date(start.getTime() + 30_000),
        sport: 'walking',
      },
      { mesgNum: 20, timestamp: new Date(start.getTime() + 30_000), heartRate: 120 },
    ]);
    const timestampResult = parseFit(timestampOnly, { userId: USER_ID });
    const timestampWorkout = WorkoutSchema.parse(timestampResult[0]);
    expect(timestampWorkout.sport).toBe('walk');
    expect(timestampWorkout.durationS).toBe(30);
    expect(timestampWorkout.avgHr).toBe(120);
  });

  it('rejects session metadata gaps instead of borrowing records from another session', () => {
    const start = new Date('2026-12-20T06:00:00Z');
    const missingStart = encodeFit([
      {
        mesgNum: 18,
        timestamp: new Date(start.getTime() + 60_000),
        startTime: start,
        sport: 'running',
        totalElapsedTime: 60,
      },
      {
        mesgNum: 18,
        sport: 'cycling',
        totalElapsedTime: 30,
      },
      { mesgNum: 20, timestamp: start, heartRate: 140 },
      { mesgNum: 20, timestamp: new Date(start.getTime() + 60_000), heartRate: 150 },
    ]);
    expect(() => parseFit(missingStart, { userId: USER_ID })).toThrow(FileImportError);
    try {
      parseFit(missingStart, { userId: USER_ID });
    } catch (error) {
      expect((error as FileImportError).code).toBe('malformed_file');
    }

    const missingDuration = encodeFit([
      { mesgNum: 18, startTime: start, sport: 'hiking' },
      { mesgNum: 20, timestamp: new Date(start.getTime() + 25_000), heartRate: 125 },
    ]);
    expect(() => parseFit(missingDuration, { userId: USER_ID })).toThrow(FileImportError);
    try {
      parseFit(missingDuration, { userId: USER_ID });
    } catch (error) {
      expect((error as FileImportError).code).toBe('malformed_file');
    }
  });

  it('falls back to records when a FIT file has no session messages', () => {
    const start = new Date('2026-12-20T06:00:00Z');
    const content = encodeFit([
      { mesgNum: 0, type: 'activity', manufacturer: 'garmin', timeCreated: start },
      {
        mesgNum: 20,
        timestamp: start,
        heartRate: 140,
        altitude: 10,
        distance: 20,
        power: 180,
        cadence: 160,
      },
      {
        mesgNum: 20,
        timestamp: new Date(start.getTime() + 30_000),
        heartRate: 150,
        altitude: 14,
        distance: 120,
        power: 200,
        cadence: 168,
      },
      {
        mesgNum: 20,
        timestamp: new Date(start.getTime() + 60_000),
        heartRate: 160,
        altitude: 12,
        distance: 220,
        power: 220,
        cadence: 172,
      },
    ]);
    const result = importWorkoutFile({
      userId: USER_ID,
      content,
      hrZoneThresholdsBpm: ZONES,
    });
    const workout = WorkoutSchema.parse(result.workouts[0]);
    expect(workout.sport).toBe('other');
    expect(workout.originDevice).toBe('garmin');
    expect(workout.durationS).toBe(60);
    expect(workout.distanceM).toBe(220);
    expect(workout.elevationGainM).toBe(4);
    expect(workout.avgHr).toBe(150);
    expect(workout.maxHr).toBe(160);
    expect(workout.avgPowerW).toBe(200);
    expect(workout.avgCadence).toBe(167);
    expect(workout.hrZoneSeconds).toEqual([30, 30, 0, 0, 0]);
  });

  it('rejects damaged FIT files and malformed FIT activity data', () => {
    const sample = readFixture('sample.fit');
    const damaged = new Uint8Array(sample);
    damaged[damaged.length - 1] = (damaged[damaged.length - 1] ?? 0) ^ 0xff;
    expect(() => importWorkoutFile({ userId: USER_ID, content: damaged })).toThrow(FileImportError);
    try {
      importWorkoutFile({ userId: USER_ID, content: damaged });
    } catch (error) {
      expect((error as FileImportError).code).toBe('malformed_file');
    }

    const truncated = sample.subarray(0, 60);
    expect(() => importWorkoutFile({ userId: USER_ID, content: truncated })).toThrow(
      FileImportError,
    );

    const emptyFit = encodeFit([{ mesgNum: 0, type: 'activity', manufacturer: 'garmin' }]);
    expect(() => parseFit(emptyFit, { userId: USER_ID })).toThrow(FileImportError);
    try {
      parseFit(emptyFit, { userId: USER_ID });
    } catch (error) {
      expect((error as FileImportError).code).toBe('malformed_file');
    }
  });

  it('rejects sessions with missing start or invalid duration data', () => {
    const cases = [
      encodeFit([{ mesgNum: 18, sport: 'running', totalElapsedTime: 10 }]),
      encodeFit([
        {
          mesgNum: 18,
          sport: 'running',
          startTime: new Date('2026-12-20T06:10:00Z'),
          timestamp: new Date('2026-12-20T06:00:00Z'),
        },
      ]),
      encodeFit([
        { mesgNum: 18, sport: 'running', startTime: new Date('2026-12-20T06:00:00Z') },
        { mesgNum: 20, timestamp: new Date('2026-12-19T06:00:00Z') },
      ]),
    ];
    for (const content of cases) {
      expect(() => parseFit(content, { userId: USER_ID })).toThrow(FileImportError);
      try {
        parseFit(content, { userId: USER_ID });
      } catch (error) {
        expect((error as FileImportError).code).toBe('malformed_file');
      }
    }
  });
});
