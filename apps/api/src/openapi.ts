import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { OpenApiDocumentSchema } from '@fuelstride/core';

const DEFAULT_PATH = fileURLToPath(new URL('../../../contracts/openapi.json', import.meta.url));

let cached: unknown;

/** Loads and validates the generated OpenAPI document from `contracts/openapi.json`. */
export function loadOpenApiDocument(path: string = DEFAULT_PATH): unknown {
  if (path === DEFAULT_PATH && cached !== undefined) return cached;
  const raw: unknown = JSON.parse(readFileSync(path, 'utf8'));
  const parsed = OpenApiDocumentSchema.parse(raw);
  if (path === DEFAULT_PATH) cached = parsed;
  return parsed;
}
