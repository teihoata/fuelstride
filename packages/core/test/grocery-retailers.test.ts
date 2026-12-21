import { describe, expect, it } from 'vitest';

import { buildSearchLink, RETAILER_INFO, retailerInfo } from '../src/grocery/retailers.js';
import type { Retailer } from '../src/schemas/grocery.js';
import { RETAILERS } from '../src/schemas/grocery.js';

describe('retailer table', () => {
  const expected: Record<
    Retailer,
    { displayName: string; hasMemberPricing: boolean; searchUrlTemplate: string | null }
  > = {
    woolworths_nz: {
      displayName: 'Woolworths NZ',
      hasMemberPricing: true,
      searchUrlTemplate: 'https://www.woolworths.co.nz/shop/searchproducts?search={query}',
    },
    new_world: {
      displayName: 'New World',
      hasMemberPricing: true,
      searchUrlTemplate: 'https://www.newworld.co.nz/shop/search?pg=1&q={query}',
    },
    paknsave: {
      displayName: "PAK'nSAVE",
      hasMemberPricing: false,
      searchUrlTemplate: 'https://www.paknsave.co.nz/shop/search?pg=1&q={query}',
    },
    four_square: {
      displayName: 'Four Square',
      hasMemberPricing: true,
      searchUrlTemplate: null,
    },
    freshchoice: {
      displayName: 'FreshChoice',
      hasMemberPricing: true,
      searchUrlTemplate: 'https://www.freshchoice.co.nz/search/SearchForm/?Search={query}',
    },
    supervalue: {
      displayName: 'SuperValue',
      hasMemberPricing: true,
      searchUrlTemplate: 'https://www.supervalue.co.nz/search/SearchForm/?Search={query}',
    },
    the_warehouse: {
      displayName: 'The Warehouse',
      hasMemberPricing: true,
      searchUrlTemplate: 'https://www.thewarehouse.co.nz/search?q={query}',
    },
    costco_nz: {
      displayName: 'Costco NZ',
      hasMemberPricing: true,
      searchUrlTemplate: 'https://www.costco.co.nz/search/?text={query}',
    },
    other: {
      displayName: 'Other',
      hasMemberPricing: false,
      searchUrlTemplate: null,
    },
  };

  for (const retailer of RETAILERS) {
    it(`has the documented row for ${retailer}`, () => {
      expect(RETAILER_INFO[retailer]).toEqual({ id: retailer, ...expected[retailer] });
      expect(retailerInfo(retailer)).toBe(RETAILER_INFO[retailer]);
      const template = RETAILER_INFO[retailer].searchUrlTemplate;
      if (template !== null) {
        expect(template).toContain('{query}');
      }
    });
  }
});

describe('buildSearchLink', () => {
  const links: [Retailer, string][] = [
    ['woolworths_nz', 'https://www.woolworths.co.nz/shop/searchproducts?search=milk'],
    ['new_world', 'https://www.newworld.co.nz/shop/search?pg=1&q=milk'],
    ['paknsave', 'https://www.paknsave.co.nz/shop/search?pg=1&q=milk'],
    ['freshchoice', 'https://www.freshchoice.co.nz/search/SearchForm/?Search=milk'],
    ['supervalue', 'https://www.supervalue.co.nz/search/SearchForm/?Search=milk'],
    ['the_warehouse', 'https://www.thewarehouse.co.nz/search?q=milk'],
    ['costco_nz', 'https://www.costco.co.nz/search/?text=milk'],
  ];

  for (const [retailer, expected] of links) {
    it(`builds the search link for ${retailer}`, () => {
      expect(buildSearchLink(retailer, 'milk')).toBe(expected);
    });
  }

  it('returns null for retailers without a public search page', () => {
    expect(buildSearchLink('four_square', 'milk')).toBeNull();
    expect(buildSearchLink('other', 'milk')).toBeNull();
  });

  it('encodes item names safely and normalises whitespace', () => {
    expect(buildSearchLink('paknsave', '  chicken & leek   1kg/2? ')).toBe(
      'https://www.paknsave.co.nz/shop/search?pg=1&q=chicken%20%26%20leek%201kg%2F2%3F',
    );
    expect(buildSearchLink('new_world', 'kūmara #1 + 100%')).toBe(
      'https://www.newworld.co.nz/shop/search?pg=1&q=k%C5%ABmara%20%231%20%2B%20100%25',
    );
  });

  it('rejects an empty item name', () => {
    expect(() => buildSearchLink('paknsave', '')).toThrow(RangeError);
    expect(() => buildSearchLink('paknsave', '   ')).toThrow(RangeError);
  });
});
