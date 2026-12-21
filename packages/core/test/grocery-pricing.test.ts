import { describe, expect, it } from 'vitest';

import {
  bestPriceAcross,
  bestPriceForQuantity,
  parsePackQuantity,
  unitPrice,
} from '../src/grocery/pricing.js';
import type { BestPrice } from '../src/grocery/pricing.js';
import type { PriceObservation } from '../src/schemas/grocery.js';

function observation(overrides: Partial<PriceObservation> = {}): PriceObservation {
  return {
    id: '01936c8e-1c2a-7000-8000-000000000024',
    name: 'Rolled oats',
    retailer: 'new_world',
    packSize: 1000,
    packUnit: 'g',
    priceCents: 549,
    unitPriceCents: 549,
    unitPriceBasis: 'kg',
    isSpecial: false,
    observedAt: '2026-12-20T03:15:00Z',
    origin: 'receipt',
    ...overrides,
  };
}

describe('parsePackQuantity', () => {
  const cases: [number, string, { quantity: number; unit: string; dimension: string }][] = [
    [500, 'g', { quantity: 500, unit: 'g', dimension: 'mass' }],
    [500, 'gm', { quantity: 500, unit: 'g', dimension: 'mass' }],
    [500, 'gms', { quantity: 500, unit: 'g', dimension: 'mass' }],
    [500, 'gram', { quantity: 500, unit: 'g', dimension: 'mass' }],
    [500, 'grams', { quantity: 500, unit: 'g', dimension: 'mass' }],
    [1, 'kg', { quantity: 1000, unit: 'g', dimension: 'mass' }],
    [1, 'kgs', { quantity: 1000, unit: 'g', dimension: 'mass' }],
    [1, 'kilogram', { quantity: 1000, unit: 'g', dimension: 'mass' }],
    [1.5, 'kilograms', { quantity: 1500, unit: 'g', dimension: 'mass' }],
    [2, 'kg.', { quantity: 2000, unit: 'g', dimension: 'mass' }],
    [750, 'ml', { quantity: 750, unit: 'ml', dimension: 'volume' }],
    [750, 'mls', { quantity: 750, unit: 'ml', dimension: 'volume' }],
    [750, 'millilitre', { quantity: 750, unit: 'ml', dimension: 'volume' }],
    [750, 'millilitres', { quantity: 750, unit: 'ml', dimension: 'volume' }],
    [750, 'milliliter', { quantity: 750, unit: 'ml', dimension: 'volume' }],
    [750, 'milliliters', { quantity: 750, unit: 'ml', dimension: 'volume' }],
    [1, 'L', { quantity: 1000, unit: 'ml', dimension: 'volume' }],
    [1, 'lt', { quantity: 1000, unit: 'ml', dimension: 'volume' }],
    [1, 'ltr', { quantity: 1000, unit: 'ml', dimension: 'volume' }],
    [1, 'litre', { quantity: 1000, unit: 'ml', dimension: 'volume' }],
    [1, 'litres', { quantity: 1000, unit: 'ml', dimension: 'volume' }],
    [1, 'liter', { quantity: 1000, unit: 'ml', dimension: 'volume' }],
    [1, 'liters', { quantity: 1000, unit: 'ml', dimension: 'volume' }],
    [6, 'each', { quantity: 6, unit: 'each', dimension: 'count' }],
    [6, 'ea', { quantity: 6, unit: 'each', dimension: 'count' }],
    [6, 'item', { quantity: 6, unit: 'each', dimension: 'count' }],
    [6, 'items', { quantity: 6, unit: 'each', dimension: 'count' }],
    [6, 'unit', { quantity: 6, unit: 'each', dimension: 'count' }],
    [6, 'units', { quantity: 6, unit: 'each', dimension: 'count' }],
    [6, 'pk', { quantity: 6, unit: 'each', dimension: 'count' }],
    [6, 'pack', { quantity: 6, unit: 'each', dimension: 'count' }],
    [6, 'packs', { quantity: 6, unit: 'each', dimension: 'count' }],
    [6, 'packet', { quantity: 6, unit: 'each', dimension: 'count' }],
    [6, 'packets', { quantity: 6, unit: 'each', dimension: 'count' }],
  ];

  for (const [packSize, packUnit, expected] of cases) {
    it(`parses ${String(packSize)} ${packUnit}`, () => {
      expect(parsePackQuantity(packSize, packUnit)).toEqual(expected);
    });
  }

  it('rejects bad pack sizes and unsupported units', () => {
    expect(() => parsePackQuantity(0, 'g')).toThrow(RangeError);
    expect(() => parsePackQuantity(-1, 'g')).toThrow(RangeError);
    expect(() => parsePackQuantity(Number.NaN, 'g')).toThrow(RangeError);
    expect(() => parsePackQuantity(Number.POSITIVE_INFINITY, 'g')).toThrow(RangeError);
    expect(() => parsePackQuantity(1, 'oz')).toThrow(RangeError);
  });
});

