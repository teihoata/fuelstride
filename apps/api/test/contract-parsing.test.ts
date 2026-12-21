import { z } from 'zod';
import { describe, expect, it } from 'vitest';

import { ApiError } from '../src/errors.js';
import { parseParams, parseQuery } from '../src/http/route.js';

describe('contract request parsing', () => {
  it('coerces query strings to the types the contract expects', () => {
    const schema = z.strictObject({
      n: z.number(),
      i: z.int(),
      b: z.boolean(),
      off: z.boolean(),
      on: z.number().optional(),
      ni: z.number().nullable(),
      d: z.number().default(5),
      pipe: z.string().pipe(z.string()),
      arr: z.array(z.number()),
      optArr: z.array(z.boolean()).optional(),
      s: z.string(),
    });
    const parsed = parseQuery(
      schema,
      new URL(
        'http://api.test/?n=1.5&i=3&b=true&off=false&on=2&ni=4&pipe=hi&arr=1&arr=2&optArr=true&optArr=false&s=abc&s=second',
      ),
    );
    expect(parsed).toEqual({
      n: 1.5,
      i: 3,
      b: true,
      off: false,
      on: 2,
      ni: 4,
      d: 5,
      pipe: 'hi',
      arr: [1, 2],
      optArr: [true, false],
      s: 'abc',
    });
  });

  it('supports arrays wrapped in a pipe', () => {
    const schema = z.strictObject({
      a: z.array(z.number()).pipe(z.array(z.number())),
    });
    expect(parseQuery(schema, new URL('http://api.test/?a=1&a=2'))).toEqual({ a: [1, 2] });
  });

  it('rejects non-numeric and non-boolean query values', () => {
    expect(() =>
      parseQuery(z.strictObject({ n: z.number() }), new URL('http://api.test/?n=abc')),
    ).toThrow(ApiError);
    expect(() =>
      parseQuery(z.strictObject({ n: z.number() }), new URL('http://api.test/?n=')),
    ).toThrow(ApiError);
    expect(() =>
      parseQuery(z.strictObject({ b: z.boolean() }), new URL('http://api.test/?b=yes')),
    ).toThrow(ApiError);
  });

  it('passes unknown query keys through so strict objects reject them', () => {
    expect(() => parseQuery(z.strictObject({}), new URL('http://api.test/?x=1&x=2'))).toThrow(
      ApiError,
    );
    expect(() => parseQuery(z.strictObject({}), new URL('http://api.test/?x=1'))).toThrow(ApiError);
  });

  it('returns undefined shape for non-object schemas', () => {
    expect(() => parseQuery(z.string(), new URL('http://api.test/?x=1'))).toThrow(ApiError);
  });

  it('coerces params and rejects unknown ones', () => {
    expect(parseParams(z.strictObject({ id: z.number() }), { id: '5' })).toEqual({ id: 5 });
    expect(() => parseParams(z.strictObject({ id: z.number() }), { id: '5', extra: 'x' })).toThrow(
      ApiError,
    );
  });
});
