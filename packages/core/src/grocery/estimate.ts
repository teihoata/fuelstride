import type {
  GroceryList,
  PriceEstimate,
  PriceObservation,
  Retailer,
  UnitPriceBasis,
} from '../schemas/grocery.js';
import { RETAILERS } from '../schemas/grocery.js';
import type { QuantityUnit } from '../schemas/primitives.js';
import {
  DEFAULT_MATCH_CONFIDENCE,
  matchName,
  matchNationalAverageName,
  normalizeNameTokens,
} from './matching.js';
import type { BestPrice } from './pricing.js';
import { bestPriceForQuantity, parsePackQuantity } from './pricing.js';
import type { CanonicalQuantity } from './units.js';
import { roundUpToBuyingQuantity, toCanonical } from './units.js';

/** A Stats NZ national average price, stored per a standard unit pricing basis. */
export interface NationalAveragePrice {
  name: string;
  unitPriceCents: number;
  unitPriceBasis: UnitPriceBasis;
  observedAt?: string;
}

export interface EstimateOptions {
  /** Retailers where the person holds membership pricing. */
  memberRetailers?: readonly Retailer[];
  /** Restrict own-price and feed observations to this retailer. */
  retailer?: Retailer;
  /** Local date `YYYY-MM-DD` used to check observation validity windows. */
  asOf?: string;
  /**
   * Minimum name match confidence, greater than 0 and at most 1. Default 0.5. National average
   * matches are 1 for the same normalised name and 0.9 for an explicit alias.
   */
  minConfidence?: number;
  /** Retailers to total in `estimateList`; defaults to every retailer. */
  retailers?: readonly Retailer[];
}

export interface EstimateItemInput {
  id?: string;
  name: string;
  quantity: number;
  unit: QuantityUnit;
  /** What the quantity weighs, for something counted but sold by weight. */
  grams?: number;
}

export interface EstimatedItem {
  itemId?: string;
  name: string;
  quantity: number;
  unit: QuantityUnit;
  estimate: PriceEstimate;
}

export interface EstimateCounts {
  ownPrice: number;
  feed: number;
  nationalAverage: number;
  none: number;
}

export interface RetailerEstimate {
  retailer: Retailer;
  /** Sum of priced items in cents; items without a price add zero. */
  totalCents: number;
  pricedCount: number;
  /** Items priced from the national average rather than a price or feed. */
  estimatedCount: number;
  noPriceCount: number;
  counts: EstimateCounts;
  items: EstimatedItem[];
}

export interface EstimateListResult {
  items: EstimatedItem[];
  retailers: RetailerEstimate[];
}

interface ScoredObservation {
  observation: PriceObservation;
  best: BestPrice;
  confidence: number;
}

interface CandidateObservation {
  observation: PriceObservation;
  pack: CanonicalQuantity;
  confidence: number;
}

function productKey(candidate: CandidateObservation): string {
  const observation = candidate.observation;
  const identity =
    observation.barcode === undefined
      ? `name:${normalizeNameTokens(observation.name, observation.brand).sort().join(' ')}|brand:${
          observation.brand === undefined ? '' : normalizeNameTokens(observation.brand).join(' ')
        }`
      : `barcode:${observation.barcode}`;
  return `${identity}|${candidate.pack.unit}|${String(candidate.pack.quantity)}|${observation.retailer}`;
}

function observationIsValidOn(observation: PriceObservation, asOf: string | undefined): boolean {
  if (asOf === undefined) {
    return true;
  }
  if (observation.validFrom !== undefined && asOf < observation.validFrom) {
    return false;
  }
  if (observation.validTo !== undefined && asOf > observation.validTo) {
    return false;
  }
  return true;
}

function compatiblePack(
  observation: PriceObservation,
  required: CanonicalQuantity,
): CanonicalQuantity | undefined {
  let pack: CanonicalQuantity;
  try {
    pack = parsePackQuantity(observation.packSize, observation.packUnit);
  } catch {
    return undefined;
  }
  return pack.dimension === required.dimension ? pack : undefined;
}

