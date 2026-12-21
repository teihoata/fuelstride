import { PriceObservationSchema, Uuid } from '@fuelstride/core';
import { describe, expect, it } from 'vitest';

import {
  readReceipt,
  RECEIPT_MAX_TOKENS,
  RECEIPT_SYSTEM_PROMPT,
  type ReceiptImage,
} from '../src/index.js';
import { createFakeAiClient } from '../src/testing/index.js';
import {
  emptyReceiptDraft,
  invalidObservationReceiptDraft,
  invalidPackUnitReceiptDraft,
  USER_ID,
  validReceiptDraft,
} from './fixtures.js';

const NOW = new Date('2026-12-20T11:00:00Z');
const IMAGE: ReceiptImage = {
  data: 'aGVsbG8=',
  mediaType: 'image/jpeg',
  retailer: 'woolworths_nz',
  storeName: 'Woolworths Ponsonby',
  observedAt: '2026-12-20T03:15:00Z',
  userId: USER_ID,
};
const ID = '01936c8e-1c2a-7000-8000-000000000301';

describe('readReceipt', () => {
  it('reads a valid receipt image into price observations', async () => {
    const client = createFakeAiClient({
      responses: [{ type: 'output', output: validReceiptDraft }],
    });
    const result = await readReceipt(client, IMAGE, { now: NOW, newId: () => ID });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.repaired).toBe(false);
    expect(result.model).toBe('claude-opus-5-5');
    expect(result.value).toHaveLength(1);
    const observation = result.value[0]!;
    expect(PriceObservationSchema.safeParse(observation).success).toBe(true);
    expect(observation).toEqual({
      id: ID,
      userId: USER_ID,
      name: 'Rolled oats',
      brand: 'Harraways',
      barcode: '9400000000012',
      retailer: 'new_world',
      storeName: 'New World Victoria Park',
      packSize: 1000,
      packUnit: 'g',
      priceCents: 549,
      unitPriceCents: 549,
      unitPriceBasis: 'kg',
      memberPriceCents: 499,
      multiBuy: { quantity: 2, totalCents: 980 },
      isSpecial: true,
      validFrom: '2026-12-16',
      validTo: '2026-12-22',
      observedAt: '2026-12-20T03:15:00Z',
      origin: 'receipt',
    });
    expect(client.requests).toHaveLength(1);
    const request = client.requests[0]!;
    expect(request.system).toBe(RECEIPT_SYSTEM_PROMPT);
    expect(request.maxTokens).toBe(RECEIPT_MAX_TOKENS);
    expect(request.system).not.toContain('2026-12-20');
    const message = request.messages[0]!;
    expect(message.role).toBe('user');
    if (typeof message.content === 'string') throw new Error('expected content blocks');
    expect(message.content[0]).toEqual({
      type: 'image',
      mediaType: 'image/jpeg',
      data: 'aGVsbG8=',
    });
    const textBlock = message.content[1];
    expect(textBlock?.type).toBe('text');
    if (textBlock?.type === 'text') {
      expect(textBlock.text).toContain('2026-12-20T03:15:00Z');
    }
  });

  it('uses the upload context and defaults for a minimal receipt', async () => {
    const client = createFakeAiClient({
      responses: [
        {
          type: 'output',
          output: {
            lines: [
              {
                name: 'Bananas',
                packSize: 1,
                packUnit: 'each',
                priceCents: 150,
                isSpecial: false,
              },
            ],
          },
        },
      ],
    });
    const result = await readReceipt(client, {
      data: 'aGVsbG8=',
      mediaType: 'image/png',
      retailer: 'paknsave',
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const observation = result.value[0]!;
    expect(observation).toMatchObject({
      name: 'Bananas',
      retailer: 'paknsave',
      packSize: 1,
      packUnit: 'each',
      priceCents: 150,
      unitPriceCents: 150,
      unitPriceBasis: 'each',
      origin: 'receipt',
    });
    expect(observation).not.toHaveProperty('storeName');
    expect(observation).not.toHaveProperty('userId');
    expect(observation).not.toHaveProperty('brand');
    expect(observation).not.toHaveProperty('memberPriceCents');
    expect(observation).not.toHaveProperty('multiBuy');
    expect(observation).not.toHaveProperty('validFrom');
    expect(Uuid.safeParse(observation.id).success).toBe(true);
    expect(observation.observedAt).toMatch(/Z$/);
  });

  it('defaults the retailer to other when neither draft nor upload names one', async () => {
    const client = createFakeAiClient({
      responses: [
        {
          type: 'output',
          output: {
            lines: [
              {
                name: 'Bread',
                packSize: 1,
                packUnit: 'each',
                priceCents: 300,
                isSpecial: false,
              },
            ],
          },
        },
      ],
    });
    const result = await readReceipt(client, { data: 'aGVsbG8=', mediaType: 'image/webp' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value[0]!.retailer).toBe('other');
  });

  it('sends violations back once for a repair and returns the repaired observations', async () => {
    const client = createFakeAiClient({
      responses: [
        { type: 'output', output: invalidPackUnitReceiptDraft },
        { type: 'output', output: validReceiptDraft },
      ],
    });
    const result = await readReceipt(client, IMAGE, { now: NOW, newId: () => ID });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.repaired).toBe(true);
    expect(result.value).toHaveLength(1);
    expect(client.requests).toHaveLength(2);
    const repair = client.requests[1]!;
    expect(repair.system).toBe(RECEIPT_SYSTEM_PROMPT);
    expect(repair.messages).toHaveLength(3);
    expect(repair.messages[1]).toEqual({
      role: 'assistant',
      content: JSON.stringify(invalidPackUnitReceiptDraft),
    });
    const repairText = repair.messages[2]!;
    expect(repairText.role).toBe('user');
    expect(typeof repairText.content === 'string' && repairText.content).toContain(
      'invalid_pack_unit',
    );
  });

  it('returns a typed failure with violations when the repair still fails', async () => {
    const client = createFakeAiClient({
      responses: [
        { type: 'output', output: emptyReceiptDraft },
        { type: 'output', output: invalidObservationReceiptDraft },
      ],
    });
    const result = await readReceipt(client, IMAGE, { now: NOW, newId: () => ID });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result).toMatchObject({
      reason: 'guardrail_violations',
      code: 'validation_error',
    });
    if (result.reason !== 'guardrail_violations') return;
    expect(result.violations.map((violation) => violation.code)).toEqual(['invalid_observation']);
    expect(client.requests).toHaveLength(2);
  });

  it('fails an empty receipt when the repair is empty too', async () => {
    const client = createFakeAiClient({
      responses: [
        { type: 'output', output: emptyReceiptDraft },
        { type: 'output', output: emptyReceiptDraft },
      ],
    });
    const result = await readReceipt(client, IMAGE, { now: NOW, newId: () => ID });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toBe('guardrail_violations');
    if (result.reason !== 'guardrail_violations') return;
    expect(result.violations).toEqual([
      { code: 'empty_receipt', message: 'No grocery lines were read from the receipt.' },
    ]);
  });

  it('returns a refusal failure without attempting a repair', async () => {
    const client = createFakeAiClient({ responses: [{ type: 'refusal' }] });
    const result = await readReceipt(client, IMAGE);
    expect(result).toMatchObject({
      ok: false,
      reason: 'refusal',
      code: 'upstream_error',
    });
    expect(client.requests).toHaveLength(1);
  });

  it('returns a max_tokens failure for a truncated response', async () => {
    const client = createFakeAiClient({ responses: [{ type: 'max_tokens' }] });
    const result = await readReceipt(client, IMAGE);
    expect(result).toMatchObject({
      ok: false,
      reason: 'max_tokens',
      code: 'upstream_error',
    });
  });

  it('returns an API error failure with its mapped code and status', async () => {
    const client = createFakeAiClient({
      responses: [{ type: 'error', code: 'upstream_error', message: 'Down', status: 503 }],
    });
    const result = await readReceipt(client, IMAGE);
    expect(result).toEqual({
      ok: false,
      reason: 'api_error',
      code: 'upstream_error',
      message: 'Down',
      status: 503,
    });
  });

  it('returns an invalid_output failure when the model returns unparseable output', async () => {
    const client = createFakeAiClient({ responses: [{ type: 'invalid_output' }] });
    const result = await readReceipt(client, IMAGE);
    expect(result).toMatchObject({
      ok: false,
      reason: 'invalid_output',
      code: 'upstream_error',
    });
  });
});
