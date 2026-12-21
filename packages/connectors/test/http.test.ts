import { describe, expect, it, vi } from 'vitest';

import {
  ConnectorError,
  createFixtureFetch,
  FixtureHarness,
  HttpClient,
  isConnectorError,
  isRetryableStatus,
  parseRetryAfter,
  type FetchLike,
} from '../src/index.js';

async function captureError(promise: Promise<unknown>): Promise<ConnectorError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(ConnectorError);
    if (error instanceof ConnectorError) return error;
    throw error;
  }
  throw new Error('Expected a ConnectorError');
}

describe('isRetryableStatus', () => {
  it.each([429, 500, 502, 503, 599])('retries %i', (status) => {
    expect(isRetryableStatus(status)).toBe(true);
  });

  it.each([200, 201, 301, 400, 401, 404, 422])('does not retry %i', (status) => {
    expect(isRetryableStatus(status)).toBe(false);
  });
});

describe('isConnectorError', () => {
  it('recognises typed connector errors only', () => {
    expect(isConnectorError(new ConnectorError('provider_down', 'down'))).toBe(true);
    expect(isConnectorError(new Error('down'))).toBe(false);
    expect(isConnectorError('down')).toBe(false);
  });
});

describe('parseRetryAfter', () => {
  const now = new Date('2026-12-21T08:00:00Z');

  it('parses delay-seconds and HTTP dates', () => {
    expect(parseRetryAfter('2', now)).toBe(2000);
    expect(parseRetryAfter('0', now)).toBe(0);
    expect(parseRetryAfter(new Date('2026-12-21T08:00:05Z').toUTCString(), now)).toBe(5000);
    expect(parseRetryAfter(new Date('2026-12-21T07:59:00Z').toUTCString(), now)).toBe(0);
  });

  it('ignores absent, empty and invalid values', () => {
    expect(parseRetryAfter(null, now)).toBeUndefined();
    expect(parseRetryAfter('   ', now)).toBeUndefined();
    expect(parseRetryAfter('soon', now)).toBeUndefined();
    expect(parseRetryAfter('-5', now)).toBeUndefined();
  });
});

