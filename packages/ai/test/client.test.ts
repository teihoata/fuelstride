import {
  APIConnectionTimeoutError,
  AuthenticationError,
  BadRequestError,
  ContentTooLargeError,
  InternalServerError,
  NotFoundError,
  RateLimitError,
  UnprocessableEntityError,
} from '@anthropic-ai/sdk';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import {
  createAiClient,
  DEFAULT_AI_MODEL,
  mapSdkError,
  mapSdkErrorToErrorCode,
} from '../src/index.js';

const AnswerSchema = z.strictObject({ answer: z.number() });

interface RecordedCall {
  url: string;
  body: Record<string, unknown>;
}

function sseBody(text: string, stopReason = 'end_turn'): string {
  const events: [string, unknown][] = [
    [
      'message_start',
      {
        type: 'message_start',
        message: {
          id: 'msg_test',
          type: 'message',
          role: 'assistant',
          model: DEFAULT_AI_MODEL,
          content: [],
          stop_reason: null,
          stop_sequence: null,
          usage: { input_tokens: 10, output_tokens: 1 },
        },
      },
    ],
    [
      'content_block_start',
      { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
    ],
    [
      'content_block_delta',
      { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } },
    ],
    ['content_block_stop', { type: 'content_block_stop', index: 0 }],
    [
      'message_delta',
      {
        type: 'message_delta',
        delta: { stop_reason: stopReason, stop_sequence: null },
        usage: { output_tokens: 5 },
      },
    ],
    ['message_stop', { type: 'message_stop' }],
  ];
  return events
    .map(([event, data]) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
    .join('');
}

function sseResponse(text: string, stopReason = 'end_turn'): Response {
  return new Response(sseBody(text, stopReason), {
    status: 200,
    headers: { 'content-type': 'text/event-stream' },
  });
}

function errorResponse(status: number, type: string, message: string): Response {
  return new Response(JSON.stringify({ type: 'error', error: { type, message } }), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function clientWith(
  fetchImpl: (url: string, init: RequestInit) => Response,
  overrides: { model?: string; effort?: string } = {},
): { client: ReturnType<typeof createAiClient>; calls: RecordedCall[] } {
  const calls: RecordedCall[] = [];
  const client = createAiClient({
    apiKey: 'test-key',
    maxRetries: 0,
    ...overrides,
    fetch: (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      const rawBody = init?.body;
      const body = JSON.parse(typeof rawBody === 'string' ? rawBody : '{}') as Record<
        string,
        unknown
      >;
      calls.push({ url, body });
      try {
        return Promise.resolve(fetchImpl(url, init ?? {}));
      } catch (error) {
        return Promise.reject(error instanceof Error ? error : new Error(String(error)));
      }
    },
  });
  return { client, calls };
}

describe('createAiClient', () => {
  it('uses the default model and effort and sends explicit effort without sampling or tools', async () => {
    const { client, calls } = clientWith(() =>
      sseResponse(JSON.stringify({ answer: 4 }), 'end_turn'),
    );
    expect(client.model).toBe(DEFAULT_AI_MODEL);
    expect(client.effort).toBe('high');

    const result = await client.completeStructured({
      system: 'Stable system prompt',
      messages: [{ role: 'user', content: 'What is 2+2?' }],
      schema: AnswerSchema,
      maxTokens: 1024,
    });
    expect(result).toEqual({ ok: true, value: { answer: 4 }, stopReason: 'end_turn' });
    expect(calls).toHaveLength(1);
    const body = calls[0]!.body;
    expect(body.model).toBe(DEFAULT_AI_MODEL);
    expect(body.max_tokens).toBe(1024);
    expect(body.stream).toBe(true);
    expect(body.system).toBe('Stable system prompt');
    expect(body.messages).toEqual([{ role: 'user', content: 'What is 2+2?' }]);
    expect(body.output_config).toMatchObject({
      effort: 'high',
      format: { type: 'json_schema' },
    });
    expect(body).not.toHaveProperty('temperature');
    expect(body).not.toHaveProperty('top_p');
    expect(body).not.toHaveProperty('budget_tokens');
    expect(body).not.toHaveProperty('tool_choice');
    expect(body).not.toHaveProperty('thinking');
    expect(body).not.toHaveProperty('tools');
  });

  it('uses the configured model and effort and maps image and assistant messages', async () => {
    const { client, calls } = clientWith(() => sseResponse(JSON.stringify({ answer: 7 })), {
      model: 'claude-test-model',
      effort: 'low',
    });
    expect(client.model).toBe('claude-test-model');
    expect(client.effort).toBe('low');

    const result = await client.completeStructured({
      system: 'System',
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', mediaType: 'image/png', data: 'aGVsbG8=' },
            { type: 'text', text: 'Read this' },
          ],
        },
        { role: 'assistant', content: '{"answer":1}' },
        { role: 'user', content: 'Repair it' },
      ],
      schema: AnswerSchema,
      maxTokens: 512,
    });
    expect(result.ok).toBe(true);
    const body = calls[0]!.body;
    expect(body.model).toBe('claude-test-model');
    expect(body.output_config).toMatchObject({ effort: 'low' });
    expect(body.messages).toEqual([
      {
        role: 'user',
        content: [
          {
            type: 'image',
            source: { type: 'base64', media_type: 'image/png', data: 'aGVsbG8=' },
          },
          { type: 'text', text: 'Read this' },
        ],
      },
      { role: 'assistant', content: '{"answer":1}' },
      { role: 'user', content: 'Repair it' },
    ]);
  });

  it('returns a refusal before reading structured output even when the JSON would parse', async () => {
    const { client } = clientWith(() => sseResponse(JSON.stringify({ answer: 1 }), 'refusal'));
    const result = await client.completeStructured({
      system: 'System',
      messages: [{ role: 'user', content: 'Refuse please' }],
      schema: AnswerSchema,
      maxTokens: 512,
    });
    expect(result).toMatchObject({ ok: false, reason: 'refusal', code: 'upstream_error' });
  });

  it('returns max_tokens before reading truncated structured output', async () => {
    const { client } = clientWith(() => sseResponse('{"answer":', 'max_tokens'));
    const result = await client.completeStructured({
      system: 'System',
      messages: [{ role: 'user', content: 'Truncate' }],
      schema: AnswerSchema,
      maxTokens: 512,
    });
    expect(result).toMatchObject({
      ok: false,
      reason: 'max_tokens',
      code: 'upstream_error',
    });
  });

  it('returns max_tokens even when a complete-looking body was parsed', async () => {
    const { client } = clientWith(() => sseResponse(JSON.stringify({ answer: 1 }), 'max_tokens'));
    const result = await client.completeStructured({
      system: 'System',
      messages: [{ role: 'user', content: 'Truncate' }],
      schema: AnswerSchema,
      maxTokens: 512,
    });
    expect(result).toMatchObject({ ok: false, reason: 'max_tokens', code: 'upstream_error' });
  });

  it('returns invalid_output when the response has no text content blocks', async () => {
    const events: [string, unknown][] = [
      [
        'message_start',
        {
          type: 'message_start',
          message: {
            id: 'msg_test',
            type: 'message',
            role: 'assistant',
            model: DEFAULT_AI_MODEL,
            content: [],
            stop_reason: null,
            stop_sequence: null,
            usage: { input_tokens: 10, output_tokens: 1 },
          },
        },
      ],
      [
        'message_delta',
        {
          type: 'message_delta',
          delta: { stop_reason: 'end_turn', stop_sequence: null },
          usage: { output_tokens: 1 },
        },
      ],
      ['message_stop', { type: 'message_stop' }],
    ];
    const body = events
      .map(([event, data]) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
      .join('');
    const { client } = clientWith(
      () => new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } }),
    );
    const result = await client.completeStructured({
      system: 'System',
      messages: [{ role: 'user', content: 'No content' }],
      schema: AnswerSchema,
      maxTokens: 512,
    });
    expect(result).toMatchObject({
      ok: false,
      reason: 'invalid_output',
      code: 'upstream_error',
    });
  });

  it('returns invalid_output when the response is not valid structured output', async () => {
    const { client } = clientWith(() => sseResponse('{"answer":"not a number"}', 'end_turn'));
    const result = await client.completeStructured({
      system: 'System',
      messages: [{ role: 'user', content: 'Bad output' }],
      schema: AnswerSchema,
      maxTokens: 512,
    });
    expect(result).toMatchObject({
      ok: false,
      reason: 'invalid_output',
      code: 'upstream_error',
    });
  });

  it('maps SDK rate limit errors to rate_limited', async () => {
    const { client } = clientWith(() => errorResponse(429, 'rate_limit_error', 'Slow down'));
    const result = await client.completeStructured({
      system: 'System',
      messages: [{ role: 'user', content: 'Hi' }],
      schema: AnswerSchema,
      maxTokens: 512,
    });
    expect(result).toMatchObject({
      ok: false,
      reason: 'api_error',
      code: 'rate_limited',
      status: 429,
    });
  });

  it('maps SDK bad request errors to validation_error', async () => {
    const { client } = clientWith(() => errorResponse(400, 'invalid_request_error', 'Bad request'));
    const result = await client.completeStructured({
      system: 'System',
      messages: [{ role: 'user', content: 'Hi' }],
      schema: AnswerSchema,
      maxTokens: 512,
    });
    expect(result).toMatchObject({
      ok: false,
      reason: 'api_error',
      code: 'validation_error',
      status: 400,
    });
  });

  it('maps SDK overloaded errors to upstream_error', async () => {
    const { client } = clientWith(() => errorResponse(529, 'overloaded_error', 'Overloaded'));
    const result = await client.completeStructured({
      system: 'System',
      messages: [{ role: 'user', content: 'Hi' }],
      schema: AnswerSchema,
      maxTokens: 512,
    });
    expect(result).toMatchObject({
      ok: false,
      reason: 'api_error',
      code: 'upstream_error',
      status: 529,
    });
  });

  it('maps connection failures to upstream_error without a status', async () => {
    const { client } = clientWith(() => {
      throw new Error('network down');
    });
    const result = await client.completeStructured({
      system: 'System',
      messages: [{ role: 'user', content: 'Hi' }],
      schema: AnswerSchema,
      maxTokens: 512,
    });
    expect(result).toMatchObject({
      ok: false,
      reason: 'api_error',
      code: 'upstream_error',
    });
    if (!result.ok) {
      expect(result.status).toBeUndefined();
    }
  });
});

