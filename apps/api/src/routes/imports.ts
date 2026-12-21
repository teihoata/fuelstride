import type { ImportFileBodySchema } from '@fuelstride/core';
import { FileImportError, MAX_FILE_BYTES, importWorkoutFile } from '@fuelstride/connectors';
import type { Hono, MiddlewareHandler } from 'hono';
import type { z } from 'zod';

import { IMPORT_FILE_JOB } from '../data/jobs.js';
import { ApiError } from '../errors.js';
import type { AppEnv } from '../http/app-env.js';
import type { AppDeps } from '../http/deps.js';
import { defineRoute } from '../http/route.js';
import { sessionUser } from '../http/session.js';
import { enqueueJob } from '../jobs/runner.js';

export type ImportFileBody = z.infer<typeof ImportFileBodySchema>;

const BASE64_CHARS = new Set('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/');
const MAX_BASE64_LENGTH = Math.ceil(MAX_FILE_BYTES / 3) * 4;

function invalidBase64(): ApiError {
  return new ApiError('validation_error', 'contentBase64 must be valid base64.', [
    {
      source: 'body',
      path: 'contentBase64',
      code: 'invalid_format',
      message: 'Invalid base64 content',
    },
  ]);
}

export function decodeFileBase64(value: string): Uint8Array {
  if (value.length === 0 || value.length % 4 !== 0) throw invalidBase64();
  if (value.length > MAX_BASE64_LENGTH) {
    throw new ApiError(
      'payload_too_large',
      `The file is larger than ${String(MAX_FILE_BYTES / (1024 * 1024))} MB.`,
    );
  }
  const padding = value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0;
  const dataEnd = value.length - padding;
  for (let index = 0; index < dataEnd; index += 1) {
    if (!BASE64_CHARS.has(value.charAt(index))) throw invalidBase64();
  }
  for (let index = dataEnd; index < value.length; index += 1) {
    if (value.charAt(index) !== '=') throw invalidBase64();
  }
  const bytes = Buffer.from(value, 'base64');
  if (bytes.byteLength > MAX_FILE_BYTES) {
    throw new ApiError(
      'payload_too_large',
      `The file is larger than ${String(MAX_FILE_BYTES / (1024 * 1024))} MB.`,
    );
  }
  return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

export function registerImportRoutes(
  app: Hono<AppEnv>,
  deps: AppDeps,
  guard: MiddlewareHandler<AppEnv>,
): void {
  const { db, now } = deps;

  app.post(
    '/v1/imports/file',
    guard,
    defineRoute<undefined, undefined, ImportFileBody>('import-file', async ({ c, body }) => {
      const user = sessionUser(c);
      const at = now();
      const content = decodeFileBase64(body.contentBase64);
      let imported;
      try {
        imported = importWorkoutFile({ userId: user.id, content });
      } catch (error) {
        if (error instanceof FileImportError) {
          if (error.code === 'file_too_large') {
            throw new ApiError('payload_too_large', error.message);
          }
          if (error.code === 'unsupported_file_type') {
            throw new ApiError('unsupported_media_type', error.message);
          }
          throw new ApiError('validation_error', error.message, [
            {
              source: 'body',
              path: 'contentBase64',
              code: error.code,
              message: error.message,
            },
          ]);
        }
        throw error;
      }
      if (imported.format !== body.format) {
        throw new ApiError(
          'unsupported_media_type',
          `The file content is ${imported.format.toUpperCase()}, not ${body.format.toUpperCase()}.`,
        );
      }
      const jobId = await enqueueJob(
        db,
        {
          kind: IMPORT_FILE_JOB,
          payload: { userId: user.id, workouts: imported.workouts },
          userId: user.id,
        },
        at,
      );
      return { status: 202, body: { jobId } };
    }),
  );
}
