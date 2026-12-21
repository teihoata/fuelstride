import {
  PriceObservationSchema,
  unitPrice,
  type PriceObservation,
  type Retailer,
} from '@fuelstride/core';

import type { AiClient, AiImageMediaType, AiMessage } from '../client.js';
import { ReceiptDraftSchema, type ReceiptDraft } from '../drafts.js';
import { RECEIPT_SYSTEM_PROMPT } from '../prompts/receipt.js';
import {
  failureFromCall,
  repairRequestMessages,
  resolveRunContext,
  type GenerationResult,
  type GeneratorRunOptions,
} from './result.js';

/** Enough for a long receipt with adaptive thinking; streamed like every generator. */
export const RECEIPT_MAX_TOKENS = 8_192;

export interface ReceiptImage {
  /** Base64-encoded image bytes. */
  data: string;
  mediaType: AiImageMediaType;
  /** Retailer identified by the upload if known; the receipt may override it. */
  retailer?: Retailer;
  storeName?: string;
  /** When the receipt was observed/purchased; defaults to the run clock. */
  observedAt?: string;
  /** User the observations belong to, when they are saved later. */
  userId?: string;
}

export type ReceiptViolation =
  | { code: 'empty_receipt'; message: string }
  | { code: 'invalid_pack_unit'; line: number; message: string }
  | { code: 'invalid_observation'; line: number; message: string };

function userMessage(image: ReceiptImage, observedAt: string): AiMessage {
  const context = {
    observedAt,
    ...(image.retailer === undefined ? {} : { retailer: image.retailer }),
    ...(image.storeName === undefined ? {} : { storeName: image.storeName }),
  };
  return {
    role: 'user',
    content: [
      { type: 'image', mediaType: image.mediaType, data: image.data },
      {
        type: 'text',
        text: `Read this supermarket receipt. Context:\n${JSON.stringify(context, null, 2)}`,
      },
    ],
  };
}

interface AssembledReceipt {
  observations: PriceObservation[];
  violations: ReceiptViolation[];
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function assembleReceipt(
  draft: ReceiptDraft,
  image: ReceiptImage,
  observedAt: string,
  newId: () => string,
): AssembledReceipt {
  const observations: PriceObservation[] = [];
  const violations: ReceiptViolation[] = [];
  if (draft.lines.length === 0) {
    violations.push({
      code: 'empty_receipt',
      message: 'No grocery lines were read from the receipt.',
    });
  }
  const retailer = draft.retailer ?? image.retailer ?? 'other';
  const storeName = draft.storeName ?? image.storeName;

  draft.lines.forEach((line, index) => {
    let priced: ReturnType<typeof unitPrice>;
    try {
      priced = unitPrice(line.priceCents, line.packSize, line.packUnit);
    } catch (error) {
      violations.push({
        code: 'invalid_pack_unit',
        line: index,
        message: messageOf(error),
      });
      return;
    }
    const candidate = {
      id: newId(),
      ...(image.userId === undefined ? {} : { userId: image.userId }),
      name: line.name,
      ...(line.brand === undefined ? {} : { brand: line.brand }),
      ...(line.barcode === undefined ? {} : { barcode: line.barcode }),
      retailer,
      ...(storeName === undefined ? {} : { storeName }),
      packSize: line.packSize,
      packUnit: line.packUnit,
      priceCents: line.priceCents,
      unitPriceCents: priced.unitPriceCents,
      unitPriceBasis: priced.unitPriceBasis,
      ...(line.memberPriceCents === undefined ? {} : { memberPriceCents: line.memberPriceCents }),
      ...(line.multiBuy === undefined ? {} : { multiBuy: { ...line.multiBuy } }),
      isSpecial: line.isSpecial,
      ...(line.validFrom === undefined ? {} : { validFrom: line.validFrom }),
      ...(line.validTo === undefined ? {} : { validTo: line.validTo }),
      observedAt,
      origin: 'receipt' as const,
    };
    const parsed = PriceObservationSchema.safeParse(candidate);
    if (!parsed.success) {
      violations.push({
        code: 'invalid_observation',
        line: index,
        message: parsed.error.issues
          .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
          .join('; '),
      });
      return;
    }
    observations.push(parsed.data);
  });

  return { observations, violations };
}

/**
 * Read a receipt image into `PriceObservation[]` with one structured-output call. Invalid pack
 * units, dates or empty readings are sent back for one repair attempt; unit prices and IDs are
 * computed deterministically from the model's lines.
 */
export async function readReceipt(
  client: AiClient,
  image: ReceiptImage,
  options: GeneratorRunOptions = {},
): Promise<GenerationResult<PriceObservation[], ReceiptViolation>> {
  const context = resolveRunContext(options);
  const observedAt = image.observedAt ?? context.nowIso;
  const system = RECEIPT_SYSTEM_PROMPT;
  const schema = ReceiptDraftSchema;
  const maxTokens = RECEIPT_MAX_TOKENS;
  const prompt = userMessage(image, observedAt);

  const firstCall = await client.completeStructured({
    system,
    messages: [prompt],
    schema,
    maxTokens,
  });
  if (!firstCall.ok) {
    return failureFromCall(firstCall);
  }
  const first = assembleReceipt(firstCall.value, image, observedAt, context.newId);
  if (first.violations.length === 0) {
    return { ok: true, value: first.observations, model: client.model, repaired: false };
  }

  const repairCall = await client.completeStructured({
    system,
    messages: repairRequestMessages(prompt, firstCall.value, first.violations),
    schema,
    maxTokens,
  });
  if (!repairCall.ok) {
    return failureFromCall(repairCall);
  }
  const repaired = assembleReceipt(repairCall.value, image, observedAt, context.newId);
  if (repaired.violations.length === 0) {
    return { ok: true, value: repaired.observations, model: client.model, repaired: true };
  }
  return {
    ok: false,
    reason: 'guardrail_violations',
    code: 'validation_error',
    message: 'The receipt reading still failed validation after one repair.',
    violations: repaired.violations,
  };
}
