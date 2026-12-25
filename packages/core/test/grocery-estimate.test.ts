import { describe, expect, it } from 'vitest';

import { estimateAgeDays, estimateItem, estimateList } from '../src/grocery/estimate.js';
import type { EstimateItemInput, NationalAveragePrice } from '../src/grocery/estimate.js';
import type {
  GroceryItem,
  GroceryList,
  PriceObservation,
  UnitPriceBasis,
} from '../src/schemas/grocery.js';
import { RETAILERS } from '../src/schemas/grocery.js';

function observation(overrides: Partial<PriceObservation> = {}): PriceObservation {
  return {
    id: '01936c8e-1c2a-7000-8000-000000000201',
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

function average(
  name: string,
  unitPriceCents: number,
  unitPriceBasis: UnitPriceBasis,
  observedAt?: string,
): NationalAveragePrice {
  return {
    name,
    unitPriceCents,
    unitPriceBasis,
    ...(observedAt === undefined ? {} : { observedAt }),
  };
}

const oatsItem: EstimateItemInput = {
  id: '01936c8e-1c2a-7000-8000-000000000301',
  name: 'Rolled oats',
  quantity: 500,
  unit: 'g',
};

describe('estimateItem', () => {
  const own = observation({ origin: 'receipt', priceCents: 549 });
  const manual = observation({
    id: '01936c8e-1c2a-7000-8000-000000000202',
    origin: 'manual',
    retailer: 'woolworths_nz',
    priceCents: 520,
    observedAt: '2026-12-18T03:15:00Z',
  });
  const feed = observation({
    id: '01936c8e-1c2a-7000-8000-000000000203',
    name: 'Rolled oats',
    retailer: 'paknsave',
    priceCents: 400,
    origin: 'feed',
    observedAt: '2026-12-19T03:15:00Z',
  });
  const statsObservation = observation({
    id: '01936c8e-1c2a-7000-8000-000000000204',
    retailer: 'other',
    packSize: 1,
    packUnit: 'kg',
    priceCents: 350,
    unitPriceCents: 350,
    unitPriceBasis: 'kg',
    origin: 'stats_nz',
    observedAt: '2026-12-01T00:00:00Z',
  });
  const oatsAverage = average('Rolled oats', 300, 'kg', '2026-11-25T00:00:00Z');

  it('prefers the own price book over a feed and the national average', () => {
    expect(estimateItem(oatsItem, [feed, statsObservation, own], [oatsAverage])).toEqual({
      cents: 549,
      basis: 'own_price',
      retailer: 'new_world',
      observedAt: own.observedAt,
    });
  });

  it('accepts manual prices in the own price book', () => {
    expect(estimateItem(oatsItem, [feed, manual], [oatsAverage])).toEqual({
      cents: 520,
      basis: 'own_price',
      retailer: 'woolworths_nz',
      observedAt: manual.observedAt,
    });
  });

  it('falls back to a feed, then the national average, then none', () => {
    expect(estimateItem(oatsItem, [feed, statsObservation], [oatsAverage])).toEqual({
      cents: 400,
      basis: 'feed',
      retailer: 'paknsave',
      observedAt: feed.observedAt,
    });
    expect(estimateItem(oatsItem, [statsObservation], [oatsAverage])).toEqual({
      cents: 150,
      basis: 'national_average',
      observedAt: oatsAverage.observedAt,
    });
    expect(estimateItem(oatsItem, [statsObservation], [])).toEqual({
      cents: 175,
      basis: 'national_average',
      observedAt: statsObservation.observedAt,
    });
    expect(estimateItem(oatsItem, [], [])).toEqual({ cents: 0, basis: 'none' });
  });

  const averageCases: {
    name: string;
    item: EstimateItemInput;
    average: NationalAveragePrice;
    expectedCents: number;
  }[] = [
    {
      name: 'prices per kg',
      item: { name: 'Rolled oats', quantity: 1200, unit: 'g' },
      average: average('Rolled oats', 300, 'kg'),
      expectedCents: 360,
    },
    {
      name: 'prices per 100 g',
      item: { name: 'Rolled oats', quantity: 150, unit: 'g' },
      average: average('Rolled oats', 120, '100g'),
      expectedCents: 180,
    },
    {
      name: 'prices per litre',
      item: { name: 'Milk', quantity: 2000, unit: 'ml' },
      average: average('Milk', 250, 'l'),
      expectedCents: 500,
    },
    {
      name: 'prices per 100 ml',
      item: { name: 'Milk', quantity: 250, unit: 'ml' },
      average: average('Milk', 90, '100ml'),
      // 250 ml is bought as 300: a shop does not pour what a recipe needs.
      expectedCents: 270,
    },
    {
      name: 'prices each',
      item: { name: 'Bananas', quantity: 3, unit: 'each' },
      average: average('Bananas', 150, 'each'),
      expectedCents: 450,
    },
  ];

  for (const { name, item, average: averagePrice, expectedCents } of averageCases) {
    it(`uses national averages ${name}`, () => {
      expect(estimateItem(item, [], [averagePrice])).toEqual(
        expect.objectContaining({ cents: expectedCents, basis: 'national_average' }),
      );
    });
  }

  it('skips national averages in an incompatible dimension', () => {
    expect(
      estimateItem(
        { name: 'Rolled oats', quantity: 500, unit: 'g' },
        [],
        [average('Rolled oats', 300, 'l')],
      ),
    ).toEqual({ cents: 0, basis: 'none' });
    expect(
      estimateItem({ name: 'Milk', quantity: 500, unit: 'ml' }, [], [average('Milk', 300, 'kg')]),
    ).toEqual({ cents: 0, basis: 'none' });
    expect(
      estimateItem(
        { name: 'Bananas', quantity: 2, unit: 'each' },
        [],
        [average('Bananas', 300, '100g')],
      ),
    ).toEqual({ cents: 0, basis: 'none' });
    expect(
      estimateItem(
        { name: 'Rolled oats', quantity: 500, unit: 'g' },
        [],
        [average('Rolled oats', 300, 'each')],
      ),
    ).toEqual({ cents: 0, basis: 'none' });
  });

  it('chooses the strongest name match before the cheapest observation', () => {
    const weak = observation({ name: 'Coconut oats', priceCents: 100 });
    const exact = observation({ name: 'Oats', priceCents: 200 });
    expect(estimateItem({ name: 'Oats', quantity: 500, unit: 'g' }, [weak, exact], [])).toEqual(
      expect.objectContaining({ cents: 200, basis: 'own_price' }),
    );
  });

  it('chooses the cheapest of equal-confidence observations and breaks ties', () => {
    const newWorld = observation({ retailer: 'new_world', priceCents: 549 });
    const paknsave = observation({ retailer: 'paknsave', priceCents: 499 });
    expect(estimateItem(oatsItem, [newWorld, paknsave], [])).toEqual(
      expect.objectContaining({ cents: 499, retailer: 'paknsave' }),
    );

    const twoPacks = observation({
      retailer: 'new_world',
      packSize: 500,
      priceCents: 500,
    });
    const onePack = observation({
      retailer: 'paknsave',
      packSize: 1000,
      priceCents: 1000,
    });
    expect(
      estimateItem({ name: 'Rolled oats', quantity: 1000, unit: 'g' }, [twoPacks, onePack], []),
    ).toEqual(expect.objectContaining({ cents: 1000, retailer: 'paknsave' }));

    const older = observation({
      retailer: 'new_world',
      observedAt: '2026-12-18T03:15:00Z',
    });
    const newer = observation({
      retailer: 'paknsave',
      observedAt: '2026-12-20T03:15:00Z',
    });
    expect(estimateItem(oatsItem, [newer, older], [])).toEqual(
      expect.objectContaining({ retailer: 'paknsave', observedAt: newer.observedAt }),
    );
    expect(estimateItem(oatsItem, [older, newer], [])).toEqual(
      expect.objectContaining({ retailer: 'paknsave', observedAt: newer.observedAt }),
    );
  });

  it('ignores brand and size in the observation name', () => {
    const branded = observation({ name: 'Harraways Rolled Oats 1kg', brand: 'Harraways' });
    expect(estimateItem(oatsItem, [branded], [])).toEqual(
      expect.objectContaining({ cents: 549, basis: 'own_price', retailer: 'new_world' }),
    );
  });

  it('uses only the latest observation for the same product', () => {
    const old = observation({ observedAt: '2026-12-01T03:15:00Z', priceCents: 100 });
    const recent = observation({ observedAt: '2026-12-20T03:15:00Z', priceCents: 200 });
    expect(estimateItem(oatsItem, [old, recent], [])).toEqual(
      expect.objectContaining({ cents: 200 }),
    );
    expect(estimateItem(oatsItem, [recent, old], [])).toEqual(
      expect.objectContaining({ cents: 200 }),
    );
  });

  it('keeps different brands and barcodes apart when choosing the latest product', () => {
    const brandA = observation({
      brand: 'Harraways',
      priceCents: 549,
      observedAt: '2026-12-20T03:15:00Z',
    });
    const brandB = observation({
      brand: 'Budget',
      priceCents: 499,
      observedAt: '2026-12-19T03:15:00Z',
    });
    expect(estimateItem(oatsItem, [brandA, brandB], [])).toEqual(
      expect.objectContaining({ cents: 499 }),
    );

    const barcodeA = observation({
      name: 'Milk',
      packSize: 2,
      packUnit: 'l',
      barcode: '9400000000012',
      priceCents: 500,
    });
    const barcodeB = observation({
      name: 'Milk',
      packSize: 2,
      packUnit: 'l',
      barcode: '9400000000029',
      priceCents: 450,
    });
    expect(
      estimateItem({ name: 'Milk', quantity: 1000, unit: 'ml' }, [barcodeA, barcodeB], []),
    ).toEqual(expect.objectContaining({ cents: 450 }));
  });

  it('respects observation validity windows when an asOf date is given', () => {
    const special = observation({
      validFrom: '2026-12-16',
      validTo: '2026-12-22',
      priceCents: 100,
    });
    expect(estimateItem(oatsItem, [special], [])).toEqual(expect.objectContaining({ cents: 100 }));
    for (const asOf of ['2026-12-16', '2026-12-22']) {
      expect(estimateItem(oatsItem, [special], [], { asOf })).toEqual(
        expect.objectContaining({ cents: 100 }),
      );
    }
    for (const asOf of ['2026-12-15', '2026-12-23']) {
      expect(estimateItem(oatsItem, [special], [], { asOf })).toEqual({
        cents: 0,
        basis: 'none',
      });
    }
    const expiredStats = observation({
      origin: 'stats_nz',
      unitPriceCents: 100,
      unitPriceBasis: 'kg',
      validTo: '2026-12-01',
    });
    expect(estimateItem(oatsItem, [expiredStats], [], { asOf: '2026-12-21' })).toEqual({
      cents: 0,
      basis: 'none',
    });
  });

  it('restricts observations to a chosen retailer', () => {
    const newWorld = observation({ retailer: 'new_world', priceCents: 549 });
    const paknsave = observation({ retailer: 'paknsave', priceCents: 499 });
    expect(estimateItem(oatsItem, [newWorld, paknsave], [], { retailer: 'paknsave' })).toEqual(
      expect.objectContaining({ cents: 499, retailer: 'paknsave' }),
    );
    expect(estimateItem(oatsItem, [newWorld, paknsave], [], { retailer: 'woolworths_nz' })).toEqual(
      { cents: 0, basis: 'none' },
    );
  });

  it('applies member pricing only at membership retailers', () => {
    const memberPrice = observation({ memberPriceCents: 400 });
    expect(estimateItem(oatsItem, [memberPrice], [], { memberRetailers: ['new_world'] })).toEqual(
      expect.objectContaining({ cents: 400, basis: 'own_price' }),
    );
    expect(estimateItem(oatsItem, [memberPrice], [], { memberRetailers: ['paknsave'] })).toEqual(
      expect.objectContaining({ cents: 549 }),
    );
    expect(estimateItem(oatsItem, [memberPrice], [])).toEqual(
      expect.objectContaining({ cents: 549 }),
    );
  });

  it('skips observations whose pack unit is missing or incompatible', () => {
    const millilitres = observation({ packSize: 1, packUnit: 'l', priceCents: 100 });
    const unknown = observation({ packSize: 1, packUnit: 'oz', priceCents: 100 });
    expect(estimateItem(oatsItem, [millilitres, unknown, feed], [])).toEqual(
      expect.objectContaining({ cents: 400, basis: 'feed' }),
    );
    expect(estimateItem(oatsItem, [millilitres, unknown], [])).toEqual({
      cents: 0,
      basis: 'none',
    });
  });

  it('refuses loose national average matches that would price the wrong product', () => {
    expect(
      estimateItem(
        { name: 'Milk', quantity: 500, unit: 'ml' },
        [],
        [average('Coconut milk', 100, 'l', '2026-11-25T00:00:00Z')],
      ),
    ).toEqual({ cents: 0, basis: 'none' });
    expect(
      estimateItem(
        { name: 'Tomato', quantity: 2, unit: 'each', grams: 200 },
        [],
        [average('Canned tomato sauce', 371, 'kg', '2026-11-25T00:00:00Z')],
      ),
    ).toEqual({ cents: 0, basis: 'none' });
    expect(
      estimateItem(
        { name: 'Apple', quantity: 1, unit: 'each', grams: 150 },
        [],
        [average('Apple based fruit juice', 350, 'l', '2026-11-25T00:00:00Z')],
      ),
    ).toEqual({ cents: 0, basis: 'none' });
    expect(
      estimateItem(
        { name: 'Water', quantity: 1000, unit: 'ml' },
        [],
        [average('Soft drink', 200, 'l', '2026-11-25T00:00:00Z')],
      ),
    ).toEqual({ cents: 0, basis: 'none' });
  });

  it('filters alias matches by name match confidence', () => {
    const milkAverage = average('Standard homogenised milk', 240, 'l', '2026-11-25T00:00:00Z');
    const milkItem: EstimateItemInput = { name: 'Milk', quantity: 500, unit: 'ml' };
    expect(estimateItem(milkItem, [], [milkAverage])).toEqual(
      expect.objectContaining({ cents: 120, basis: 'national_average' }),
    );
    expect(estimateItem(milkItem, [], [milkAverage], { minConfidence: 0.95 })).toEqual({
      cents: 0,
      basis: 'none',
    });
    expect(estimateItem(milkItem, [], [milkAverage], { minConfidence: 0.5 })).toEqual(
      expect.objectContaining({ cents: 120 }),
    );
  });

  it('prices counted items sold by weight using the item grams', () => {
    const appleAverage = average('Apples', 450, 'kg', '2026-06-01T00:00:00Z');
    expect(
      estimateItem({ name: 'Apple', quantity: 2, unit: 'each', grams: 300 }, [], [appleAverage]),
    ).toEqual({
      cents: 135,
      basis: 'national_average',
      observedAt: appleAverage.observedAt,
    });
    expect(
      estimateItem(
        { name: 'Cucumber', quantity: 1, unit: 'each', grams: 200 },
        [],
        [average('Cucumber', 1200, 'kg')],
      ),
    ).toEqual(expect.objectContaining({ cents: 240, basis: 'national_average' }));
    expect(estimateItem({ name: 'Apple', quantity: 2, unit: 'each' }, [], [appleAverage])).toEqual({
      cents: 0,
      basis: 'none',
    });
  });

  it('prefers newer national averages when the price matches', () => {
    const oldAverage = average('Rolled oats', 300, 'kg', '2026-11-01T00:00:00Z');
    const newAverage = average('Rolled oats', 300, 'kg', '2026-11-25T00:00:00Z');
    expect(estimateItem(oatsItem, [], [oldAverage, newAverage])).toEqual(
      expect.objectContaining({ observedAt: newAverage.observedAt }),
    );
    expect(estimateItem(oatsItem, [], [newAverage, oldAverage])).toEqual(
      expect.objectContaining({ observedAt: newAverage.observedAt }),
    );
    const withoutDate = average('Rolled oats', 300, 'kg');
    expect(estimateItem(oatsItem, [], [withoutDate, newAverage])).toEqual(
      expect.objectContaining({ observedAt: newAverage.observedAt }),
    );
    expect(estimateItem(oatsItem, [], [newAverage, withoutDate])).toEqual(
      expect.objectContaining({ observedAt: newAverage.observedAt }),
    );
    const weakMatch = average('Oats', 100, 'kg');
    const exactMatch = average('Rolled oats', 300, 'kg');
    expect(estimateItem(oatsItem, [], [weakMatch, exactMatch])).toEqual(
      expect.objectContaining({ cents: 150 }),
    );
    expect(estimateItem(oatsItem, [], [exactMatch, weakMatch])).toEqual(
      expect.objectContaining({ cents: 150 }),
    );
  });

  it('rejects invalid item quantities and confidence thresholds', () => {
    expect(() => estimateItem({ ...oatsItem, quantity: 0 }, [], [])).toThrow(RangeError);
    expect(() => estimateItem({ ...oatsItem, quantity: -1 }, [], [])).toThrow(RangeError);
    expect(() => estimateItem({ ...oatsItem, quantity: Number.NaN }, [], [])).toThrow(RangeError);
    expect(() => estimateItem(oatsItem, [], [], { minConfidence: 0 })).toThrow(RangeError);
    expect(() => estimateItem(oatsItem, [], [], { minConfidence: -0.1 })).toThrow(RangeError);
    expect(() => estimateItem(oatsItem, [], [], { minConfidence: 1.1 })).toThrow(RangeError);
    expect(() => estimateItem(oatsItem, [], [], { minConfidence: Number.NaN })).toThrow(RangeError);
  });
});

const listItems: EstimateItemInput[] = [
  { id: '01936c8e-1c2a-7000-8000-000000000301', name: 'Rolled oats', quantity: 500, unit: 'g' },
  { id: '01936c8e-1c2a-7000-8000-000000000302', name: 'Milk', quantity: 1000, unit: 'ml' },
  { id: '01936c8e-1c2a-7000-8000-000000000303', name: 'Bananas', quantity: 6, unit: 'each' },
  { id: '01936c8e-1c2a-7000-8000-000000000304', name: 'Dragonfruit', quantity: 1, unit: 'each' },
];

const listObservations: PriceObservation[] = [
  observation({ retailer: 'new_world', priceCents: 549, origin: 'receipt' }),
  observation({
    id: '01936c8e-1c2a-7000-8000-000000000205',
    retailer: 'paknsave',
    priceCents: 499,
    origin: 'manual',
    observedAt: '2026-12-19T03:15:00Z',
  }),
  observation({
    id: '01936c8e-1c2a-7000-8000-000000000206',
    name: 'Milk',
    retailer: 'paknsave',
    packSize: 2,
    packUnit: 'l',
    priceCents: 450,
    origin: 'feed',
  }),
  observation({
    id: '01936c8e-1c2a-7000-8000-000000000207',
    name: 'Milk',
    retailer: 'new_world',
    packSize: 2,
    packUnit: 'l',
    priceCents: 520,
    origin: 'feed',
  }),
  observation({
    id: '01936c8e-1c2a-7000-8000-000000000208',
    name: 'Bananas',
    retailer: 'new_world',
    packSize: 1,
    packUnit: 'each',
    priceCents: 40,
    unitPriceCents: 40,
    unitPriceBasis: 'each',
    origin: 'manual',
  }),
];

const listAverages: NationalAveragePrice[] = [
  average('Rolled oats', 300, 'kg', '2026-11-25T00:00:00Z'),
  average('Milk', 250, 'l', '2026-11-25T00:00:00Z'),
  average('Bananas', 50, 'each', '2026-11-25T00:00:00Z'),
];

describe('estimateList', () => {
  it('estimates each item and totals the list for every retailer', () => {
    const result = estimateList(listItems, listObservations, listAverages);
    expect(result.items).toEqual([
      {
        itemId: listItems[0]?.id,
        name: 'Rolled oats',
        quantity: 500,
        unit: 'g',
        estimate: {
          cents: 499,
          basis: 'own_price',
          retailer: 'paknsave',
          observedAt: '2026-12-19T03:15:00Z',
        },
      },
      {
        itemId: listItems[1]?.id,
        name: 'Milk',
        quantity: 1000,
        unit: 'ml',
        estimate: {
          cents: 450,
          basis: 'feed',
          retailer: 'paknsave',
          observedAt: '2026-12-20T03:15:00Z',
        },
      },
      {
        itemId: listItems[2]?.id,
        name: 'Bananas',
        quantity: 6,
        unit: 'each',
        estimate: {
          cents: 240,
          basis: 'own_price',
          retailer: 'new_world',
          observedAt: '2026-12-20T03:15:00Z',
        },
      },
      {
        itemId: listItems[3]?.id,
        name: 'Dragonfruit',
        quantity: 1,
        unit: 'each',
        estimate: { cents: 0, basis: 'none' },
      },
    ]);
    expect(result.retailers.map((entry) => entry.retailer)).toEqual([...RETAILERS]);

    const newWorld = result.retailers.find((entry) => entry.retailer === 'new_world');
    expect(newWorld).toMatchObject({
      retailer: 'new_world',
      totalCents: 1309,
      pricedCount: 3,
      estimatedCount: 0,
      noPriceCount: 1,
      counts: { ownPrice: 2, feed: 1, nationalAverage: 0, none: 1 },
    });
    expect(newWorld?.items).toHaveLength(4);

    const paknsave = result.retailers.find((entry) => entry.retailer === 'paknsave');
    expect(paknsave).toMatchObject({
      retailer: 'paknsave',
      totalCents: 1249,
      pricedCount: 3,
      estimatedCount: 1,
      noPriceCount: 1,
      counts: { ownPrice: 1, feed: 1, nationalAverage: 1, none: 1 },
    });

    const woolworths = result.retailers.find((entry) => entry.retailer === 'woolworths_nz');
    expect(woolworths).toMatchObject({
      totalCents: 700,
      pricedCount: 3,
      estimatedCount: 3,
      noPriceCount: 1,
      counts: { ownPrice: 0, feed: 0, nationalAverage: 3, none: 1 },
    });
  });

  it('accepts a GroceryList and returns the same estimates', () => {
    const groceryItems: GroceryItem[] = listItems.map((item) => ({
      id: item.id ?? '01936c8e-1c2a-7000-8000-000000000399',
      name: item.name,
      quantity: item.quantity,
      unit: item.unit,
      aisle: 'pantry',
      checked: false,
      fromRecipeIds: [],
      version: 1,
    }));
    const list: GroceryList = {
      id: '01936c8e-1c2a-7000-8000-000000000310',
      userId: '01936c8e-1c2a-7000-8000-000000000311',
      title: 'Week of 21/12/2026',
      items: groceryItems,
    };
    const fromList = estimateList(list, listObservations, listAverages, {
      retailers: ['new_world'],
    });
    expect(fromList.items).toEqual(estimateList(listItems, listObservations, listAverages).items);
    expect(fromList.retailers).toHaveLength(1);
    expect(fromList.retailers[0]).toMatchObject({
      retailer: 'new_world',
      totalCents: 1309,
    });
  });

  it('restricts top-level items and totals to a chosen retailer', () => {
    const result = estimateList(listItems, listObservations, listAverages, {
      retailer: 'paknsave',
    });
    expect(result.items.map((item) => item.estimate)).toEqual([
      expect.objectContaining({ cents: 499, basis: 'own_price', retailer: 'paknsave' }),
      expect.objectContaining({ cents: 450, basis: 'feed', retailer: 'paknsave' }),
      expect.objectContaining({ cents: 300, basis: 'national_average' }),
      { cents: 0, basis: 'none' },
    ]);
    expect(result.retailers).toHaveLength(1);
    expect(result.retailers[0]).toMatchObject({
      retailer: 'paknsave',
      totalCents: 1249,
      estimatedCount: 1,
    });
  });

  it('totals only requested retailers, deduplicating and allowing an empty choice', () => {
    const selected = estimateList(listItems, listObservations, listAverages, {
      retailers: ['new_world', 'woolworths_nz', 'new_world'],
    });
    expect(selected.retailers.map((entry) => entry.retailer)).toEqual([
      'new_world',
      'woolworths_nz',
    ]);
    expect(selected.retailers.map((entry) => entry.totalCents)).toEqual([1309, 700]);
    expect(
      estimateList(listItems, listObservations, listAverages, { retailers: [] }).retailers,
    ).toEqual([]);
  });

  it('handles an empty list', () => {
    expect(estimateList([], [], [])).toEqual({
      items: [],
      retailers: RETAILERS.map((retailer) => ({
        retailer,
        totalCents: 0,
        pricedCount: 0,
        estimatedCount: 0,
        noPriceCount: 0,
        counts: { ownPrice: 0, feed: 0, nationalAverage: 0, none: 0 },
        items: [],
      })),
    });
  });
});

describe('estimateAgeDays', () => {
  it('returns whole days between the observation and the reference time', () => {
    const estimate = {
      cents: 450,
      basis: 'own_price' as const,
      observedAt: '2026-12-12T10:30:00Z',
    };
    expect(estimateAgeDays(estimate, '2026-12-21T10:30:00Z')).toBe(9);
    expect(estimateAgeDays(estimate, '2026-12-21T10:29:59Z')).toBe(8);
    expect(estimateAgeDays(estimate, '2026-12-01T00:00:00Z')).toBe(0);
  });

  it('returns undefined without an observation time and rejects bad dates', () => {
    expect(estimateAgeDays({ cents: 0, basis: 'none' }, '2026-12-21T00:00:00Z')).toBeUndefined();
    const estimate = {
      cents: 450,
      basis: 'own_price' as const,
      observedAt: '2026-12-12T10:30:00Z',
    };
    expect(() => estimateAgeDays(estimate, 'not-a-date')).toThrow(RangeError);
    expect(() =>
      estimateAgeDays({ ...estimate, observedAt: 'not-a-date' }, '2026-12-21T00:00:00Z'),
    ).toThrow(RangeError);
  });
});
