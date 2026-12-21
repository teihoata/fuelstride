import type { PriceObservation, Retailer } from '../schemas/grocery.js';
import type { QuantityUnit } from '../schemas/primitives.js';

export interface PriceFeedQuery {
  /** Ingredient or item name to search for. */
  name: string;
  brand?: string;
  barcode?: string;
  quantity?: number;
  unit?: QuantityUnit;
  retailer?: Retailer;
  storeName?: string;
}

export interface PriceFeedResult {
  observations: readonly PriceObservation[];
  fetchedAt: string;
}

/**
 * Port for a licensed grocery price feed, if the operator configures one.
 * Fuelstride has no scraping and no bundled implementation of this interface;
 * any licensed feed returns normalised `PriceObservation` records with
 * `origin: 'feed'` for the estimate engine to use after the user's own price
 * book.
 */
export interface PriceFeed {
  readonly id: string;
  readonly displayName: string;
  readonly retailers: readonly Retailer[];
  search(query: PriceFeedQuery): Promise<PriceFeedResult>;
}
