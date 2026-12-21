import type { z } from 'zod';

import type { ErrorCode } from '@fuelstride/core';

import type { AiCallResult, AiClient, AiEffort, AiMessage, StructuredRequest } from '../client.js';
import { DEFAULT_AI_EFFORT, DEFAULT_AI_MODEL } from '../model.js';

export type FakeResponse =
  | { type: 'output'; output: unknown; stopReason?: string }
  | { type: 'refusal'; message?: string }
  | { type: 'max_tokens'; message?: string }
  | { type: 'invalid_output'; message?: string }
  | { type: 'error'; code: ErrorCode; message?: string; status?: number };

export interface RecordedAiRequest {
  system: string;
  messages: readonly AiMessage[];
  maxTokens: number;
  schema: z.ZodType;
}

export type FakeResponseScript =
  FakeResponse | ((request: RecordedAiRequest) => FakeResponse | Promise<FakeResponse>);

export interface FakeAiClientOptions {
  model?: string;
  effort?: AiEffort;
  responses?: readonly FakeResponseScript[];
}

/** Scripted client for tests and the API's integration tests. It never touches the network. */
export interface FakeAiClient extends AiClient {
  readonly requests: RecordedAiRequest[];
  push(...responses: FakeResponseScript[]): void;
}

export function createFakeAiClient(options: FakeAiClientOptions = {}): FakeAiClient {
  const responses: FakeResponseScript[] = [...(options.responses ?? [])];
  const requests: RecordedAiRequest[] = [];

  return {
    model: options.model ?? DEFAULT_AI_MODEL,
    effort: options.effort ?? DEFAULT_AI_EFFORT,
    requests,
    push(...next) {
      responses.push(...next);
    },
    async completeStructured<T>(request: StructuredRequest<T>): Promise<AiCallResult<T>> {
      const recorded: RecordedAiRequest = {
        system: request.system,
        messages: request.messages,
        maxTokens: request.maxTokens,
        schema: request.schema,
      };
      requests.push(recorded);
      const scripted = responses.shift();
      if (scripted === undefined) {
        throw new Error('The fake AI client has no scripted response left.');
      }
      const response = typeof scripted === 'function' ? await scripted(recorded) : scripted;
      switch (response.type) {
        case 'output': {
          const parsed = request.schema.safeParse(response.output);
          if (!parsed.success) {
            return {
              ok: false,
              reason: 'invalid_output',
              code: 'upstream_error',
              message: `The scripted output did not match the schema: ${parsed.error.message}`,
            };
          }
          return {
            ok: true,
            value: parsed.data,
            stopReason: response.stopReason ?? 'end_turn',
          };
        }
        case 'refusal':
          return {
            ok: false,
            reason: 'refusal',
            code: 'upstream_error',
            message: response.message ?? 'The model refused to answer this request.',
          };
        case 'max_tokens':
          return {
            ok: false,
            reason: 'max_tokens',
            code: 'upstream_error',
            message: response.message ?? 'The model response was truncated before it finished.',
          };
        case 'invalid_output':
          return {
            ok: false,
            reason: 'invalid_output',
            code: 'upstream_error',
            message: response.message ?? 'The model response did not contain structured output.',
          };
        case 'error':
          return {
            ok: false,
            reason: 'api_error',
            code: response.code,
            message: response.message ?? 'The AI request failed.',
            ...(response.status === undefined ? {} : { status: response.status }),
          };
      }
    },
  };
}