describe('unitPrice', () => {
  const cases: [number, number, string, { unitPriceCents: number; unitPriceBasis: string }][] = [
    [299, 500, 'g', { unitPriceCents: 60, unitPriceBasis: '100g' }],
    [549, 1, 'kg', { unitPriceCents: 549, unitPriceBasis: 'kg' }],
    [450, 2, 'l', { unitPriceCents: 225, unitPriceBasis: 'l' }],
    [350, 500, 'ml', { unitPriceCents: 70, unitPriceBasis: '100ml' }],
    [500, 6, 'each', { unitPriceCents: 83, unitPriceBasis: 'each' }],
    [299, 1, 'each', { unitPriceCents: 299, unitPriceBasis: 'each' }],
    [0, 1, 'kg', { unitPriceCents: 0, unitPriceBasis: 'kg' }],
  ];

  for (const [priceCents, packSize, packUnit, expected] of cases) {
    it(`prices ${String(priceCents)}c for ${String(packSize)} ${packUnit}`, () => {
      expect(unitPrice(priceCents, packSize, packUnit)).toEqual(expected);
    });
  }

  it('rejects prices that are not whole cents, zero or more', () => {
    expect(() => unitPrice(-1, 1, 'kg')).toThrow(RangeError);
    expect(() => unitPrice(1.5, 1, 'kg')).toThrow(RangeError);
    expect(() => unitPrice(Number.NaN, 1, 'kg')).toThrow(RangeError);
  });
});

