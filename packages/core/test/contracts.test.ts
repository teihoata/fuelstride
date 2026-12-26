import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
  API_SCHEMAS,
  CONTRACT_SCHEMAS,
  ERROR_CODES,
  REQUEST_ENVELOPE_SCHEMAS,
  ROUTE_EXAMPLES,
  ROUTES,
  apiSchemaName,
  buildOpenApiDocument,
  requestSchemaName,
  routeRequestSchema,
} from '../src/index.js';

const repoRoot = fileURLToPath(new URL('../../../', import.meta.url));
const contractsDir = path.join(repoRoot, 'contracts');
const fixturesDir = path.join(contractsDir, 'fixtures');

interface FixtureEntry {
  file: string;
  route: string;
  method: string;
  path: string;
  kind: 'request' | 'response';
  schema: string;
}

interface FixtureIndex {
  openapi: string;
  fixtures: FixtureEntry[];
}

const index = JSON.parse(
  readFileSync(path.join(fixturesDir, 'index.json'), 'utf8'),
) as FixtureIndex;

const architectureRoutes = [
  'GET /v1/plans/:id/workouts/:workoutId/move-options',
  'POST /v1/auth/otp/request',
  'POST /v1/auth/otp/verify',
  'POST /v1/auth/refresh',
  'POST /v1/auth/logout',
  'GET /v1/me',
  'PATCH /v1/me',
  'GET /v1/me/consent',
  'PUT /v1/me/consent',
  'GET /v1/me/export',
  'DELETE /v1/me',
  'GET /v1/settings/ai',
  'PUT /v1/settings/ai',
  'DELETE /v1/settings/ai',
  'GET /v1/goals',
  'GET /v1/goals/current',
  'POST /v1/goals',
  'PATCH /v1/goals/:id',
  'DELETE /v1/goals/:id',
  'POST /v1/ingest/batch',
  'POST /v1/imports/file',
  'GET /v1/workouts',
  'GET /v1/workouts/:id',
  'GET /v1/daily',
  'GET /v1/insights/training',
  'GET /v1/connections',
  'POST /v1/connections/:provider/start',
  'GET /v1/connections/:provider/callback',
  'DELETE /v1/connections/:provider',
  'PUT /v1/connections/:provider/key',
  'POST /v1/webhooks/:provider',
  'POST /v1/plans/generate',
  'GET /v1/plans/active',
  'GET /v1/plans/:id',
  'POST /v1/plans/:id/stop',
  'PATCH /v1/plans/:id/workouts/:workoutId',
  'GET /v1/nutrition/targets',
  'GET /v1/insights/weekly-review',
  'GET /v1/nutrition/refuel',
  'POST /v1/meal-plans/generate',
  'GET /v1/meal-plans/current',
  'GET /v1/meal-plans/next',
  'PATCH /v1/meal-plans/:id/meals',
  'GET /v1/recipes/:id',
  'GET /v1/recipes',
  'GET /v1/grocery-lists',
  'POST /v1/grocery-lists',
  'GET /v1/grocery-lists/:id',
  'PATCH /v1/grocery-lists/:id',
  'PATCH /v1/grocery-lists/:id/items/:itemId',
  'GET /v1/grocery-lists/:id/estimate',
  'GET /v1/pantry',
  'POST /v1/pantry',
  'PATCH /v1/pantry/:id',
  'DELETE /v1/pantry/:id',
  'POST /v1/prices',
  'POST /v1/receipts',
  'GET /v1/retailers',
  'GET /v1/coach/threads',
  'POST /v1/coach/threads',
  'GET /v1/coach/threads/:id',
  'POST /v1/coach/threads/:id/messages',
  'GET /v1/proposals',
  'POST /v1/proposals/:id/accept',
  'POST /v1/proposals/:id/reject',
  'GET /v1/access-tokens',
  'POST /v1/access-tokens',
  'DELETE /v1/access-tokens/:id',
  'POST /mcp',
  'GET /healthz',
  'GET /readyz',
  'GET /v1/openapi.json',
  'GET /v1/auth/methods',
  'POST /v1/auth/google/start',
  'POST /v1/auth/google/complete',
  'GET /v1/jobs/:id',
  'GET /v1/insights/fitness',
];

