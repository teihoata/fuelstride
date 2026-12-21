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
} from '../schemas/primitives.js';
import {
  GroceryListSchema,
  PantryItemSchema,
  PriceEstimateSchema,
  RetailerSchema,
  UnitPriceBasisSchema,
} from '../schemas/grocery.js';
import { MealPlanSchema, RecipeSchema } from '../schemas/nutrition.js';
import { PaginationFields, pageOf } from './common.js';

export const GroceryListCreateBodySchema = z.strictObject({
  title: NonEmptyString,
  mealPlanId: Uuid.optional(),
  retailer: RetailerSchema.optional(),
  /**
   * The meal plan to build the list from. Until the nutrition API owns meal
   * plan storage, the caller passes the active plan and its recipes here and
   * the server builds the list with the core grocery engine.
   */
  mealPlan: MealPlanSchema.optional(),
  recipes: z.array(RecipeSchema).optional(),
});

export const GroceryListUpdateBodySchema = z
  .strictObject({
    title: NonEmptyString.optional(),
    retailer: RetailerSchema.optional(),
  })
  .refine((update) => Object.keys(update).length > 0, {
    error: 'At least one grocery list field is required',
  });

export const GroceryListParamsSchema = z.strictObject({ id: Uuid });

export const GroceryItemParamsSchema = z.strictObject({
  id: Uuid,
  itemId: Uuid,
});

export const GroceryItemUpdateBodySchema = z
  .strictObject({
    /** Item version the client last saw; a stale version is rejected with 409. */
    version: z.int().min(1),
    checked: z.boolean().optional(),
    quantity: PositiveNumber.optional(),
  })
  .refine((update) => update.checked !== undefined || update.quantity !== undefined, {
    error: 'At least one grocery item field is required',
  });

export const GroceryListEstimateQuerySchema = z.strictObject({
  retailer: RetailerSchema.optional(),
});

const EstimatedGroceryItemSchema = z.strictObject({
  itemId: Uuid,
  estimate: PriceEstimateSchema,
  ageDays: z.int().nonnegative().optional(),
});

const EstimateCountsSchema = z.strictObject({
  ownPrice: z.int().nonnegative(),
  feed: z.int().nonnegative(),
  nationalAverage: z.int().nonnegative(),
  none: z.int().nonnegative(),
});

export const RetailerEstimateSchema = z.strictObject({
  retailer: RetailerSchema,
  totalCents: Cents,
  pricedCount: z.int().nonnegative(),
  estimatedCount: z.int().nonnegative(),
  noPriceCount: z.int().nonnegative(),
  counts: EstimateCountsSchema,
  items: z.array(EstimatedGroceryItemSchema),
});

export const GroceryListEstimateResponseSchema = z.strictObject({
  listId: Uuid,
  totalCents: Cents,
  items: z.array(EstimatedGroceryItemSchema),
  retailers: z.array(RetailerEstimateSchema),
});

export const GroceryListsResponseSchema = pageOf(GroceryListSchema);

export const GroceryListQuerySchema = z.strictObject(PaginationFields);

export const PantryItemCreateBodySchema = z.strictObject({
  name: NonEmptyString,
  quantity: NonNegativeNumber,
  unit: QuantityUnitSchema,
  expiresOn: LocalDate.optional(),
});

export const PantryItemUpdateBodySchema = z
  .strictObject({
    name: NonEmptyString.optional(),
    quantity: NonNegativeNumber.optional(),
    unit: QuantityUnitSchema.optional(),
    expiresOn: LocalDate.optional(),
  })
  .refine((update) => Object.keys(update).length > 0, {
    error: 'At least one pantry item field is required',
  });

export const PantryListResponseSchema = pageOf(PantryItemSchema);

export const PriceObservationCreateBodySchema = z
  .strictObject({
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
    /** Receipt-confirmed lines keep their receipt origin; defaults to manual. */
    origin: z.enum(['manual', 'receipt']).optional(),
    observedAt: IsoDateTime.optional(),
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

export const ReceiptScanBodySchema = z.strictObject({
  imageBase64: NonEmptyString,
  mediaType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  retailer: RetailerSchema.optional(),
  storeName: NonEmptyString.optional(),
});

export const RetailerInfoSchema = z.strictObject({
  id: RetailerSchema,
  displayName: NonEmptyString,
  hasMemberPricing: z.boolean(),
  /** Deep link template with a `{query}` placeholder, or null when no search page exists. */
  searchUrlTemplate: NonEmptyString.nullable(),
});

export const RetailerListResponseSchema = pageOf(RetailerInfoSchema);
