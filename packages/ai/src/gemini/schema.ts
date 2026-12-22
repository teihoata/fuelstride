import { z } from 'zod';

const ALLOWED_KEYS = new Set([
  '$id',
  '$defs',
  '$ref',
  '$anchor',
  'type',
  'format',
  'title',
  'description',
  'enum',
  'items',
  'prefixItems',
  'minItems',
  'maxItems',
  'minimum',
  'maximum',
  'anyOf',
  'oneOf',
  'properties',
  'additionalProperties',
  'required',
  'propertyOrdering',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitise(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sanitise);
  if (!isRecord(value)) return value;
  const result: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    if (key === 'const') {
      result.enum = [child];
      continue;
    }
    if (key === 'exclusiveMinimum' && typeof child === 'number') {
      // Gemini's JSON Schema subset has no exclusiveMinimum; Zod still enforces positivity.
      result.minimum = Math.max(typeof result.minimum === 'number' ? result.minimum : child, child);
      continue;
    }
    if (key === 'exclusiveMaximum' && typeof child === 'number') {
      result.maximum = Math.min(typeof result.maximum === 'number' ? result.maximum : child, child);
      continue;
    }
    if (!ALLOWED_KEYS.has(key)) continue;
    if ((key === 'properties' || key === '$defs') && isRecord(child)) {
      const map: Record<string, unknown> = {};
      for (const [name, sub] of Object.entries(child)) map[name] = sanitise(sub);
      result[key] = map;
      continue;
    }
    result[key] = sanitise(child);
  }
  return result;
}

/**
 * Convert a Zod schema to the JSON Schema subset Gemini's structured-output and function
 * declaration fields accept. Keywords outside Gemini's documented subset (for example `pattern`,
 * `minLength` and `$schema`) are dropped; the same Zod schema still validates every response.
 */
export function toGeminiJsonSchema(schema: z.ZodType): Record<string, unknown> {
  const generated = z.toJSONSchema(schema, { target: 'draft-2020-12' });
  const sanitised = sanitise(generated);
  return isRecord(sanitised) ? sanitised : {};
}
