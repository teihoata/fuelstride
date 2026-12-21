import { FileImportError } from './errors.js';
import { looksLikeFit, parseFit, parseFitContent } from './fit.js';
import { parseGpx, parseGpxRoot } from './gpx.js';
import { buildWorkouts, createParseContext } from './shared.js';
import { parseTcx, parseTcxRoot } from './tcx.js';
import type { ImportWorkoutFileInput, ImportedWorkoutFile } from './types.js';
import { parseXmlDocument } from './xml.js';

export { FileImportError, FILE_IMPORT_ERROR_CODES, MAX_FILE_BYTES } from './errors.js';
export type { FileImportErrorCode } from './errors.js';
export { parseFit, parseGpx, parseTcx };
export { mapFitSport, mapSportToken } from './sports.js';
export { hrZoneSeconds, uuidv7 } from './shared.js';
export type { HrSample } from './shared.js';
export type {
  HrZoneThresholdsBpm,
  ImportWorkoutFileInput,
  ImportedWorkoutFile,
  WorkoutFileFormat,
} from './types.js';
export { WORKOUT_FILE_FORMATS } from './types.js';

/**
 * Parses a FIT, GPX or TCX workout file into schema-valid core `Workout` records. The format is
 * detected from the bytes alone; `sourceRecordId` is derived from the content's SHA-256 hash so
 * re-importing the same file is idempotent.
 */
export function importWorkoutFile(input: ImportWorkoutFileInput): ImportedWorkoutFile {
  const context = createParseContext(input);
  if (input.content.byteLength === 0) {
    throw new FileImportError('unsupported_file_type', 'The file is not a FIT, GPX or TCX file.');
  }
  if (looksLikeFit(input.content)) {
    return {
      format: 'fit',
      contentHash: context.contentHash,
      workouts: parseFitContent(input.content, context),
    };
  }
  const parsed = parseXmlDocument(input.content);
  if (parsed.rootName === 'gpx') {
    return {
      format: 'gpx',
      contentHash: context.contentHash,
      workouts: buildWorkouts(parseGpxRoot(parsed.root, context), context),
    };
  }
  if (parsed.rootName === 'TrainingCenterDatabase') {
    return {
      format: 'tcx',
      contentHash: context.contentHash,
      workouts: buildWorkouts(parseTcxRoot(parsed.root, context), context),
    };
  }
  throw new FileImportError('unsupported_file_type', 'The file is not a FIT, GPX or TCX file.');
}
