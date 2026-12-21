import { FileImportError } from './errors.js';
import {
  buildWorkouts,
  createParseContext,
  elevationGainMetres,
  finiteNumber,
  hrZoneSeconds,
  maxValue,
  nonNegativeNumber,
  pathDistanceMetres,
  positiveNumber,
  roundedMean,
  sumHrZoneSeconds,
  timestampMs,
  weightedMean,
  type GeoPoint,
  type ParseContext,
  type WorkoutDraft,
} from './shared.js';
import { mapSportToken } from './sports.js';
import type { ImportWorkoutFileInput } from './types.js';
import { parseXmlDocument, xmlAttr, xmlChild, xmlChildren, xmlFind, xmlText } from './xml.js';

interface TcxPoint {
  readonly timeMs: number;
  readonly position?: GeoPoint;
  readonly elevationM?: number;
  readonly heartRate?: number;
  readonly cadence?: number;
  readonly powerW?: number;
  readonly distanceM?: number;
}

function parseTrackpoint(node: unknown): TcxPoint {
  const timeMs = timestampMs(xmlText(xmlChild(node, 'Time')));
  if (timeMs === undefined) {
    throw new FileImportError('malformed_file', 'A TCX track point has a missing or invalid time.');
  }
  const positionNode = xmlChild(node, 'Position');
  let position: GeoPoint | undefined;
  if (positionNode !== undefined) {
    const lat = finiteNumber(xmlText(xmlChild(positionNode, 'LatitudeDegrees')));
    const lon = finiteNumber(xmlText(xmlChild(positionNode, 'LongitudeDegrees')));
    if (
      lat === undefined ||
      lon === undefined ||
      lat < -90 ||
      lat > 90 ||
      lon < -180 ||
      lon > 180
    ) {
      throw new FileImportError('malformed_file', 'A TCX track point has invalid coordinates.');
    }
    position = { lat, lon };
  }
  const heartRateNode = xmlChild(node, 'HeartRateBpm');
  return {
    timeMs,
    position,
    elevationM: finiteNumber(xmlText(xmlChild(node, 'AltitudeMeters'))),
    heartRate: positiveNumber(xmlText(xmlChild(heartRateNode, 'Value'))),
    cadence: positiveNumber(xmlText(xmlChild(node, 'Cadence'))),
    powerW: positiveNumber(xmlText(xmlFind(xmlChild(node, 'Extensions'), ['watts']))),
    distanceM: nonNegativeNumber(xmlText(xmlChild(node, 'DistanceMeters'))),
  };
}

function lapValue(lap: unknown, childName: string): number | undefined {
  return positiveNumber(xmlText(xmlChild(xmlChild(lap, childName), 'Value')));
}

