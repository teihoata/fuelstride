import { z } from 'zod';

/** Entity identifiers are UUID v7 strings. */
export const Uuid = z.uuidv7();

/** Timestamps are ISO 8601 UTC strings ending in `Z`. */
export const IsoDateTime = z.iso.datetime();

/** A calendar day in the user's time zone, formatted `YYYY-MM-DD`. */
export const LocalDate = z.iso.date();

/** Money in integer New Zealand cents, GST inclusive. */
export const Cents = z.int().nonnegative();

/** A non-empty string. */
export const NonEmptyString = z.string().min(1);

/** A finite number of zero or more. */
export const NonNegativeNumber = z.number().nonnegative();

/** A finite number greater than zero. */
export const PositiveNumber = z.number().positive();

/**
 * Units a recipe ingredient, grocery item or pantry item can be measured in.
 * Grams and millilitres are handled by the grocery engine; spoons and cups are
 * converted there to grams or millilitres.
 */
export const QUANTITY_UNITS = ['g', 'ml', 'each', 'tsp', 'tbsp', 'cup'] as const;
export const QuantityUnitSchema = z.enum(QUANTITY_UNITS);
export type QuantityUnit = z.infer<typeof QuantityUnitSchema>;
