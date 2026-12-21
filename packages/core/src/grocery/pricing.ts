import type { PriceObservation, UnitPriceBasis } from '../schemas/grocery.js';
import type { QuantityUnit } from '../schemas/primitives.js';
import type { CanonicalQuantity } from './units.js';
import { toCanonical } from './units.js';

function requirePriceCents(priceCents: number): void {
  if (!Number.isInteger(priceCents) || priceCents < 0) {
    throw new RangeError('Price must be a whole number of cents, zero or more');
  }
}

/** Parse a price observation's pack size and free-form pack unit into canonical units. */
export function parsePackQuantity(packSize: number, packUnit: string): CanonicalQuantity {
  if (!Number.isFinite(packSize) || packSize <= 0) {
    throw new RangeError('Pack size must be a finite number greater than zero');
  }
  const unit = packUnit.trim().toLowerCase().replace(/\./g, '');
  switch (unit) {
    case 'g':
    case 'gm':
    case 'gms':
    case 'gram':
    case 'grams':
      return { quantity: packSize, unit: 'g', dimension: 'mass' };
    case 'kg':
    case 'kgs':
    case 'kilogram':
    case 'kilograms':
      return { quantity: packSize * 1000, unit: 'g', dimension: 'mass' };
    case 'ml':
    case 'mls':
    case 'millilitre':
    case 'millilitres':
    case 'milliliter':
    case 'milliliters':
      return { quantity: packSize, unit: 'ml', dimension: 'volume' };
    case 'l':
    case 'lt':
    case 'ltr':
    case 'litre':
    case 'litres':
    case 'liter':
    case 'liters':
      return { quantity: packSize * 1000, unit: 'ml', dimension: 'volume' };
    case 'each':
    case 'ea':
    case 'item':
    case 'items':
    case 'unit':
    case 'units':
    case 'pk':
    case 'pack':
    case 'packs':
    case 'packet':
    case 'packets':
      return { quantity: packSize, unit: 'each', dimension: 'count' };
    default:
      throw new RangeError(`Unsupported pack unit: ${packUnit}`);
  }
}

interface UnitPriceScale {
  basis: UnitPriceBasis;
  basisSize: number;
}

function unitPriceScale(pack: CanonicalQuantity): UnitPriceScale {
  switch (pack.dimension) {
    case 'mass':
      return pack.quantity >= 1000
        ? { basis: 'kg', basisSize: 1000 }
        : { basis: '100g', basisSize: 100 };
    case 'volume':
      return pack.quantity >= 1000
        ? { basis: 'l', basisSize: 1000 }
        : { basis: '100ml', basisSize: 100 };
    case 'count':
      return { basis: 'each', basisSize: 1 };
  }
}

export interface UnitPrice {
  unitPriceCents: number;
  unitPriceBasis: UnitPriceBasis;
}

/**
 * Calculate a unit price under the NZ unit pricing rules: per kg or 100 g for
 * mass, per L or 100 mL for volume, and per each for countable items. A pack
 * of one kilogram or one litre or more uses the kg/L basis; smaller packs use
 * the 100 g/100 mL basis. The unit price is rounded to the nearest cent.
 */
export function unitPrice(priceCents: number, packSize: number, packUnit: string): UnitPrice {
  requirePriceCents(priceCents);
  const pack = parsePackQuantity(packSize, packUnit);
  const { basis, basisSize } = unitPriceScale(pack);
  const unitsPerPack = pack.quantity / basisSize;
  return {
    unitPriceCents: Math.round(priceCents / unitsPerPack),
    unitPriceBasis: basis,
  };
}

export interface QuantityNeed {
  quantity: number;
  unit: QuantityUnit;
}

export interface BestPriceOptions {
  /** Whether the person holds the retailer's membership card. */
  member?: boolean;
}

export type PriceStrategy = 'regular' | 'member' | 'multi_buy';

export interface BestPrice {
  /** Cost in cents to buy at least the quantity needed. */
  totalCents: number;
  /** Number of packs bought to cover the quantity needed. */
  packs: number;
  /** Which price was applied. */
  strategy: PriceStrategy;
  /** Effective unit price for what is bought, under the NZ unit pricing basis. */
  unitPriceCents: number;
  unitPriceBasis: UnitPriceBasis;
}

interface Candidate {
  totalCents: number;
  packs: number;
  strategy: PriceStrategy;
}

const STRATEGY_RANK: Readonly<Record<PriceStrategy, number>> = {
  regular: 0,
  member: 1,
  multi_buy: 2,
};

function isBetterCandidate(candidate: Candidate, current: Candidate): boolean {
  if (candidate.totalCents !== current.totalCents) {
    return candidate.totalCents < current.totalCents;
  }
  if (candidate.packs !== current.packs) {
    return candidate.packs < current.packs;
  }
  return STRATEGY_RANK[candidate.strategy] < STRATEGY_RANK[current.strategy];
}