describe('bestPriceForQuantity', () => {
  const cases: {
    name: string;
    observation: Partial<PriceObservation>;
    required: { quantity: number; unit: 'g' | 'ml' | 'each' };
    member?: boolean;
    expected: BestPrice;
  }[] = [
    {
      name: 'buys two 1 kg packs for 1.2 kg',
      observation: {},
      required: { quantity: 1200, unit: 'g' },
      expected: {
        totalCents: 1098,
        packs: 2,
        strategy: 'regular',
        unitPriceCents: 549,
        unitPriceBasis: 'kg',
      },
    },
    {
      name: 'prices a sub-kilogram pack per 100 g',
      observation: { packSize: 500, priceCents: 299 },
      required: { quantity: 500, unit: 'g' },
      expected: {
        totalCents: 299,
        packs: 1,
        strategy: 'regular',
        unitPriceCents: 60,
        unitPriceBasis: '100g',
      },
    },
    {
      name: 'uses a multi-buy for the packs needed',
      observation: { multiBuy: { quantity: 2, totalCents: 980 } },
      required: { quantity: 1200, unit: 'g' },
      expected: {
        totalCents: 980,
        packs: 2,
        strategy: 'multi_buy',
        unitPriceCents: 490,
        unitPriceBasis: 'kg',
      },
    },
    {
      name: 'buys an extra pack when the multi-buy is cheaper',
      observation: { priceCents: 700, multiBuy: { quantity: 2, totalCents: 600 } },
      required: { quantity: 500, unit: 'g' },
      expected: {
        totalCents: 600,
        packs: 2,
        strategy: 'multi_buy',
        unitPriceCents: 300,
        unitPriceBasis: 'kg',
      },
    },
    {
      name: 'prefers the regular price when a tie needs fewer packs',
      observation: { priceCents: 600, multiBuy: { quantity: 2, totalCents: 600 } },
      required: { quantity: 500, unit: 'g' },
      expected: {
        totalCents: 600,
        packs: 1,
        strategy: 'regular',
        unitPriceCents: 600,
        unitPriceBasis: 'kg',
      },
    },
    {
      name: 'prefers the regular price when a multi-buy ties exactly',
      observation: { multiBuy: { quantity: 2, totalCents: 1098 } },
      required: { quantity: 1200, unit: 'g' },
      expected: {
        totalCents: 1098,
        packs: 2,
        strategy: 'regular',
        unitPriceCents: 549,
        unitPriceBasis: 'kg',
      },
    },
    {
      name: 'compares multiple bundles',
      observation: { multiBuy: { quantity: 2, totalCents: 980 } },
      required: { quantity: 3200, unit: 'g' },
      expected: {
        totalCents: 1960,
        packs: 4,
        strategy: 'multi_buy',
        unitPriceCents: 490,
        unitPriceBasis: 'kg',
      },
    },
    {
      name: 'applies a member price when the person is a member',
      observation: { memberPriceCents: 499 },
      required: { quantity: 500, unit: 'g' },
      member: true,
      expected: {
        totalCents: 499,
        packs: 1,
        strategy: 'member',
        unitPriceCents: 499,
        unitPriceBasis: 'kg',
      },
    },
    {
      name: 'ignores the member price when the person is not a member',
      observation: { memberPriceCents: 499 },
      required: { quantity: 500, unit: 'g' },
      member: false,
      expected: {
        totalCents: 549,
        packs: 1,
        strategy: 'regular',
        unitPriceCents: 549,
        unitPriceBasis: 'kg',
      },
    },
    {
      name: 'ignores a member price that is higher than the shelf price',
      observation: { memberPriceCents: 600 },
      required: { quantity: 500, unit: 'g' },
      member: true,
      expected: {
        totalCents: 549,
        packs: 1,
        strategy: 'regular',
        unitPriceCents: 549,
        unitPriceBasis: 'kg',
      },
    },
    {
      name: 'combines member pricing on the remaining packs with a multi-buy',
      observation: { memberPriceCents: 499, multiBuy: { quantity: 2, totalCents: 980 } },
      required: { quantity: 3000, unit: 'g' },
      member: true,
      expected: {
        totalCents: 1479,
        packs: 3,
        strategy: 'multi_buy',
        unitPriceCents: 493,
        unitPriceBasis: 'kg',
      },
    },
    {
      name: 'prices a six-pack per each',
      observation: { packSize: 6, packUnit: 'each', priceCents: 500 },
      required: { quantity: 7, unit: 'each' },
      expected: {
        totalCents: 1000,
        packs: 2,
        strategy: 'regular',
        unitPriceCents: 83,
        unitPriceBasis: 'each',
      },
    },
    {
      name: 'prices a two-litre bottle per litre',
      observation: { packSize: 2, packUnit: 'l', priceCents: 450 },
      required: { quantity: 1000, unit: 'ml' },
      expected: {
        totalCents: 450,
        packs: 1,
        strategy: 'regular',
        unitPriceCents: 225,
        unitPriceBasis: 'l',
      },
    },
    {
      name: 'prices a 500 mL bottle per 100 mL',
      observation: { packSize: 500, packUnit: 'ml', priceCents: 350 },
      required: { quantity: 250, unit: 'ml' },
      expected: {
        totalCents: 350,
        packs: 1,
        strategy: 'regular',
        unitPriceCents: 70,
        unitPriceBasis: '100ml',
      },
    },
  ];

  for (const { name, observation: overrides, required, member, expected } of cases) {
    it(name, () => {
      const options = member === undefined ? {} : { member };
      expect(bestPriceForQuantity(observation(overrides), required, options)).toEqual(expected);
    });
  }

  it('rejects invalid observations and requirements', () => {
    expect(() =>
      bestPriceForQuantity(observation({ priceCents: -1 }), { quantity: 1, unit: 'g' }),
    ).toThrow(RangeError);
    expect(() =>
      bestPriceForQuantity(observation({ priceCents: 1.5 }), { quantity: 1, unit: 'g' }),
    ).toThrow(RangeError);
    expect(() =>
      bestPriceForQuantity(observation({ memberPriceCents: -1 }), { quantity: 1, unit: 'g' }),
    ).toThrow(RangeError);
    expect(() =>
      bestPriceForQuantity(observation({ multiBuy: { quantity: 1, totalCents: 500 } }), {
        quantity: 1,
        unit: 'g',
      }),
    ).toThrow(RangeError);
    expect(() =>
      bestPriceForQuantity(observation({ multiBuy: { quantity: 1.5, totalCents: 500 } }), {
        quantity: 1,
        unit: 'g',
      }),
    ).toThrow(RangeError);
    expect(() =>
      bestPriceForQuantity(observation({ multiBuy: { quantity: 2, totalCents: -1 } }), {
        quantity: 1,
        unit: 'g',
      }),
    ).toThrow(RangeError);
    expect(() => bestPriceForQuantity(observation(), { quantity: 0, unit: 'g' })).toThrow(
      RangeError,
    );
    expect(() => bestPriceForQuantity(observation(), { quantity: -1, unit: 'g' })).toThrow(
      RangeError,
    );
    expect(() => bestPriceForQuantity(observation(), { quantity: Number.NaN, unit: 'g' })).toThrow(
      RangeError,
    );
    expect(() => bestPriceForQuantity(observation(), { quantity: 1, unit: 'ml' })).toThrow(
      RangeError,
    );
  });
});

