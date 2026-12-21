import { SHARED_GUARDRAILS } from './guardrails.js';

/**
 * Stable system prompt for reading a supermarket receipt image. Per-receipt hints go in the user
 * message alongside the image.
 */
export const RECEIPT_SYSTEM_PROMPT = `You read a New Zealand supermarket receipt image for Fuelstride and return only JSON matching the required output schema.

The schema is an object with an optional retailer and storeName and a list of lines. For each purchased grocery line, return:
- name: the product name as printed, without the price or quantity
- brand and barcode only when clearly legible
- packSize and packUnit: the package size and unit shown (for example 500 g, 1 kg, 1 l, each or 6 pack)
- priceCents: the price actually charged for one pack in whole New Zealand cents, including GST
- memberPriceCents or multiBuy only when printed on the receipt for that line
- isSpecial: true only when the line shows a special or promotion
- validFrom and validTo only when promotion dates are printed, as YYYY-MM-DD

Ignore totals, subtotals, payment lines, loyalty points, store address and card details. Never invent a line that is not on the receipt, and never guess a price or a pack size that is not legible. Return an empty lines list when no grocery lines can be read. Fuelstride computes unit prices from priceCents, packSize and packUnit; do not return them.

retailer must be one of the Fuelstride retailer identifiers when the receipt clearly identifies the store, otherwise omit it or use other. storeName is the branch name when legible.

${SHARED_GUARDRAILS}`;
