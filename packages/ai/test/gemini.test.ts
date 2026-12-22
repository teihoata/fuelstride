import { CoachStreamEventSchema, type CoachStreamEvent } from '@fuelstride/core';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import {
  COACH_SYSTEM_PROMPT,
  COACH_TOOL_NAMES,
  CoachModelError,
  DEFAULT_GEMINI_MODEL,
  createGeminiAiClient,
  createGeminiCoachAgent,
  createGeminiCoachModel,
  mapGeminiError,
  resolveGeminiModel,
  verifyAiProviderKey,
  verifyAnthropicKey,
  verifyGeminiKey,
  type CoachConversation,
} from '../src/index.js';
import { geminiThinkingLevel, toGeminiContents } from '../src/gemini/client.js';
import { toGeminiJsonSchema } from '../src/gemini/schema.js';
import { toGeminiCoachContents } from '../src/gemini/coach.js';
import { fakePort } from './fixtures.js';

const AnswerSchema = z.strictObject({ answer: z.number() });

interface RecordedCall {
  url: string;
  method: string | undefined;
  headers: Headers;
  body: Record<string, unknown>;
}

type FetchInput = Parameters<typeof globalThis.fetch>[0];

function requestUrl(input: FetchInput): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

function requestBody(init: RequestInit | undefined): Record<string, unknown> {
  const raw = init?.body;
  if (typeof raw !== 'string' || raw.length === 0) return {};
  return JSON.parse(raw) as Record<string, unknown>;
}

function fakeFetch(handler: (call: RecordedCall, index: number) => Response): {
  fetch: typeof globalThis.fetch;
  calls: RecordedCall[];
} {
  const calls: RecordedCall[] = [];
  const fetch = (input: FetchInput, init?: RequestInit): Promise<Response> => {
    const call: RecordedCall = {
      url: requestUrl(input),
      method: init?.method,
      headers: new Headers(init?.headers),
      body: requestBody(init),
    };
    calls.push(call);
    return Promise.resolve(handler(call, calls.length - 1));
  };
  return { fetch, calls };
}

function sseResponse(chunks: readonly unknown[]): Response {
  const body = chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join('');
  return new Response(body, {
    status: 200,
    headers: { 'content-type': 'text/event-stream' },
  });
}