describe('mapSdkErrorToErrorCode', () => {
  const headers = new Headers();
  it.each([
    [new RateLimitError(429, {}, 'limit', headers), 'rate_limited'],
    [new BadRequestError(400, {}, 'bad', headers), 'validation_error'],
    [new UnprocessableEntityError(422, {}, 'unprocessable', headers), 'validation_error'],
    [new ContentTooLargeError(413, {}, 'large', headers), 'validation_error'],
    [new NotFoundError(404, {}, 'missing', headers), 'validation_error'],
    [new AuthenticationError(401, {}, 'unauthorized', headers), 'upstream_error'],
    [new InternalServerError(500, {}, 'server', headers), 'upstream_error'],
    [new APIConnectionTimeoutError({ message: 'timeout' }), 'upstream_error'],
    [new Error('plain'), 'upstream_error'],
    [null, 'upstream_error'],
  ])('maps %s', (error, expected) => {
    expect(mapSdkErrorToErrorCode(error)).toBe(expected);
  });

  it('keeps the status of API errors and falls back for unknown values', () => {
    const apiError = new BadRequestError(400, {}, 'bad', headers);
    expect(mapSdkError(apiError)).toEqual({
      code: 'validation_error',
      message: apiError.message,
      status: 400,
    });
    expect(mapSdkError(null)).toEqual({
      code: 'upstream_error',
      message: 'The AI request failed',
    });
    expect(mapSdkError(new Error('boom'))).toEqual({
      code: 'upstream_error',
      message: 'boom',
    });
  });
});