/**
 * Find the cheapest way to buy at least the quantity needed from one price
 * observation. The options are buying the required packs at the regular
 * price, at the member price when the person is a member and the member price
 * is lower, or using the multi-buy offer for some or all packs (including
 * buying an extra pack when the multi-buy works out cheaper).
 */
export function bestPriceForQuantity(
  observation: PriceObservation,
  needed: QuantityNeed,
  options: BestPriceOptions = {},
): BestPrice {
  requirePriceCents(observation.priceCents);
  if (observation.memberPriceCents !== undefined) {
    requirePriceCents(observation.memberPriceCents);
  }
  if (observation.multiBuy !== undefined) {
    requirePriceCents(observation.multiBuy.totalCents);
    if (!Number.isInteger(observation.multiBuy.quantity) || observation.multiBuy.quantity < 2) {
      throw new RangeError('Multi-buy quantity must be a whole number of at least two');
    }
  }
  if (!Number.isFinite(needed.quantity) || needed.quantity <= 0) {
    throw new RangeError('Needed quantity must be a finite number greater than zero');
  }
  const required = toCanonical(needed.quantity, needed.unit);
  const pack = parsePackQuantity(observation.packSize, observation.packUnit);
  if (required.dimension !== pack.dimension) {
    throw new RangeError(
      `Cannot price ${String(needed.quantity)} ${needed.unit} with a pack measured in ${observation.packUnit}`,
    );
  }

  const packsRequired = Math.max(1, Math.ceil(required.quantity / pack.quantity - 1e-9));
  const memberPrice = options.member === true ? observation.memberPriceCents : undefined;
  const usesMember = memberPrice !== undefined && memberPrice < observation.priceCents;
  const singleUnitCents = usesMember ? memberPrice : observation.priceCents;

  let best: Candidate = {
    totalCents: packsRequired * singleUnitCents,
    packs: packsRequired,
    strategy: usesMember ? 'member' : 'regular',
  };

  if (observation.multiBuy !== undefined) {
    const offerQuantity = observation.multiBuy.quantity;
    const offerCents = observation.multiBuy.totalCents;
    const bundlesToTry = Math.ceil(packsRequired / offerQuantity);
    for (let bundles = 1; bundles <= bundlesToTry; bundles += 1) {
      const bundlePacks = bundles * offerQuantity;
      const remainingPacks = Math.max(0, packsRequired - bundlePacks);
      const candidate: Candidate = {
        totalCents: bundles * offerCents + remainingPacks * singleUnitCents,
        packs: Math.max(packsRequired, bundlePacks),
        strategy: 'multi_buy',
      };
      if (isBetterCandidate(candidate, best)) {
        best = candidate;
      }
    }
  }

  const { basis, basisSize } = unitPriceScale(pack);
  const unitsPerPack = pack.quantity / basisSize;
  const totalBasisUnits = best.packs * unitsPerPack;
  return {
    totalCents: best.totalCents,
    packs: best.packs,
    strategy: best.strategy,
    unitPriceCents: Math.round(best.totalCents / totalBasisUnits),
    unitPriceBasis: basis,
  };
}

export interface PricedObservation {
  observation: PriceObservation;
  best: BestPrice;
}

function isBetterPriced(candidate: PricedObservation, current: PricedObservation): boolean {
  if (candidate.best.totalCents !== current.best.totalCents) {
    return candidate.best.totalCents < current.best.totalCents;
  }
  if (candidate.best.packs !== current.best.packs) {
    return candidate.best.packs < current.best.packs;
  }
  if (candidate.best.unitPriceCents !== current.best.unitPriceCents) {
    return candidate.best.unitPriceCents < current.best.unitPriceCents;
  }
  return Date.parse(candidate.observation.observedAt) > Date.parse(current.observation.observedAt);
}

/**
 * Choose the cheapest observation for the quantity needed. Observations whose
 * pack unit cannot be parsed or is in a different dimension from the quantity
 * needed are skipped.
 */
export function bestPriceAcross(
  observations: readonly PriceObservation[],
  needed: QuantityNeed,
  options: BestPriceOptions = {},
): PricedObservation | undefined {
  const required = toCanonical(needed.quantity, needed.unit);
  let best: PricedObservation | undefined;
  for (const observation of observations) {
    let pack: CanonicalQuantity;
    try {
      pack = parsePackQuantity(observation.packSize, observation.packUnit);
    } catch {
      continue;
    }
    if (pack.dimension !== required.dimension) {
      continue;
    }
    const priced: PricedObservation = {
      observation,
      best: bestPriceForQuantity(observation, needed, options),
    };
    if (best === undefined || isBetterPriced(priced, best)) {
      best = priced;
    }
  }
  return best;
}
