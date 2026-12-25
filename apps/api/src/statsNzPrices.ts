/**
 * Reads Stats NZ national average food prices and upserts them into
 * `national_average_prices`.
 *
 * The parser accepts three CSV shapes:
 * - Figure.NZ's copy of Stats NZ's "Selected Monthly Weighted Average Prices" table
 *   (`Month, Item, Item Code, Quantity, Measure, Value, ...`), taking each item's newest month with
 *   a value and converting its quantity to a price per kg, per litre or each;
 * - Infoshare long CSV (`Period, Series Title, Units, Data Value`);
 * - a simple normalised CSV (`name, unit_price_cents, unit_price_basis, observed_at`).
 *
 * The bundled sample in `test/fixtures` is invented test data, not the Stats NZ dataset.
 */
import type { UnitPriceBasis } from '@fuelstride/core';

import { uuidv7 } from './crypto.js';
import type { Database } from './db/client.js';
import { nationalAveragePrices } from './db/schema.js';

export interface NationalAveragePriceInput {
  name: string;
  unitPriceCents: number;
  unitPriceBasis: UnitPriceBasis;
  observedAt: Date | null;
}

export interface SkippedPriceRow {
  item: string;
  month?: string;
  quantity?: string;
  reason: string;
}

export interface ParsedStatsNzPrices {
  prices: NationalAveragePriceInput[];
  skipped: SkippedPriceRow[];
}

const BASIS_ALIASES: Readonly<Record<string, UnitPriceBasis>> = {
  kg: 'kg',
  kilogram: 'kg',
  kilograms: 'kg',
  'per kg': 'kg',
  'per kilogram': 'kg',
  'dollars per kilogram': 'kg',
  'dollars per kg': 'kg',
  '100g': '100g',
  '100 g': '100g',
  '100 grams': '100g',
  'per 100g': '100g',
  'per 100 grams': '100g',
  'dollars per 100 grams': '100g',
  'dollars per 100g': '100g',
  l: 'l',
  litre: 'l',
  litres: 'l',
  liter: 'l',
  liters: 'l',
  'per l': 'l',
  'per litre': 'l',
  'dollars per litre': 'l',
  'dollars per liter': 'l',
  '100ml': '100ml',
  '100 ml': '100ml',
  'per 100ml': '100ml',
  'dollars per 100 millilitres': '100ml',
  each: 'each',
  ea: 'each',
  unit: 'each',
  units: 'each',
  'per each': 'each',
  'dollars per each': 'each',
};

/** Ready-to-eat and restaurant items in the Stats NZ table that are not grocery products. */
const TAKEAWAY_OR_RESTAURANT_ITEMS: ReadonlySet<string> = new Set([
  'burger',
  'cakes and biscuits',
  'coffee',
  'cookies',
  'fish and chips',
  'fried and other takeaway chicken',
  'hot chips or wedges',
  'hot filled bread roll',
  'hot meat pie',
  'milkshakes',
  'muffins and buns',
  'pizza',
  'poured soft drink',
  'sandwich',
  'tea',
  'vegetable salad',
]);

const NUMBER_WORDS: Readonly<Record<string, number>> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
};

function headerKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '');
}