describe('API route table', () => {
  it('covers every route in docs/ARCHITECTURE.md section 4', () => {
    const actual = ROUTES.map((route) => `${route.method} ${route.path}`).sort();
    expect(actual).toEqual([...architectureRoutes].sort());
  });

  it('has a unique name and method/path for every route', () => {
    const names = ROUTES.map((route) => route.name);
    const keys = ROUTES.map((route) => `${route.method} ${route.path}`);
    expect(new Set(names).size).toBe(names.length);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('uses valid auth modes, error codes and registered schemas', () => {
    const authModes = new Set(['none', 'session', 'access_token', 'webhook_signature']);
    for (const route of ROUTES) {
      expect(authModes.has(route.auth)).toBe(true);
      expect(route.errors.length).toBeGreaterThan(0);
      expect(new Set(route.errors).size).toBe(route.errors.length);
      for (const code of route.errors) expect(ERROR_CODES).toContain(code);
      for (const schema of [route.request.body, route.response.schema]) {
        if (schema) {
          expect(() => apiSchemaName(schema)).not.toThrow();
        }
      }
    }
  });

  it('builds request envelopes only for routes with request parts', () => {
    for (const route of ROUTES) {
      const envelope = routeRequestSchema(route);
      const hasParts =
        route.request.params !== undefined ||
        route.request.query !== undefined ||
        route.request.body !== undefined;
      expect(envelope !== undefined).toBe(hasParts);
      if (envelope) {
        expect(CONTRACT_SCHEMAS[requestSchemaName(route)]).toBeDefined();
      }
    }
  });

  it('keeps request envelope names separate from API schema names', () => {
    const shared = Object.keys(REQUEST_ENVELOPE_SCHEMAS).filter((name) => name in API_SCHEMAS);
    expect(shared).toEqual([]);
    expect(Object.keys(CONTRACT_SCHEMAS).length).toBe(
      Object.keys(API_SCHEMAS).length + Object.keys(REQUEST_ENVELOPE_SCHEMAS).length,
    );
  });

  it('gives every list route the cursor pagination query', () => {
    for (const route of ROUTES.filter((candidate) => candidate.name.startsWith('list-'))) {
      expect(route.request.query, route.name).toBeDefined();
    }
  });
});

describe('contract fixtures', () => {
  it('lists every fixture file in the index and no extras', () => {
    const files = readdirSync(fixturesDir)
      .filter((name) => name.endsWith('.json') && name !== 'index.json')
      .sort();
    expect(index.openapi).toBe('openapi.json');
    expect(index.fixtures.map((entry) => entry.file).sort()).toEqual(files);
    expect(new Set(index.fixtures.map((entry) => entry.file)).size).toBe(files.length);
  });

  it('has one request and response fixture for every route part that exists', () => {
    const byFile = new Map(index.fixtures.map((entry) => [entry.file, entry]));
    for (const route of ROUTES) {
      const requestFile = `${route.name}.request.json`;
      const responseFile = `${route.name}.response.json`;
      if (routeRequestSchema(route)) {
        expect(byFile.get(requestFile)?.schema).toBe(requestSchemaName(route));
        expect(byFile.get(requestFile)?.kind).toBe('request');
      } else {
        expect(byFile.has(requestFile)).toBe(false);
      }
      if (route.response.schema) {
        expect(byFile.get(responseFile)?.schema).toBe(apiSchemaName(route.response.schema));
        expect(byFile.get(responseFile)?.kind).toBe('response');
      } else {
        expect(byFile.has(responseFile)).toBe(false);
      }
    }
    for (const entry of index.fixtures) {
      expect(ROUTES.some((route) => route.name === entry.route)).toBe(true);
    }
  });

  it('has no route example that is not a route', () => {
    const names = new Set(ROUTES.map((route) => route.name));
    for (const name of Object.keys(ROUTE_EXAMPLES)) {
      expect(names.has(name)).toBe(true);
    }
  });

  for (const entry of index.fixtures) {
    it(`validates ${entry.file} against ${entry.schema}`, () => {
      const schema = CONTRACT_SCHEMAS[entry.schema];
      expect(schema, `Unknown schema ${entry.schema}`).toBeDefined();
      const payload: unknown = JSON.parse(readFileSync(path.join(fixturesDir, entry.file), 'utf8'));
      const result = schema!.safeParse(payload);
      expect(result.success, result.success ? '' : result.error.message).toBe(true);
    });
  }
});

function collectRefs(value: unknown, refs: string[]): void {
  if (Array.isArray(value)) {
    for (const item of value) collectRefs(item, refs);
    return;
  }
  if (typeof value !== 'object' || value === null) return;
  for (const [key, child] of Object.entries(value)) {
    if (key === '$ref' && typeof child === 'string') refs.push(child);
    else collectRefs(child, refs);
  }
}

describe('OpenAPI document', () => {
  const document = buildOpenApiDocument();
  const paths = document.paths as Record<string, Record<string, unknown>>;
  const components = document.components as {
    schemas: Record<string, unknown>;
    securitySchemes: Record<string, unknown>;
  };

  it('is OpenAPI 3.1 with every route as an operation', () => {
    expect(document.openapi).toBe('3.1.0');
    const operations: string[] = [];
    for (const [routePath, item] of Object.entries(paths)) {
      for (const [method, operation] of Object.entries(item)) {
        const op = operation as { operationId?: string; responses?: Record<string, unknown> };
        operations.push(`${method.toUpperCase()} ${op.operationId ?? ''}`);
        expect(op.responses).toBeDefined();
        expect(routePath.startsWith('/')).toBe(true);
      }
    }
    expect(operations.length).toBe(ROUTES.length);
    expect(new Set(operations).size).toBe(ROUTES.length);
  });

  it('declares security schemes and puts them on protected routes', () => {
    expect(Object.keys(components.securitySchemes).sort()).toEqual([
      'accessTokenAuth',
      'sessionAuth',
      'webhookSignature',
    ]);
    const mcp = paths['/mcp']?.post as { security: unknown };
    expect(mcp.security).toEqual([{ accessTokenAuth: [] }]);
    const me = paths['/v1/me']?.get as { security: unknown };
    expect(me.security).toEqual([{ sessionAuth: [] }]);
    const webhook = paths['/v1/webhooks/{provider}']?.post as { security: unknown };
    expect(webhook.security).toEqual([{ webhookSignature: [] }]);
    const health = paths['/healthz']?.get as { security: unknown };
    expect(health.security).toEqual([]);
  });

  it('uses the coach stream array schema whose items are the event union', () => {
    const send = paths['/v1/coach/threads/{id}/messages']?.post as {
      description: string;
      responses: {
        '200': { description: string; content: Record<string, { schema: { $ref: string } }> };
      };
    };
    expect(send.responses['200'].description).toContain('SSE data frame');
    expect(send.responses['200'].content['text/event-stream']?.schema.$ref).toBe(
      '#/components/schemas/CoachStreamEvents',
    );
    const events = components.schemas.CoachStreamEvents as {
      type: string;
      items: { $ref: string };
    };
    expect(events.type).toBe('array');
    expect(events.items.$ref).toBe('#/components/schemas/CoachStreamEvent');
    const event = components.schemas.CoachStreamEvent as Record<string, unknown>;
    expect(event.oneOf).toBeDefined();
  });

  it('has only resolvable schema references and no stale schema keywords', () => {
    const refs: string[] = [];
    collectRefs(document, refs);
    expect(refs.length).toBeGreaterThan(100);
    for (const ref of refs) {
      expect(ref.startsWith('#/components/schemas/'), ref).toBe(true);
      expect(ref.indexOf('#', 1), ref).toBe(-1);
      const name = ref.slice('#/components/schemas/'.length).split('/')[0] ?? '';
      expect(components.schemas[name], ref).toBeDefined();
    }
    for (const schema of Object.values(components.schemas)) {
      const text = JSON.stringify(schema);
      expect(text).not.toContain('"$schema"');
      expect(text).not.toContain('"$id"');
      expect(text).not.toContain('"~standard"');
    }
  });

  it('documents path and query parameters as required where they are required', () => {
    const workout = paths['/v1/workouts/{id}']?.get as {
      parameters: { name: string; in: string; required: boolean }[];
    };
    expect(workout.parameters).toContainEqual(
      expect.objectContaining({ name: 'id', in: 'path', required: true }),
    );
    const daily = paths['/v1/daily']?.get as {
      parameters: { name: string; in: string; required: boolean }[];
    };
    expect(daily.parameters).toEqual([
      expect.objectContaining({ name: 'from', in: 'query', required: true }),
      expect.objectContaining({ name: 'to', in: 'query', required: true }),
    ]);
  });

  it('is deterministic and parses with the OpenApiDocument schema', () => {
    expect(buildOpenApiDocument()).toEqual(document);
    expect(CONTRACT_SCHEMAS.OpenApiDocument!.safeParse(document).success).toBe(true);
  });
});
