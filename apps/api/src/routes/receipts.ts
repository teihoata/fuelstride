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

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Validate canonical base64 without a backtracking regex on multi-megabyte strings. */
function isCanonicalBase64(value: string): boolean {
  if (value.length % 4 !== 0) return false;
  let padding = 0;
  if (value.endsWith('==')) padding = 2;
  else if (value.endsWith('=')) padding = 1;
  const body = value.slice(0, value.length - padding);
  for (const char of body) {
    if (!BASE64_CHARS.includes(char)) return false;
  }
  return value.slice(body.length) === '='.repeat(padding);
}

function matchesMediaType(bytes: Buffer, mediaType: ReceiptScanBody['mediaType']): boolean {
  switch (mediaType) {
    case 'image/jpeg':
      return bytes.length >= 3 && bytes.subarray(0, 3).toString('hex') === 'ffd8ff';
    case 'image/png':
      return bytes.length >= 8 && bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a';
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
  resolveClient: AiClient | null | ((userId: string) => Promise<AiClient | null>),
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
      const aiClient =
        typeof resolveClient === 'function' ? await resolveClient(scan.userId) : resolveClient;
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
        const details = result.reason === 'guardrail_violations' ? result.violations : undefined;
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
  const { db, now, ai } = deps;

  app.post(
    '/v1/receipts',
    guard,
    defineRoute<undefined, undefined, ReceiptScanBody>('scan-receipt', async ({ c, body }) => {
      const user = sessionUser(c);
      decodeImage(body);
      if (!(await ai.hasClientForUser(user.id))) {
        throw new ApiError(
          'feature_unavailable',
          'Receipt reading is not available until the AI service is configured.',
        );
      }
      const at = now();
      const receiptId = uuidv7(at.getTime());
      let jobId: string;
      try {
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
        jobId = await enqueueJob(
          db,
          {
            kind: RECEIPT_JOB_KIND,
            payload: { receiptId },
            userId: user.id,
            maxAttempts: 1,
          },
          at,
        );
        await db.update(receiptScans).set({ jobId }).where(eq(receiptScans.id, receiptId));
      } catch (error) {
        await db.delete(receiptScans).where(eq(receiptScans.id, receiptId));
        throw error;
      }
      return { status: 202, body: { jobId } };
    }),
  );
}
