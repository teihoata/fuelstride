import { BlockedReason, FinishReason, GoogleGenAI, ThinkingLevel } from '@google/genai';
import type { Content, Part } from '@google/genai';
import type { z } from 'zod';

import type {
  AiCallFailure,
  AiCallResult,
  AiClient,
  AiEffort,
  AiMessage,
  StructuredRequest,
} from '../client.js';
import { resolveAiEffort, resolveGeminiModel } from '../model.js';
import { isGeminiRefusalFinishReason, mapGeminiError } from './errors.js';
import { toGeminiJsonSchema } from './schema.js';

export interface GeminiClientConfig {
  apiKey: string;
  /** Defaults to {@link DEFAULT_GEMINI_MODEL} via `resolveGeminiModel`. */
  model?: string;
  /** Defaults to `high`; sent as `thinkingConfig.thinkingLevel`. */
  effort?: string;
  /** Retry count; left at the SDK default when omitted. Zero sends one request. */
  maxRetries?: number;
  /** Custom fetch, for proxies/tests; left at the global fetch when omitted. */
  fetch?: typeof globalThis.fetch;
}

const RETRY_STATUS_CODES = [408, 429, 500, 502, 503, 504, 529];

/** Build the official Gemini SDK client with retries enabled (the SDK does not retry by default). */
export function createGeminiSdk(config: GeminiClientConfig): GoogleGenAI {
  const attempts = config.maxRetries === undefined ? 5 : Math.max(1, config.maxRetries + 1);
  return new GoogleGenAI({
    apiKey: config.apiKey,
    httpOptions: {
      retryOptions: {
        attempts,
        initialDelay: 1,
        maxDelay: 60,
        expBase: 2,
        jitter: 1,
        httpStatusCodes: RETRY_STATUS_CODES,
      },
      ...(config.fetch === undefined ? {} : { fetch: config.fetch }),
    },
  });
}

/** Map the shared effort levels to Gemini thinking levels; `max` caps at Gemini's `xhigh`. */
export function geminiThinkingLevel(effort: AiEffort): ThinkingLevel {
  switch (effort) {
    case 'low':
      return ThinkingLevel.LOW;
    case 'medium':
      return ThinkingLevel.MEDIUM;
    case 'high':
      return ThinkingLevel.HIGH;
    case 'xhigh':
    case 'max':
      return ThinkingLevel.XHIGH;
  }
}

/** Convert the provider-neutral request messages to Gemini `Content` entries. */
export function toGeminiContents(messages: readonly AiMessage[]): Content[] {
  return messages.map((message): Content => {
    if (message.role === 'assistant') {
      return { role: 'model', parts: [{ text: message.content }] };
    }
    if (typeof message.content === 'string') {
      return { role: 'user', parts: [{ text: message.content }] };
    }
    const parts: Part[] = message.content.map((block) =>
      block.type === 'text'
        ? { text: block.text }
        : { inlineData: { mimeType: block.mediaType, data: block.data } },
    );
    return { role: 'user', parts };
  });
}

function refusalFailure(): AiCallFailure {
  return {
    ok: false,
    reason: 'refusal',
    code: 'upstream_error',
    message: 'The model refused to answer this request.',
  };
}

function maxTokensFailure(): AiCallFailure {
  return {
    ok: false,
    reason: 'max_tokens',
    code: 'upstream_error',
    message: 'The model response was truncated before it finished.',
  };
}

function invalidOutputFailure(message: string): AiCallFailure {
  return {
    ok: false,
    reason: 'invalid_output',
    code: 'upstream_error',
    message,
  };
}

function isBlocked(reason: BlockedReason | undefined): boolean {
  return reason !== undefined && reason !== BlockedReason.BLOCKED_REASON_UNSPECIFIED;
}

/**
 * Create the Gemini-backed `AiClient` using Google's official `@google/genai` SDK. Each call is a
 * streamed structured-output request (`generateContentStream` with `responseMimeType` and
 * `responseJsonSchema`), checks the finish reason before reading the text, and validates the
 * parsed JSON with the same Zod schema. Only `maxOutputTokens` and `thinkingConfig.thinkingLevel`
 * are sent: no sampling parameters and no forced tool choice. The SDK owns retries.
 */
export function createGeminiAiClient(config: GeminiClientConfig): AiClient {
  const model = resolveGeminiModel(config.model);
  const effort = resolveAiEffort(config.effort);
  const sdk = createGeminiSdk(config);
  const responseJsonSchemaCache = new WeakMap<z.ZodType, Record<string, unknown>>();

  function schemaFor(schema: z.ZodType): Record<string, unknown> {
    const cached = responseJsonSchemaCache.get(schema);
    if (cached !== undefined) return cached;
    const built = toGeminiJsonSchema(schema);
    responseJsonSchemaCache.set(schema, built);
    return built;
  }

  return {
    model,
    effort,
    async completeStructured<T>(request: StructuredRequest<T>): Promise<AiCallResult<T>> {
      let finishReason: string | undefined;
      let blocked = false;
      let text = '';
      try {
        const stream = await sdk.models.generateContentStream({
          model,
          contents: toGeminiContents(request.messages),
          config: {
            systemInstruction: request.system,
            maxOutputTokens: request.maxTokens,
            responseMimeType: 'application/json',
            responseJsonSchema: schemaFor(request.schema),
            thinkingConfig: { thinkingLevel: geminiThinkingLevel(effort) },
          },
        });
        for await (const chunk of stream) {
          if (isBlocked(chunk.promptFeedback?.blockReason)) blocked = true;
          const candidate = chunk.candidates?.[0];
          if (candidate?.finishReason !== undefined) finishReason = candidate.finishReason;
          for (const part of candidate?.content?.parts ?? []) {
            if (part.thought !== true && typeof part.text === 'string') {
              text += part.text;
            }
          }
        }
      } catch (error) {
        const mapped = mapGeminiError(error);
        return {
          ok: false,
          reason: 'api_error',
          code: mapped.code,
          message: mapped.message,
          ...(mapped.status === undefined ? {} : { status: mapped.status }),
        };
      }

      if (blocked || isGeminiRefusalFinishReason(finishReason)) {
        return refusalFailure();
      }
      if (finishReason === FinishReason.MAX_TOKENS) {
        return maxTokensFailure();
      }
      if (finishReason !== FinishReason.STOP) {
        return invalidOutputFailure('The model response did not finish normally.');
      }
      if (text.trim().length === 0) {
        return invalidOutputFailure('The model response did not contain structured output.');
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(text) as unknown;
      } catch {
        return invalidOutputFailure('The model response was not valid JSON.');
      }
      const validated = request.schema.safeParse(parsed);
      if (!validated.success) {
        return invalidOutputFailure('The model response did not match the expected structure.');
      }
      return {
        ok: true,
        value: validated.data,
        stopReason: finishReason,
      };
    },
  };
}