function preferObservation(candidate: ScoredObservation, current: ScoredObservation): boolean {
  if (candidate.confidence !== current.confidence) {
    return candidate.confidence > current.confidence;
  }
  if (candidate.best.totalCents !== current.best.totalCents) {
    return candidate.best.totalCents < current.best.totalCents;
  }
  if (candidate.best.packs !== current.best.packs) {
    return candidate.best.packs < current.best.packs;
  }
  return Date.parse(candidate.observation.observedAt) > Date.parse(current.observation.observedAt);
}

function selectPriceObservation(
  item: EstimateItemInput,
  required: CanonicalQuantity,
  observations: readonly PriceObservation[],
  acceptOrigin: (observation: PriceObservation) => boolean,
  options: EstimateOptions,
  minConfidence: number,
): ScoredObservation | undefined {
  const matching: CandidateObservation[] = [];
  for (const observation of observations) {
    if (!acceptOrigin(observation)) {
      continue;
    }
    if (options.retailer !== undefined && observation.retailer !== options.retailer) {
      continue;
    }
    if (!observationIsValidOn(observation, options.asOf)) {
      continue;
    }
    const pack = compatiblePack(observation, required);
    if (pack === undefined) {
      continue;
    }
    const confidence = matchName(item.name, {
      name: observation.name,
      brand: observation.brand,
    }).confidence;
    if (confidence < minConfidence) {
      continue;
    }
    matching.push({ observation, pack, confidence });
  }

  const latestPerProduct = new Map<string, CandidateObservation>();
  for (const candidate of matching) {
    const key = productKey(candidate);
    const existing = latestPerProduct.get(key);
    if (
      existing === undefined ||
      Date.parse(candidate.observation.observedAt) > Date.parse(existing.observation.observedAt)
    ) {
      latestPerProduct.set(key, candidate);
    }
  }

  let best: ScoredObservation | undefined;
  for (const candidate of latestPerProduct.values()) {
    const priced = bestPriceForQuantity(
      candidate.observation,
      { quantity: item.quantity, unit: item.unit },
      { member: options.memberRetailers?.includes(candidate.observation.retailer) === true },
    );
    const scored: ScoredObservation = {
      observation: candidate.observation,
      best: priced,
      confidence: candidate.confidence,
    };
    if (best === undefined || preferObservation(scored, best)) {
      best = scored;
    }
  }
  return best;
}

interface AverageCandidate {
  name: string;
  unitPriceCents: number;
  unitPriceBasis: UnitPriceBasis;
  observedAt?: string;
}

function averageCostCents(
  average: AverageCandidate,
  required: CanonicalQuantity,
): number | undefined {
  switch (average.unitPriceBasis) {
    case 'kg':
    case '100g': {
      if (required.dimension !== 'mass') {
        return undefined;
      }
      const units =
        average.unitPriceBasis === 'kg' ? required.quantity / 1000 : required.quantity / 100;
      return Math.round(average.unitPriceCents * units);
    }
    case 'l':
    case '100ml': {
      if (required.dimension !== 'volume') {
        return undefined;
      }
      const units =
        average.unitPriceBasis === 'l' ? required.quantity / 1000 : required.quantity / 100;
      return Math.round(average.unitPriceCents * units);
    }
    case 'each': {
      if (required.dimension !== 'count') {
        return undefined;
      }
      return Math.round(average.unitPriceCents * required.quantity);
    }
  }
}

interface ScoredAverage {
  cents: number;
  observedAt?: string;
  confidence: number;
}

function preferAverage(candidate: ScoredAverage, current: ScoredAverage): boolean {
  if (candidate.confidence !== current.confidence) {
    return candidate.confidence > current.confidence;
  }
  if (candidate.cents !== current.cents) {
    return candidate.cents < current.cents;
  }
  const candidateTime = candidate.observedAt === undefined ? 0 : Date.parse(candidate.observedAt);
  const currentTime = current.observedAt === undefined ? 0 : Date.parse(current.observedAt);
  return candidateTime > currentTime;
}

