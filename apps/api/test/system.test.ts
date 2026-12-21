import { readFileSync } from 'node:fs';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { apiRequest, createHarness, readJson, signUp, type TestHarness } from './harness.js';

interface ErrorBody {
  error: { code: string; message: string; details?: unknown };
}

function headersObject(headers: Headers): Record<string, string> {
  return Object.fromEntries(headers.entries());
}

describe('system routes and middleware', () => {
  let harness: TestHarness;

  beforeEach(async () => {
    harness = await createHarness();
  });

  afterEach(async () => {
    await harness.close().catch(() => undefined);
  });

  it('answers healthz with ok and the standard headers', async () => {
    const response = await apiRequest(harness.app, '/healthz');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/json');
    expect(response.headers.get('x-request-id')).toBeTruthy();
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('x-frame-options')).toBe('DENY');
    expect(response.headers.get('referrer-policy')).toBe('no-referrer');
    expect(response.headers.get('content-security-policy')).toContain("default-src 'none'");
    expect(response.headers.get('strict-transport-security')).toContain('max-age=');
    expect(response.headers.get('cross-origin-resource-policy')).toBe('same-origin');
    expect(response.headers.get('permissions-policy')).toContain('camera=()');
    await expect(readJson(response)).resolves.toEqual({ status: 'ok' });
  });

  it('answers readyz ok when the database is reachable', async () => {
    const response = await apiRequest(harness.app, '/readyz');
    expect(response.status).toBe(200);
    await expect(readJson(response)).resolves.toEqual({ status: 'ok' });
  });

  it('answers readyz unavailable with 503 when the database is unreachable', async () => {
    await harness.destroy();
    const response = await apiRequest(harness.app, '/readyz');
    expect(response.status).toBe(503);
    await expect(readJson(response)).resolves.toEqual({ status: 'unavailable' });
    expect(
      harness.logs.some((entry) => entry.msg === 'readiness check failed: database is unreachable'),
    ).toBe(true);
  });

  it('serves the generated OpenAPI document', async () => {
    const response = await apiRequest(harness.app, '/v1/openapi.json');
    expect(response.status).toBe(200);
    const expected = JSON.parse(
      readFileSync(new URL('../../../contracts/openapi.json', import.meta.url), 'utf8'),
    ) as Record<string, unknown>;
    await expect(readJson(response)).resolves.toEqual(expected);
  });

  it('returns the error shape for unknown routes', async () => {
    const response = await apiRequest(harness.app, '/nope');
    expect(response.status).toBe(404);
    const body = await readJson<ErrorBody>(response);
    expect(body.error.code).toBe('not_found');
    expect(body.error.message.length).toBeGreaterThan(0);
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
  });

  it('echoes a valid request id and replaces an invalid one', async () => {
    const valid = await apiRequest(harness.app, '/healthz', {
      headers: { 'x-request-id': 'req-123' },
    });
    expect(valid.headers.get('x-request-id')).toBe('req-123');
    const invalid = await apiRequest(harness.app, '/healthz', {
      headers: { 'x-request-id': 'bad value!' },
    });
    expect(invalid.headers.get('x-request-id')).not.toBe('bad value!');
    expect(invalid.headers.get('x-request-id')).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  it('logs requests without personal data or credentials', async () => {
    const user = await signUp(harness, 'private.person@example.test');
    harness.logs.length = 0;
    const response = await apiRequest(harness.app, '/v1/me', { token: user.accessToken });
    expect(response.status).toBe(200);
    const logged = JSON.stringify(harness.logs);
    expect(logged).toContain('request completed');
    expect(logged).toContain('"path":"/v1/me"');
    expect(logged).not.toContain('private.person@example.test');
    expect(logged).not.toContain(user.accessToken);
    expect(logged).not.toContain('authorization');
    expect(logged).not.toContain('"body"');
  });

  it('rejects a disallowed browser origin', async () => {
    const response = await apiRequest(harness.app, '/healthz', {
      headers: { origin: 'https://evil.example.test' },
    });
    expect(response.status).toBe(403);
    expect(response.headers.get('access-control-allow-origin')).toBeNull();
    const body = await readJson<ErrorBody>(response);
    expect(body.error.code).toBe('forbidden');
  });

  it('allows a configured origin and answers its preflight', async () => {
    const other = await createHarness({
      env: { CORS_ALLOWED_ORIGINS: 'https://app.example.test' },
    });
    try {
      const simple = await apiRequest(other.app, '/healthz', {
        headers: { origin: 'https://app.example.test' },
      });
      expect(simple.status).toBe(200);
      expect(simple.headers.get('access-control-allow-origin')).toBe('https://app.example.test');
      expect(simple.headers.get('vary')).toBe('Origin');

      const preflight = await apiRequest(other.app, '/v1/me', {
        method: 'OPTIONS',
        headers: { origin: 'https://app.example.test' },
      });
      expect(preflight.status).toBe(204);
      expect(preflight.headers.get('access-control-allow-methods')).toContain('PATCH');
      expect(preflight.headers.get('access-control-allow-headers')).toContain('Authorization');
      expect(preflight.headers.get('access-control-max-age')).toBe('600');
    } finally {
      await other.close();
    }
  });

  it('limits request body size with the standard error shape', async () => {
    const other = await createHarness({ env: { BODY_LIMIT_BYTES: '80' } });
    try {
      const response = await apiRequest(other.app, '/v1/auth/otp/request', {
        method: 'POST',
        rawBody: JSON.stringify({ email: `${'a'.repeat(100)}@example.test` }),
      });
      expect(response.status).toBe(413);
      const body = await readJson<ErrorBody>(response);
      expect(body.error.code).toBe('payload_too_large');
    } finally {
      await other.close();
    }
  });

  it('maps unexpected errors to the internal_error shape', async () => {
    const user = await signUp(harness);
    await harness.destroy();
    const response = await apiRequest(harness.app, '/v1/me', { token: user.accessToken });
    expect(response.status).toBe(500);
    const body = await readJson<ErrorBody>(response);
    expect(body.error.code).toBe('internal_error');
    expect(body.error.message).toBe('Something went wrong.');
    expect(JSON.stringify(harness.logs)).toContain('unhandled error');
  });

  it('rate limits per IP on every unauthenticated system route', async () => {
    const other = await createHarness({ rateLimits: { ipMax: 1, authMax: 10 } });
    try {
      const paths = ['/healthz', '/readyz', '/v1/openapi.json'];
      for (const path of paths) {
        other.limiter.reset();
        const first = await apiRequest(other.app, path);
        expect(first.status, path).not.toBe(429);
        expect(first.headers.get('ratelimit-limit')).toBe('1');
        const second = await apiRequest(other.app, path);
        expect(second.status, path).toBe(429);
        expect(second.headers.get('retry-after')).toBeTruthy();
        const body = await readJson<ErrorBody>(second);
        expect(body.error.code).toBe('rate_limited');
      }
    } finally {
      await other.close();
    }
  });

  it('falls back to the connection address when proxy headers are not trusted', async () => {
    const other = await createHarness({
      trustProxy: false,
      rateLimits: { ipMax: 1, authMax: 10 },
    });
    try {
      const first = await apiRequest(other.app, '/healthz', {
        headers: { 'x-forwarded-for': '203.0.113.1' },
      });
      expect(first.status).toBe(200);
      const second = await apiRequest(other.app, '/healthz', {
        headers: { 'x-forwarded-for': '203.0.113.2' },
      });
      expect(second.status).toBe(429);
    } finally {
      await other.close();
    }
  });

  it('falls back when the first forwarded address is empty', async () => {
    const other = await createHarness({
      trustProxy: true,
      rateLimits: { ipMax: 1, authMax: 10 },
    });
    try {
      const first = await apiRequest(other.app, '/healthz', {
        headers: { 'x-forwarded-for': ', 203.0.113.5' },
      });
      expect(first.status).toBe(200);
      const second = await apiRequest(other.app, '/healthz', {
        headers: { 'x-forwarded-for': ', 203.0.113.6' },
      });
      expect(second.status).toBe(429);
    } finally {
      await other.close();
    }
  });

  it('uses the incoming socket address when no proxy header is present', async () => {
    const other = await createHarness({
      trustProxy: false,
      rateLimits: { ipMax: 1, authMax: 10 },
    });
    try {
      const env = { incoming: { socket: { remoteAddress: '198.51.100.7' } } };
      const first = await other.app.request('/healthz', undefined, env);
      expect(first.status).toBe(200);
      const second = await other.app.request('/healthz', undefined, env);
      expect(second.status).toBe(429);

      other.limiter.reset();
      const noSocket = { incoming: {} };
      const third = await other.app.request('/healthz', undefined, noSocket);
      expect(third.status).toBe(200);
      const fourth = await other.app.request('/healthz', undefined, noSocket);
      expect(fourth.status).toBe(429);
    } finally {
      await other.close();
    }
  });

  it('uses the forwarded address when the proxy is trusted', async () => {
    const other = await createHarness({
      trustProxy: true,
      rateLimits: { ipMax: 1, authMax: 10 },
    });
    try {
      const first = await apiRequest(other.app, '/healthz', {
        headers: { 'x-forwarded-for': '203.0.113.1, 10.0.0.1' },
      });
      expect(first.status).toBe(200);
      const second = await apiRequest(other.app, '/healthz', {
        headers: { 'x-forwarded-for': '203.0.113.2' },
      });
      expect(second.status).toBe(200);
      const third = await apiRequest(other.app, '/healthz', {
        headers: { 'x-forwarded-for': '203.0.113.1' },
      });
      expect(third.status).toBe(429);
      expect(headersObject(first.headers)['ratelimit-remaining']).toBe('0');
    } finally {
      await other.close();
    }
  });
});