/** Minimal RFC 4180 CSV parser that keeps quoted commas, escaped quotes and quoted newlines. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index] ?? '';
    if (quoted) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[index + 1] === '\n') index += 1;
      row.push(field);
      field = '';
      if (row.some((value) => value.trim().length > 0)) rows.push(row);
      row = [];
    } else {
      field += char;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some((value) => value.trim().length > 0)) rows.push(row);
  }
  return rows;
}

function parseBasis(raw: string): UnitPriceBasis | undefined {
  return BASIS_ALIASES[raw.trim().toLowerCase().replace(/\s+/g, ' ')];
}

function parsePeriod(raw: string): Date | null {
  const value = raw.trim();
  if (value.length === 0) return null;
  const iso = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(value);
  if (iso !== null) {
    const year = Number(iso[1]);
    const month = Number(iso[2]);
    const day = iso[3] === undefined ? 1 : Number(iso[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    return Number.isNaN(date.getTime()) ? null : date;
  }
  const dotted = /^(\d{4})\.(\d{1,2})$/.exec(value);
  if (dotted !== null) {
    const year = Number(dotted[1]);
    const month = Number(dotted[2]);
    return new Date(Date.UTC(year, month - 1, 1));
  }
  const monthName = /^([A-Za-z]{3,9})[- ](\d{4})$/.exec(value);
  if (monthName !== null) {
    const parsed = Date.parse(`1 ${monthName[1] ?? ''} ${monthName[2] ?? ''} UTC`);
    return Number.isNaN(parsed) ? null : new Date(parsed);
  }
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : new Date(parsed);
}

function parseBasisFromUnits(raw: string): UnitPriceBasis | undefined {
  const unit = raw.trim().toLowerCase();
  if (unit.length === 0) return undefined;
  const direct = parseBasis(unit);
  if (direct !== undefined) return direct;
  if (unit.includes('100') && unit.includes('kilogram')) return '100g';
  if (unit.includes('100') && unit.includes('gram')) return '100g';
  if (unit.includes('100') && unit.includes('litre')) return '100ml';
  if (unit.includes('100') && unit.includes('millilitre')) return '100ml';
  if (unit.includes('kilogram') || unit.includes('kg')) return 'kg';
  if (unit.includes('litre') || unit.includes('liter')) return 'l';
  if (unit.includes('each') || unit.includes('unit') || unit.includes('dozen')) return 'each';
  return undefined;
}

function columnIndex(header: string[], names: readonly string[]): number {
  const keys = header.map(headerKey);
  for (const name of names) {
    const index = keys.indexOf(headerKey(name));
    if (index !== -1) return index;
  }
  return -1;
}

function splitTitleAndBasis(title: string): { name: string; basis?: UnitPriceBasis } {
  const cleaned = title.trim().replace(/\s+/g, ' ');
  const match = /^(.*?),\s*(?:per\s+)?(.+)$/i.exec(cleaned);
  if (match?.[1] !== undefined && match[2] !== undefined) {
    const basis = parseBasis(match[2]) ?? parseBasisFromUnits(match[2]);
    if (basis !== undefined) return { name: match[1].trim(), basis };
  }
  return { name: cleaned };
}

interface ParsedQuantity {
  quantity: number;
  unit: 'g' | 'ml' | 'each';
}

function parseMassUnit(unit: string): ((amount: number) => number) | undefined {
  switch (unit.replace(/\./g, '').trim()) {
    case 'kg':
    case 'kilogram':
    case 'kilograms':
      return (amount) => amount * 1000;
    case 'g':
    case 'gram':
    case 'grams':
      return (amount) => amount;
    case 'mg':
    case 'milligram':
    case 'milligrams':
      return (amount) => amount / 1000;
    default:
      return undefined;
  }
}

function parseVolumeUnit(unit: string): ((amount: number) => number) | undefined {
  switch (unit.replace(/\./g, '').trim()) {
    case 'l':
    case 'litre':
    case 'litres':
    case 'liter':
    case 'liters':
      return (amount) => amount * 1000;
    case 'ml':
    case 'millilitre':
    case 'millilitres':
    case 'milliliter':
    case 'milliliters':
      return (amount) => amount;
    default:
      return undefined;
  }
}

function scaleQuantity(
  amount: number,
  unitText: string,
  multiplier = 1,
): ParsedQuantity | undefined {
  const unit = unitText.trim().toLowerCase();
  const toGrams = parseMassUnit(unit);
  if (toGrams !== undefined) return { quantity: toGrams(amount) * multiplier, unit: 'g' };
  const toMl = parseVolumeUnit(unit);
  if (toMl !== undefined) return { quantity: toMl(amount) * multiplier, unit: 'ml' };
  return undefined;
}

/**
 * Parse a Stats NZ quantity string into grams, millilitres or a count of items. Ranges,
 * multipacks without a size, and chicken size numbers cannot be turned into an honest unit price,
 * so they return a skip reason instead.
 */