describe('HttpClient', () => {
  it('parses JSON responses and ignores query parameter order when matching fixtures', async () => {
    const harness = new FixtureHarness([
      {
        url: 'https://api.example.test/v1/items?b=2&a=1',
        response: {
          body: { items: [1, 2, 3] },
          headers: { 'x-request-id': 'req-1' },
        },
      },
    ]);
    const client = new HttpClient({ fetch: harness.fetch, provider: 'oura' });
    const response = await client.request({
      url: 'https://api.example.test/v1/items',
      query: { a: 1, b: 2, skipped: undefined },
      headers: { Authorization: 'Bearer token' },
    });
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ items: [1, 2, 3] });
    expect(response.headers.get('x-request-id')).toBe('req-1');
    expect(harness.requests[0]?.headers.authorization).toBe('Bearer token');
    expect(harness.requests[0]?.url).toContain('a=1');
  });

  it('returns text bodies, empty bodies and JSON-looking text', async () => {
    const harness = new FixtureHarness([
      {
        url: 'https://api.example.test/text',
        response: { body: 'hello', headers: { 'content-type': 'text/plain' } },
      },
      {
        url: 'https://api.example.test/empty',
        response: { status: 204 },
      },
      {
        url: 'https://api.example.test/jsonish',
        response: { body: '{"ok":true}', headers: { 'content-type': 'text/plain' } },
      },
    ]);
    const client = new HttpClient({ fetch: harness.fetch });
    const text = await client.request({ url: 'https://api.example.test/text' });
    expect(text.body).toBe('hello');
    const empty = await client.request({ url: 'https://api.example.test/empty' });
    expect(empty.body).toBeUndefined();
    const jsonish = await client.request({ url: 'https://api.example.test/jsonish' });
    expect(jsonish.body).toEqual({ ok: true });
  });

  it('throws invalid_response for malformed JSON on a successful response', async () => {
    const client = new HttpClient({
      fetch: createFixtureFetch([
        {
          url: 'https://api.example.test/broken',
          response: { body: '{"broken"', headers: { 'content-type': 'application/json' } },
        },
      ]),
      provider: 'oura',
    });
    const error = await captureError(client.request({ url: 'https://api.example.test/broken' }));
    expect(error.code).toBe('invalid_response');
    expect(error.provider).toBe('oura');
  });

  it('sends form and JSON bodies with the right content type', async () => {
    const harness = new FixtureHarness([
      { method: 'POST', url: 'https://api.example.test/form', response: { body: { ok: 1 } } },
      { method: 'POST', url: 'https://api.example.test/json', response: { body: { ok: 2 } } },
    ]);
    const client = new HttpClient({ fetch: harness.fetch });
    await client.request({
      method: 'POST',
      url: 'https://api.example.test/form',
      form: { grant_type: 'authorization_code', code: 'a b' },
    });
    await client.request({
      method: 'POST',
      url: 'https://api.example.test/json',
      json: { name: 'run' },
    });
    expect(harness.requests[0]?.headers['content-type']).toBe('application/x-www-form-urlencoded');
    expect(harness.requests[0]?.body).toBe('grant_type=authorization_code&code=a+b');
    expect(harness.requests[1]?.headers['content-type']).toBe('application/json');
    expect(harness.requests[1]?.body).toBe('{"name":"run"}');
  });

  it('rejects a request with both form and json bodies', async () => {
    const client = new HttpClient({ fetch: () => Promise.reject(new Error('should not fetch')) });
    const error = await captureError(
      client.request({
        method: 'POST',
        url: 'https://api.example.test/both',
        form: { a: '1' },
        json: { a: 1 },
      }),
    );
    expect(error.code).toBe('invalid_request');
  });

  it('maps 401 and 403 to auth_expired with the provider detail', async () => {
    const harness = new FixtureHarness([
      {
        url: 'https://api.example.test/unauthorised',
        response: {
          status: 401,
          body: { detail: 'Access token expired.' },
        },
      },
      {
        url: 'https://api.example.test/forbidden',
        response: {
          status: 403,
          body: { title: 'Missing Scopes' },
        },
      },
    ]);
    const client = new HttpClient({ fetch: harness.fetch, provider: 'oura' });
    const unauthorised = await captureError(
      client.request({ url: 'https://api.example.test/unauthorised' }),
    );
    expect(unauthorised.code).toBe('auth_expired');
    expect(unauthorised.status).toBe(401);
    expect(unauthorised.message).toContain('Access token expired.');
    const forbidden = await captureError(
      client.request({ url: 'https://api.example.test/forbidden' }),
    );
    expect(forbidden.code).toBe('auth_expired');
    expect(forbidden.status).toBe(403);
    expect(forbidden.message).toContain('Missing Scopes');
  });

  it('maps other 4xx responses to provider_rejected', async () => {
    const harness = new FixtureHarness([
      {
        url: 'https://api.example.test/bad',
        response: { status: 400, body: { message: 'Bad request' } },
      },
      {
        url: 'https://api.example.test/missing',
        response: { status: 404, body: 'not here' },
      },
      {
        url: 'https://api.example.test/empty-error',
        response: { status: 422 },
      },
    ]);
    const client = new HttpClient({ fetch: harness.fetch });
    const bad = await captureError(client.request({ url: 'https://api.example.test/bad' }));
    expect(bad.code).toBe('provider_rejected');
    expect(bad.message).toContain('Bad request');
    const missing = await captureError(client.request({ url: 'https://api.example.test/missing' }));
    expect(missing.code).toBe('provider_rejected');
    expect(missing.message).toContain('not here');
    const empty = await captureError(
      client.request({ url: 'https://api.example.test/empty-error' }),
    );
    expect(empty.code).toBe('provider_rejected');
    expect(empty.message).toBe('Provider rejected the request (422)');
  });

  it('retries 429 honouring Retry-After and then succeeds', async () => {
    const harness = new FixtureHarness([
      {
        url: 'https://api.example.test/limited',
        response: { status: 429, headers: { 'retry-after': '2' }, body: { detail: 'slow down' } },
      },
      { url: 'https://api.example.test/limited', response: { body: { ok: true } } },
    ]);
    const delays: number[] = [];
    const client = new HttpClient({
      fetch: harness.fetch,
      sleep: (ms) => {
        delays.push(ms);
        return Promise.resolve();
      },
    });
    const response = await client.request({ url: 'https://api.example.test/limited' });
    expect(response.body).toEqual({ ok: true });
    expect(delays).toEqual([2000]);
    expect(harness.requests).toHaveLength(2);
  });

  it('throws rate_limited after exhausting retries with backoff and Retry-After', async () => {
    const harness = new FixtureHarness([
      {
        url: 'https://api.example.test/limited',
        response: { status: 429, body: { error_description: 'Too many requests' } },
      },
      { url: 'https://api.example.test/limited', response: { status: 429 } },
      {
        url: 'https://api.example.test/limited',
        response: { status: 429, headers: { 'retry-after': '3' }, body: { detail: 'Still busy' } },
      },
    ]);
    const delays: number[] = [];
    const client = new HttpClient({
      fetch: harness.fetch,
      sleep: (ms) => {
        delays.push(ms);
        return Promise.resolve();
      },
      retryBaseMs: 100,
      retryMaxMs: 250,
      random: () => 1,
      provider: 'oura',
    });
    const error = await captureError(
      client.request({ url: 'https://api.example.test/limited', maxRetries: 2 }),
    );
    expect(error.code).toBe('rate_limited');
    expect(error.status).toBe(429);
    expect(error.retryAfterSeconds).toBe(3);
    expect(error.message).toContain('Still busy');
    expect(delays).toEqual([100, 200]);
    expect(harness.requests).toHaveLength(3);
  });

  it('uses default backoff and default sleep when Retry-After is invalid', async () => {
    const harness = new FixtureHarness([
      {
        url: 'https://api.example.test/busy',
        response: { status: 503, headers: { 'retry-after': 'later' } },
      },
      { url: 'https://api.example.test/busy', response: { body: { ok: true } } },
    ]);
    const client = new HttpClient({
      fetch: harness.fetch,
      retryBaseMs: 0,
      maxRetries: 1,
    });
    const response = await client.request({ url: 'https://api.example.test/busy' });
    expect(response.body).toEqual({ ok: true });
  });

  it('honours an HTTP-date Retry-After and retries 5xx', async () => {
    const now = new Date('2026-12-21T08:00:00Z');
    const harness = new FixtureHarness([
      {
        url: 'https://api.example.test/retry-date',
        response: {
          status: 502,
          headers: { 'retry-after': new Date('2026-12-21T08:00:05Z').toUTCString() },
        },
      },
      { url: 'https://api.example.test/retry-date', response: { body: { ok: true } } },
    ]);
    const delays: number[] = [];
    const client = new HttpClient({
      fetch: harness.fetch,
      now: () => now,
      sleep: (ms) => {
        delays.push(ms);
        return Promise.resolve();
      },
    });
    const response = await client.request({ url: 'https://api.example.test/retry-date' });
    expect(response.body).toEqual({ ok: true });
    expect(delays).toEqual([5000]);
  });

  it('throws provider_down after exhausting 5xx retries', async () => {
    const harness = new FixtureHarness([
      { url: 'https://api.example.test/down', response: { status: 500 } },
      { url: 'https://api.example.test/down', response: { status: 503, body: 'unavailable' } },
    ]);
    const delays: number[] = [];
    const client = new HttpClient({
      fetch: harness.fetch,
      sleep: (ms) => {
        delays.push(ms);
        return Promise.resolve();
      },
      retryBaseMs: 10,
      maxRetries: 1,
      random: () => 1,
      provider: 'oura',
    });
    const error = await captureError(client.request({ url: 'https://api.example.test/down' }));
    expect(error.code).toBe('provider_down');
    expect(error.status).toBe(503);
    expect(error.message).toContain('unavailable');
    expect(delays).toEqual([10]);
  });

  it('maps network failures and timeouts to provider_down', async () => {
    const failingFetch: FetchLike = () => Promise.reject(new TypeError('socket hang up'));
    const networkClient = new HttpClient({ fetch: failingFetch, provider: 'oura' });
    const networkError = await captureError(
      networkClient.request({ url: 'https://api.example.test/network' }),
    );
    expect(networkError.code).toBe('provider_down');
    expect(networkError.message).toContain('socket hang up');

    const hangingFetch: FetchLike = (input, init) => {
      const label = typeof input === 'string' ? input : 'request';
      return new Promise<Response>((resolve, reject) => {
        if (init?.signal?.aborted === true) {
          resolve(new Response());
        }
        init?.signal?.addEventListener('abort', () => {
          reject(new Error(`aborted ${label}`));
        });
      });
    };
    const timeoutClient = new HttpClient({ fetch: hangingFetch, timeoutMs: 5, provider: 'oura' });
    const timeoutError = await captureError(
      timeoutClient.request({ url: 'https://api.example.test/timeout' }),
    );
    expect(timeoutError.code).toBe('provider_down');
    expect(timeoutError.message).toContain('timed out after 5ms');
  });

  it('uses the global fetch and default request timeout when none is configured', async () => {
    const harness = new FixtureHarness([
      { url: 'https://api.example.test/default', response: { body: { ok: true } } },
    ]);
    vi.stubGlobal('fetch', harness.fetch);
    try {
      const client = new HttpClient();
      const response = await client.request({
        url: 'https://api.example.test/default',
        timeoutMs: 1000,
      });
      expect(response.body).toEqual({ ok: true });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
