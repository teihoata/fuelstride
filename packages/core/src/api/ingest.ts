import { z } from 'zod';

import { NonEmptyString } from '../schemas/primitives.js';
import { MetricSampleSchema, SleepSessionSchema, WorkoutSchema } from '../schemas/health.js';

export const MAX_INGEST_BATCH = 500;

export const IngestBatchBodySchema = z
  .strictObject({
    workouts: z.array(WorkoutSchema).max(MAX_INGEST_BATCH).optional(),
    samples: z.array(MetricSampleSchema).max(MAX_INGEST_BATCH).optional(),
    sleep: z.array(SleepSessionSchema).max(MAX_INGEST_BATCH).optional(),
  })
  .refine(
    (batch) =>
      (batch.workouts?.length ?? 0) + (batch.samples?.length ?? 0) + (batch.sleep?.length ?? 0) > 0,
    { error: 'Send at least one record' },
  )
  .refine(
    (batch) =>
      (batch.workouts?.length ?? 0) + (batch.samples?.length ?? 0) + (batch.sleep?.length ?? 0) <=
      MAX_INGEST_BATCH,
    { error: `At most ${String(MAX_INGEST_BATCH)} records per batch` },
  );

export const IngestBatchResponseSchema = z.strictObject({
  workouts: z.int().nonnegative(),
  samples: z.int().nonnegative(),
  sleep: z.int().nonnegative(),
});

export const IMPORT_FORMATS = ['fit', 'gpx', 'tcx'] as const;
export const ImportFormatSchema = z.enum(IMPORT_FORMATS);
export type ImportFormat = z.infer<typeof ImportFormatSchema>;

export const ImportFileBodySchema = z.strictObject({
  filename: NonEmptyString,
  format: ImportFormatSchema,
  contentBase64: NonEmptyString,
});
