import { describe, expect, it } from 'vitest';

import {
  Cents,
  IsoDateTime,
  LocalDate,
  NonEmptyString,
  NonNegativeNumber,
  PositiveNumber,
  QUANTITY_UNITS,
  QuantityUnitSchema,
  Uuid,
} from '../src/schemas/primitives.js';
import { accepts, rejects } from './helpers.js';

describe('shared primitives', () => {
  it('accepts UUID v7 identifiers and rejects other forms', () => {
    accepts(Uuid, '01936c8e-1c2a-7000-8000-000000000001');
    rejects(Uuid, '550e8400-e29b-41d4-a716-446655440000');
    rejects(Uuid, 'not-a-uuid');
    rejects(Uuid, 123);
  });

  it('accepts UTC ISO 8601 timestamps and rejects offsets and other text', () => {
    accepts(IsoDateTime, '2026-12-21T08:00:00Z');
    accepts(IsoDateTime, '2026-12-21T08:00:00.123Z');
    rejects(IsoDateTime, '2026-12-21T08:00:00+13:00');
    rejects(IsoDateTime, '2026-12-21T08:00:00');
    rejects(IsoDateTime, '2026-12-21');
    rejects(IsoDateTime, 'not-a-date');
  });

  it('accepts valid calendar dates and rejects impossible ones', () => {
    accepts(LocalDate, '2026-12-21');
    accepts(LocalDate, '2024-02-29');
    rejects(LocalDate, '2026-02-29');
    rejects(LocalDate, '21/12/2026');
    rejects(LocalDate, '2026-12-21T00:00:00Z');
  });

  it('accepts non-negative integer cents and rejects fractions and negatives', () => {
    accepts(Cents, 0);
    accepts(Cents, 1850);
    rejects(Cents, -1);
    rejects(Cents, 12.5);
    rejects(Cents, '100');
    rejects(Cents, Number.NaN);
  });

  it('validates the shared number and string helpers', () => {
    accepts(NonEmptyString, 'x');
    rejects(NonEmptyString, '');
    accepts(NonNegativeNumber, 0);
    rejects(NonNegativeNumber, -0.1);
    rejects(NonNegativeNumber, Number.POSITIVE_INFINITY);
    accepts(PositiveNumber, 0.5);
    rejects(PositiveNumber, 0);
    rejects(PositiveNumber, Number.NaN);
  });

  it('exports the quantity units as an as const array and schema', () => {
    expect([...QUANTITY_UNITS]).toEqual(['g', 'ml', 'each', 'tsp', 'tbsp', 'cup']);
    expect(QuantityUnitSchema.options).toEqual([...QUANTITY_UNITS]);
    for (const unit of QUANTITY_UNITS) accepts(QuantityUnitSchema, unit);
    rejects(QuantityUnitSchema, 'oz');
  });
});
