import { FileImportError } from './errors.js';
import {
  buildWorkouts,
  createParseContext,
  elevationGainMetres,
  finiteNumber,
  hrZoneSeconds,
  maxValue,
  pathDistanceMetres,
  positiveNumber,
  roundedMean,
  sumHrZoneSeconds,
  timestampMs,
  type ParseContext,
  type WorkoutDraft,
} from './shared.js';
import { mapSportToken } from './sports.js';
import type { ImportWorkoutFileInput } from './types.js';
import { parseXmlDocument, xmlAttr, xmlChild, xmlChildren, xmlFind, xmlText } from './xml.js';

interface GpxPoint {
  readonly timeMs: number;
  readonly lat: number;
  readonly lon: number;
  readonly elevationM?: number;
  readonly heartRate?: number;
  readonly cadence?: number;
  readonly power?: number;
}

const EXTENSION_NAMES = {
  heartRate: ['hr', 'heartrate'],
  cadence: ['cad', 'cadence'],
  power: ['power', 'watts'],
} as const;

function extensionNumber(extensions: unknown, names: readonly string[]): number | undefined {
  return positiveNumber(xmlText(xmlFind(extensions, names)));
}

function parsePoint(node: unknown): GpxPoint {
  const lat = finiteNumber(xmlAttr(node, 'lat'));
  const lon = finiteNumber(xmlAttr(node, 'lon'));
  if (lat === undefined || lon === undefined || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    throw new FileImportError('malformed_file', 'A GPX track point has invalid coordinates.');
  }
  const timeMs = timestampMs(xmlText(xmlChild(node, 'time')));
  if (timeMs === undefined) {
    throw new FileImportError('malformed_file', 'A GPX track point has a missing or invalid time.');
  }
  const extensions = xmlChild(node, 'extensions');
  return {
    timeMs,
    lat,
    lon,
    elevationM: finiteNumber(xmlText(xmlChild(node, 'ele'))),
    heartRate: extensionNumber(extensions, EXTENSION_NAMES.heartRate),
    cadence: extensionNumber(extensions, EXTENSION_NAMES.cadence),
    power: extensionNumber(extensions, EXTENSION_NAMES.power),
  };
}

function buildDraft(
  segmentPointNodes: readonly (readonly unknown[])[],
  sportToken: string | undefined,
  originApp: string | undefined,
  context: ParseContext,
): WorkoutDraft {
  const segments = segmentPointNodes.map((nodes) => nodes.map(parsePoint));
  const points = segments.flat();
  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1];
    const current = points[index];
    if (previous === undefined || current === undefined || current.timeMs < previous.timeMs) {
      throw new FileImportError('malformed_file', 'GPX track points are not in time order.');
    }
  }
  const first = points[0];
  const last = points[points.length - 1];
  if (first === undefined || last === undefined) {
    throw new FileImportError('malformed_file', 'A GPX track has no points.');
  }
  const heartRates = points
    .map((point) => point.heartRate)
    .filter((value): value is number => value !== undefined);
  const cadences = points
    .map((point) => point.cadence)
    .filter((value): value is number => value !== undefined);
  const powers = points
    .map((point) => point.power)
    .filter((value): value is number => value !== undefined);
  const distanceM = segments.reduce((sum, segment) => sum + pathDistanceMetres(segment), 0);
  const elevationGains = segments
    .map((segment) => elevationGainMetres(segment.map((point) => point.elevationM)))
    .filter((value): value is number => value !== undefined);
  return {
    originApp,
    sport: mapSportToken(sportToken),
    startMs: first.timeMs,
    endMs: last.timeMs,
    distanceM: distanceM > 0 ? distanceM : undefined,
    elevationGainM:
      elevationGains.length > 0 ? elevationGains.reduce((sum, value) => sum + value, 0) : undefined,
    avgHr: roundedMean(heartRates),
    maxHr: maxValue(heartRates),
    avgPowerW: roundedMean(powers),
    avgCadence: roundedMean(cadences),
    hrZoneSeconds: sumHrZoneSeconds(
      segments.map((segment) =>
        hrZoneSeconds(
          segment.map((point) => ({ timeMs: point.timeMs, heartRate: point.heartRate })),
          context.hrZoneThresholdsBpm,
        ),
      ),
    ),
  };
}

export function parseGpxRoot(root: unknown, context: ParseContext): WorkoutDraft[] {
  const creator = xmlAttr(root, 'creator');
  const metadataType = xmlText(xmlChild(xmlChild(root, 'metadata'), 'type'));
  const tracks: { segments: unknown[][]; typeToken: string | undefined }[] = [];
  for (const track of xmlChildren(root, 'trk')) {
    const segments = xmlChildren(track, 'trkseg')
      .map((segment) => xmlChildren(segment, 'trkpt'))
      .filter((points) => points.length > 0);
    if (segments.length > 0) {
      tracks.push({
        segments,
        typeToken: xmlText(xmlChild(track, 'type')) ?? metadataType,
      });
    }
  }
  if (tracks.length === 0) {
    for (const route of xmlChildren(root, 'rte')) {
      const points = xmlChildren(route, 'rtept');
      if (points.length > 0) {
        tracks.push({
          segments: [points],
          typeToken: xmlText(xmlChild(route, 'type')) ?? metadataType,
        });
      }
    }
  }
  if (tracks.length === 0) {
    throw new FileImportError('malformed_file', 'The GPX file contains no track or route points.');
  }
  return tracks.map((track) => buildDraft(track.segments, track.typeToken, creator, context));
}

export function parseGpx(content: Uint8Array, input: Omit<ImportWorkoutFileInput, 'content'>) {
  const context = createParseContext({ ...input, content });
  const parsed = parseXmlDocument(content);
  if (parsed.rootName !== 'gpx') {
    throw new FileImportError('unsupported_file_type', 'The file is not a GPX file.');
  }
  return buildWorkouts(parseGpxRoot(parsed.root, context), context);
}
