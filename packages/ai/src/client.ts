import Anthropic, { AnthropicError, APIError, type ParsedMessage } from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import type { z } from 'zod';

import type { ErrorCode } from '@fuelstride/core';

import { mapSdkError } from './errors.js';
import { resolveAiEffort, resolveAiModel, type AiEffort } from './model.js';

export type AiImageMediaType = 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp';

export type AiContentBlock =
  { type: 'text'; text: string } | { type: 'image'; mediaType: AiImageMediaType; data: string };

export type AiMessage =
  | { role: 'user'; content: string | readonly AiContentBlock[] }
  | { role: 'assistant'; content: string };

export interface StructuredRequest<T> {
  /** Stable system prompt (no per-user or volatile content). */
  system: string;
  messages: readonly AiMessage[];
  /** Zod schema for the structured output; also derives the JSON schema sent to Claude. */
  schema: z.ZodType<T>;
  maxTokens: number;
}

export type AiCallFailureReason = 'refusal' | 'max_tokens' | 'invalid_output' | 'api_error';

export interface AiCallFailure {
  ok: false;
  reason: AiCallFailureReason;
  code: ErrorCode;
  message: string;
  status?: number;
}

export type AiCallResult<T> = { ok: true; value: T; stopReason: string } | AiCallFailure;

export type { AiEffort } from './model.js';

/** The narrow Claude surface the generators and the API tests depend on. */
export interface AiClient {
  readonly model: string;
  readonly effort: AiEffort;
  completeStructured<T>(request: StructuredRequest<T>): Promise<AiCallResult<T>>;
}

export interface AiClientConfig {
  apiKey: string;
  /** Defaults to {@link DEFAULT_AI_MODEL} via `resolveAiModel`. */
  model?: string;
  /** Defaults to `high`; sent on every request as `output_config.effort`. */
  effort?: string;
  /** SDK retry count; left at the SDK default when omitted. */
  maxRetries?: number;
  /** Custom fetch, for proxies/tests; left at the global fetch when omitted. */
  fetch?: typeof globalThis.fetch;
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

function toSdkMessages(messages: readonly AiMessage[]): Anthropic.MessageParam[] {
  return messages.map((message): Anthropic.MessageParam => {
    if (message.role === 'assistant') {
      return { role: 'assistant', content: message.content };
    }
    if (typeof message.content === 'string') {
      return { role: 'user', content: message.content };
    }
    return {
      role: 'user',
      content: message.content.map((block) =>
        block.type === 'text'
          ? { type: 'text', text: block.text }
          : {
              type: 'image',
              source: {
                type: 'base64',
                media_type: block.mediaType,
                data: block.data,
              },
            },
      ),
    };
  });
}

/**
 * Create the Claude-backed client. Every call is a streamed structured-output request
 * (`client.messages.stream` with `output_config.format = zodOutputFormat(schema)`), takes the
 * final message, and checks `stop_reason` before reading content. Effort is set explicitly; no
 * sampling parameters, `budget_tokens` or `tool_choice` are sent. The SDK owns retries.
 */
export function createAiClient(config: AiClientConfig): AiClient {
  const model = resolveAiModel(config.model);
  const effort = resolveAiEffort(config.effort);
  const sdk = new Anthropic({
    apiKey: config.apiKey,
    ...(config.maxRetries === undefined ? {} : { maxRetries: config.maxRetries }),
    ...(config.fetch === undefined ? {} : { fetch: config.fetch }),
  });

  return {
    model,
    effort,
    async completeStructured<T>(request: StructuredRequest<T>): Promise<AiCallResult<T>> {
      let stopReason: string | null = null;
      try {
        const stream = sdk.messages.stream({
          model,
          max_tokens: request.maxTokens,
          system: request.system,
          messages: toSdkMessages(request.messages),
          output_config: {
            effort,
            format: zodOutputFormat(request.schema),
          },
        });
        for await (const event of stream) {
          if (event.type === 'message_delta' && event.delta.stop_reason !== null) {
            stopReason = event.delta.stop_reason;
          }
        }
        const message: ParsedMessage<unknown> = await stream.finalMessage();
        const finalStopReason = message.stop_reason ?? stopReason;
        if (finalStopReason === 'refusal') {
          return refusalFailure();
        }
        if (finalStopReason === 'max_tokens') {
          return maxTokensFailure();
        }
        const parsed = message.parsed_output;
        if (parsed === null || parsed === undefined) {
          return invalidOutputFailure('The model response did not contain structured output.');
        }
        return {
          ok: true,
          value: parsed as T,
          stopReason: finalStopReason ?? 'end_turn',
        };
      } catch (error) {
        if (stopReason === 'refusal') {
          return refusalFailure();
        }
        if (stopReason === 'max_tokens') {
          return maxTokensFailure();
        }
        if (error instanceof AnthropicError && !(error instanceof APIError)) {
          return invalidOutputFailure(error.message);
        }
        const mapped = mapSdkError(error);
        return { ok: false, reason: 'api_error', ...mapped };
      }
    },
  };
}
