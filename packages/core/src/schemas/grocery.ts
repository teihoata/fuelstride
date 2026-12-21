import { z } from 'zod';

import {
  Cents,
  IsoDateTime,
  LocalDate,
  NonEmptyString,
  NonNegativeNumber,
  PositiveNumber,
  QuantityUnitSchema,
  Uuid,
} from './primitives.js';

export const RETAILERS = [
  'woolworths_nz',
  'new_world',
  'paknsave',
  'four_square',
  'freshchoice',
  'supervalue',
  'the_warehouse',
  'costco_nz',
  'other',
] as const;
export const RetailerSchema = z.enum(RETAILERS);
export type Retailer = z.infer<typeof RetailerSchema>;

export const AISLES = [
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
] as const;
export const AisleSchema = z.enum(AISLES);
export type Aisle = z.infer<typeof AisleSchema>;

export const UNIT_PRICE_BASES = ['kg', '100g', 'l', '100ml', 'each'] as const;
export const UnitPriceBasisSchema = z.enum(UNIT_PRICE_BASES);
export type UnitPriceBasis = z.infer<typeof UnitPriceBasisSchema>;

export const PRICE_ORIGINS = ['receipt', 'manual', 'stats_nz', 'feed'] as const;
export const PriceOriginSchema = z.enum(PRICE_ORIGINS);
export type PriceOrigin = z.infer<typeof PriceOriginSchema>;

export const PRICE_ESTIMATE_BASES = ['own_price', 'national_average', 'feed', 'none'] as const;
export const PriceEstimateBasisSchema = z.enum(PRICE_ESTIMATE_BASES);
export type PriceEstimateBasis = z.infer<typeof PriceEstimateBasisSchema>;

export const PriceEstimateSchema = z.strictObject({
  cents: Cents,
  basis: PriceEstimateBasisSchema,
  observedAt: IsoDateTime.optional(),
  retailer: RetailerSchema.optional(),
});
export type PriceEstimate = z.infer<typeof PriceEstimateSchema>;

export const GroceryItemSchema = z.strictObject({
  id: Uuid,
  name: NonEmptyString,
  quantity: PositiveNumber,
  unit: QuantityUnitSchema,
  grams: NonNegativeNumber.optional(),
  aisle: AisleSchema,
  checked: z.boolean(),
  fromRecipeIds: z.array(Uuid),
  /** Incremented on every item update so offline tick-offs can detect conflicts. */
  version: z.int().min(1),
  estimate: PriceEstimateSchema.optional(),
});
export type GroceryItem = z.infer<typeof GroceryItemSchema>;

export const GroceryListSchema = z.strictObject({
  id: Uuid,
  userId: Uuid,
  mealPlanId: Uuid.optional(),
  title: NonEmptyString,
  retailer: RetailerSchema.optional(),
  items: z.array(GroceryItemSchema),
});
export type GroceryList = z.infer<typeof GroceryListSchema>;

export const PantryItemSchema = z.strictObject({
  id: Uuid,
  userId: Uuid,
  name: NonEmptyString,
  quantity: NonNegativeNumber,
  unit: QuantityUnitSchema,
  expiresOn: LocalDate.optional(),
});
export type PantryItem = z.infer<typeof PantryItemSchema>;

export const PriceObservationSchema = z
  .strictObject({
    id: Uuid,
    userId: Uuid.optional(),
    name: NonEmptyString,
    brand: NonEmptyString.optional(),
    barcode: NonEmptyString.optional(),
    retailer: RetailerSchema,
    storeName: NonEmptyString.optional(),
    packSize: PositiveNumber,
    packUnit: NonEmptyString,
    priceCents: Cents,
    unitPriceCents: Cents,
    unitPriceBasis: UnitPriceBasisSchema,
    memberPriceCents: Cents.optional(),
    multiBuy: z
      .strictObject({
        quantity: z.int().min(2),
        totalCents: Cents,
      })
      .optional(),
    isSpecial: z.boolean(),
    validFrom: LocalDate.optional(),
    validTo: LocalDate.optional(),
    observedAt: IsoDateTime,
    origin: PriceOriginSchema,
  })
  .refine(
    (observation) =>
      observation.validFrom === undefined ||
      observation.validTo === undefined ||
      observation.validTo >= observation.validFrom,
    {
      error: 'validTo must be on or after validFrom',
      path: ['validTo'],
    },
  );
export type PriceObservation = z.infer<typeof PriceObservationSchema>;