describe('bestPriceAcross', () => {
  it('chooses the cheapest compatible observation and breaks ties by packs and age', () => {
    const cheaper = observation({ packSize: 500, priceCents: 299 });
    const incompatible = observation({ packUnit: 'l', packSize: 1, priceCents: 100 });
    const standard = observation({ priceCents: 549 });
    const newer = observation({ priceCents: 549, observedAt: '2026-12-21T03:15:00Z' });
    const older = observation({ priceCents: 549, observedAt: '2026-12-19T03:15:00Z' });

    const priced = bestPriceAcross([cheaper, incompatible, standard], {
      quantity: 1000,
      unit: 'g',
    });
    expect(priced?.observation).toBe(standard);
    expect(priced?.best.totalCents).toBe(549);
    expect(
      bestPriceAcross([standard, newer, older], { quantity: 1000, unit: 'g' })?.observation,
    ).toBe(newer);
  });

  it('prefers fewer packs at the same total', () => {
    const twoPacks = observation({ packSize: 500, priceCents: 500 });
    const onePack = observation({ priceCents: 1000 });
    expect(bestPriceAcross([twoPacks, onePack], { quantity: 1000, unit: 'g' })?.observation).toBe(
      onePack,
    );
  });

  it('prefers the lower effective unit price at the same total and packs', () => {
    const twoKilogram = observation({ packSize: 2, packUnit: 'kg', priceCents: 1000 });
    const oneKilogram = observation({ priceCents: 1000 });
    expect(
      bestPriceAcross([oneKilogram, twoKilogram], { quantity: 1000, unit: 'g' })?.observation,
    ).toBe(twoKilogram);
    expect(
      bestPriceAcross([twoKilogram, oneKilogram], { quantity: 1000, unit: 'g' })?.observation,
    ).toBe(twoKilogram);
  });

  it('skips observations with an unsupported pack unit', () => {
    const unsupported = observation({ packSize: 1, packUnit: 'oz', priceCents: 100 });
    const supported = observation({ priceCents: 549 });
    expect(bestPriceAcross([unsupported, supported], { quantity: 1000, unit: 'g' })).toEqual(
      expect.objectContaining({ observation: supported }),
    );
    expect(bestPriceAcross([unsupported], { quantity: 1000, unit: 'g' })).toBeUndefined();
  });

  it('passes the member option through and returns undefined when nothing fits', () => {
    const member = observation({ memberPriceCents: 400 });
    expect(bestPriceAcross([member], { quantity: 500, unit: 'g' }, { member: true })?.best).toEqual(
      expect.objectContaining({ totalCents: 400, strategy: 'member' }),
    );
    expect(bestPriceAcross([], { quantity: 500, unit: 'g' })).toBeUndefined();
    expect(bestPriceAcross([observation()], { quantity: 1, unit: 'ml' })).toBeUndefined();
  });
});