function estimateFromAverages(
  item: EstimateItemInput,
  required: CanonicalQuantity,
  observations: readonly PriceObservation[],
  averages: readonly NationalAveragePrice[],
  options: EstimateOptions,
  minConfidence: number,
): PriceEstimate | undefined {
  const candidates: AverageCandidate[] = averages.map((average) => ({
    name: average.name,
    unitPriceCents: average.unitPriceCents,
    unitPriceBasis: average.unitPriceBasis,
    ...(average.observedAt === undefined ? {} : { observedAt: average.observedAt }),
  }));
  for (const observation of observations) {
    if (observation.origin !== 'stats_nz') {
      continue;
    }
    if (!observationIsValidOn(observation, options.asOf)) {
      continue;
    }
    candidates.push({
      name: observation.name,
      unitPriceCents: observation.unitPriceCents,
      unitPriceBasis: observation.unitPriceBasis,
      observedAt: observation.observedAt,
    });
  }

  let best: ScoredAverage | undefined;
  for (const candidate of candidates) {
    // National averages use exact normalised names or explicit aliases only; a loose fuzzy match
    // could price tomatoes from tomato sauce or water from soft drink.
    const match = matchNationalAverageName(item.name, candidate.name);
    if (match === undefined || match.confidence < minConfidence) {
      continue;
    }
    const { confidence } = match;
    const cents = averageCostCents(candidate, required);
    if (cents === undefined) {
      continue;
    }
    const scored: ScoredAverage = {
      cents,
      ...(candidate.observedAt === undefined ? {} : { observedAt: candidate.observedAt }),
      confidence,
    };
    if (best === undefined || preferAverage(scored, best)) {
      best = scored;
    }
  }
  if (best === undefined) {
    return undefined;
  }
  return {
    cents: best.cents,
    basis: 'national_average',
    ...(best.observedAt === undefined ? {} : { observedAt: best.observedAt }),
  };
}

/**
 * Estimate the price of one item for the quantity needed. Priority is the
 * person's own price book (receipt or manual observations), then a licensed
 * feed, then the Stats NZ national average, and finally a `none` estimate
 * with zero cents. Each estimate records its basis, retailer when one is
 * known, and observation or publication time.
 */
export function estimateItem(
  item: EstimateItemInput,
  observations: readonly PriceObservation[],
  averages: readonly NationalAveragePrice[],
  options: EstimateOptions = {},
): PriceEstimate {
  const loose = item.unit !== 'each';
  const asListed = estimateAsAsked(item, observations, averages, options, loose);
  if (asListed.basis === 'own_price' || asListed.basis === 'feed') return asListed;
  if (item.unit === 'g' || item.grams === undefined || item.grams <= 0) return asListed;
  // Bananas are listed by the number and paprika by the spoon, but both are sold by weight.
  const byWeight = estimateAsAsked(
    { ...item, quantity: item.grams, unit: 'g' },
    observations,
    averages,
    options,
    loose,
  );
  // A shop's price by weight beats a national average in the listed unit.
  const better =
    asListed.basis === 'none' || byWeight.basis === 'own_price' || byWeight.basis === 'feed';
  return better && byWeight.basis !== 'none' ? byWeight : asListed;
}

function estimateAsAsked(
  item: EstimateItemInput,
  observations: readonly PriceObservation[],
  averages: readonly NationalAveragePrice[],
  options: EstimateOptions,
  loose: boolean,
): PriceEstimate {
  if (!Number.isFinite(item.quantity) || item.quantity <= 0) {
    throw new RangeError('Item quantity must be a finite number greater than zero');
  }
  const minConfidence = options.minConfidence ?? DEFAULT_MATCH_CONFIDENCE;
  if (!(minConfidence > 0 && minConfidence <= 1)) {
    throw new RangeError('minConfidence must be greater than 0 and at most 1');
  }
  const required = toCanonical(item.quantity, item.unit);

  const own = selectPriceObservation(
    item,
    required,
    observations,
    (observation) => observation.origin === 'receipt' || observation.origin === 'manual',
    options,
    minConfidence,
  );
  if (own !== undefined) {
    return {
      cents: own.best.totalCents,
      basis: 'own_price',
      observedAt: own.observation.observedAt,
      retailer: own.observation.retailer,
    };
  }

  const feed = selectPriceObservation(
    item,
    required,
    observations,
    (observation) => observation.origin === 'feed',
    options,
    minConfidence,
  );
  if (feed !== undefined) {
    return {
      cents: feed.best.totalCents,
      basis: 'feed',
      observedAt: feed.observation.observedAt,
      retailer: feed.observation.retailer,
    };
  }

  // A shop sells no spoonfuls: a national average covers at least a buying quantity.
  const average = estimateFromAverages(
    item,
    loose
      ? { ...required, quantity: roundUpToBuyingQuantity(required.quantity, required.unit) }
      : required,
    observations,
    averages,
    options,
    minConfidence,
  );
  return average ?? { cents: 0, basis: 'none' };
}

