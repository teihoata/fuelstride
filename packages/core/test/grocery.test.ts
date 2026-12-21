import { describe, expect, it } from 'vitest';

import {
  AISLES,
  AisleSchema,
  GroceryItemSchema,
  GroceryListSchema,
  PantryItemSchema,
  PRICE_ESTIMATE_BASES,
  PRICE_ORIGINS,
  PriceEstimateBasisSchema,
  PriceEstimateSchema,
  PriceObservationSchema,
  PriceOriginSchema,
  RETAILERS,
  RetailerSchema,
  UNIT_PRICE_BASES,
  UnitPriceBasisSchema,
} from '../src/schemas/grocery.js';
import {
  groceryItemExample,
  groceryListExample,
  pantryItemExample,
  priceEstimateExample,
  priceObservationExample,
} from '../src/examples/grocery.js';
import { accepts, rejects } from './helpers.js';

describe('grocery enums', () => {
  it('exports the documented values as arrays', () => {
    expect([...RETAILERS]).toEqual([
      'woolworths_nz',
      'new_world',
      'paknsave',
      'four_square',
      'freshchoice',
      'supervalue',
      'the_warehouse',
      'costco_nz',
      'other',
    ]);
    expect([...AISLES]).toEqual([
      'produce',
      'bakery',
      'meat_seafood',
      'dairy_eggs',
      'chilled',
      'frozen',
      'pantry',
      'drinks',
      'health',
      'household',
      'other',
    ]);
    expect([...UNIT_PRICE_BASES]).toEqual(['kg', '100g', 'l', '100ml', 'each']);
    expect([...PRICE_ORIGINS]).toEqual(['receipt', 'manual', 'stats_nz', 'feed']);
    expect([...PRICE_ESTIMATE_BASES]).toEqual(['own_price', 'national_average', 'feed', 'none']);
  });

  it('accepts every listed value and rejects unknown values', () => {
    for (const value of RETAILERS) accepts(RetailerSchema, value);
    rejects(RetailerSchema, 'countdown');
    for (const value of AISLES) accepts(AisleSchema, value);
    rejects(AisleSchema, 'toys');
    for (const value of UNIT_PRICE_BASES) accepts(UnitPriceBasisSchema, value);
    rejects(UnitPriceBasisSchema, 'lb');
    for (const value of PRICE_ORIGINS) accepts(PriceOriginSchema, value);
    rejects(PriceOriginSchema, 'scraped');
    for (const value of PRICE_ESTIMATE_BASES) accepts(PriceEstimateBasisSchema, value);
    rejects(PriceEstimateBasisSchema, 'guess');
  });
});

describe('PriceEstimateSchema', () => {
  it('accepts the example and a no-price estimate', () => {
    accepts(PriceEstimateSchema, priceEstimateExample);
    accepts(PriceEstimateSchema, { cents: 0, basis: 'none' });
  });

  it('rejects bad cents, basis and retailer', () => {
    rejects(PriceEstimateSchema, { ...priceEstimateExample, cents: -1 });
    rejects(PriceEstimateSchema, { ...priceEstimateExample, cents: 1.5 });
    rejects(PriceEstimateSchema, { ...priceEstimateExample, basis: 'guess' });
    rejects(PriceEstimateSchema, { ...priceEstimateExample, retailer: 'countdown' });
    rejects(PriceEstimateSchema, { ...priceEstimateExample, observedAt: '2026-12-12' });
    rejects(PriceEstimateSchema, { ...priceEstimateExample, extra: true });
  });
});

describe('GroceryItemSchema', () => {
  it('accepts the example and a minimal item', () => {
    accepts(GroceryItemSchema, groceryItemExample);
    accepts(GroceryItemSchema, {
      id: groceryItemExample.id,
      name: 'Milk',
      quantity: 2,
      unit: 'ml',
      aisle: 'dairy_eggs',
      checked: true,
      fromRecipeIds: [],
      version: 1,
    });
  });

  it('rejects bad quantities, units, aisles and recipe ids', () => {
    rejects(GroceryItemSchema, { ...groceryItemExample, quantity: 0 });
    rejects(GroceryItemSchema, { ...groceryItemExample, quantity: -1 });
    rejects(GroceryItemSchema, { ...groceryItemExample, unit: 'oz' });
    rejects(GroceryItemSchema, { ...groceryItemExample, aisle: 'toys' });
    rejects(GroceryItemSchema, { ...groceryItemExample, grams: -1 });
    rejects(GroceryItemSchema, { ...groceryItemExample, checked: 'no' });
    rejects(GroceryItemSchema, {
      ...groceryItemExample,
      fromRecipeIds: ['550e8400-e29b-41d4-a716-446655440000'],
    });
    rejects(GroceryItemSchema, {
      ...groceryItemExample,
      estimate: { ...priceEstimateExample, cents: -1 },
    });
    rejects(GroceryItemSchema, { ...groceryItemExample, name: '' });
    rejects(GroceryItemSchema, { ...groceryItemExample, extra: true });
  });
});

