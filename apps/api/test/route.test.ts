import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { checkResponse, defineRoute, routeDefinition } from '../src/http/route.js';
import { errorResponseBody, ApiError } from '../src/errors.js';
import { loadOpenApiDocument } from '../src/openapi.js';

describe('contract route helper', () => {
  it('looks up routes from the core contract table', () => {
    expect(routeDefinition('healthz').path).toBe('/healthz');
    expect(() => routeDefinition('not-a-route')).toThrow('Unknown API contract route');
    expect(() =>
      defineRoute('not-a-route', () => ({ status: 200, body: { status: 'ok' } })),
    ).toThrow('Unknown API contract route');
  });

  it('validates the response body and status against the contract', () => {
    const route = routeDefinition('healthz');
    expect(checkResponse(route, { status: 200, body: { status: 'ok' } })).toEqual({
      status: 200,
      body: { status: 'ok' },
    });
    expect(() => checkResponse(route, { status: 201, body: { status: 'ok' } })).toThrow(
      'Route healthz returned status 201',
    );
    expect(() => checkResponse(route, { status: 200, body: { status: 'wrong' } })).toThrow(
      'Response for route healthz breaks its contract',
    );
    expect(() =>
      checkResponse(route, { status: 200, body: { status: 'wrong', extra: 1 } }),
    ).toThrow('breaks its contract');
  });

  it('enforces routes with no response body', () => {
    const route = routeDefinition('delete-goal');
    expect(checkResponse(route, { status: 204 })).toEqual({ status: 204, body: undefined });
    expect(() => checkResponse(route, { status: 204, body: { ok: true } })).toThrow(
      'has no response schema but returned a body',
    );
  });

  it('allows extra statuses when a route opts in', () => {
    const route = routeDefinition('readyz');
    expect(checkResponse(route, { status: 503, body: { status: 'unavailable' } }, [503])).toEqual({
      status: 503,
      body: { status: 'unavailable' },
    });
    expect(() => checkResponse(route, { status: 503, body: { status: 'unavailable' } })).toThrow(
      'returned status 503',
    );
  });

  it('builds the standard error body with optional details', () => {
    expect(errorResponseBody('not_found', 'Missing')).toEqual({
      error: { code: 'not_found', message: 'Missing' },
    });
    expect(errorResponseBody('validation_error', 'Bad', [{ path: 'email' }])).toEqual({
      error: { code: 'validation_error', message: 'Bad', details: [{ path: 'email' }] },
    });
    const error = new ApiError('conflict', 'Nope', { a: 1 });
    expect(error.status).toBe(409);
    expect(error.name).toBe('ApiError');
    expect(error.details).toEqual({ a: 1 });
  });
});

describe('openapi document loader', () => {
  it('caches the default document and also reads a given path', () => {
    const contractsDir = fileURLToPath(new URL('../../../contracts', import.meta.url));
    const customPath = `${contractsDir}/../contracts/openapi.json`;
    const first = loadOpenApiDocument();
    const cached = loadOpenApiDocument();
    expect(cached).toBe(first);
    const custom = loadOpenApiDocument(customPath);
    expect(custom).not.toBe(first);
    expect(custom).toEqual(first);
  });
});