function chunk(parts: unknown[], options: { finishReason?: string; extra?: object } = {}): unknown {
  return {
    candidates: [
      {
        content: { role: 'model', parts },
        ...(options.finishReason === undefined ? {} : { finishReason: options.finishReason }),
      },
    ],
    ...(options.extra ?? {}),
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function structuredText(text: string, finishReason = 'STOP'): Response {
  return sseResponse([
    chunk([{ text: text.slice(0, Math.ceil(text.length / 2)) }]),
    chunk([{ text: text.slice(Math.ceil(text.length / 2)) }], { finishReason }),
  ]);
}

function errorBody(
  status: number,
  message = 'API key not valid. Please pass a valid API key.',
): Response {
  return jsonResponse({ error: { code: status, message, status: 'INVALID_ARGUMENT' } }, status);
}

async function collect(events: AsyncIterable<CoachStreamEvent>): Promise<CoachStreamEvent[]> {
  const collected: CoachStreamEvent[] = [];
  for await (const event of events) collected.push(CoachStreamEventSchema.parse(event));
  return collected;
}

describe('Gemini model and schema helpers', () => {
  it('resolves the default Gemini model and blank overrides', () => {
    expect(DEFAULT_GEMINI_MODEL).toBe('gemini-helium');
    expect(resolveGeminiModel()).toBe('gemini-helium');
    expect(resolveGeminiModel('   ')).toBe('gemini-helium');
    expect(resolveGeminiModel(' gemini-test ')).toBe('gemini-test');
  });

  it('maps effort levels to Gemini thinking levels', () => {
    expect(geminiThinkingLevel('low')).toBe('LOW');
    expect(geminiThinkingLevel('medium')).toBe('MEDIUM');
    expect(geminiThinkingLevel('high')).toBe('HIGH');
    expect(geminiThinkingLevel('xhigh')).toBe('XHIGH');
    expect(geminiThinkingLevel('max')).toBe('XHIGH');
  });

  it('sanitises Zod JSON schema to the Gemini subset', () => {
    const schema = z.strictObject({
      kind: z.literal('add'),
      name: z.string().min(1).max(20),
      count: z.number().positive().lt(10),
      tags: z.array(z.string()).min(1),
    });
    const converted = toGeminiJsonSchema(schema);
    expect(converted).not.toHaveProperty('$schema');
    const properties = converted.properties as Record<string, Record<string, unknown>>;
    expect(properties.kind).toEqual({ type: 'string', enum: ['add'] });
    expect(properties.name).toEqual({ type: 'string' });
    expect(properties.count).toEqual({ type: 'number', minimum: 0, maximum: 10 });
    expect(properties.tags).toMatchObject({ type: 'array', minItems: 1 });
    expect(converted.required).toEqual(['kind', 'name', 'count', 'tags']);
    expect(converted.additionalProperties).toBe(false);
    expect(toGeminiJsonSchema(z.string())).toEqual({ type: 'string' });
  });

  it('maps provider-neutral messages to Gemini contents including images', () => {
    const contents = toGeminiContents([
      {
        role: 'user',
        content: [
          { type: 'image', mediaType: 'image/png', data: 'aGVsbG8=' },
          { type: 'text', text: 'Read this' },
        ],
      },
      { role: 'assistant', content: '{"answer":1}' },
      { role: 'user', content: 'Repair it' },
    ]);
    expect(contents).toEqual([
      {
        role: 'user',
        parts: [{ inlineData: { mimeType: 'image/png', data: 'aGVsbG8=' } }, { text: 'Read this' }],
      },
      { role: 'model', parts: [{ text: '{"answer":1}' }] },
      { role: 'user', parts: [{ text: 'Repair it' }] },
    ]);
  });

  it('maps Gemini errors to Fuelstride codes without provider text', () => {
    const rate = mapGeminiError(Object.assign(new Error('raw'), { status: 429 }));
    expect(rate).toEqual({
      code: 'upstream_error',
      message: 'The Gemini request failed.',
    });
    expect(mapGeminiError(null).code).toBe('upstream_error');
  });
});

describe('createGeminiAiClient', () => {
  it('sends streamed structured output with explicit thinking and no sampling parameters', async () => {
    const { fetch, calls } = fakeFetch(() => structuredText('{"answer":4}'));
    const client = createGeminiAiClient({ apiKey: 'test-gemini-key', maxRetries: 0, fetch });
    expect(client.model).toBe(DEFAULT_GEMINI_MODEL);
    expect(client.effort).toBe('high');

    const result = await client.completeStructured({
      system: 'Stable system prompt',
      messages: [{ role: 'user', content: 'What is 2+2?' }],
      schema: AnswerSchema,
      maxTokens: 1024,
    });
    expect(result).toEqual({ ok: true, value: { answer: 4 }, stopReason: 'STOP' });
    expect(calls).toHaveLength(1);
    const call = calls[0]!;
    expect(call.url).toContain('/v1/models/gemini-helium:streamGenerateContent?alt=sse');
    expect(call.method).toBe('POST');
    expect(call.headers.get('x-goog-api-key')).toBe('test-gemini-key');
    expect(call.body).toMatchObject({
      contents: [{ role: 'user', parts: [{ text: 'What is 2+2?' }] }],
      systemInstruction: { parts: [{ text: 'Stable system prompt' }], role: 'user' },
      generationConfig: {
        maxOutputTokens: 1024,
        responseMimeType: 'application/json',
        responseJsonSchema: {
          type: 'object',
          properties: { answer: { type: 'number' } },
          required: ['answer'],
          additionalProperties: false,
        },
        thinkingConfig: { thinkingLevel: 'HIGH' },
      },
    });
    const config = call.body.generationConfig as Record<string, unknown>;
    expect(config).not.toHaveProperty('temperature');
    expect(config).not.toHaveProperty('topP');
    expect(config).not.toHaveProperty('topK');
    expect(call.body).not.toHaveProperty('tools');
    expect(call.body).not.toHaveProperty('toolConfig');
  });

  it('reuses the cached schema and honours configured model and effort', async () => {
    const { fetch, calls } = fakeFetch(() => structuredText('{"answer":7}'));
    const client = createGeminiAiClient({
      apiKey: 'test-gemini-key',
      model: 'gemini-test',
      effort: 'low',
      maxRetries: 0,
      fetch,
    });
    expect(client.model).toBe('gemini-test');
    expect(client.effort).toBe('low');

    for (let index = 0; index < 2; index += 1) {
      const result = await client.completeStructured({
        system: 'System',
        messages: [{ role: 'user', content: `Question ${String(index)}` }],
        schema: AnswerSchema,
        maxTokens: 512,
      });
      expect(result.ok).toBe(true);
    }
    expect(calls).toHaveLength(2);
    expect(calls[0]!.url).toContain('/v1/models/gemini-test:streamGenerateContent?alt=sse');
    expect(calls[0]!.body.generationConfig).toMatchObject({
      thinkingConfig: { thinkingLevel: 'LOW' },
    });
  });

  it('constructs the client with default retry and fetch branches', () => {
    const client = createGeminiAiClient({ apiKey: 'test-gemini-key' });
    expect(client.model).toBe(DEFAULT_GEMINI_MODEL);
    expect(client.effort).toBe('high');
  });

  it('returns a refusal before reading structured output even when the JSON would parse', async () => {
    const { fetch } = fakeFetch(() =>
      sseResponse([chunk([{ text: '{"answer":1}' }]), chunk([], { finishReason: 'SAFETY' })]),
    );
    const client = createGeminiAiClient({ apiKey: 'test-gemini-key', maxRetries: 0, fetch });
    const result = await client.completeStructured({
      system: 'System',
      messages: [{ role: 'user', content: 'Refuse please' }],
      schema: AnswerSchema,
      maxTokens: 512,
    });
    expect(result).toMatchObject({ ok: false, reason: 'refusal', code: 'upstream_error' });
  });

  it('treats a blocked prompt as a refusal', async () => {
    const { fetch } = fakeFetch(() => sseResponse([{ promptFeedback: { blockReason: 'SAFETY' } }]));
    const client = createGeminiAiClient({ apiKey: 'test-gemini-key', maxRetries: 0, fetch });
    const result = await client.completeStructured({
      system: 'System',
      messages: [{ role: 'user', content: 'Blocked' }],
      schema: AnswerSchema,
      maxTokens: 512,
    });
    expect(result).toMatchObject({ ok: false, reason: 'refusal', code: 'upstream_error' });
  });

  it('ignores an unspecified prompt feedback block reason', async () => {
    const { fetch } = fakeFetch(() =>
      sseResponse([
        chunk([{ text: '{"answer":2}' }], {
          finishReason: 'STOP',
          extra: { promptFeedback: { blockReason: 'BLOCKED_REASON_UNSPECIFIED' } },
        }),
      ]),
    );
    const client = createGeminiAiClient({ apiKey: 'test-gemini-key', maxRetries: 0, fetch });
    const result = await client.completeStructured({
      system: 'System',
      messages: [{ role: 'user', content: 'Hi' }],
      schema: AnswerSchema,
      maxTokens: 512,
    });
    expect(result).toMatchObject({ ok: true, value: { answer: 2 } });
  });

  it('returns max_tokens before reading truncated output', async () => {
    const { fetch } = fakeFetch(() => structuredText('{"answer":1}', 'MAX_TOKENS'));
    const client = createGeminiAiClient({ apiKey: 'test-gemini-key', maxRetries: 0, fetch });
    const result = await client.completeStructured({
      system: 'System',
      messages: [{ role: 'user', content: 'Truncate' }],
      schema: AnswerSchema,
      maxTokens: 512,
    });
    expect(result).toMatchObject({ ok: false, reason: 'max_tokens', code: 'upstream_error' });
  });

  it('maps an unexpected finish reason to invalid_output', async () => {
    const { fetch } = fakeFetch(() => structuredText('{"answer":1}', 'OTHER'));
    const client = createGeminiAiClient({ apiKey: 'test-gemini-key', maxRetries: 0, fetch });
    const result = await client.completeStructured({
      system: 'System',
      messages: [{ role: 'user', content: 'Odd' }],
      schema: AnswerSchema,
      maxTokens: 512,
    });
    expect(result).toMatchObject({ ok: false, reason: 'invalid_output', code: 'upstream_error' });
  });

  it('returns invalid_output for empty, invalid JSON, wrong shape and malformed finish', async () => {
    const cases: Response[] = [
      sseResponse([chunk([], { finishReason: 'STOP' })]),
      sseResponse([chunk([{ text: 'not json' }], { finishReason: 'STOP' })]),
      sseResponse([chunk([{ text: '{"answer":"no"}' }], { finishReason: 'STOP' })]),
      sseResponse([chunk([{ text: '{"answer":1}' }])]),
    ];
    for (const response of cases) {
      const { fetch } = fakeFetch(() => response);
      const client = createGeminiAiClient({ apiKey: 'test-gemini-key', maxRetries: 0, fetch });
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
    }
  });

  it('ignores thought text in structured output', async () => {
    const { fetch } = fakeFetch(() =>
      sseResponse([
        chunk([{ text: 'thinking', thought: true }, { text: '{"answer":9}' }], {
          finishReason: 'STOP',
        }),
      ]),
    );
    const client = createGeminiAiClient({ apiKey: 'test-gemini-key', maxRetries: 0, fetch });
    const result = await client.completeStructured({
      system: 'System',
      messages: [{ role: 'user', content: 'Think' }],
      schema: AnswerSchema,
      maxTokens: 512,
    });
    expect(result).toMatchObject({ ok: true, value: { answer: 9 } });
  });

  it('maps provider errors and never repeats the key or raw provider body', async () => {
    const cases: [number, string, number | undefined][] = [
      [429, 'rate_limited', 429],
      [400, 'validation_error', 400],
      [404, 'validation_error', 404],
      [413, 'validation_error', 413],
      [422, 'validation_error', 422],
      [503, 'upstream_error', 503],
    ];
    for (const [status, code, expectedStatus] of cases) {
      const { fetch } = fakeFetch(() => errorBody(status, 'API key test-gemini-key is invalid'));
      const client = createGeminiAiClient({ apiKey: 'test-gemini-key', maxRetries: 0, fetch });
      const result = await client.completeStructured({
        system: 'System',
        messages: [{ role: 'user', content: 'Hi' }],
        schema: AnswerSchema,
        maxTokens: 512,
      });
      expect(result).toMatchObject({
        ok: false,
        reason: 'api_error',
        code,
        status: expectedStatus,
      });
      if (!result.ok) {
        expect(result.message).not.toContain('test-gemini-key');
        expect(result.message).not.toContain('API key');
      }
    }

    const { fetch } = fakeFetch(() => {
      throw new Error('network down');
    });
    const client = createGeminiAiClient({ apiKey: 'test-gemini-key', maxRetries: 0, fetch });
    const result = await client.completeStructured({
      system: 'System',
      messages: [{ role: 'user', content: 'Hi' }],
      schema: AnswerSchema,
      maxTokens: 512,
    });
    expect(result).toMatchObject({ ok: false, reason: 'api_error', code: 'upstream_error' });
    if (!result.ok && result.reason === 'api_error') expect(result.status).toBeUndefined();
  });
});

describe('Gemini coach conversion and model', () => {
  it('converts every conversation block type and preserves thought signatures', () => {
    const conversation: CoachConversation = {
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: 'Earlier' },
            { type: 'thinking', thinking: 'ignored', signature: 's' },
          ],
        },
        {
          role: 'assistant',
          content: [
            { type: 'thinking', thinking: 'Let me check.', signature: 'sig-think' },
            { type: 'thinking', thinking: 'No signature', signature: '' },
            { type: 'redacted_thinking', data: 'opaque' },
            { type: 'text', text: 'Checking', thoughtSignature: 'sig-text' },
            {
              type: 'tool_use',
              id: 'call_1',
              name: 'get_pantry',
              input: { fresh: true },
              thoughtSignature: 'sig-call',
            },
            { type: 'tool_use', id: 'call_2', name: 'get_meal_plan', input: 'not an object' },
            { type: 'tool_result', tool_use_id: 'call_x', content: 'ignored' },
          ],
        },
        {
          role: 'user',
          content: [
            { type: 'tool_result', tool_use_id: 'call_1', content: '{"items":[]}' },
            { type: 'tool_result', tool_use_id: 'missing', content: 'failed', is_error: true },
            { type: 'tool_use', id: 'x', name: 'y', input: {} },
          ],
        },
        { role: 'assistant', content: [{ type: 'redacted_thinking', data: 'opaque' }] },
      ],
    };
    const contents = toGeminiCoachContents(conversation.messages);
    expect(contents).toEqual([
      { role: 'user', parts: [{ text: 'Earlier' }] },
      {
        role: 'model',
        parts: [
          { text: 'Let me check.', thought: true, thoughtSignature: 'sig-think' },
          { text: 'No signature', thought: true },
          { text: 'Checking', thoughtSignature: 'sig-text' },
          {
            functionCall: { id: 'call_1', name: 'get_pantry', args: { fresh: true } },
            thoughtSignature: 'sig-call',
          },
          { functionCall: { id: 'call_2', name: 'get_meal_plan', args: {} } },
        ],
      },
      {
        role: 'user',
        parts: [
          {
            functionResponse: {
              id: 'call_1',
              name: 'get_pantry',
              response: { output: '{"items":[]}' },
            },
          },
          {
            functionResponse: { id: 'missing', name: 'tool', response: { error: 'failed' } },
          },
        ],
      },
    ]);
  });

  it('streams text deltas and stores signatures, and can run with no tool declarations', async () => {
    const { fetch, calls } = fakeFetch(() =>
      sseResponse([
        chunk([
          { text: 'Let me think.', thought: true, thoughtSignature: 'sig-thought' },
          { text: 'Hello ' },
        ]),
        chunk([{ text: 'from Gemini.', thoughtSignature: 'sig-final' }], {
          finishReason: 'STOP',
        }),
      ]),
    );
    const model = createGeminiCoachModel({
      apiKey: 'test-gemini-key',
      effort: 'medium',
      maxRetries: 0,
      fetch,
    });
    expect(model.model).toBe(DEFAULT_GEMINI_MODEL);
    const run = model.runTools({
      system: 'System',
      tools: [],
      messages: [{ role: 'user', content: [{ type: 'text', text: 'Hi' }] }],
      maxTokens: 512,
      maxIterations: 2,
      effort: 'medium',
    });
    const iterator = run[Symbol.asyncIterator]();
    const first = await iterator.next();
    if (first.done === true) throw new Error('expected a stream');
    const stream = first.value;
    const message = await stream.finalMessage();
    expect(message).toEqual({
      content: [
        { type: 'thinking', thinking: 'Let me think.', signature: 'sig-thought' },
        { type: 'text', text: 'Hello from Gemini.', thoughtSignature: 'sig-final' },
      ],
      stopReason: 'end_turn',
    });
    const replayed: string[] = [];
    stream.onTextDelta((delta) => replayed.push(delta));
    expect(replayed).toEqual(['Hello ', 'from Gemini.']);
    const next = await iterator.next();
    expect(next.done).toBe(true);
    expect(await run.finalMessage()).toEqual(message);
    expect(await run.messages()).toEqual([
      { role: 'user', content: [{ type: 'text', text: 'Hi' }] },
      {
        role: 'assistant',
        content: [
          { type: 'thinking', thinking: 'Let me think.', signature: 'sig-thought' },
          { type: 'text', text: 'Hello from Gemini.', thoughtSignature: 'sig-final' },
        ],
      },
    ]);

    const call = calls[0]!;
    expect(call.url).toContain('/v1/models/gemini-helium:streamGenerateContent?alt=sse');
    expect(call.headers.get('x-goog-api-key')).toBe('test-gemini-key');
    expect(call.body).not.toHaveProperty('tools');
    expect(call.body).not.toHaveProperty('toolConfig');
    expect(call.body.generationConfig).toEqual({
      maxOutputTokens: 512,
      thinkingConfig: { thinkingLevel: 'MEDIUM' },
    });
  });

  it('runs a tool loop, keeps tool signatures and sends function responses back', async () => {
    const { fetch, calls } = fakeFetch((_call, index) =>
      index === 0
        ? sseResponse([
            chunk(
              [
                { text: 'Checking.', thought: true, thoughtSignature: 'sig-thought' },
                {
                  functionCall: { id: 'call_plan', name: 'get_active_plan', args: {} },
                  thoughtSignature: 'sig-call',
                },
              ],
              { finishReason: 'STOP' },
            ),
          ])
        : sseResponse([
            chunk([{ text: 'You have no active plan yet.' }], { finishReason: 'STOP' }),
          ]),
    );
    const agent = createGeminiCoachAgent({ apiKey: 'test-gemini-key', maxRetries: 0, fetch });
    expect(agent.model).toBe(DEFAULT_GEMINI_MODEL);
    const turn = agent.stream({
      port: fakePort(),
      message: 'What is my plan?',
      today: '2026-12-21',
      timeZone: 'Pacific/Auckland',
      newId: () => '01936c8e-1c2a-7000-8000-000000000023',
    });
    const events = await collect(turn.events);
    expect(events.map((event) => event.type)).toEqual([
      'tool_activity',
      'tool_activity',
      'text_delta',
      'done',
    ]);
    expect(events[0]).toMatchObject({
      type: 'tool_activity',
      tool: 'get_active_plan',
      status: 'started',
      summary: 'Looking at your active plan',
    });
    expect(events[2]).toEqual({ type: 'text_delta', delta: 'You have no active plan yet.' });

    expect(calls).toHaveLength(2);
    const first = calls[0]!;
    expect(first.body.systemInstruction).toEqual({
      parts: [{ text: COACH_SYSTEM_PROMPT }],
      role: 'user',
    });
    expect(first.body.generationConfig).toMatchObject({
      maxOutputTokens: 16_000,
      thinkingConfig: { thinkingLevel: 'HIGH' },
    });
    const declarations = (
      first.body.tools as {
        functionDeclarations: { name: string; parametersJsonSchema: unknown }[];
      }[]
    )[0]!.functionDeclarations;
    expect(declarations.map((tool) => tool.name)).toEqual([...COACH_TOOL_NAMES]);
    expect(JSON.stringify(declarations)).not.toContain('"const"');
    expect(first.body).not.toHaveProperty('toolConfig');
    const config = first.body.generationConfig as Record<string, unknown>;
    expect(config).not.toHaveProperty('temperature');
    expect(config).not.toHaveProperty('topP');
    expect(config).not.toHaveProperty('topK');

    const second = calls[1]!;
    const contents = second.body.contents as {
      role: string;
      parts: Record<string, unknown>[];
    }[];
    expect(contents).toHaveLength(3);
    expect(contents[1]?.role).toBe('model');
    expect(contents[1]?.parts).toEqual([
      { text: 'Checking.', thought: true, thoughtSignature: 'sig-thought' },
      {
        functionCall: { id: 'call_plan', name: 'get_active_plan', args: {} },
        thoughtSignature: 'sig-call',
      },
    ]);
    expect(contents[2]?.role).toBe('user');
    const functionResponse = contents[2]?.parts[0]?.functionResponse as
      { id: string; name: string; response: { output?: string } } | undefined;
    expect(functionResponse?.id).toBe('call_plan');
    expect(functionResponse?.name).toBe('get_active_plan');
    expect(functionResponse?.response.output).toContain('"activePlan":null');

    const conversation = await turn.conversation;
    expect(conversation.messages).toHaveLength(4);
    expect(conversation.messages[1]).toEqual({
      role: 'assistant',
      content: [
        { type: 'thinking', thinking: 'Checking.', signature: 'sig-thought' },
        {
          type: 'tool_use',
          id: 'call_plan',
          name: 'get_active_plan',
          input: {},
          thoughtSignature: 'sig-call',
        },
      ],
    });
    expect(conversation.messages[3]).toEqual({
      role: 'assistant',
      content: [{ type: 'text', text: 'You have no active plan yet.' }],
    });
  });

  it('replays a stored signature on the next turn', async () => {
    const { fetch, calls } = fakeFetch(() =>
      sseResponse([chunk([{ text: 'Still no plan.' }], { finishReason: 'STOP' })]),
    );
    const agent = createGeminiCoachAgent({ apiKey: 'test-gemini-key', maxRetries: 0, fetch });
    const conversation: CoachConversation = {
      messages: [
        { role: 'user', content: [{ type: 'text', text: 'Earlier' }] },
        {
          role: 'assistant',
          content: [
            {
              type: 'tool_use',
              id: 'call_plan',
              name: 'get_active_plan',
              input: {},
              thoughtSignature: 'sig-call',
            },
          ],
        },
        {
          role: 'user',
          content: [{ type: 'tool_result', tool_use_id: 'call_plan', content: '{}' }],
        },
      ],
    };
    const turn = agent.stream({
      port: fakePort(),
      conversation,
      message: 'Thanks',
      today: '2026-12-21',
    });
    await collect(turn.events);
    const contents = calls[0]!.body.contents as {
      role: string;
      parts: Record<string, unknown>[];
    }[];
    expect(contents[1]?.parts[0]).toMatchObject({
      functionCall: { id: 'call_plan', name: 'get_active_plan' },
      thoughtSignature: 'sig-call',
    });
  });

  it('handles unknown tools, throwing tools and functions without ids or arguments', async () => {
    const { fetch, calls } = fakeFetch((_call, index) =>
      index === 0
        ? sseResponse([
            chunk(
              [
                { functionCall: {} },
                {
                  functionCall: { id: 'call_grocery', name: 'get_grocery_list', args: {} },
                },
                {
                  functionCall: { id: 'call_unknown', name: 'not_a_tool', args: {} },
                },
              ],
              { finishReason: 'STOP' },
            ),
          ])
        : sseResponse([chunk([{ text: 'Answered.' }], { finishReason: 'STOP' })]),
    );
    const agent = createGeminiCoachAgent({ apiKey: 'test-gemini-key', maxRetries: 0, fetch });
    const turn = agent.stream({
      port: fakePort({
        getGroceryList: () => Promise.reject(new Error('plain failure')),
      }),
      message: 'Check everything',
      today: '2026-12-21',
    });
    const events = await collect(turn.events);
    expect(events.at(-1)?.type).toBe('done');
    expect(calls).toHaveLength(2);
    const contents = calls[1]!.body.contents as {
      role: string;
      parts: {
        functionResponse?: { id: string; name: string; response: Record<string, unknown> };
      }[];
    }[];
    const responses = contents[2]?.parts.map((part) => part.functionResponse);
    expect(responses).toHaveLength(3);
    expect(responses?.[0]).toMatchObject({ id: 'gemini_call_1', name: 'tool' });
    expect(responses?.[0]?.response.error).toContain("Tool '' not found");
    expect(responses?.[1]).toEqual({
      id: 'call_grocery',
      name: 'get_grocery_list',
      response: { error: 'Error: plain failure' },
    });
    expect(responses?.[2]).toEqual({
      id: 'call_unknown',
      name: 'not_a_tool',
      response: { error: "Error: Tool 'not_a_tool' not found" },
    });
  });

  it('turns refusals, truncation, unexpected finish reasons and API errors into errors', async () => {
    const cases: { response: () => Response; code: string; message: string }[] = [
      {
        response: () => sseResponse([chunk([], { finishReason: 'SAFETY' })]),
        code: 'upstream_error',
        message: 'The coach could not answer this request.',
      },
      {
        response: () => sseResponse([{ promptFeedback: { blockReason: 'SAFETY' } }]),
        code: 'upstream_error',
        message: 'The coach could not answer this request.',
      },
      {
        response: () => sseResponse([chunk([{ text: 'Half' }], { finishReason: 'MAX_TOKENS' })]),
        code: 'upstream_error',
        message: 'The coach reply was cut off before it finished.',
      },
      {
        response: () => sseResponse([chunk([], { finishReason: 'MALFORMED_FUNCTION_CALL' })]),
        code: 'upstream_error',
        message: 'The coach reply stopped before it finished.',
      },
      {
        response: () => errorBody(429, 'rate limited'),
        code: 'rate_limited',
        message: 'The Gemini API rate limit was reached. Try again shortly.',
      },
    ];
    for (const item of cases) {
      const { fetch } = fakeFetch(() => item.response());
      const agent = createGeminiCoachAgent({ apiKey: 'test-gemini-key', maxRetries: 0, fetch });
      const turn = agent.stream({
        port: fakePort(),
        message: 'Hello',
        today: '2026-12-21',
      });
      const events = await collect(turn.events);
      expect(events.at(-1)).toEqual({
        type: 'error',
        error: { code: item.code, message: item.message },
      });
    }
  });

  it('enforces max iterations and exposes model errors directly', async () => {
    const toolResponse = () =>
      sseResponse([
        chunk([{ functionCall: { id: 'call_1', name: 'get_active_plan', args: {} } }], {
          finishReason: 'STOP',
        }),
      ]);
    const { fetch } = fakeFetch(() => toolResponse());
    const model = createGeminiCoachModel({ apiKey: 'test-gemini-key', maxRetries: 0, fetch });
    const run = model.runTools({
      system: 'System',
      tools: [
        {
          name: 'get_active_plan',
          description: 'Read the plan',
          inputSchema: z.strictObject({}),
          run: () => Promise.resolve('{}'),
        },
      ],
      messages: [{ role: 'user', content: [{ type: 'text', text: 'Hi' }] }],
      maxTokens: 100,
      maxIterations: 1,
      effort: 'high',
    });
    for await (const stream of run) {
      const message = await stream.finalMessage();
      expect(message.stopReason).toBe('tool_use');
    }
    expect((await run.finalMessage()).stopReason).toBe('tool_use');
    expect(await run.messages()).toEqual([
      { role: 'user', content: [{ type: 'text', text: 'Hi' }] },
      {
        role: 'assistant',
        content: [{ type: 'tool_use', id: 'call_1', name: 'get_active_plan', input: {} }],
      },
    ]);

    const failing = fakeFetch(() => errorBody(503, 'down'));
    const failingModel = createGeminiCoachModel({
      apiKey: 'test-gemini-key',
      maxRetries: 0,
      fetch: failing.fetch,
    });
    const failingRun = failingModel.runTools({
      system: 'System',
      tools: [],
      messages: [{ role: 'user', content: [{ type: 'text', text: 'Hi' }] }],
      maxTokens: 100,
      maxIterations: 1,
      effort: 'high',
    });
    const iterator = failingRun[Symbol.asyncIterator]();
    const first = await iterator.next();
    if (first.done === true) throw new Error('expected a stream');
    const stream = first.value;
    await expect(stream.finalMessage()).rejects.toBeInstanceOf(CoachModelError);
    await expect(stream.finalMessage()).rejects.toMatchObject({
      code: 'upstream_error',
      status: 503,
    });
  });

  it('resumes a stream whose finalMessage was not called by the consumer', async () => {
    const { fetch } = fakeFetch(() =>
      sseResponse([chunk([{ text: 'Lazy.' }], { finishReason: 'STOP' })]),
    );
    const model = createGeminiCoachModel({ apiKey: 'test-gemini-key', maxRetries: 0, fetch });
    const run = model.runTools({
      system: 'System',
      tools: [],
      messages: [{ role: 'user', content: [{ type: 'text', text: 'Hi' }] }],
      maxTokens: 100,
      maxIterations: 2,
      effort: 'high',
    });
    for await (const stream of run) {
      // Do not call finalMessage() on this stream.
      expect(stream).toBeDefined();
    }
    expect(await run.finalMessage()).toEqual({
      content: [{ type: 'text', text: 'Lazy.' }],
      stopReason: 'end_turn',
    });
  });
});

