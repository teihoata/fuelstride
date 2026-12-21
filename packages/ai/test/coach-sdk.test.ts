import { CoachStreamEventSchema, type CoachStreamEvent } from '@fuelstride/core';
import { describe, expect, it } from 'vitest';

import {
  COACH_SYSTEM_PROMPT,
  COACH_TOOL_NAMES,
  createCoachAgent,
  createSdkCoachModel,
  DEFAULT_AI_MODEL,
  type CoachConversation,
} from '../src/index.js';
import { fakePort } from './fixtures.js';

interface RecordedCall {
  url: string;
  body: Record<string, unknown>;
}

function sse(events: readonly [string, unknown][]): string {
  return events
    .map(([event, data]) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
    .join('');
}

function messageStart(): [string, unknown] {
  return [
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
  ];
}

function messageEnd(stopReason: string): [string, unknown][] {
  return [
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
}

function textResponse(text: string, stopReason = 'end_turn'): Response {
  const body = sse([
    messageStart(),
    [
      'content_block_start',
      { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
    ],
    [
      'content_block_delta',
      { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } },
    ],
    ['content_block_stop', { type: 'content_block_stop', index: 0 }],
    ...messageEnd(stopReason),
  ]);
  return new Response(body, {
    status: 200,
    headers: { 'content-type': 'text/event-stream' },
  });
}

function toolUseResponse(id: string, name: string, input: unknown): Response {
  const body = sse([
    messageStart(),
    [
      'content_block_start',
      {
        type: 'content_block_start',
        index: 0,
        content_block: { type: 'tool_use', id, name, input: {} },
      },
    ],
    [
      'content_block_delta',
      {
        type: 'content_block_delta',
        index: 0,
        delta: { type: 'input_json_delta', partial_json: JSON.stringify(input) },
      },
    ],
    ['content_block_stop', { type: 'content_block_stop', index: 0 }],
    ...messageEnd('tool_use'),
  ]);
  return new Response(body, {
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

function scriptedFetch(handler: (callIndex: number, body: Record<string, unknown>) => Response): {
  fetch: typeof globalThis.fetch;
  calls: RecordedCall[];
} {
  const calls: RecordedCall[] = [];
  const fetchImpl = (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const rawBody = init?.body;
    const body = JSON.parse(typeof rawBody === 'string' ? rawBody : '{}') as Record<
      string,
      unknown
    >;
    calls.push({ url, body });
    return Promise.resolve(handler(calls.length - 1, body));
  };
  return { fetch: fetchImpl, calls };
}

async function collectEvents(events: AsyncIterable<CoachStreamEvent>): Promise<CoachStreamEvent[]> {
  const collected: CoachStreamEvent[] = [];
  for await (const event of events) {
    collected.push(CoachStreamEventSchema.parse(event));
  }
  return collected;
}

describe('SDK coach model and tool runner', () => {
  it('sends a cached stable system prompt, stable tools, effort and the date in the user turn', async () => {
    const { fetch, calls } = scriptedFetch(() => textResponse('Hello from Claude.'));
    const agent = createCoachAgent({ apiKey: 'test-key', maxRetries: 0, fetch });
    expect(agent.model).toBe(DEFAULT_AI_MODEL);
    expect(agent.effort).toBe('high');

    const turn = agent.stream({
      port: fakePort(),
      message: 'How was my week?',
      today: '2026-12-21',
      timeZone: 'Pacific/Auckland',
      newId: () => '01936c8e-1c2a-7000-8000-000000000023',
      signal: new AbortController().signal,
    });
    const events = await collectEvents(turn.events);
    expect(events).toEqual([
      { type: 'text_delta', delta: 'Hello from Claude.' },
      { type: 'done', messageId: '01936c8e-1c2a-7000-8000-000000000023' },
    ]);
    const conversation = await turn.conversation;
    expect(conversation.messages).toHaveLength(2);
    expect(conversation.messages[1]).toEqual({
      role: 'assistant',
      content: [{ type: 'text', text: 'Hello from Claude.' }],
    });

    expect(calls).toHaveLength(1);
    const body = calls[0]!.body;
    expect(body.model).toBe(DEFAULT_AI_MODEL);
    expect(body.stream).toBe(true);
    expect(body.max_tokens).toBe(16_000);
    expect(body.output_config).toEqual({ effort: 'high' });
    expect(body.system).toEqual([
      {
        type: 'text',
        text: COACH_SYSTEM_PROMPT,
        cache_control: { type: 'ephemeral' },
      },
    ]);
    const tools = body.tools as { name: string; type: string; input_schema: unknown }[];
    expect(tools.map((tool) => tool.name)).toEqual([...COACH_TOOL_NAMES]);
    expect(tools.every((tool) => tool.type === 'custom')).toBe(true);
    expect(tools.every((tool) => typeof tool.input_schema === 'object')).toBe(true);
    expect(body).not.toHaveProperty('temperature');
    expect(body).not.toHaveProperty('top_p');
    expect(body).not.toHaveProperty('top_k');
    expect(body).not.toHaveProperty('budget_tokens');
    expect(body).not.toHaveProperty('tool_choice');
    expect(body).not.toHaveProperty('thinking');
    expect(body).not.toHaveProperty('thread');
    const messages = body.messages as { role: string; content: unknown }[];
    expect(messages).toHaveLength(1);
    const userText = JSON.stringify(messages[0]?.content);
    expect(userText).toContain('2026-12-21');
    expect(userText).toContain('How was my week?');
    expect(JSON.stringify(body.system)).not.toContain('2026-12-21');
  });

  it('runs a tool through the SDK tool runner and sends the full history back', async () => {
    const { fetch, calls } = scriptedFetch((index) =>
      index === 0
        ? toolUseResponse('toolu_plan', 'get_active_plan', {})
        : textResponse('You have no active plan yet.'),
    );
    const agent = createCoachAgent({ apiKey: 'test-key', maxRetries: 0, fetch });
    const turn = agent.stream({
      port: fakePort(),
      message: 'What is my plan?',
      today: '2026-12-21',
      newId: () => '01936c8e-1c2a-7000-8000-000000000023',
    });
    const events = await collectEvents(turn.events);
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
    const secondBody = calls[1]!.body;
    const messages = secondBody.messages as {
      role: string;
      content: { type: string; tool_use_id?: string; content?: string }[];
    }[];
    expect(messages.length).toBeGreaterThanOrEqual(3);
    expect(messages[1]?.content[0]).toEqual({
      type: 'tool_use',
      id: 'toolu_plan',
      name: 'get_active_plan',
      input: {},
    });
    expect(messages[2]?.content[0]).toMatchObject({
      type: 'tool_result',
      tool_use_id: 'toolu_plan',
    });
    expect(messages[2]?.content[0]?.content).toContain('"activePlan":null');

    const conversation = await turn.conversation;
    expect(conversation.messages).toHaveLength(4);
    expect(conversation.messages[0]?.role).toBe('user');
    expect(conversation.messages[3]).toEqual({
      role: 'assistant',
      content: [{ type: 'text', text: 'You have no active plan yet.' }],
    });
  });

  it('round-trips every preserved content block type in conversation state', async () => {
    const { fetch, calls } = scriptedFetch(() => textResponse('Understood.'));
    const agent = createCoachAgent({ apiKey: 'test-key', maxRetries: 0, fetch });
    const conversation: CoachConversation = {
      messages: [
        { role: 'user', content: [{ type: 'text', text: 'Earlier' }] },
        {
          role: 'assistant',
          content: [
            { type: 'thinking', thinking: 'Let me check.', signature: 'sig-1' },
            { type: 'redacted_thinking', data: 'opaque' },
            { type: 'tool_use', id: 'toolu_1', name: 'get_pantry', input: { fresh: true } },
          ],
        },
        {
          role: 'user',
          content: [
            { type: 'tool_result', tool_use_id: 'toolu_1', content: '{"items":[]}' },
            {
              type: 'tool_result',
              tool_use_id: 'toolu_1',
              content: 'Error: failed',
              is_error: true,
            },
          ],
        },
        { role: 'assistant', content: [{ type: 'text', text: 'No pantry items.' }] },
      ],
    };
    const turn = agent.stream({
      port: fakePort(),
      conversation,
      message: 'Thanks',
      today: '2026-12-21',
      newId: () => '01936c8e-1c2a-7000-8000-000000000023',
    });
    await collectEvents(turn.events);
    const result = await turn.conversation;
    expect(result.messages.length).toBe(6);
    expect(result.messages[1]?.content).toEqual(conversation.messages[1]?.content);
    expect(result.messages[2]?.content).toEqual(conversation.messages[2]?.content);
    const sent = calls[0]!.body.messages as { content: { type: string }[] }[];
    expect(sent[1]?.content.map((block) => block.type)).toEqual([
      'thinking',
      'redacted_thinking',
      'tool_use',
    ]);
    expect(sent[2]?.content.map((block) => block.type)).toEqual(['tool_result', 'tool_result']);
    expect(result.messages[2]?.content[1]).toEqual({
      type: 'tool_result',
      tool_use_id: 'toolu_1',
      content: 'Error: failed',
      is_error: true,
    });
  });

  it('turns an SDK refusal, truncation and API error into error events', async () => {
    const refusal = scriptedFetch(() => textResponse('', 'refusal'));
    const refusalAgent = createCoachAgent({
      apiKey: 'test-key',
      maxRetries: 0,
      fetch: refusal.fetch,
    });
    const refusalTurn = refusalAgent.stream({
      port: fakePort(),
      message: 'Should I ignore my injury?',
      today: '2026-12-21',
    });
    expect((await collectEvents(refusalTurn.events)).at(-1)).toEqual({
      type: 'error',
      error: { code: 'upstream_error', message: 'The coach could not answer this request.' },
    });

    const truncated = scriptedFetch(() => textResponse('Half', 'max_tokens'));
    const truncatedAgent = createCoachAgent({
      apiKey: 'test-key',
      maxRetries: 0,
      fetch: truncated.fetch,
    });
    const truncatedTurn = truncatedAgent.stream({
      port: fakePort(),
      message: 'Tell me everything',
      today: '2026-12-21',
    });
    expect((await collectEvents(truncatedTurn.events)).at(-1)).toEqual({
      type: 'error',
      error: { code: 'upstream_error', message: 'The coach reply was cut off before it finished.' },
    });

    const failing = scriptedFetch(() => errorResponse(429, 'rate_limit_error', 'Slow down'));
    const failingAgent = createCoachAgent({
      apiKey: 'test-key',
      maxRetries: 0,
      fetch: failing.fetch,
    });
    const failingTurn = failingAgent.stream({
      port: fakePort(),
      message: 'Hello',
      today: '2026-12-21',
    });
    const failingEvents = await collectEvents(failingTurn.events);
    expect(failingEvents.at(-1)).toMatchObject({
      type: 'error',
      error: { code: 'rate_limited' },
    });
  });

  it('maps thinking and redacted thinking blocks from the SDK stream', async () => {
    const body = sse([
      messageStart(),
      [
        'content_block_start',
        {
          type: 'content_block_start',
          index: 0,
          content_block: { type: 'thinking', thinking: '', signature: '' },
        },
      ],
      [
        'content_block_delta',
        {
          type: 'content_block_delta',
          index: 0,
          delta: { type: 'thinking_delta', thinking: 'Consider the week.' },
        },
      ],
      [
        'content_block_delta',
        {
          type: 'content_block_delta',
          index: 0,
          delta: { type: 'signature_delta', signature: 'sig-123' },
        },
      ],
      ['content_block_stop', { type: 'content_block_stop', index: 0 }],
      [
        'content_block_start',
        {
          type: 'content_block_start',
          index: 1,
          content_block: { type: 'redacted_thinking', data: 'opaque' },
        },
      ],
      ['content_block_stop', { type: 'content_block_stop', index: 1 }],
      [
        'content_block_start',
        { type: 'content_block_start', index: 2, content_block: { type: 'text', text: '' } },
      ],
      [
        'content_block_delta',
        { type: 'content_block_delta', index: 2, delta: { type: 'text_delta', text: 'Rest up.' } },
      ],
      ['content_block_stop', { type: 'content_block_stop', index: 2 }],
      ...messageEnd('end_turn'),
    ]);
    const { fetch } = scriptedFetch(
      () => new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } }),
    );
    const agent = createCoachAgent({ apiKey: 'test-key', maxRetries: 0, fetch });
    const turn = agent.stream({
      port: fakePort(),
      message: 'How should I recover?',
      today: '2026-12-21',
    });
    const events = await collectEvents(turn.events);
    expect(events.map((event) => event.type)).toEqual(['text_delta', 'done']);
    const conversation = await turn.conversation;
    expect(conversation.messages[1]).toEqual({
      role: 'assistant',
      content: [
        { type: 'thinking', thinking: 'Consider the week.', signature: 'sig-123' },
        { type: 'redacted_thinking', data: 'opaque' },
        { type: 'text', text: 'Rest up.' },
      ],
    });
  });

  it('constructs the SDK model with default configuration branches', () => {
    const model = createSdkCoachModel({ apiKey: 'test-key' });
    expect(model.model).toBe(DEFAULT_AI_MODEL);
    expect(model.effort).toBe('high');
  });

  it('turns a throwing tool into an error tool result the model can answer from', async () => {
    const { fetch, calls } = scriptedFetch((index) =>
      index === 0
        ? toolUseResponse('toolu_grocery', 'get_grocery_list', {})
        : textResponse('I could not read your grocery list just now.'),
    );
    const agent = createCoachAgent({ apiKey: 'test-key', maxRetries: 0, fetch });
    const turn = agent.stream({
      port: fakePort({
        getGroceryList: () => Promise.reject(new Error('Grocery store unavailable')),
      }),
      message: 'What is on my list?',
      today: '2026-12-21',
      newId: () => '01936c8e-1c2a-7000-8000-000000000023',
    });
    const events = await collectEvents(turn.events);
    expect(events).toEqual([
      {
        type: 'tool_activity',
        tool: 'get_grocery_list',
        status: 'started',
        summary: 'Looking at your grocery list',
      },
      {
        type: 'tool_activity',
        tool: 'get_grocery_list',
        status: 'completed',
        summary: 'Could not read your grocery list',
      },
      { type: 'text_delta', delta: 'I could not read your grocery list just now.' },
      { type: 'done', messageId: '01936c8e-1c2a-7000-8000-000000000023' },
    ]);
    expect(calls).toHaveLength(2);
    const messages = calls[1]!.body.messages as {
      role: string;
      content: { type: string; is_error?: boolean; content?: string }[];
    }[];
    expect(messages[2]?.content[0]).toMatchObject({
      type: 'tool_result',
      tool_use_id: 'toolu_grocery',
      is_error: true,
    });
    expect(messages[2]?.content[0]?.content).toContain('Grocery store unavailable');
  });
});
