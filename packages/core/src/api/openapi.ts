import { z } from 'zod';

import type { ErrorCode } from '../errors.js';
import { API_SCHEMAS, apiSchemaName } from './schema-registry.js';
import { ROUTES, type RouteDefinition } from './routes.js';

const ERROR_STATUS: Record<ErrorCode, string> = {
  validation_error: '400',
  unauthorized: '401',
  forbidden: '403',
  consent_required: '403',
  not_found: '404',
  conflict: '409',
  payload_too_large: '413',
  unsupported_media_type: '415',
  rate_limited: '429',
  internal_error: '500',
  upstream_error: '502',
  feature_unavailable: '503',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeReference(value: string): string {
  return value.replace(/^#\/components\/schemas\/([^#]+)#\//, '#/components/schemas/$1/');
}

function normalizeSchemaValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalizeSchemaValue);
  if (typeof value === 'string') return normalizeReference(value);
  if (!isRecord(value)) return value;
  const result: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    if (key === '~standard' || key === '$schema' || key === '$id') continue;
    result[key] = normalizeSchemaValue(child);
  }
  return result;
}

let cachedComponents: Record<string, unknown> | undefined;

function buildComponents(): Record<string, unknown> {
  if (cachedComponents) return cachedComponents;
  const registry = z.registry<{ id?: string }>();
  for (const [name, schema] of Object.entries(API_SCHEMAS)) {
    registry.add(schema, { id: name });
  }
  const generated = z.toJSONSchema(registry, {
    target: 'draft-2020-12',
    uri: (id: string) => `#/components/schemas/${id}`,
  });
  const components: Record<string, unknown> = {};
  for (const name of Object.keys(generated.schemas).sort()) {
    const schema = generated.schemas[name];
    components[name] = normalizeSchemaValue(schema);
  }
  cachedComponents = components;
  return components;
}

function inlineSchema(schema: z.ZodType): unknown {
  return normalizeSchemaValue(z.toJSONSchema(schema, { target: 'draft-2020-12' }));
}

function schemaReference(schema: z.ZodType): Record<string, unknown> {
  return { $ref: `#/components/schemas/${apiSchemaName(schema)}` };
}

function parameterList(
  schema: z.ZodType | undefined,
  location: 'path' | 'query',
): Record<string, unknown>[] {
  if (!schema) return [];
  const json = inlineSchema(schema);
  if (!isRecord(json) || !isRecord(json.properties)) return [];
  const required = Array.isArray(json.required) ? json.required : [];
  return Object.entries(json.properties).map(([name, propertySchema]) => ({
    name,
    in: location,
    required: location === 'path' || required.includes(name),
    schema: propertySchema,
  }));
}

function errorResponses(errors: readonly ErrorCode[]): Record<string, unknown> {
  const byStatus = new Map<string, ErrorCode[]>();
  for (const code of errors) {
    const status = ERROR_STATUS[code];
    const list = byStatus.get(status) ?? [];
    list.push(code);
    byStatus.set(status, list);
  }
  const responses: Record<string, unknown> = {};
  for (const [status, codes] of [...byStatus.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    responses[status] = {
      description: `Error: ${codes.join(', ')}`,
      content: {
        'application/json': {
          schema: { $ref: '#/components/schemas/ErrorBody' },
        },
      },
    };
  }
  return responses;
}

function securityFor(route: RouteDefinition): Record<string, string[]>[] {
  if (route.auth === 'session') return [{ sessionAuth: [] }];
  if (route.auth === 'access_token') return [{ accessTokenAuth: [] }];
  if (route.auth === 'webhook_signature') return [{ webhookSignature: [] }];
  return [];
}

function operationFor(route: RouteDefinition): Record<string, unknown> {
  const parameters = [
    ...parameterList(route.request.params, 'path'),
    ...parameterList(route.request.query, 'query'),
  ];
  const success: Record<string, unknown> = { description: route.response.description };
  if (route.response.schema) {
    let bodySchema: Record<string, unknown>;
    if (route.response.contentType === 'text/event-stream' && route.response.itemSchema) {
      bodySchema = schemaReference(route.response.itemSchema);
    } else {
      bodySchema = schemaReference(route.response.schema);
    }
    success.content = {
      [route.response.contentType ?? 'application/json']: { schema: bodySchema },
    };
  }
  const operation: Record<string, unknown> = {
    operationId: route.name,
    tags: [route.tag],
    summary: route.response.description,
    security: securityFor(route),
    responses: {
      [String(route.response.status)]: success,
      ...errorResponses(route.errors),
    },
  };
  if (parameters.length > 0) operation.parameters = parameters;
  if (route.request.body) {
    operation.requestBody = {
      required: true,
      content: {
        'application/json': { schema: schemaReference(route.request.body) },
      },
    };
  }
  return operation;
}

const HTTP_METHOD_KEY: Record<RouteDefinition['method'], string> = {
  GET: 'get',
  POST: 'post',
  PATCH: 'patch',
  PUT: 'put',
  DELETE: 'delete',
};

function openApiPath(path: string): string {
  return path.replace(/:([A-Za-z0-9_]+)/g, '{$1}');
}

/** Build the OpenAPI 3.1 document from the typed route table. */
export function buildOpenApiDocument(): Record<string, unknown> {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const route of ROUTES) {
    const path = openApiPath(route.path);
    const item = paths[path] ?? {};
    item[HTTP_METHOD_KEY[route.method]] = operationFor(route);
    paths[path] = item;
  }
  const sortedPaths: Record<string, Record<string, unknown>> = {};
  for (const path of Object.keys(paths).sort()) {
    const pathItem = paths[path];
    if (pathItem) sortedPaths[path] = pathItem;
  }
  const tags = [...new Set(ROUTES.map((route) => route.tag))];
  return {
    openapi: '3.1.0',
    jsonSchemaDialect: 'https://json-schema.org/draft/2020-12/schema',
    info: {
      title: 'Fuelstride API',
      version: '0.1.0',
      description:
        'Fuelstride server API. Error bodies use the shared ErrorBody shape; list responses use cursor pagination.',
    },
    tags: tags.map((name) => ({ name })),
    paths: sortedPaths,
    components: {
      schemas: buildComponents(),
      securitySchemes: {
        sessionAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: '15-minute access token from POST /v1/auth/otp/verify or refresh',
        },
        accessTokenAuth: {
          type: 'http',
          scheme: 'bearer',
          description: 'Personal access token for POST /mcp, limited to its scopes',
        },
        webhookSignature: {
          type: 'apiKey',
          in: 'header',
          name: 'X-Webhook-Signature',
          description: 'Provider webhook signature, verified against the provider secret',
        },
      },
    },
  };
}