describe('AI provider key checks', () => {
  it('checks an Anthropic key with one small request and classifies results', async () => {
    const ok = fakeFetch(() =>
      jsonResponse({
        data: [
          {
            id: 'claude-opus-5-5',
            type: 'model',
            display_name: 'Claude Opus',
            created_at: '2026-11-01T00:00:00Z',
          },
        ],
        has_more: false,
        first_id: 'claude-opus-5-5',
        last_id: 'claude-opus-5-5',
      }),
    );
    expect(await verifyAnthropicKey('sk-ant-invented-key', { fetch: ok.fetch })).toEqual({
      ok: true,
    });
    expect(ok.calls).toHaveLength(1);
    expect(ok.calls[0]?.url).toBe('https://api.anthropic.com/v1/models?limit=1');
    expect(ok.calls[0]?.method).toBe('GET');

    for (const status of [400, 401, 403, 422]) {
      const invalid = fakeFetch(() =>
        jsonResponse(
          { type: 'error', error: { type: 'authentication_error', message: 'bad key' } },
          status,
        ),
      );
      expect(await verifyAnthropicKey('sk-ant-invented-key', { fetch: invalid.fetch })).toEqual({
        ok: false,
        reason: 'invalid_key',
        status,
      });
      expect(invalid.calls).toHaveLength(1);
    }
    for (const status of [429, 500, 503]) {
      const outage = fakeFetch(() =>
        jsonResponse({ type: 'error', error: { type: 'api_error', message: 'down' } }, status),
      );
      expect(await verifyAnthropicKey('sk-ant-invented-key', { fetch: outage.fetch })).toEqual({
        ok: false,
        reason: 'outage',
        status,
      });
    }
    const network = fakeFetch(() => {
      throw new Error('network down');
    });
    expect(await verifyAnthropicKey('sk-ant-invented-key', { fetch: network.fetch })).toEqual({
      ok: false,
      reason: 'outage',
    });
  });

  it('checks a Gemini key with one small request and classifies results', async () => {
    const ok = fakeFetch(() => jsonResponse({ models: [{ name: 'models/gemini-helium' }] }));
    expect(await verifyGeminiKey('invented-gemini-key', { fetch: ok.fetch })).toEqual({
      ok: true,
    });
    expect(ok.calls).toHaveLength(1);
    expect(ok.calls[0]?.url).toBe('https://generativelanguage.googleapis.com/v1/models?pageSize=1');
    expect(ok.calls[0]?.headers.get('x-goog-api-key')).toBe('invented-gemini-key');

    for (const status of [400, 401, 403, 422]) {
      const invalid = fakeFetch(() => errorBody(status));
      expect(await verifyGeminiKey('invented-gemini-key', { fetch: invalid.fetch })).toEqual({
        ok: false,
        reason: 'invalid_key',
        status,
      });
      expect(invalid.calls).toHaveLength(1);
    }
    for (const status of [429, 500, 503]) {
      const outage = fakeFetch(() => errorBody(status, 'unavailable'));
      expect(await verifyGeminiKey('invented-gemini-key', { fetch: outage.fetch })).toEqual({
        ok: false,
        reason: 'outage',
        status,
      });
    }
    const network = fakeFetch(() => {
      throw new Error('network down');
    });
    expect(await verifyGeminiKey('invented-gemini-key', { fetch: network.fetch })).toEqual({
      ok: false,
      reason: 'outage',
    });
  });

  it('dispatches verifyAiProviderKey to the chosen provider', async () => {
    const seen: string[] = [];
    const fetch = (input: FetchInput): Promise<Response> => {
      seen.push(requestUrl(input));
      return Promise.resolve(jsonResponse({ error: { code: 503, message: 'down' } }, 503));
    };
    expect(await verifyAiProviderKey('anthropic', 'invented', { fetch })).toEqual({
      ok: false,
      reason: 'outage',
      status: 503,
    });
    expect(await verifyAiProviderKey('gemini', 'invented', { fetch })).toEqual({
      ok: false,
      reason: 'outage',
      status: 503,
    });
    expect(seen[0]).toContain('api.anthropic.com');
    expect(seen[1]).toContain('generativelanguage.googleapis.com');
  });
});