export function parseFigureNzQuantity(raw: string): ParsedQuantity | { skip: string } {
  const text = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  if (text.length === 0) return { skip: 'quantity is missing' };
  if (/\bto\b|\bor\b|\d\s*-\s*\d/.test(text)) {
    return { skip: 'quantity is a range, so one unit price would be a guess' };
  }
  if (/^no\.?\s*\d+$/.test(text)) {
    return { skip: 'chicken size number is not a weight or count' };
  }
  if (/^multipack of \d+$/.test(text)) {
    return { skip: 'multipack has no weight, volume or item count' };
  }

  const box = /^(?:a )?box of (\d+)$/.exec(text);
  if (box?.[1] !== undefined) {
    const count = Number(box[1]);
    if (count > 0) return { quantity: count, unit: 'each' };
  }

  const packOf = /^(?:1\s+)?pack of ([a-z]+|\d+)\s+(\d+(?:\.\d+)?)\s*([a-z]+)\b/.exec(text);
  if (packOf?.[1] !== undefined && packOf[2] !== undefined && packOf[3] !== undefined) {
    const count = NUMBER_WORDS[packOf[1]] ?? Number(packOf[1]);
    const amount = Number(packOf[2]);
    if (Number.isFinite(count) && count > 0 && Number.isFinite(amount) && amount > 0) {
      const scaled = scaleQuantity(amount, packOf[3], count);
      if (scaled !== undefined) return scaled;
    }
  }

  const commaPack = /^(\d+(?:\.\d+)?)\s*([a-z]+)[,\s]+(\d+)\s*pack$/.exec(text);
  if (commaPack?.[1] !== undefined && commaPack[2] !== undefined && commaPack[3] !== undefined) {
    const amount = Number(commaPack[1]);
    const count = Number(commaPack[3]);
    if (Number.isFinite(amount) && amount > 0 && Number.isFinite(count) && count > 0) {
      const scaled = scaleQuantity(amount, commaPack[2], count);
      if (scaled !== undefined) return scaled;
    }
  }

  const size = /^(\d+(?:\.\d+)?)\s*([a-z]+)$/.exec(text);
  if (size?.[1] !== undefined && size[2] !== undefined) {
    const amount = Number(size[1]);
    if (Number.isFinite(amount) && amount > 0) {
      const scaled = scaleQuantity(amount, size[2]);
      if (scaled !== undefined) return scaled;
    }
  }

  const dozen = /^(\d+)\s*dozen$/.exec(text);
  if (dozen?.[1] !== undefined) {
    const count = Number(dozen[1]);
    if (count > 0) return { quantity: count * 12, unit: 'each' };
  }
  const pack = /^(\d+)\s*pack$/.exec(text);
  if (pack?.[1] !== undefined) {
    const count = Number(pack[1]);
    if (count > 0) return { quantity: count, unit: 'each' };
  }
  const pieces = /^(\d+)\s*(?:pieces?|items?|each|ea)$/.exec(text);
  if (pieces?.[1] !== undefined) {
    const count = Number(pieces[1]);
    if (count > 0) return { quantity: count, unit: 'each' };
  }
  if (/^\d+$/.test(text)) {
    const count = Number(text);
    if (count > 0) return { quantity: count, unit: 'each' };
  }
  return { skip: `quantity "${raw.trim()}" is not a weight, volume or item count` };
}

