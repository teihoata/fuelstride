import type { Workout } from '@fuelstride/core';

export const WORKOUT_FILE_FORMATS = ['fit', 'gpx', 'tcx'] as const;
export type WorkoutFileFormat = (typeof WORKOUT_FILE_FORMATS)[number];

/**
 * Upper heart-rate bounds for zones 1 to 4, in beats per minute. Zone 1 is below the first bound,
 * zones 2 to 4 sit between the bounds, and zone 5 is at or above the fourth.
 */
export type HrZoneThresholdsBpm = readonly [number, number, number, number];

export interface ImportWorkoutFileInput {
  /** The owning Fuelstride user (UUID v7). */
  readonly userId: string;
  /** Raw file bytes. The type is detected from the content, never from a name or extension. */
  readonly content: Uint8Array;
  /** Optional heart-rate zone bounds; when present, time in each zone is computed from samples. */
  readonly hrZoneThresholdsBpm?: HrZoneThresholdsBpm;
}

export interface ImportedWorkoutFile {
  readonly format: WorkoutFileFormat;
  /** Lower-case hex SHA-256 of the file content. */
  readonly contentHash: string;
  readonly workouts: Workout[];
}
