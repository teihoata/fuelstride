import { ROUTES, type RouteDefinition } from '@fuelstride/core';
import type { Context, Handler } from 'hono';
import type { z } from 'zod';

import { ApiError, type ContentStatus } from '../errors.js';
import type { AppEnv } from './app-env.js';

const ROUTE_BY_NAME = new Map<string, RouteDefinition>(ROUTES.map((route) => [route.name, route]));

export function routeDefinition(name: string): RouteDefinition {
  const route = ROUTE_BY_NAME.get(name);
  if (route === undefined) {
    throw new Error(`Unknown API contract route: ${name}`);
  }
  return route;
}

interface ZodDefLike {
  type: string;
  innerType?: z.ZodType;
  in?: z.ZodType;
  element?: z.ZodType;
  shape?: Record<string, z.ZodType>;
}

function zodDef(schema: z.ZodType): ZodDefLike {
  return schema._zod.def;
}

function objectShape(schema: z.ZodType): Record<string, z.ZodType> | undefined {
  let current: z.ZodType | undefined = schema;
  const seen = new Set<z.ZodType>();
  while (current !== undefined && !seen.has(current)) {
    seen.add(current);
    const def = zodDef(current);
    if (def.type === 'object') {
      return def.shape;
    }
    if (def.type === 'optional' || def.type === 'nullable' || def.type === 'default') {
      current = def.innerType;
    } else if (def.type === 'pipe') {
      current = def.in;
    } else {
      return undefined;
    }
  }
  return undefined;
}

function coerceScalar(schema: z.ZodType, raw: string): unknown {
  const def = zodDef(schema);
  switch (def.type) {
    case 'optional':
    case 'nullable':
    case 'default':
      return def.innerType === undefined ? raw : coerceScalar(def.innerType, raw);
    case 'pipe':
      return def.in === undefined ? raw : coerceScalar(def.in, raw);
    case 'number': {
      if (raw.trim() === '') return raw;
      const value = Number(raw);
      return Number.isFinite(value) ? value : raw;
    }
    case 'boolean':
      if (raw === 'true') return true;
      if (raw === 'false') return false;
      return raw;
    default:
      return raw;
  }
}

function arrayElementSchema(schema: z.ZodType): z.ZodType | undefined {
  let current: z.ZodType | undefined = schema;
  const seen = new Set<z.ZodType>();
  while (current !== undefined && !seen.has(current)) {
    seen.add(current);
    const def = zodDef(current);
    if (def.type === 'array') return def.element;
    if (def.type === 'optional' || def.type === 'nullable' || def.type === 'default') {
      current = def.innerType;
    } else if (def.type === 'pipe') {
      current = def.in;
    } else {
      return undefined;
    }
  }
  return undefined;
}

interface ValidationIssue {
  source: 'params' | 'query' | 'body';
  path: string;
  code: string;
  message: string;
}

function validationError(source: ValidationIssue['source'], issues: z.core.$ZodIssue[]): ApiError {
  const details: ValidationIssue[] = issues.map((issue) => ({
    source,
    path: issue.path.length > 0 ? issue.path.map(String).join('.') : '(root)',
    code: issue.code,
    message: issue.message,
  }));
  return new ApiError('validation_error', 'Invalid request', details);
}

export function parseParams(schema: z.ZodType, rawParams: Record<string, string>): unknown {
  const shape = objectShape(schema);
  const raw: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(rawParams)) {
    const fieldSchema = shape?.[key];
    raw[key] = fieldSchema === undefined ? value : coerceScalar(fieldSchema, value);
  }
  const result = schema.safeParse(raw);
  if (!result.success) throw validationError('params', result.error.issues);
  return result.data;
}

export function parseQuery(schema: z.ZodType, url: URL): unknown {
  const shape = objectShape(schema);
  const grouped = new Map<string, string[]>();
  for (const [key, value] of url.searchParams) {
    const values = grouped.get(key) ?? [];
    values.push(value);
    grouped.set(key, values);
  }
  const raw: Record<string, unknown> = {};
  for (const [key, values] of grouped) {
    const fieldSchema = shape?.[key];
    if (fieldSchema === undefined) {
      raw[key] = values.length > 1 ? values : (values[0] ?? '');
      continue;
    }
    const element = arrayElementSchema(fieldSchema);
    if (element !== undefined) {
      raw[key] = values.map((value) => coerceScalar(element, value));
    } else {
      raw[key] = coerceScalar(fieldSchema, values[0] ?? '');
    }
  }
  const result = schema.safeParse(raw);
  if (!result.success) throw validationError('query', result.error.issues);
  return result.data;
}

export async function parseBody(schema: z.ZodType, c: Context<AppEnv>): Promise<unknown> {
  const text = await c.req.text();
  let parsed: unknown;
  if (text.trim().length === 0) {
    parsed = undefined;
  } else {
    try {
      parsed = JSON.parse(text) as unknown;
    } catch {
      throw new ApiError('validation_error', 'Request body must be valid JSON', [
        { source: 'body', path: '(root)', code: 'invalid_json', message: 'Body is not valid JSON' },
      ]);
    }
  }
  const result = schema.safeParse(parsed);
  if (!result.success) throw validationError('body', result.error.issues);
  return result.data;
}

export interface ContractResponse {
  status: number;
  body?: unknown;
}

export function checkResponse(
  route: RouteDefinition,
  result: ContractResponse,
  allowedStatuses: readonly number[] = [],
): { status: number; body: unknown } {
  const allowed = new Set<number>([route.response.status, ...allowedStatuses]);
  if (!allowed.has(result.status)) {
    throw new Error(
      `Route ${route.name} returned status ${String(result.status)}, contract says ${String(route.response.status)}`,
    );
  }
  if (route.response.schema === undefined) {
    if (result.body !== undefined) {
      throw new Error(`Route ${route.name} has no response schema but returned a body`);
    }
    return { status: result.status, body: undefined };
  }
  const parsed = route.response.schema.safeParse(result.body);
  if (!parsed.success) {
    const detail = parsed.error.issues
      .map((issue) => `${issue.path.map(String).join('.') || '(root)'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Response for route ${route.name} breaks its contract: ${detail}`);
  }
  return { status: result.status, body: parsed.data };
}

export interface ContractRequest<TParams, TQuery, TBody> {
  c: Context<AppEnv>;
  params: TParams;
  query: TQuery;
  body: TBody;
}

export type ContractHandler<TParams, TQuery, TBody> = (
  input: ContractRequest<TParams, TQuery, TBody>,
) => Promise<ContractResponse> | ContractResponse;

export function defineRoute<TParams = undefined, TQuery = undefined, TBody = undefined>(
  name: string,
  handler: ContractHandler<TParams, TQuery, TBody>,
  options: { allowedStatuses?: readonly number[] } = {},
): Handler<AppEnv> {
  const route = routeDefinition(name);
  return async (c) => {
    const params = route.request.params
      ? parseParams(route.request.params, c.req.param())
      : undefined;
    const query = route.request.query
      ? parseQuery(route.request.query, new URL(c.req.url))
      : undefined;
    const body = route.request.body ? await parseBody(route.request.body, c) : undefined;
    const result = await handler({
      c,
      params: params as TParams,
      query: query as TQuery,
      body: body as TBody,
    });
    const checked = checkResponse(route, result, options.allowedStatuses);
    if (checked.status === 204) {
      return c.body(null, 204);
    }
    return c.json(checked.body as object, checked.status as ContentStatus);
  };
}