function unitPriceFor(
  priceCents: number,
  parsed: ParsedQuantity,
): { unitPriceCents: number; unitPriceBasis: UnitPriceBasis } | undefined {
  if (!Number.isFinite(parsed.quantity) || parsed.quantity <= 0) return undefined;
  switch (parsed.unit) {
    case 'g':
      return {
        unitPriceCents: Math.round((priceCents * 1000) / parsed.quantity),
        unitPriceBasis: 'kg',
      };
    case 'ml':
      return {
        unitPriceCents: Math.round((priceCents * 1000) / parsed.quantity),
        unitPriceBasis: 'l',
      };
    case 'each':
      return {
        unitPriceCents: Math.round(priceCents / parsed.quantity),
        unitPriceBasis: 'each',
      };
  }
}

interface FigureNzRow {
  line: number;
  item: string;
  month: string;
  monthDate: Date;
  quantity: string;
  measure: string;
  valueCents: number | null;
}

interface FigureNzCandidate {
  row: FigureNzRow;
  parsed: ParsedQuantity;
  unitPriceCents: number;
  unitPriceBasis: UnitPriceBasis;
}

function parseFigureNzRows(rows: string[][]): ParsedStatsNzPrices {
  const header = rows[0];
  if (header === undefined) return { prices: [], skipped: [] };
  const monthIndex = columnIndex(header, ['month']);
  const itemIndex = columnIndex(header, ['item']);
  const quantityIndex = columnIndex(header, ['quantity']);
  const measureIndex = columnIndex(header, ['measure']);
  const valueIndex = columnIndex(header, ['value']);
  const valueUnitIndex = columnIndex(header, ['value unit', 'value_unit']);
  if (monthIndex === -1 || itemIndex === -1 || quantityIndex === -1 || valueIndex === -1) {
    throw new Error('Figure.NZ CSV must have Month, Item, Quantity and Value columns');
  }

  const byItem = new Map<string, FigureNzRow[]>();
  for (let rowIndex = 1; rowIndex < rows.length; rowIndex += 1) {
    const row = rows[rowIndex];
    if (row === undefined) continue;
    const line = rowIndex + 1;
    const item = (row[itemIndex] ?? '').trim();
    if (item.length === 0) continue;
    const month = (row[monthIndex] ?? '').trim();
    const monthDate = parsePeriod(month);
    if (monthDate === null) {
      throw new Error(`Line ${String(line)}: invalid Month "${month}"`);
    }
    const quantity = (row[quantityIndex] ?? '').trim();
    const measure = measureIndex === -1 ? '' : (row[measureIndex] ?? '').trim();
    const rawValue = (row[valueIndex] ?? '').trim();
    const rawUnit = valueUnitIndex === -1 ? '' : (row[valueUnitIndex] ?? '').trim().toLowerCase();
    if (rawUnit.length > 0 && rawUnit !== 'nzd' && rawUnit !== 'nz dollars') {
      throw new Error(`Line ${String(line)}: Value Unit must be NZD, got "${rawUnit}"`);
    }
    let valueCents: number | null = null;
    if (rawValue.length > 0) {
      const dollars = Number(rawValue);
      if (!Number.isFinite(dollars) || dollars < 0) {
        throw new Error(`Line ${String(line)}: invalid Value "${rawValue}"`);
      }
      valueCents = Math.round(dollars * 100);
    }
    const list = byItem.get(item) ?? [];
    list.push({ line, item, month, monthDate, quantity, measure, valueCents });
    byItem.set(item, list);
  }

  const prices: NationalAveragePriceInput[] = [];
  const skipped: SkippedPriceRow[] = [];

  for (const [item, rowsForItem] of byItem) {
    const withValues = rowsForItem.filter((row) => row.valueCents !== null);
    if (withValues.length === 0) {
      skipped.push({ item, reason: 'no month has a value' });
      continue;
    }
    const latestTime = Math.max(...withValues.map((row) => row.monthDate.getTime()));
    const latestRows = withValues.filter((row) => row.monthDate.getTime() === latestTime);

    const candidates: FigureNzCandidate[] = [];
    for (const row of latestRows) {
      if (/takeaway/i.test(row.measure) || TAKEAWAY_OR_RESTAURANT_ITEMS.has(item.toLowerCase())) {
        skipped.push({
          item,
          month: row.month,
          quantity: row.quantity,
          reason: 'takeaway or restaurant item, not a grocery product',
        });
        continue;
      }
      const parsed = parseFigureNzQuantity(row.quantity);
      if ('skip' in parsed) {
        skipped.push({ item, month: row.month, quantity: row.quantity, reason: parsed.skip });
        continue;
      }
      const priceCents = row.valueCents;
      if (priceCents === null || priceCents <= 0) {
        skipped.push({
          item,
          month: row.month,
          quantity: row.quantity,
          reason: 'value is missing or zero',
        });
        continue;
      }
      const unitPrice = unitPriceFor(priceCents, parsed);
      if (unitPrice === undefined || unitPrice.unitPriceCents <= 0) {
        skipped.push({
          item,
          month: row.month,
          quantity: row.quantity,
          reason: 'unit price rounds to zero',
        });
        continue;
      }
      candidates.push({
        row,
        parsed,
        unitPriceCents: unitPrice.unitPriceCents,
        unitPriceBasis: unitPrice.unitPriceBasis,
      });
    }

    const byBasis = new Map<UnitPriceBasis, FigureNzCandidate[]>();
    for (const candidate of candidates) {
      const list = byBasis.get(candidate.unitPriceBasis) ?? [];
      list.push(candidate);
      byBasis.set(candidate.unitPriceBasis, list);
    }
    for (const [basis, list] of byBasis) {
      const sorted = [...list].sort((left, right) => right.parsed.quantity - left.parsed.quantity);
      const chosen = sorted[0];
      if (chosen === undefined) continue;
      for (const other of sorted.slice(1)) {
        skipped.push({
          item,
          month: other.row.month,
          quantity: other.row.quantity,
          reason: `another pack size of this item is used (${chosen.row.quantity})`,
        });
      }
      prices.push({
        name: item,
        unitPriceCents: chosen.unitPriceCents,
        unitPriceBasis: basis,
        observedAt: chosen.row.monthDate,
      });
    }
  }

  prices.sort(
    (left, right) =>
      left.name.localeCompare(right.name) ||
      left.unitPriceBasis.localeCompare(right.unitPriceBasis),
  );
  skipped.sort(
    (left, right) =>
      left.item.localeCompare(right.item) ||
      (left.quantity ?? '').localeCompare(right.quantity ?? '') ||
      left.reason.localeCompare(right.reason),
  );
  return { prices, skipped };
}

