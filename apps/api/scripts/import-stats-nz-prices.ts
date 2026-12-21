/**
 * Imports Stats NZ food price averages from an operator-downloaded CSV into
 * `national_average_prices`. Stats NZ publishes the monthly weighted average
 * prices in Infoshare under "Food Price Index: Selected Monthly Weighted
 * Average Prices" (https://infoshare.stats.govt.nz/; also mirrored on
 * Figure.NZ at https://figure.nz/table/BbCZ4OW1Nk3LzCX5). There is no official
 * API, so the operator downloads the table as CSV and passes it here:
 *
 *   DATABASE_URL=postgres://... npm run prices:import --workspace=@fuelstride/api -- prices.csv
 *
 * The parser accepts both the Infoshare long format (Period, Series Title,
 * Units, Data Value in dollars) and a simple normalised CSV with columns
 * `name,unit_price_cents,unit_price_basis,observed_at` (or a dollar `value`
 * column instead of cents). The bundled sample is invented test data, not the
 * Stats NZ dataset.
 */
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

import {
  UNIT_PRICE_BASES,
  type UnitPriceBasis,
} from '@fuelstride/core';

import { uuidv7 } from '../src/crypto.js';
import { createPostgresDatabase, type Database } from '../src/db/client.js';
import { nationalAveragePrices } from '../src/db/schema.js';

export interface NationalAveragePriceInput {
  name: string;
  unitPriceCents: number;
  unitPriceBasis: UnitPriceBasis;
  observedAt: Date | null;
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

function headerKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '');
}

/** Minimal RFC 4180 CSV parser that keeps quoted commas and escaped quotes. */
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
    const date = new Date(Date.UTC(year, month - 1, 1));
    return Number.isNaN(date.getTime()) ? null : date;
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

/**
 * Parse either the Infoshare long CSV or the normalised CSV into average rows.
 * Invalid data rows fail with the CSV line number instead of being skipped
 * silently, so an operator notices a wrong download or unit.
 */
export function parseStatsNzPricesCsv(text: string): NationalAveragePriceInput[] {
  const rows = parseCsv(text.replace(/^\uFEFF/, ''));
  const header = rows[0];
  if (header === undefined) return [];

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
  const dateIndex = columnIndex(header, [
    'observed_at',
    'observed at',
    'date',
    'period',
  ]);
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

async function main(): Promise<void> {
  const file = process.argv[2];
  if (file === undefined || file.length === 0) {
    throw new Error(
      'Usage: npm run prices:import --workspace=@fuelstride/api -- <stats-nz-prices.csv>',
    );
  }
  const databaseUrl = process.env.DATABASE_URL;
  if (databaseUrl === undefined || !/^postgres(?:ql)?:\/\//.test(databaseUrl)) {
    throw new Error('DATABASE_URL must be set to a postgres:// URL');
  }
  const text = await readFile(file, 'utf8');
  const prices = parseStatsNzPricesCsv(text);
  if (prices.length === 0) {
    console.log('No price averages found in the CSV.');
    return;
  }
  const database = createPostgresDatabase(databaseUrl);
  try {
    await database.migrate();
    const imported = await importNationalAveragePrices(database.db, prices);
    console.log(
      `Imported ${String(imported)} Stats NZ national average prices from ${file} (${UNIT_PRICE_BASES.length} unit price bases supported).`,
    );
  } finally {
    await database.close();
  }
}

const isEntrypoint =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isEntrypoint) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
