import { readReceipt, type AiClient } from '@fuelstride/ai';
import { ReceiptScanBodySchema, Uuid } from '@fuelstride/core';
import { eq } from 'drizzle-orm';
import type { Hono, MiddlewareHandler } from 'hono';
import { z } from 'zod';

import { uuidv7 } from '../crypto.js';
import type { Database } from '../db/client.js';
import { receiptScans } from '../db/schema.js';
import { ApiError } from '../errors.js';
import type { AppEnv } from '../http/app-env.js';
import type { AppDeps } from '../http/deps.js';
import { defineRoute } from '../http/route.js';
import { sessionUser } from '../http/session.js';
import { defineJobHandler, enqueueJob, type JobHandler } from '../jobs/runner.js';

export type ReceiptScanBody = z.infer<typeof ReceiptScanBodySchema>;

/** Largest accepted decoded receipt image. */
export const RECEIPT_MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const RECEIPT_JOB_KIND = 'receipt_reading';

export const ReceiptReadJobPayloadSchema = z.strictObject({ receiptId: Uuid });
export type ReceiptReadJobPayload = z.infer<typeof ReceiptReadJobPayloadSchema>;

function isBase64CharCode(code: number): boolean {
  return (
    (code >= 0x41 && code <= 0x5a) ||
    (code >= 0x61 && code <= 0x7a) ||
    (code >= 0x30 && code <= 0x39) ||
    code === 0x2b ||
    code === 0x2f
  );
}

/** Validate canonical base64 without a backtracking regex on multi-megabyte strings. */
function isCanonicalBase64(value: string): boolean {
  if (value.length === 0 || value.length % 4 !== 0) return false;
  let padding = 0;
  if (value.endsWith('==')) padding = 2;
  else if (value.endsWith('=')) padding = 1;
  const bodyLength = value.length - padding;
  if (bodyLength === 0) return false;
  for (let index = 0; index < bodyLength; index += 1) {
    if (!isBase64CharCode(value.charCodeAt(index))) return false;
  }
  for (let index = bodyLength; index < value.length; index += 1) {
    if (value.charCodeAt(index) !== 0x3d) return false;
  }
  return true;
}

function matchesMediaType(
  bytes: Buffer,
  mediaType: ReceiptScanBody['mediaType'],
): boolean {
  switch (mediaType) {
    case 'image/jpeg':
      return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    case 'image/png':
      return (
        bytes.length >= 8 &&
        bytes[0] === 0x89 &&
        bytes[1] === 0x50 &&
        bytes[2] === 0x4e &&
        bytes[3] === 0x47 &&
        bytes[4] === 0x0d &&
        bytes[5] === 0x0a &&
        bytes[6] === 0x1a &&
        bytes[7] === 0x0a
      );
    case 'image/webp':
      return (
        bytes.length >= 12 &&
        bytes.subarray(0, 4).toString('ascii') === 'RIFF' &&
        bytes.subarray(8, 12).toString('ascii') === 'WEBP'
      );
  }
}

function decodeImage(body: ReceiptScanBody): Buffer {
  if (!isCanonicalBase64(body.imageBase64)) {
    throw new ApiError('validation_error', 'Invalid request', [
      {
        source: 'body',
        path: 'imageBase64',
        code: 'invalid_format',
        message: 'imageBase64 must be canonical base64',
      },
    ]);
  }
  const bytes = Buffer.from(body.imageBase64, 'base64');
  if (bytes.length === 0) {
    throw new ApiError('validation_error', 'The receipt image is empty.');
  }
  if (bytes.length > RECEIPT_MAX_IMAGE_BYTES) {
    throw new ApiError('payload_too_large', 'The receipt image must be 8 MB or smaller.');
  }
  if (!matchesMediaType(bytes, body.mediaType)) {
    throw new ApiError(
      'unsupported_media_type',
      'The receipt image does not match its media type.',
    );
  }
  return bytes;
}

/**
 * Job handler for `receipt_reading`: loads the staged upload, calls `readReceipt` with the
 * injected AI client, returns the lines for confirmation, and deletes the image row whatever
 * happens so images are never kept after reading.
 */
export function createReceiptJobHandler(
  db: Database,
  aiClient: AiClient | null,
): JobHandler {
  return defineJobHandler(ReceiptReadJobPayloadSchema, async (payload, context) => {
    const rows = await db
      .select()
      .from(receiptScans)
      .where(eq(receiptScans.id, payload.receiptId))
      .limit(1);
    const scan = rows[0];
    if (scan === undefined) {
      throw new ApiError('not_found', 'Receipt upload not found.');
    }
    try {
      if (aiClient === null) {
        throw new ApiError('feature_unavailable', 'Receipt reading is not available.');
      }
      const result = await readReceipt(
        aiClient,
        {
          data: scan.imageBase64,
          mediaType: scan.mediaType,
          userId: scan.userId,
          observedAt: context.now.toISOString(),
          ...(scan.retailer === null ? {} : { retailer: scan.retailer }),
          ...(scan.storeName === null ? {} : { storeName: scan.storeName }),
        },
        { now: context.now },
      );
      if (!result.ok) {
        const details =
          result.reason === 'guardrail_violations' ? result.violations : undefined;
        throw new ApiError(result.code, result.message, details);
      }
      return {
        lines: result.value,
        model: result.model,
        repaired: result.repaired,
      };
    } finally {
      await db.delete(receiptScans).where(eq(receiptScans.id, payload.receiptId));
    }
  });
}

export function registerReceiptRoutes(
  app: Hono<AppEnv>,
  deps: AppDeps,
  guard: MiddlewareHandler<AppEnv>,
): void {
  const { db, now, aiClient } = deps;

  app.post(
    '/v1/receipts',
    guard,
    defineRoute<undefined, undefined, ReceiptScanBody>(
      'scan-receipt',
      async ({ c, body }) => {
        const user = sessionUser(c);
        decodeImage(body);
        if (aiClient === null) {
          throw new ApiError(
            'feature_unavailable',
            'Receipt reading is not available until the AI service is configured.',
          );
        }
        const at = now();
        const receiptId = uuidv7(at.getTime());
        await db.insert(receiptScans).values({
          id: receiptId,
          userId: user.id,
          jobId: null,
          mediaType: body.mediaType,
          imageBase64: body.imageBase64,
          retailer: body.retailer ?? null,
          storeName: body.storeName ?? null,
          createdAt: at,
        });
        const jobId = await enqueueJob(
          db,
          {
            kind: RECEIPT_JOB_KIND,
            payload: { receiptId },
            userId: user.id,
            maxAttempts: 1,
          },
          at,
        );
        await db
          .update(receiptScans)
          .set({ jobId })
          .where(eq(receiptScans.id, receiptId));
        return { status: 202, body: { jobId } };
      },
    ),
  );
}