function parseLegacyPrices(rows: string[][], header: string[]): NationalAveragePriceInput[] {
  const nameIndex = columnIndex(header, ['name', 'item', 'series title', 'series_title']);
  const centsIndex = columnIndex(header, ['unit_price_cents', 'unit price cents']);
  const valueIndex = columnIndex(header, [
    'value',
    'data_value',
    'data value',
    'price_nzd',
    'unit_price_nzd',
  ]);
  const basisIndex = columnIndex(header, ['unit_price_basis', 'unit price basis', 'basis']);
  const unitsIndex = columnIndex(header, ['units', 'unit']);
  const dateIndex = columnIndex(header, ['observed_at', 'observed at', 'date', 'period']);
  if (nameIndex === -1) {
    throw new Error('CSV must have a name or Series Title column');
  }
  if (centsIndex === -1 && valueIndex === -1) {
    throw new Error('CSV must have a unit_price_cents or Data Value column');
  }

  const prices: NationalAveragePriceInput[] = [];
  for (let rowIndex = 1; rowIndex < rows.length; rowIndex += 1) {
    const row = rows[rowIndex];
    if (row === undefined) continue;
    const line = rowIndex + 1;
    const rawName = (row[nameIndex] ?? '').trim();
    if (rawName.length === 0) continue;
    const title = splitTitleAndBasis(rawName);
    const rawBasis = basisIndex === -1 ? '' : (row[basisIndex] ?? '');
    const rawUnits = unitsIndex === -1 ? '' : (row[unitsIndex] ?? '');
    const basis =
      parseBasis(rawBasis) ??
      title.basis ??
      parseBasisFromUnits(rawUnits) ??
      parseBasisFromUnits(rawBasis);
    if (basis === undefined) {
      throw new Error(`Line ${String(line)}: cannot determine unit price basis for "${rawName}"`);
    }
    let unitPriceCents: number;
    if (centsIndex !== -1) {
      const raw = (row[centsIndex] ?? '').trim();
      unitPriceCents = Number(raw);
      if (raw === '' || !Number.isFinite(unitPriceCents)) {
        throw new Error(`Line ${String(line)}: invalid unit price "${raw}"`);
      }
    } else {
      const raw = (row[valueIndex] ?? '').trim();
      const dollars = Number(raw);
      if (raw === '' || !Number.isFinite(dollars)) {
        throw new Error(`Line ${String(line)}: invalid Data Value "${raw}"`);
      }
      unitPriceCents = Math.round(dollars * 100);
    }
    if (!Number.isInteger(unitPriceCents) || unitPriceCents < 0) {
      throw new Error(`Line ${String(line)}: unit price must be whole cents zero or more`);
    }
    const dateText = dateIndex === -1 ? '' : (row[dateIndex] ?? '');
    const observedAt = parsePeriod(dateText);
    if (dateText.trim().length > 0 && observedAt === null) {
      throw new Error(`Line ${String(line)}: invalid date "${dateText}"`);
    }
    prices.push({
      name: title.name,
      unitPriceCents,
      unitPriceBasis: basis,
      observedAt,
    });
  }
  return prices;
}

