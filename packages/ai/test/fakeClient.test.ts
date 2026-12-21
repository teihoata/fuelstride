import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { createFakeAiClient, type FakeResponse } from '../src/testing/index.js';

const Schema = z.strictObject({ value: z.number() });

describe('createFakeAiClient', () => {
  it('returns scripted outputs, validates them and records requests', async () => {
    const client = createFakeAiClient({ responses: [{ type: 'output', output: { value: 3 } }] });
    expect(client.model).toBe('claude-opus-5-5');
    expect(client.effort).toBe('high');

    const result = await client.completeStructured({
      system: 'System prompt',
      messages: [{ role: 'user', content: 'Hello' }],
      schema: Schema,
      maxTokens: 256,
    });
    expect(result).toEqual({ ok: true, value: { value: 3 }, stopReason: 'end_turn' });
    expect(client.requests).toHaveLength(1);
    expect(client.requests[0]).toMatchObject({
      system: 'System prompt',
      maxTokens: 256,
      messages: [{ role: 'user', content: 'Hello' }],
    });
    expect(client.requests[0]!.schema).toBe(Schema);
  });

  it('accepts a custom stop reason, model and effort', async () => {
    const client = createFakeAiClient({
      model: 'fake-model',
      effort: 'low',
      responses: [{ type: 'output', output: { value: 1 }, stopReason: 'stop_sequence' }],
    });
    const result = await client.completeStructured({
      system: 'S',
      messages: [{ role: 'user', content: 'U' }],
      schema: Schema,
      maxTokens: 1,
    });
    expect(result).toEqual({ ok: true, value: { value: 1 }, stopReason: 'stop_sequence' });
    expect(client.model).toBe('fake-model');
    expect(client.effort).toBe('low');
  });

  it('supports scripted functions and push', async () => {
    const client = createFakeAiClient({
      responses: [
        (request) => ({
          type: 'output',
          output: { value: request.maxTokens },
        }),
      ],
    });
    const first = await client.completeStructured({
      system: 'S',
      messages: [{ role: 'user', content: 'U' }],
      schema: Schema,
      maxTokens: 42,
    });
    expect(first).toEqual({ ok: true, value: { value: 42 }, stopReason: 'end_turn' });
    client.push({ type: 'output', output: { value: 7 } });
    const second = await client.completeStructured({
      system: 'S',
      messages: [{ role: 'user', content: 'U' }],
      schema: Schema,
      maxTokens: 1,
    });
    expect(second).toEqual({ ok: true, value: { value: 7 }, stopReason: 'end_turn' });
  });

  it('scripts each failure kind', async () => {
    const failures: FakeResponse[] = [
      { type: 'refusal' },
      { type: 'refusal', message: 'No' },
      { type: 'max_tokens' },
      { type: 'max_tokens', message: 'Cut' },
      { type: 'invalid_output' },
      { type: 'invalid_output', message: 'Broken' },
      { type: 'error', code: 'rate_limited' },
      { type: 'error', code: 'upstream_error', message: 'Down', status: 503 },
    ];
    const client = createFakeAiClient({ responses: failures });
    const results = await Promise.all(
      failures.map(() =>
        client.completeStructured({
          system: 'S',
          messages: [{ role: 'user', content: 'U' }],
          schema: Schema,
          maxTokens: 1,
        }),
      ),
    );
    expect(results).toEqual([
      {
        ok: false,
        reason: 'refusal',
        code: 'upstream_error',
        message: 'The model refused to answer this request.',
      },
      { ok: false, reason: 'refusal', code: 'upstream_error', message: 'No' },
      {
        ok: false,
        reason: 'max_tokens',
        code: 'upstream_error',
        message: 'The model response was truncated before it finished.',
      },
      { ok: false, reason: 'max_tokens', code: 'upstream_error', message: 'Cut' },
      {
        ok: false,
        reason: 'invalid_output',
        code: 'upstream_error',
        message: 'The model response did not contain structured output.',
      },
      { ok: false, reason: 'invalid_output', code: 'upstream_error', message: 'Broken' },
      { ok: false, reason: 'api_error', code: 'rate_limited', message: 'The AI request failed.' },
      {
        ok: false,
        reason: 'api_error',
        code: 'upstream_error',
        message: 'Down',
        status: 503,
      },
    ]);
  });

  it('turns schema-invalid scripted output into invalid_output', async () => {
    const client = createFakeAiClient({
      responses: [{ type: 'output', output: { value: 'wrong' } }],
    });
    const result = await client.completeStructured({
      system: 'S',
      messages: [{ role: 'user', content: 'U' }],
      schema: Schema,
      maxTokens: 1,
    });
    expect(result).toMatchObject({ ok: false, reason: 'invalid_output', code: 'upstream_error' });
  });

  it('throws when the script is exhausted', async () => {
    const client = createFakeAiClient();
    await expect(
      client.completeStructured({
        system: 'S',
        messages: [{ role: 'user', content: 'U' }],
        schema: Schema,
        maxTokens: 1,
      }),
    ).rejects.toThrow('no scripted response');
  });
});
