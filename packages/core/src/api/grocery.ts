import { z } from 'zod';

import {
  Cents,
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
import { PaginationFields, pageOf } from './common.js';

export const GroceryListCreateBodySchema = z.strictObject({
  title: NonEmptyString,
  mealPlanId: Uuid.optional(),
  retailer: RetailerSchema.optional(),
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
    checked: z.boolean().optional(),
    quantity: PositiveNumber.optional(),
  })
  .refine((update) => Object.keys(update).length > 0, {
    error: 'At least one grocery item field is required',
  });

export const GroceryListEstimateResponseSchema = z.strictObject({
  listId: Uuid,
  totalCents: Cents,
  items: z.array(
    z.strictObject({
      itemId: Uuid,
      estimate: PriceEstimateSchema,
    }),
  ),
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
});

export const RetailerListResponseSchema = pageOf(RetailerSchema);
