import { createFakeAiClient } from '@fuelstride/ai/testing';
import { PriceObservationSchema, type PriceObservation } from '@fuelstride/core';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { uuidv7 } from '../src/crypto.js';
import { groceryItems, jobs, receiptScans } from '../src/db/schema.js';
import { createJobHandlers, JobRunner } from '../src/jobs/runner.js';
import {
  createReceiptJobHandler,
  RECEIPT_JOB_KIND,
  RECEIPT_MAX_IMAGE_BYTES,
} from '../src/routes/receipts.js';
import { apiRequest, createHarness, readJson, signUp } from './harness.js';

const PNG_BASE64 = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).toString('base64');

interface ErrorBody {
  error: { code: string; message: string; details?: unknown };
}

interface JobBody {
  id: string;
  kind: string;
  status: string;
  result?: {
    lines?: PriceObservation[];
    model?: string;
    repaired?: boolean;
  };
  error?: { code: string; message: string };
}

const RECEIPT_DRAFT = {
  retailer: 'new_world',
  storeName: 'New World Test',
  lines: [
    {
      name: 'Rolled oats',
      brand: 'Harraways',
      packSize: 1,
      packUnit: 'kg',
      priceCents: 549,
      isSpecial: false,
    },
  ],
};

describe('receipts API', () => {
  it('enqueues readReceipt, returns confirmable lines, deletes the image and saves confirmed prices', async () => {
    const fakeAi = createFakeAiClient();
    const harness = await createHarness({ aiClient: fakeAi });
    try {
      const user = await signUp(harness);
      fakeAi.push({ type: 'output', output: RECEIPT_DRAFT });
      const response = await apiRequest(harness.app, '/v1/receipts', {
        method: 'POST',
        token: user.accessToken,
        body: { imageBase64: PNG_BASE64, mediaType: 'image/png' },
      });
      expect(response.status).toBe(202);
      const accepted = await readJson<{ jobId: string }>(response);

      const scansBefore = await harness.db.select().from(receiptScans);
      expect(scansBefore).toHaveLength(1);
      expect(scansBefore[0]?.imageBase64).toBe(PNG_BASE64);
      expect(scansBefore[0]?.jobId).toBe(accepted.jobId);

      const runner = new JobRunner({
        db: harness.db,
        logger: harness.logger,
        handlers: createJobHandlers({
          [RECEIPT_JOB_KIND]: createReceiptJobHandler(harness.db, fakeAi),
        }),
        now: harness.clock.now,
      });
      const finished = await runner.processNext();
      expect(finished?.status).toBe('succeeded');
      expect(fakeAi.requests).toHaveLength(1);
      const requestUserContent = fakeAi.requests[0]?.messages[0]?.content;
      expect(Array.isArray(requestUserContent)).toBe(true);

      const jobResponse = await apiRequest(harness.app, `/v1/jobs/${accepted.jobId}`, {
        token: user.accessToken,
      });
      expect(jobResponse.status).toBe(200);
      const job = await readJson<JobBody>(jobResponse);
      expect(job).toMatchObject({ kind: RECEIPT_JOB_KIND, status: 'succeeded' });
      expect(job.result?.repaired).toBe(false);
      expect(job.result?.lines).toHaveLength(1);
      const line = job.result?.lines?.[0];
      if (line === undefined) throw new Error('expected a receipt line');
      expect(PriceObservationSchema.safeParse(line).success).toBe(true);
      expect(line).toMatchObject({
        userId: user.userId,
        name: 'Rolled oats',
        brand: 'Harraways',
        retailer: 'new_world',
        storeName: 'New World Test',
        packSize: 1,
        packUnit: 'kg',
        priceCents: 549,
        unitPriceCents: 549,
        unitPriceBasis: 'kg',
        isSpecial: false,
        origin: 'receipt',
        observedAt: '2026-12-21T00:00:00.000Z',
      });

      // The staged image row is gone and no job payload holds the image any more.
      expect(await harness.db.select().from(receiptScans)).toHaveLength(0);
      const jobRows = await harness.db.select().from(jobs).where(eq(jobs.id, accepted.jobId));
      expect(jobRows[0]?.payload).toEqual({ receiptId: scansBefore[0]?.id });
      expect(JSON.stringify(jobRows[0]?.payload)).not.toContain(PNG_BASE64);

      // The user confirms the line, which saves it as a receipt price observation.
      const confirmed = await apiRequest(harness.app, '/v1/prices', {
        method: 'POST',
        token: user.accessToken,
        body: {
          name: line.name,
          brand: line.brand,
          retailer: line.retailer,
          storeName: line.storeName,
          packSize: line.packSize,
          packUnit: line.packUnit,
          priceCents: line.priceCents,
          unitPriceCents: line.unitPriceCents,
          unitPriceBasis: line.unitPriceBasis,
          isSpecial: line.isSpecial,
          origin: 'receipt',
          observedAt: line.observedAt,
        },
      });
      expect(confirmed.status).toBe(201);
      const stored = await readJson<PriceObservation>(confirmed);
      expect(stored).toMatchObject({
        userId: user.userId,
        origin: 'receipt',
        observedAt: '2026-12-21T00:00:00.000Z',
      });

      const listResponse = await apiRequest(harness.app, '/v1/grocery-lists', {
        method: 'POST',
        token: user.accessToken,
        body: { title: 'From receipt' },
      });
      const list = await readJson<{ id: string }>(listResponse);
      await harness.db.insert(groceryItems).values({
        id: uuidv7(),
        listId: list.id,
        position: 0,
        name: 'Rolled oats',
        quantity: 1000,
        unit: 'g',
        grams: 1000,
        aisle: 'pantry',
        checked: false,
        fromRecipeIds: [],
        version: 1,
        createdAt: harness.clock.now(),
        updatedAt: harness.clock.now(),
      });
      const estimateResponse = await apiRequest(
        harness.app,
        `/v1/grocery-lists/${list.id}/estimate`,
        { token: user.accessToken },
      );
      const estimate = await readJson<{
        items: { estimate: { cents: number; basis: string } }[];
      }>(estimateResponse);
      expect(estimate.items[0]?.estimate).toMatchObject({ cents: 549, basis: 'own_price' });
    } finally {
      await harness.close();
    }
  });

  it('gates receipts on the AI key, validates the image and enforces the 8 MB limit', async () => {
    const harness = await createHarness();
    try {
      const user = await signUp(harness);
      const unavailable = await apiRequest(harness.app, '/v1/receipts', {
        method: 'POST',
        token: user.accessToken,
        body: { imageBase64: PNG_BASE64, mediaType: 'image/png' },
      });
      expect(unavailable.status).toBe(503);
      expect((await readJson<ErrorBody>(unavailable)).error.code).toBe('feature_unavailable');

      const fakeAi = createFakeAiClient();
      const enabled = await createHarness({ aiClient: fakeAi });
      try {
        const enabledUser = await signUp(enabled);
        const wrongType = await apiRequest(enabled.app, '/v1/receipts', {
          method: 'POST',
          token: enabledUser.accessToken,
          body: { imageBase64: PNG_BASE64, mediaType: 'image/jpeg' },
        });
        expect(wrongType.status).toBe(415);
        expect((await readJson<ErrorBody>(wrongType)).error.code).toBe('unsupported_media_type');

        const badBase64 = await apiRequest(enabled.app, '/v1/receipts', {
          method: 'POST',
          token: enabledUser.accessToken,
          body: { imageBase64: 'not base64!', mediaType: 'image/png' },
        });
        expect(badBase64.status).toBe(400);

        const emptyBase64 = await apiRequest(enabled.app, '/v1/receipts', {
          method: 'POST',
          token: enabledUser.accessToken,
          body: { imageBase64: '====', mediaType: 'image/png' },
        });
        expect(emptyBase64.status).toBe(400);

        const small = await apiRequest(enabled.app, '/v1/receipts', {
          method: 'POST',
          token: enabledUser.accessToken,
          body: { imageBase64: 'AAA=', mediaType: 'image/png' },
        });
        expect(small.status).toBe(415);

        const jpeg = await apiRequest(enabled.app, '/v1/receipts', {
          method: 'POST',
          token: enabledUser.accessToken,
          body: {
            imageBase64: '/9j/',
            mediaType: 'image/jpeg',
            retailer: 'paknsave',
            storeName: 'PAK Test',
          },
        });
        expect(jpeg.status).toBe(202);
        const scans = await enabled.db.select().from(receiptScans);
        expect(scans.some((scan) => scan.storeName === 'PAK Test')).toBe(true);

        const webp = Buffer.concat([
          Buffer.from('RIFF', 'ascii'),
          Buffer.alloc(4),
          Buffer.from('WEBP', 'ascii'),
        ]);
        const webpResponse = await apiRequest(enabled.app, '/v1/receipts', {
          method: 'POST',
          token: enabledUser.accessToken,
          body: { imageBase64: webp.toString('base64'), mediaType: 'image/webp' },
        });
        expect(webpResponse.status).toBe(202);
        const badWebp = Buffer.concat([
          Buffer.from('RIFF', 'ascii'),
          Buffer.alloc(4),
          Buffer.from('NOPE', 'ascii'),
        ]);
        const badWebpResponse = await apiRequest(enabled.app, '/v1/receipts', {
          method: 'POST',
          token: enabledUser.accessToken,
          body: { imageBase64: badWebp.toString('base64'), mediaType: 'image/webp' },
        });
        expect(badWebpResponse.status).toBe(415);

        const huge = Buffer.alloc(RECEIPT_MAX_IMAGE_BYTES + 1);
        huge.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
        const tooLarge = await apiRequest(enabled.app, '/v1/receipts', {
          method: 'POST',
          token: enabledUser.accessToken,
          body: { imageBase64: huge.toString('base64'), mediaType: 'image/png' },
        });
        expect(tooLarge.status).toBe(413);
        expect((await readJson<ErrorBody>(tooLarge)).error.code).toBe('payload_too_large');
        expect(fakeAi.requests).toHaveLength(0);

        const noAuth = await apiRequest(enabled.app, '/v1/receipts', {
          method: 'POST',
          body: { imageBase64: PNG_BASE64, mediaType: 'image/png' },
        });
        expect(noAuth.status).toBe(401);
      } finally {
        await enabled.close();
      }
    } finally {
      await harness.close();
    }
  });

  it('uses upload context, fails closed without AI, reports guardrail violations and cleans up', async () => {
    const fakeAi = createFakeAiClient();
    const harness = await createHarness({ aiClient: fakeAi });
    try {
      const user = await signUp(harness);
      fakeAi.push({
        type: 'output',
        output: {
          lines: [
            {
              name: 'Banana',
              packSize: 1,
              packUnit: 'each',
              priceCents: 150,
              isSpecial: false,
            },
          ],
        },
      });
      const response = await apiRequest(harness.app, '/v1/receipts', {
        method: 'POST',
        token: user.accessToken,
        body: {
          imageBase64: PNG_BASE64,
          mediaType: 'image/png',
          retailer: 'paknsave',
          storeName: 'PAK Test',
        },
      });
      const accepted = await readJson<{ jobId: string }>(response);
      const runner = new JobRunner({
        db: harness.db,
        logger: harness.logger,
        handlers: createJobHandlers({
          [RECEIPT_JOB_KIND]: createReceiptJobHandler(harness.db, fakeAi),
        }),
        now: harness.clock.now,
      });
      expect((await runner.processNext())?.status).toBe('succeeded');
      const jobResponse = await apiRequest(harness.app, `/v1/jobs/${accepted.jobId}`, {
        token: user.accessToken,
      });
      const job = await readJson<JobBody>(jobResponse);
      expect(job.result?.lines?.[0]).toMatchObject({
        retailer: 'paknsave',
        storeName: 'PAK Test',
      });

      const missingHandler = createReceiptJobHandler(harness.db, fakeAi);
      await expect(
        missingHandler(
          { receiptId: uuidv7() },
          { jobId: uuidv7(), attempt: 1, now: harness.clock.now() },
        ),
      ).rejects.toThrow('Receipt upload not found.');

      // A staged scan left to a handler without an AI client fails and deletes the image.
      const queued = await apiRequest(harness.app, '/v1/receipts', {
        method: 'POST',
        token: user.accessToken,
        body: { imageBase64: PNG_BASE64, mediaType: 'image/png' },
      });
      expect(queued.status).toBe(202);
      const nullRunner = new JobRunner({
        db: harness.db,
        logger: harness.logger,
        handlers: createJobHandlers({
          [RECEIPT_JOB_KIND]: createReceiptJobHandler(harness.db, null),
        }),
        now: harness.clock.now,
      });
      const failedNull = await nullRunner.processNext();
      expect(failedNull).toMatchObject({
        status: 'failed',
        error: { code: 'feature_unavailable' },
      });

      fakeAi.push(
        {
          type: 'output',
          output: {
            lines: [
              {
                name: 'Banana',
                packSize: 1,
                packUnit: 'stone',
                priceCents: 150,
                isSpecial: false,
              },
            ],
          },
        },
        {
          type: 'output',
          output: {
            lines: [
              {
                name: 'Banana',
                packSize: 1,
                packUnit: 'stone',
                priceCents: 150,
                isSpecial: false,
              },
            ],
          },
        },
      );
      const third = await apiRequest(harness.app, '/v1/receipts', {
        method: 'POST',
        token: user.accessToken,
        body: { imageBase64: PNG_BASE64, mediaType: 'image/png' },
      });
      expect(third.status).toBe(202);
      const failedGuardrail = await runner.processNext();
      expect(failedGuardrail).toMatchObject({
        status: 'failed',
        error: { code: 'validation_error' },
      });
      expect(await harness.db.select().from(receiptScans)).toHaveLength(0);
    } finally {
      await harness.close();
    }
  });

  it('deletes the staged image when enqueueing the job fails', async () => {
    const harness = await createHarness({ aiClient: createFakeAiClient() });
    try {
      const user = await signUp(harness);
      await harness.client.exec('DROP TABLE jobs');
      const response = await apiRequest(harness.app, '/v1/receipts', {
        method: 'POST',
        token: user.accessToken,
        body: { imageBase64: PNG_BASE64, mediaType: 'image/png' },
      });
      expect(response.status).toBe(500);
      expect(await harness.db.select().from(receiptScans)).toHaveLength(0);
    } finally {
      await harness.destroy();
    }
  });

  it('deletes the image and records the error when the model refuses', async () => {
    const fakeAi = createFakeAiClient({
      responses: [{ type: 'refusal', message: 'Cannot read this image.' }],
    });
    const harness = await createHarness({ aiClient: fakeAi });
    try {
      const user = await signUp(harness);
      const response = await apiRequest(harness.app, '/v1/receipts', {
        method: 'POST',
        token: user.accessToken,
        body: { imageBase64: PNG_BASE64, mediaType: 'image/png' },
      });
      const accepted = await readJson<{ jobId: string }>(response);
      const runner = new JobRunner({
        db: harness.db,
        logger: harness.logger,
        handlers: createJobHandlers({
          [RECEIPT_JOB_KIND]: createReceiptJobHandler(harness.db, fakeAi),
        }),
        now: harness.clock.now,
      });
      const failed = await runner.processNext();
      expect(failed).toMatchObject({
        status: 'failed',
        error: { code: 'upstream_error', message: 'Cannot read this image.' },
      });
      expect(await harness.db.select().from(receiptScans)).toHaveLength(0);
      const jobResponse = await apiRequest(harness.app, `/v1/jobs/${accepted.jobId}`, {
        token: user.accessToken,
      });
      expect(jobResponse.status).toBe(200);
      await expect(readJson<JobBody>(jobResponse)).resolves.toMatchObject({
        status: 'failed',
        error: { code: 'upstream_error' },
      });
    } finally {
      await harness.close();
    }
  });
});
