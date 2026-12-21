import type { Retailer } from '../schemas/grocery.js';

/**
 * Display and hand-off details for each NZ retailer in the `Retailer` enum.
 * Search links follow the patterns in docs/research/nz-grocery-data.md §4,
 * including the verified rows added there for FreshChoice, SuperValue, The
 * Warehouse and Costco NZ. Retailers without a public product search have no
 * template.
 */
export interface RetailerInfo {
  id: Retailer;
  displayName: string;
  /** Whether the retailer has member-only or loyalty prices. */
  hasMemberPricing: boolean;
  /** Search URL template with a `{query}` placeholder, or null when none exists. */
  searchUrlTemplate: string | null;
}

export const RETAILER_INFO: Readonly<Record<Retailer, RetailerInfo>> = {
  woolworths_nz: {
    id: 'woolworths_nz',
    displayName: 'Woolworths NZ',
    hasMemberPricing: true,
    searchUrlTemplate: 'https://www.woolworths.co.nz/shop/searchproducts?search={query}',
  },
  new_world: {
    id: 'new_world',
    displayName: 'New World',
    hasMemberPricing: true,
    searchUrlTemplate: 'https://www.newworld.co.nz/shop/search?pg=1&q={query}',
  },
  paknsave: {
    id: 'paknsave',
    displayName: "PAK'nSAVE",
    hasMemberPricing: false,
    searchUrlTemplate: 'https://www.paknsave.co.nz/shop/search?pg=1&q={query}',
  },
  four_square: {
    id: 'four_square',
    displayName: 'Four Square',
    // Club+ member pricing; the site has no public product search page.
    hasMemberPricing: true,
    searchUrlTemplate: null,
  },
  freshchoice: {
    id: 'freshchoice',
    displayName: 'FreshChoice',
    // Everyday Rewards member pricing.
    hasMemberPricing: true,
    searchUrlTemplate: 'https://www.freshchoice.co.nz/search/SearchForm/?Search={query}',
  },
  supervalue: {
    id: 'supervalue',
    displayName: 'SuperValue',
    // Everyday Rewards member pricing.
    hasMemberPricing: true,
    searchUrlTemplate: 'https://www.supervalue.co.nz/search/SearchForm/?Search={query}',
  },
  the_warehouse: {
    id: 'the_warehouse',
    displayName: 'The Warehouse',
    // Club member prices.
    hasMemberPricing: true,
    searchUrlTemplate: 'https://www.thewarehouse.co.nz/search?q={query}',
  },
  costco_nz: {
    id: 'costco_nz',
    displayName: 'Costco NZ',
    // Membership warehouse: prices are for members.
    hasMemberPricing: true,
    searchUrlTemplate: 'https://www.costco.co.nz/search/?text={query}',
  },
  other: {
    id: 'other',
    displayName: 'Other',
    hasMemberPricing: false,
    searchUrlTemplate: null,
  },
};

/** Look up display and link details for a retailer. */
export function retailerInfo(retailer: Retailer): RetailerInfo {
  return RETAILER_INFO[retailer];
}

function normaliseItemName(itemName: string): string {
  return itemName.trim().replace(/\s+/g, ' ');
}

/**
 * Build a retailer's item search link with the item name safely URL-encoded.
 * Returns null for retailers with no public search page. Throws when the item
 * name is empty, since there is nothing to search for.
 */
export function buildSearchLink(retailer: Retailer, itemName: string): string | null {
  const query = normaliseItemName(itemName);
  if (query === '') {
    throw new RangeError('Item name must not be empty');
  }
  const template = RETAILER_INFO[retailer].searchUrlTemplate;
  if (template === null) {
    return null;
  }
  return template.replace('{query}', encodeURIComponent(query));
}