function isFigureNzHeader(header: string[]): boolean {
  const keys = header.map(headerKey);
  return keys.includes('month') && keys.includes('item') && keys.includes('quantity');
}

/**
 * Parse a Stats NZ CSV into average rows plus a report of rows intentionally skipped. Invalid
 * data rows in the older formats fail with the CSV line number instead of being skipped silently.
 * In the Figure.NZ format, unavailable values and unusable items (takeaways, ranges, multipacks
 * without a size) are reported in `skipped`.
 */
export function parseStatsNzPricesReport(text: string): ParsedStatsNzPrices {
  const rows = parseCsv(text.replace(/^\uFEFF/, ''));
  const header = rows[0];
  if (header === undefined) return { prices: [], skipped: [] };
  if (isFigureNzHeader(header)) {
    return parseFigureNzRows(rows);
  }
  return { prices: parseLegacyPrices(rows, header), skipped: [] };
}

/** Parse any supported Stats NZ CSV format into average rows. */
export function parseStatsNzPricesCsv(text: string): NationalAveragePriceInput[] {
  return parseStatsNzPricesReport(text).prices;
}

/** Upsert parsed averages keyed by item name and unit price basis. */
export async function importNationalAveragePrices(
  db: Database,
  prices: readonly NationalAveragePriceInput[],
  now: Date = new Date(),
): Promise<number> {
  let imported = 0;
  for (const price of prices) {
    await db
      .insert(nationalAveragePrices)
      .values({
        id: uuidv7(now.getTime()),
        name: price.name,
        unitPriceCents: price.unitPriceCents,
        unitPriceBasis: price.unitPriceBasis,
        observedAt: price.observedAt,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [nationalAveragePrices.name, nationalAveragePrices.unitPriceBasis],
        set: {
          unitPriceCents: price.unitPriceCents,
          observedAt: price.observedAt,
          updatedAt: now,
        },
      });
    imported += 1;
  }
  return imported;
}
