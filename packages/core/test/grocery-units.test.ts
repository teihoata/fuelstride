import { describe, expect, it } from 'vitest';

import {
  BUYING_INCREMENT,
  dimensionOf,
  ML_PER_CUP,
  ML_PER_TBSP,
  ML_PER_TSP,
  roundUpToBuyingQuantity,
  toCanonical,
} from '../src/grocery/units.js';
import type { QuantityUnit } from '../src/schemas/primitives.js';

describe('grocery unit conversions', () => {
  const cases: {
    quantity: number;
    unit: QuantityUnit;
    expected: { quantity: number; unit: string; dimension: string };
  }[] = [
    { quantity: 250, unit: 'g', expected: { quantity: 250, unit: 'g', dimension: 'mass' } },
    { quantity: 1.5, unit: 'g', expected: { quantity: 1.5, unit: 'g', dimension: 'mass' } },
    { quantity: 300, unit: 'ml', expected: { quantity: 300, unit: 'ml', dimension: 'volume' } },
    { quantity: 2, unit: 'tsp', expected: { quantity: 10, unit: 'ml', dimension: 'volume' } },
    { quantity: 1.5, unit: 'tbsp', expected: { quantity: 22.5, unit: 'ml', dimension: 'volume' } },
    { quantity: 2, unit: 'cup', expected: { quantity: 500, unit: 'ml', dimension: 'volume' } },
    { quantity: 3, unit: 'each', expected: { quantity: 3, unit: 'each', dimension: 'count' } },
    { quantity: 0, unit: 'each', expected: { quantity: 0, unit: 'each', dimension: 'count' } },
  ];

  it('uses the metric NZ spoon and cup sizes', () => {
    expect(ML_PER_TSP).toBe(5);
    expect(ML_PER_TBSP).toBe(15);
    expect(ML_PER_CUP).toBe(250);
  });

  for (const { quantity, unit, expected } of cases) {
    it(`converts ${String(quantity)} ${unit} to canonical units`, () => {
      expect(toCanonical(quantity, unit)).toEqual(expected);
      expect(dimensionOf(unit)).toBe(expected.dimension);
    });
  }

  it('rejects negative and non-finite quantities', () => {
    expect(() => toCanonical(-1, 'g')).toThrow(RangeError);
    expect(() => toCanonical(Number.NaN, 'ml')).toThrow(RangeError);
    expect(() => toCanonical(Number.POSITIVE_INFINITY, 'each')).toThrow(RangeError);
  });
});

describe('roundUpToBuyingQuantity', () => {
  it('exposes sensible increments', () => {
    expect(BUYING_INCREMENT).toEqual({ g: 50, ml: 100, each: 1 });
  });

  const cases: [number, 'g' | 'ml' | 'each', number][] = [
    [0, 'g', 0],
    [-10, 'g', 0],
    [0.1, 'g', 50],
    [50, 'g', 50],
    [50.1, 'g', 100],
    [99.9, 'g', 100],
    [100, 'g', 100],
    [50.0000000001, 'g', 50],
    [1, 'ml', 100],
    [100, 'ml', 100],
    [100.1, 'ml', 200],
    [0.2, 'each', 1],
    [2, 'each', 2],
    [2.1, 'each', 3],
  ];

  for (const [quantity, unit, expected] of cases) {
    it(`rounds ${String(quantity)} ${unit} up to ${String(expected)}`, () => {
      expect(roundUpToBuyingQuantity(quantity, unit)).toBe(expected);
    });
  }

  it('rejects a non-finite quantity', () => {
    expect(() => roundUpToBuyingQuantity(Number.NaN, 'g')).toThrow(RangeError);
  });
});
