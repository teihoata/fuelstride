import { WorkoutSchema } from '@fuelstride/core';
import { describe, expect, it } from 'vitest';

import { FileImportError, importWorkoutFile, parseTcx } from '../../src/files/index.js';
import { USER_ID, readFixture, utf8 } from './fixtures.js';

const ZONES = [145, 155, 165, 175] as const;

describe('TCX import', () => {
  it('parses the invented sample into a schema-valid run workout', () => {
    const result = importWorkoutFile({
      userId: USER_ID,
      content: readFixture('sample.tcx'),
      hrZoneThresholdsBpm: ZONES,
    });

    expect(result.format).toBe('tcx');
    expect(result.workouts).toHaveLength(1);
    const workout = WorkoutSchema.parse(result.workouts[0]);
    expect(workout.source).toBe('file_import');
    expect(workout.sourceRecordId).toBe(`file:${result.contentHash}:0`);
    expect(workout.sport).toBe('run');
    expect(workout.startTime).toBe('2026-12-20T06:00:00.000Z');
    expect(workout.endTime).toBe('2026-12-20T06:02:00.000Z');
    expect(workout.durationS).toBe(120);
    expect(workout.movingS).toBe(120);
    expect(workout.distanceM).toBe(400);
    expect(workout.elevationGainM).toBe(13);
    expect(workout.energyKJ).toBe(146);
    expect(workout.avgHr).toBe(150);
    expect(workout.maxHr).toBe(170);
    expect(workout.avgPowerW).toBe(220);
    expect(workout.avgCadence).toBe(180);
    expect(workout.hrZoneSeconds).toEqual([30, 30, 60, 0, 0]);
  });

  it('omits zones when thresholds are not supplied', () => {
    const result = importWorkoutFile({ userId: USER_ID, content: readFixture('sample.tcx') });
    expect(result.workouts[0]?.hrZoneSeconds).toBeUndefined();
  });

  it('parses multiple activities with fallbacks when laps or samples are sparse', () => {
    const content = utf8(`<?xml version="1.0"?>
      <TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2">
        <Activities>
          <Activity Sport="Biking">
            <Id>2026-12-20T06:00:00Z</Id>
            <Lap StartTime="2026-12-20T06:00:00Z">
              <TotalTimeSeconds>60</TotalTimeSeconds>
              <DistanceMeters>0</DistanceMeters>
              <Calories>0</Calories>
              <Cadence>0</Cadence>
            </Lap>
          </Activity>
          <Activity Sport="Swimming">
            <Id>2026-12-20T07:00:00Z</Id>
            <Lap StartTime="2026-12-20T07:00:00Z">
              <Track>
                <Trackpoint>
                  <Time>2026-12-20T07:05:00Z</Time>
                  <Position>
                    <LatitudeDegrees>-36.85</LatitudeDegrees>
                    <LongitudeDegrees>174.76</LongitudeDegrees>
                  </Position>
                  <DistanceMeters>150</DistanceMeters>
                </Trackpoint>
              </Track>
            </Lap>
          </Activity>
          <Activity Sport="Other">
            <Lap StartTime="2026-12-20T08:00:00Z">
              <TotalTimeSeconds>30</TotalTimeSeconds>
              <Track>
                <Trackpoint>
                  <Time>2026-12-20T08:00:00Z</Time>
                </Trackpoint>
              </Track>
            </Lap>
          </Activity>
        </Activities>
      </TrainingCenterDatabase>`);
    const workouts = parseTcx(content, { userId: USER_ID });
    expect(workouts).toHaveLength(3);
    const [biking, swimming, other] = workouts.map((workout) => WorkoutSchema.parse(workout));
    expect(biking?.sport).toBe('ride');
    expect(biking?.durationS).toBe(60);
    expect(biking?.movingS).toBe(60);
    expect(biking?.distanceM).toBeUndefined();
    expect(biking?.energyKJ).toBeUndefined();
    expect(biking?.avgHr).toBeUndefined();
    expect(biking?.avgCadence).toBeUndefined();
    expect(swimming?.sport).toBe('swim');
    expect(swimming?.startTime).toBe('2026-12-20T07:00:00.000Z');
    expect(swimming?.endTime).toBe('2026-12-20T07:05:00.000Z');
    expect(swimming?.durationS).toBe(300);
    expect(swimming?.distanceM).toBe(150);
    expect(swimming?.movingS).toBeUndefined();
    expect(swimming?.elevationGainM).toBeUndefined();
    expect(swimming?.avgHr).toBeUndefined();
    expect(other?.sport).toBe('other');
    expect(other?.startTime).toBe('2026-12-20T08:00:00.000Z');
    expect(other?.endTime).toBe('2026-12-20T08:00:30.000Z');
    expect(other?.durationS).toBe(30);
    expect(biking?.sourceRecordId).toMatch(/:0$/);
    expect(swimming?.sourceRecordId).toMatch(/:1$/);
    expect(other?.sourceRecordId).toMatch(/:2$/);
  });

  it('computes distance from positions and averages from track points when laps omit them', () => {
    const content = utf8(`<TrainingCenterDatabase>
        <Activities>
          <Activity Sport="Running">
            <Id>2026-12-20T06:00:00Z</Id>
            <Lap StartTime="2026-12-20T06:00:00Z">
              <TotalTimeSeconds>60</TotalTimeSeconds>
              <Track>
                <Trackpoint>
                  <Time>2026-12-20T06:00:00Z</Time>
                  <Position>
                    <LatitudeDegrees>-36.8485</LatitudeDegrees>
                    <LongitudeDegrees>174.7633</LongitudeDegrees>
                  </Position>
                  <HeartRateBpm><Value>140</Value></HeartRateBpm>
                  <Cadence>170</Cadence>
                </Trackpoint>
                <Trackpoint>
                  <Time>2026-12-20T06:01:00Z</Time>
                  <Position>
                    <LatitudeDegrees>-36.8475</LatitudeDegrees>
                    <LongitudeDegrees>174.7633</LongitudeDegrees>
                  </Position>
                  <HeartRateBpm><Value>160</Value></HeartRateBpm>
                  <Cadence>180</Cadence>
                </Trackpoint>
              </Track>
            </Lap>
          </Activity>
        </Activities>
      </TrainingCenterDatabase>`);
    const result = importWorkoutFile({
      userId: USER_ID,
      content,
      hrZoneThresholdsBpm: ZONES,
    });
    const workout = WorkoutSchema.parse(result.workouts[0]);
    expect(workout.distanceM).toBeCloseTo(111.2, 0);
    expect(workout.avgHr).toBe(150);
    expect(workout.maxHr).toBe(160);
    expect(workout.avgCadence).toBe(175);
    expect(workout.hrZoneSeconds).toEqual([60, 0, 0, 0, 0]);
    expect(workout.avgPowerW).toBeUndefined();
  });

  it('weights lap averages by lap time and sums calories and distance across laps', () => {
    const content = utf8(`<TrainingCenterDatabase>
        <Activities>
          <Activity Sport="Biking">
            <Id>2026-12-20T06:00:00Z</Id>
            <Lap StartTime="2026-12-20T06:00:00Z">
              <TotalTimeSeconds>60</TotalTimeSeconds>
              <DistanceMeters>300</DistanceMeters>
              <Calories>20</Calories>
              <AverageHeartRateBpm><Value>140</Value></AverageHeartRateBpm>
              <MaximumHeartRateBpm><Value>150</Value></MaximumHeartRateBpm>
              <Cadence>85</Cadence>
              <Track><Trackpoint><Time>2026-12-20T06:01:00Z</Time></Trackpoint></Track>
            </Lap>
            <Lap StartTime="2026-12-20T06:01:00Z">
              <TotalTimeSeconds>180</TotalTimeSeconds>
              <DistanceMeters>700</DistanceMeters>
              <Calories>15</Calories>
              <AverageHeartRateBpm><Value>160</Value></AverageHeartRateBpm>
              <MaximumHeartRateBpm><Value>175</Value></MaximumHeartRateBpm>
              <Cadence>95</Cadence>
              <Track><Trackpoint><Time>2026-12-20T06:04:00Z</Time></Trackpoint></Track>
            </Lap>
          </Activity>
        </Activities>
      </TrainingCenterDatabase>`);
    const result = importWorkoutFile({ userId: USER_ID, content });
    const workout = WorkoutSchema.parse(result.workouts[0]);
    expect(workout.startTime).toBe('2026-12-20T06:00:00.000Z');
    expect(workout.endTime).toBe('2026-12-20T06:04:00.000Z');
    expect(workout.durationS).toBe(240);
    expect(workout.movingS).toBe(240);
    expect(workout.distanceM).toBe(1000);
    expect(workout.energyKJ).toBe(146);
    expect(workout.avgHr).toBe(155);
    expect(workout.maxHr).toBe(175);
    expect(workout.avgCadence).toBe(93);
  });

  it('does not bridge distance, elevation or zone time between laps or tracks', () => {
    const content = utf8(`<TrainingCenterDatabase>
        <Activities>
          <Activity Sport="Running">
            <Id>2026-12-20T06:00:00Z</Id>
            <Lap StartTime="2026-12-20T06:00:00Z">
              <TotalTimeSeconds>30</TotalTimeSeconds>
              <Track>
                <Trackpoint>
                  <Time>2026-12-20T06:00:00Z</Time>
                  <Position>
                    <LatitudeDegrees>0</LatitudeDegrees>
                    <LongitudeDegrees>0</LongitudeDegrees>
                  </Position>
                  <AltitudeMeters>10</AltitudeMeters>
                  <HeartRateBpm><Value>140</Value></HeartRateBpm>
                </Trackpoint>
                <Trackpoint>
                  <Time>2026-12-20T06:00:30Z</Time>
                  <Position>
                    <LatitudeDegrees>0</LatitudeDegrees>
                    <LongitudeDegrees>0.001</LongitudeDegrees>
                  </Position>
                  <AltitudeMeters>15</AltitudeMeters>
                  <HeartRateBpm><Value>150</Value></HeartRateBpm>
                </Trackpoint>
              </Track>
            </Lap>
            <Lap StartTime="2026-12-20T06:10:00Z">
              <TotalTimeSeconds>30</TotalTimeSeconds>
              <Track>
                <Trackpoint>
                  <Time>2026-12-20T06:10:00Z</Time>
                  <Position>
                    <LatitudeDegrees>0</LatitudeDegrees>
                    <LongitudeDegrees>0.5</LongitudeDegrees>
                  </Position>
                  <AltitudeMeters>100</AltitudeMeters>
                  <HeartRateBpm><Value>160</Value></HeartRateBpm>
                </Trackpoint>
                <Trackpoint>
                  <Time>2026-12-20T06:10:30Z</Time>
                  <Position>
                    <LatitudeDegrees>0</LatitudeDegrees>
                    <LongitudeDegrees>0.501</LongitudeDegrees>
                  </Position>
                  <AltitudeMeters>120</AltitudeMeters>
                  <HeartRateBpm><Value>160</Value></HeartRateBpm>
                </Trackpoint>
              </Track>
            </Lap>
          </Activity>
        </Activities>
      </TrainingCenterDatabase>`);
    const result = importWorkoutFile({
      userId: USER_ID,
      content,
      hrZoneThresholdsBpm: ZONES,
    });
    const workout = WorkoutSchema.parse(result.workouts[0]);
    expect(workout.startTime).toBe('2026-12-20T06:00:00.000Z');
    expect(workout.endTime).toBe('2026-12-20T06:10:30.000Z');
    expect(workout.durationS).toBe(630);
    expect(workout.movingS).toBe(60);
    expect(workout.distanceM).toBeCloseTo(222.4, 0);
    expect(workout.elevationGainM).toBe(25);
    expect(workout.avgHr).toBe(153);
    expect(workout.maxHr).toBe(160);
    expect(workout.hrZoneSeconds).toEqual([30, 0, 30, 0, 0]);
  });

  it('sums per-track DistanceMeters when lap totals are missing and distances reset per track', () => {
    const content = utf8(`<TrainingCenterDatabase>
        <Activities>
          <Activity Sport="Running">
            <Id>2026-12-20T06:00:00Z</Id>
            <Lap StartTime="2026-12-20T06:00:00Z">
              <TotalTimeSeconds>30</TotalTimeSeconds>
              <Track>
                <Trackpoint>
                  <Time>2026-12-20T06:00:00Z</Time>
                  <DistanceMeters>0</DistanceMeters>
                </Trackpoint>
                <Trackpoint>
                  <Time>2026-12-20T06:00:30Z</Time>
                  <DistanceMeters>100</DistanceMeters>
                </Trackpoint>
              </Track>
            </Lap>
            <Lap StartTime="2026-12-20T06:10:00Z">
              <TotalTimeSeconds>30</TotalTimeSeconds>
              <Track>
                <Trackpoint>
                  <Time>2026-12-20T06:10:00Z</Time>
                  <DistanceMeters>0</DistanceMeters>
                </Trackpoint>
                <Trackpoint>
                  <Time>2026-12-20T06:10:30Z</Time>
                  <DistanceMeters>120</DistanceMeters>
                </Trackpoint>
              </Track>
            </Lap>
          </Activity>
        </Activities>
      </TrainingCenterDatabase>`);
    const result = importWorkoutFile({ userId: USER_ID, content });
    const workout = WorkoutSchema.parse(result.workouts[0]);
    expect(workout.distanceM).toBe(220);
  });

  it('rejects malformed TCX content with a typed error', () => {
    const cases = [
      `<TrainingCenterDatabase><Activities></Activities></TrainingCenterDatabase>`,
      `<TrainingCenterDatabase><Activities><Activity Sport="Running"><Id>2026-12-20T06:00:00Z</Id><Lap StartTime="2026-12-20T06:00:00Z"><Track><Trackpoint><Time>oops</Time></Trackpoint></Track></Lap></Activity></Activities></TrainingCenterDatabase>`,
      `<TrainingCenterDatabase><Activities><Activity Sport="Running"><Id>2026-12-20T06:00:00Z</Id><Lap><Track><Trackpoint><Time>2026-12-20T06:00:00Z</Time><Position><LatitudeDegrees>91</LatitudeDegrees><LongitudeDegrees>0</LongitudeDegrees></Position></Trackpoint></Track></Lap></Activity></Activities></TrainingCenterDatabase>`,
      `<TrainingCenterDatabase><Activities><Activity Sport="Running"><Id>2026-12-20T06:00:00Z</Id><Lap><Track><Trackpoint><Time>2026-12-20T06:00:00Z</Time></Trackpoint><Trackpoint><Time>2026-12-20T05:59:00Z</Time></Trackpoint></Track></Lap></Activity></Activities></TrainingCenterDatabase>`,
      `<TrainingCenterDatabase><Activities><Activity Sport="Running"><Lap><TotalTimeSeconds>30</TotalTimeSeconds></Lap></Activity></Activities></TrainingCenterDatabase>`,
      `<TrainingCenterDatabase><Activities><Activity Sport="Running"><Id>2026-12-20T06:10:00Z</Id></Activity></Activities></TrainingCenterDatabase>`,
      `<TrainingCenterDatabase><Activities><Activity Sport="Running"><Id>2026-12-20T06:10:00Z</Id><Lap><Track><Trackpoint><Time>2026-12-20T06:00:00Z</Time></Trackpoint></Track></Lap></Activity></Activities></TrainingCenterDatabase>`,
    ];
    for (const text of cases) {
      expect(() => importWorkoutFile({ userId: USER_ID, content: utf8(text) })).toThrow(
        FileImportError,
      );
      try {
        importWorkoutFile({ userId: USER_ID, content: utf8(text) });
      } catch (error) {
        expect((error as FileImportError).code).toBe('malformed_file');
      }
    }
  });
});