function buildActivityDraft(
  trackPointGroups: readonly (readonly unknown[])[],
  activity: unknown,
  context: ParseContext,
): WorkoutDraft {
  const tracks = trackPointGroups.map((nodes) => nodes.map(parseTrackpoint));
  const trackpoints = tracks.flat();
  for (let index = 1; index < trackpoints.length; index += 1) {
    const previous = trackpoints[index - 1];
    const current = trackpoints[index];
    if (previous === undefined || current === undefined || current.timeMs < previous.timeMs) {
      throw new FileImportError('malformed_file', 'TCX track points are not in time order.');
    }
  }
  const laps = xmlChildren(activity, 'Lap');
  const firstLap = laps[0];
  const firstPoint = trackpoints[0];
  const lastPoint = trackpoints[trackpoints.length - 1];
  const startMs =
    timestampMs(xmlText(xmlChild(activity, 'Id'))) ??
    timestampMs(xmlAttr(firstLap, 'StartTime')) ??
    firstPoint?.timeMs;
  if (startMs === undefined) {
    throw new FileImportError('malformed_file', 'The TCX activity has no start time.');
  }
  const lapDurations = laps
    .map((lap) => nonNegativeNumber(xmlText(xmlChild(lap, 'TotalTimeSeconds'))))
    .filter((value): value is number => value !== undefined);
  const lapDurationS =
    lapDurations.length > 0 ? lapDurations.reduce((sum, value) => sum + value, 0) : undefined;
  let endMs: number;
  if (lastPoint !== undefined && lastPoint.timeMs >= startMs) {
    endMs = lastPoint.timeMs;
  } else if (lapDurationS !== undefined && lapDurationS > 0) {
    endMs = startMs + lapDurationS * 1000;
  } else {
    throw new FileImportError('malformed_file', 'The TCX activity has no end time or duration.');
  }
  if (endMs === startMs && lapDurationS !== undefined && lapDurationS > 0) {
    endMs = startMs + lapDurationS * 1000;
  }
  if (endMs < startMs) {
    throw new FileImportError('malformed_file', 'The TCX activity ends before it starts.');
  }

  const lapDistance = laps
    .map((lap) => nonNegativeNumber(xmlText(xmlChild(lap, 'DistanceMeters'))))
    .filter((value): value is number => value !== undefined)
    .reduce((sum, value) => sum + value, 0);
  const trackPointDistance = tracks.reduce((sum, track) => {
    const distances = track
      .map((point) => point.distanceM)
      .filter((value): value is number => value !== undefined);
    return sum + (maxValue(distances) ?? 0);
  }, 0);
  const positionedTrackDistance = tracks.reduce((sum, track) => {
    const positions = track
      .map((point) => point.position)
      .filter((value): value is GeoPoint => value !== undefined);
    return sum + pathDistanceMetres(positions);
  }, 0);
  const measuredDistance =
    lapDistance > 0
      ? lapDistance
      : trackPointDistance > 0
        ? trackPointDistance
        : positionedTrackDistance;

  const lapHeartRateEntries = laps
    .map((lap) => {
      const value = lapValue(lap, 'AverageHeartRateBpm');
      if (value === undefined) {
        return undefined;
      }
      const time = nonNegativeNumber(xmlText(xmlChild(lap, 'TotalTimeSeconds')));
      return { value, weight: time !== undefined && time > 0 ? time : 1 };
    })
    .filter((value): value is { value: number; weight: number } => value !== undefined);
  const lapMaxHeartRate = maxValue(
    laps
      .map((lap) => lapValue(lap, 'MaximumHeartRateBpm'))
      .filter((value): value is number => value !== undefined),
  );
  const pointHeartRates = trackpoints
    .map((point) => point.heartRate)
    .filter((value): value is number => value !== undefined);
  const avgHr = weightedMean(lapHeartRateEntries) ?? roundedMean(pointHeartRates);
  const maxHr = lapMaxHeartRate ?? maxValue(pointHeartRates);

  const lapCadenceEntries = laps
    .map((lap) => {
      const value = positiveNumber(xmlText(xmlChild(lap, 'Cadence')));
      if (value === undefined) {
        return undefined;
      }
      const time = nonNegativeNumber(xmlText(xmlChild(lap, 'TotalTimeSeconds')));
      return { value, weight: time !== undefined && time > 0 ? time : 1 };
    })
    .filter((value): value is { value: number; weight: number } => value !== undefined);
  const pointCadences = trackpoints
    .map((point) => point.cadence)
    .filter((value): value is number => value !== undefined);
  const avgCadence = weightedMean(lapCadenceEntries) ?? roundedMean(pointCadences);

  const calories = laps
    .map((lap) => nonNegativeNumber(xmlText(xmlChild(lap, 'Calories'))))
    .filter((value): value is number => value !== undefined)
    .reduce((sum, value) => sum + value, 0);

  const powers = trackpoints
    .map((point) => point.powerW)
    .filter((value): value is number => value !== undefined);
  const elevationGains = tracks
    .map((track) => elevationGainMetres(track.map((point) => point.elevationM)))
    .filter((value): value is number => value !== undefined);

  return {
    sport: mapSportToken(xmlAttr(activity, 'Sport')),
    startMs,
    endMs,
    movingS: lapDurationS !== undefined && lapDurationS > 0 ? lapDurationS : undefined,
    distanceM: measuredDistance > 0 ? measuredDistance : undefined,
    elevationGainM:
      elevationGains.length > 0 ? elevationGains.reduce((sum, value) => sum + value, 0) : undefined,
    energyKJ: calories > 0 ? Math.round(calories * 4.184) : undefined,
    avgHr,
    maxHr,
    avgPowerW: roundedMean(powers),
    avgCadence,
    hrZoneSeconds: sumHrZoneSeconds(
      tracks.map((track) =>
        hrZoneSeconds(
          track.map((point) => ({ timeMs: point.timeMs, heartRate: point.heartRate })),
          context.hrZoneThresholdsBpm,
        ),
      ),
    ),
  };
}

export function parseTcxRoot(root: unknown, context: ParseContext): WorkoutDraft[] {
  const activities = xmlChildren(xmlChild(root, 'Activities'), 'Activity');
  if (activities.length === 0) {
    throw new FileImportError('malformed_file', 'The TCX file contains no activity.');
  }
  return activities.map((activity) => {
    const trackPointGroups = xmlChildren(activity, 'Lap')
      .flatMap((lap) => xmlChildren(lap, 'Track').map((track) => xmlChildren(track, 'Trackpoint')))
      .filter((points) => points.length > 0);
    return buildActivityDraft(trackPointGroups, activity, context);
  });
}

export function parseTcx(content: Uint8Array, input: Omit<ImportWorkoutFileInput, 'content'>) {
  const context = createParseContext({ ...input, content });
  const parsed = parseXmlDocument(content);
  if (parsed.rootName !== 'TrainingCenterDatabase') {
    throw new FileImportError('unsupported_file_type', 'The file is not a TCX file.');
  }
  return buildWorkouts(parseTcxRoot(parsed.root, context), context);
}
