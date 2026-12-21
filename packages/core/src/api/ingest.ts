import { z } from 'zod';

import { NonEmptyString } from '../schemas/primitives.js';
import { MetricSampleSchema, SleepSessionSchema, WorkoutSchema } from '../schemas/health.js';

export const MAX_INGEST_BATCH = 500;

export const INGEST_RECORD_KINDS = ['workout', 'sample', 'sleep'] as const;
export const IngestRecordKindSchema = z.enum(INGEST_RECORD_KINDS);
export type IngestRecordKind = z.infer<typeof IngestRecordKindSchema>;

export const IngestDeletionSchema = z.strictObject({
  kind: IngestRecordKindSchema,
  sourceRecordId: NonEmptyString,
});
export type IngestDeletion = z.infer<typeof IngestDeletionSchema>;

export const IngestBatchBodySchema = z
  .strictObject({
    workouts: z.array(WorkoutSchema).max(MAX_INGEST_BATCH).optional(),
    samples: z.array(MetricSampleSchema).max(MAX_INGEST_BATCH).optional(),
    sleep: z.array(SleepSessionSchema).max(MAX_INGEST_BATCH).optional(),
    deletions: z.array(IngestDeletionSchema).max(MAX_INGEST_BATCH).optional(),
  })
  .refine(
    (batch) =>
      (batch.workouts?.length ?? 0) +
        (batch.samples?.length ?? 0) +
        (batch.sleep?.length ?? 0) +
        (batch.deletions?.length ?? 0) >
      0,
    { error: 'Send at least one record or deletion' },
  )
  .refine(
    (batch) =>
      (batch.workouts?.length ?? 0) +
        (batch.samples?.length ?? 0) +
        (batch.sleep?.length ?? 0) +
        (batch.deletions?.length ?? 0) <=
      MAX_INGEST_BATCH,
    { error: `At most ${String(MAX_INGEST_BATCH)} records and deletions per batch` },
  );

export const IngestBatchHeadersSchema = z.object({
  'Idempotency-Key': z.string().min(1).optional(),
});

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
