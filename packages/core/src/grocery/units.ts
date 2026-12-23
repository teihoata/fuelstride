import type { QuantityUnit } from '../schemas/primitives.js';

/** The units the grocery engine works in after normalising recipe and pantry units. */
export type CanonicalUnit = 'g' | 'ml' | 'each';

/** The physical dimension a unit measures. */
export type UnitDimension = 'mass' | 'volume' | 'count';

/** Millilitres in one metric teaspoon (5 mL). */
export const ML_PER_TSP = 5;

/** Millilitres in one metric tablespoon (15 mL). */
export const ML_PER_TBSP = 15;

/** Millilitres in one metric cup (250 mL), the NZ and Australian standard. */
export const ML_PER_CUP = 250;

/**
 * Sensible buying increments: mass rounds to 50 g, volume to 100 mL and count
 * to a whole item. Used to price loose amounts, not to size the list.
 */
export const BUYING_INCREMENT: Readonly<Record<CanonicalUnit, number>> = {
  g: 50,
  ml: 100,
  each: 1,
};

export interface Quantity {
  quantity: number;
  unit: QuantityUnit;
}

export interface CanonicalQuantity {
  quantity: number;
  unit: CanonicalUnit;
  dimension: UnitDimension;
}

function requireQuantity(quantity: number): void {
  if (!Number.isFinite(quantity) || quantity < 0) {
    throw new RangeError('Quantity must be a finite number, zero or more');
  }
}

/** The physical dimension of a recipe, grocery or pantry unit. */
export function dimensionOf(unit: QuantityUnit): UnitDimension {
  switch (unit) {
    case 'g':
      return 'mass';
    case 'ml':
    case 'tsp':
    case 'tbsp':
    case 'cup':
      return 'volume';
    case 'each':
      return 'count';
  }
}

/**
 * Convert a quantity in any recipe or pantry unit to its canonical unit:
 * grams for mass, millilitres for volume (spoons and cups included) and each
 * for a count. Spoon and cup conversions use the metric 5/15/250 mL values.
 */
export function toCanonical(quantity: number, unit: QuantityUnit): CanonicalQuantity {
  requireQuantity(quantity);
  switch (unit) {
    case 'g':
      return { quantity, unit: 'g', dimension: 'mass' };
    case 'ml':
      return { quantity, unit: 'ml', dimension: 'volume' };
    case 'tsp':
      return { quantity: quantity * ML_PER_TSP, unit: 'ml', dimension: 'volume' };
    case 'tbsp':
      return { quantity: quantity * ML_PER_TBSP, unit: 'ml', dimension: 'volume' };
    case 'cup':
      return { quantity: quantity * ML_PER_CUP, unit: 'ml', dimension: 'volume' };
    case 'each':
      return { quantity, unit: 'each', dimension: 'count' };
  }
}

/**
 * Round a quantity up to a sensible buying increment for its unit. A quantity
 * of zero or less returns zero. Small floating point overshoots (for example
 * 0.1 + 0.2 against 0.3) do not trigger an extra increment.
 */
export function roundUpToBuyingQuantity(quantity: number, unit: CanonicalUnit): number {
  if (!Number.isFinite(quantity)) {
    throw new RangeError('Quantity must be a finite number');
  }
  if (quantity <= 0) {
    return 0;
  }
  const increment = BUYING_INCREMENT[unit];
  const tolerance = 1e-9;
  return Math.ceil(quantity / increment - tolerance) * increment;
}

/** Below this many millilitres, something a recipe spoons out is listed in spoons. */
const SPOON_LIMIT_ML = 4 * ML_PER_TBSP;

export interface KitchenQuantity {
  quantity: number;
  unit: QuantityUnit;
}

function roundUpTo(quantity: number, increment: number): number {
  return Math.ceil(quantity / increment - 1e-9) * increment;
}

/**
 * What the recipes need, rounded up to an amount a person can measure: whole items, grams (whole
 * grams under 10 g, then 5 g), millilitres (5 mL), or half teaspoons and tablespoons for a small
 * amount that a recipe gives in spoons. This is not what a shop sells; prices work that out.
 */
export function roundUpToKitchenQuantity(
  quantity: number,
  unit: CanonicalUnit,
  spooned = false,
): KitchenQuantity {
  requireQuantity(quantity);
  if (unit === 'each') return { quantity: roundUpTo(quantity, 1), unit };
  if (unit === 'g') return { quantity: roundUpTo(quantity, quantity < 10 ? 1 : 5), unit };
  if (!spooned || quantity >= SPOON_LIMIT_ML) {
    return { quantity: roundUpTo(quantity, ML_PER_TSP), unit };
  }
  const teaspoons = roundUpTo(quantity / ML_PER_TSP, 0.5);
  if (teaspoons < ML_PER_TBSP / ML_PER_TSP) return { quantity: teaspoons, unit: 'tsp' };
  return { quantity: roundUpTo(quantity / ML_PER_TBSP, 0.5), unit: 'tbsp' };
}