function toEstimatedItem(item: EstimateItemInput, estimate: PriceEstimate): EstimatedItem {
  return {
    ...(item.id === undefined ? {} : { itemId: item.id }),
    name: item.name,
    quantity: item.quantity,
    unit: item.unit,
    estimate,
  };
}

function countBasis(counts: EstimateCounts, basis: PriceEstimate['basis']): void {
  switch (basis) {
    case 'own_price':
      counts.ownPrice += 1;
      return;
    case 'feed':
      counts.feed += 1;
      return;
    case 'national_average':
      counts.nationalAverage += 1;
      return;
    case 'none':
      counts.none += 1;
      return;
  }
}

function listItems(list: GroceryList | readonly EstimateItemInput[]): readonly EstimateItemInput[] {
  if ('items' in list) {
    return list.items;
  }
  return list;
}

/**
 * Estimate every item in a list and total the list per retailer. Each
 * retailer total uses that retailer's own prices and feed observations with
 * the national average as the fallback, and reports how many items came from
 * a national-average estimate and how many had no price at all. Without a
 * `retailer` option the top-level items use the best available price across
 * retailers and the per-retailer totals cover every retailer in the enum.
 */
export function estimateList(
  list: GroceryList | readonly EstimateItemInput[],
  observations: readonly PriceObservation[],
  averages: readonly NationalAveragePrice[],
  options: EstimateOptions = {},
): EstimateListResult {
  const items = listItems(list);
  const topLevel = items.map((item) =>
    toEstimatedItem(item, estimateItem(item, observations, averages, options)),
  );

  const requested =
    options.retailers ?? (options.retailer === undefined ? RETAILERS : [options.retailer]);
  const retailers = [...new Set(requested)];

  const retailerTotals: RetailerEstimate[] = retailers.map((retailer) => {
    const retailerOptions: EstimateOptions = { ...options, retailer };
    const estimatedItems = items.map((item) =>
      toEstimatedItem(item, estimateItem(item, observations, averages, retailerOptions)),
    );
    const counts: EstimateCounts = { ownPrice: 0, feed: 0, nationalAverage: 0, none: 0 };
    let totalCents = 0;
    for (const estimated of estimatedItems) {
      countBasis(counts, estimated.estimate.basis);
      if (estimated.estimate.basis !== 'none') {
        totalCents += estimated.estimate.cents;
      }
    }
    const pricedCount = counts.ownPrice + counts.feed + counts.nationalAverage;
    return {
      retailer,
      totalCents,
      pricedCount,
      estimatedCount: counts.nationalAverage,
      noPriceCount: counts.none,
      counts,
      items: estimatedItems,
    };
  });

  return { items: topLevel, retailers: retailerTotals };
}

const MS_PER_DAY = 86_400_000;

/**
 * Whole days between an estimate's observation time and a reference ISO time,
 * or undefined when the estimate carries no observation time.
 */
export function estimateAgeDays(estimate: PriceEstimate, asOf: string): number | undefined {
  if (estimate.observedAt === undefined) {
    return undefined;
  }
  const observed = Date.parse(estimate.observedAt);
  const current = Date.parse(asOf);
  if (Number.isNaN(observed) || Number.isNaN(current)) {
    throw new RangeError('Estimate age needs valid ISO date-time strings');
  }
  return Math.max(0, Math.floor((current - observed) / MS_PER_DAY));
}
