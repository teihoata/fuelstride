import { describe, expect, it } from 'vitest';

import { createFixtureFetch, FixtureHarness, type FixtureExchange } from '../src/index.js';

describe('FixtureHarness', () => {
  it('replays recorded responses once and records requests', async () => {
    const harness = new FixtureHarness([
      {
        method: 'POST',
        url: '/v2/items?b=2&a=1',
        response: {
          status: 201,
          headers: { 'x-test': 'yes' },
          body: { ok: true },
        },
      },
      {
        url: 'https://api.example.test/raw',
        response: { body: 'plain text', headers: { 'content-type': 'text/plain' } },
      },
      {
        url: 'https://api.example.test/empty',
        response: { status: 204 },
      },
    ]);
    const response = await harness.fetch('https://api.example.test/v2/items?a=1&b=2', {
      method: 'post',
      headers: { Authorization: 'Bearer abc', 'X-Custom': '1' },
      body: 'raw-body',
    });
    expect(response.status).toBe(201);
    expect(response.headers.get('x-test')).toBe('yes');
    expect(await response.json()).toEqual({ ok: true });
    expect(harness.requests[0]).toEqual({
      method: 'POST',
      url: 'https://api.example.test/v2/items?a=1&b=2',
      headers: {
        authorization: 'Bearer abc',
        'x-custom': '1',
      },
      body: 'raw-body',
    });

    const raw = await harness.fetch(new URL('https://api.example.test/raw'));
    expect(raw.status).toBe(200);
    expect(await raw.text()).toBe('plain text');

    const empty = await harness.fetch(new Request('https://api.example.test/empty'));
    expect(empty.status).toBe(204);
    expect(await empty.text()).toBe('');
    harness.assertAllConsumed();
  });

  it('handles URLSearchParams, Uint8Array and ArrayBuffer request bodies', async () => {
    const harness = new FixtureHarness([
      { method: 'POST', url: 'https://api.example.test/a', response: { body: { n: 1 } } },
      { method: 'POST', url: 'https://api.example.test/b', response: { body: { n: 2 } } },
      { method: 'POST', url: 'https://api.example.test/c', response: { body: { n: 3 } } },
    ]);
    await harness.fetch('https://api.example.test/a', {
      method: 'POST',
      body: new URLSearchParams({ a: '1' }),
    });
    await harness.fetch('https://api.example.test/b', {
      method: 'POST',
      body: new TextEncoder().encode('bytes'),
    });
    await harness.fetch('https://api.example.test/c', {
      method: 'POST',
      body: new TextEncoder().encode('buffer').buffer,
    });
    expect(harness.requests.map((request) => request.body)).toEqual(['a=1', 'bytes', 'buffer']);
  });

  it('fails loudly on unmatched requests and unused exchanges', async () => {
    const harness = new FixtureHarness([
      { url: 'https://api.example.test/once', response: { body: { ok: true } } },
      { url: 'https://api.example.test/unused', response: { body: { ok: false } } },
    ]);
    await harness.fetch('https://api.example.test/once');
    await expect(harness.fetch('https://api.example.test/once')).rejects.toThrow(
      /no recorded response/,
    );
    expect(() => {
      harness.assertAllConsumed();
    }).toThrow(/unused recorded responses/);
  });

  it('createFixtureFetch returns a usable fetch', async () => {
    const fetch = createFixtureFetch([
      { url: 'https://api.example.test/fetch', response: { body: { ok: true } } },
    ]);
    const response = await fetch('https://api.example.test/fetch');
    expect(await response.json()).toEqual({ ok: true });
  });

  it('reports unused exchanges when none were consumed', () => {
    const exchanges: FixtureExchange[] = [
      { url: 'https://api.example.test/never', response: { body: { ok: true } } },
    ];
    const harness = new FixtureHarness(exchanges);
    expect(() => {
      harness.assertAllConsumed();
    }).toThrow(/GET https:\/\/api\.example\.test\/never/);
  });
});
