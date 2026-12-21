import type { ZodType } from 'zod';

export function accepts(schema: ZodType, value: unknown): void {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new Error(`Expected value to parse: ${JSON.stringify(result.error.issues)}`);
  }
}

export function rejects(schema: ZodType, value: unknown): void {
  const result = schema.safeParse(value);
  if (result.success) {
    throw new Error(`Expected value to be rejected: ${JSON.stringify(value)}`);
  }
}

export function withoutKey(value: object, key: string): Record<string, unknown> {
  return Object.fromEntries(Object.entries(value).filter(([candidate]) => candidate !== key));
}