describe('GroceryListSchema', () => {
  it('accepts the example and an empty list', () => {
    accepts(GroceryListSchema, groceryListExample);
    accepts(GroceryListSchema, {
      id: groceryListExample.id,
      userId: groceryListExample.userId,
      title: 'Empty list',
      items: [],
    });
  });

  it('rejects bad retailers, ids and items', () => {
    rejects(GroceryListSchema, { ...groceryListExample, retailer: 'countdown' });
    rejects(GroceryListSchema, { ...groceryListExample, mealPlanId: 'not-a-uuid' });
    rejects(GroceryListSchema, { ...groceryListExample, title: '' });
    rejects(GroceryListSchema, { ...groceryListExample, items: [{ name: 'Bad' }] });
    rejects(GroceryListSchema, { id: groceryListExample.id, userId: groceryListExample.userId });
    rejects(GroceryListSchema, { ...groceryListExample, extra: true });
  });
});

describe('PantryItemSchema', () => {
  it('accepts the example and a zero quantity', () => {
    accepts(PantryItemSchema, pantryItemExample);
    accepts(PantryItemSchema, { ...pantryItemExample, quantity: 0, expiresOn: undefined });
  });

  it('rejects negative quantities, bad dates and units', () => {
    rejects(PantryItemSchema, { ...pantryItemExample, quantity: -1 });
    rejects(PantryItemSchema, { ...pantryItemExample, unit: 'oz' });
    rejects(PantryItemSchema, { ...pantryItemExample, expiresOn: '2027-02-29' });
    rejects(PantryItemSchema, { ...pantryItemExample, name: '' });
    rejects(PantryItemSchema, { ...pantryItemExample, extra: true });
  });
});

describe('PriceObservationSchema', () => {
  const minimalObservation = {
    id: '01936c8e-1c2a-7000-8000-000000000024',
    name: 'Bananas',
    retailer: 'paknsave',
    packSize: 1,
    packUnit: 'kg',
    priceCents: 299,
    unitPriceCents: 299,
    unitPriceBasis: 'kg',
    isSpecial: false,
    observedAt: '2026-12-20T03:15:00Z',
    origin: 'manual',
  };

  it('accepts the example and partial validity windows', () => {
    accepts(PriceObservationSchema, priceObservationExample);
    accepts(PriceObservationSchema, minimalObservation);
    accepts(PriceObservationSchema, { ...minimalObservation, validFrom: '2026-12-16' });
    accepts(PriceObservationSchema, { ...minimalObservation, validTo: '2026-12-22' });
    accepts(PriceObservationSchema, {
      ...minimalObservation,
      validFrom: '2026-12-16',
      validTo: '2026-12-16',
    });
  });

  it('rejects inverted validity dates, bad prices and bad enums', () => {
    rejects(PriceObservationSchema, {
      ...minimalObservation,
      validFrom: '2026-12-23',
      validTo: '2026-12-22',
    });
    rejects(PriceObservationSchema, { ...minimalObservation, packSize: 0 });
    rejects(PriceObservationSchema, { ...minimalObservation, priceCents: -1 });
    rejects(PriceObservationSchema, { ...minimalObservation, unitPriceCents: 1.5 });
    rejects(PriceObservationSchema, { ...minimalObservation, memberPriceCents: -1 });
    rejects(PriceObservationSchema, { ...minimalObservation, retailer: 'countdown' });
    rejects(PriceObservationSchema, { ...minimalObservation, unitPriceBasis: 'lb' });
    rejects(PriceObservationSchema, { ...minimalObservation, origin: 'scraped' });
    rejects(PriceObservationSchema, { ...minimalObservation, validFrom: '2026-02-29' });
    rejects(PriceObservationSchema, { ...minimalObservation, observedAt: '2026-12-20' });
    rejects(PriceObservationSchema, {
      ...minimalObservation,
      multiBuy: { quantity: 1, totalCents: 500 },
    });
    rejects(PriceObservationSchema, {
      ...minimalObservation,
      multiBuy: { quantity: 1.5, totalCents: 500 },
    });
    rejects(PriceObservationSchema, {
      ...minimalObservation,
      multiBuy: { quantity: 2, totalCents: -1 },
    });
    rejects(PriceObservationSchema, { ...minimalObservation, extra: true });
  });
});
