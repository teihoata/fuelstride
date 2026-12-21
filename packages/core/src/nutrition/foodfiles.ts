import { z } from 'zod';

import { NonEmptyString, NonNegativeNumber } from '../schemas/primitives.js';

/**
 * Per-100-gram nutrient values for one FOODfiles food record.
 *
 * FOODfiles reports several energy and carbohydrate definitions per food. The
 * loader picks FSANZ total metabolisable energy (kJ) and FSANZ available
 * carbohydrate, matching New Zealand labelling (Standard 1.2.8).
 */
export const FoodCompositionSchema = z.strictObject({
  foodId: NonEmptyString,
  name: NonEmptyString,
  energyKJ: NonNegativeNumber,
  proteinG: NonNegativeNumber,
  carbsG: NonNegativeNumber,
  fatG: NonNegativeNumber,
  fibreG: NonNegativeNumber,
});
export type FoodComposition = z.infer<typeof FoodCompositionSchema>;

type NutrientKey = 'energyKJ' | 'proteinG' | 'carbsG' | 'fatG' | 'fibreG';

const HEADER_CANDIDATES: Record<NutrientKey, readonly string[]> = {
  energyKJ: [
    'energy, total metabolisable, carbohydrate by difference, fsanz (kj)',
    'energy, total metabolisable, available carbohydrates, fsanz (kj)',
    'energy, total metabolisable (kj, including dietary fibre)',
    'energy, total metabolisable (kj)',
    'energy (kj)',
  ],
  proteinG: ['protein, total; calculated from total nitrogen', 'protein, total', 'protein'],
  carbsG: [
    'available carbohydrate, fsanz',
    'carbohydrate by difference, fsanz',
    'available carbohydrates by weight',
    'available carbohydrate by difference',
    'carbohydrate, total',
    'carbohydrate',
  ],
  fatG: ['fat, total', 'fat'],
  fibreG: ['fibre, total dietary', 'dietary fibre, total', 'dietary fibre', 'fibre'],
};

const NUTRIENT_LABELS: Record<NutrientKey, string> = {
  energyKJ: 'energy (kJ)',
  proteinG: 'protein',
  carbsG: 'carbohydrate',
  fatG: 'fat',
  fibreG: 'fibre',
};

function normaliseHeader(value: string): string {
  return value
    .replace(/\u00a0/g, ' ')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function matchesFallbackHeader(header: string, key: NutrientKey): boolean {
  if (key !== 'energyKJ' && (header.includes('energy') || header.includes('kj'))) {
    return false;
  }
  switch (key) {
    case 'energyKJ':
      return header.includes('energy') && header.includes('kj');
    case 'proteinG':
      return header.includes('protein');
    case 'carbsG':
      return header.includes('carbohydrate');
    case 'fatG':
      return header.includes('fat');
    case 'fibreG':
      return header.includes('fibre');
  }
}

function findColumn(headers: readonly string[], key: NutrientKey): number {
  const normalised = headers.map(normaliseHeader);
  for (const candidate of HEADER_CANDIDATES[key]) {
    const index = normalised.indexOf(candidate);
    if (index !== -1) {
      return index;
    }
  }
  return normalised.findIndex((header) => matchesFallbackHeader(header, key));
}

function findIdColumn(headers: readonly string[]): number {
  const normalised = headers.map(normaliseHeader);
  return normalised.findIndex(
    (header) => header === 'foodid' || header === 'food id' || header === 'public food key',
  );
}

function findNameColumn(headers: readonly string[]): number {
  const normalised = headers.map(normaliseHeader);
  return normalised.findIndex((header) => header === 'food name' || header === 'name');
}

function parseNumber(raw: string | undefined, label: string, lineNumber: number): number {
  const text = (raw ?? '').trim();
  if (text === '' || text === '-') {
    return 0;
  }
  const lessThan = text.startsWith('<');
  const numericText = (lessThan ? text.slice(1) : text).trim();
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(numericText)) {
    throw new Error(`Invalid ${label} "${text}" in FOODfiles line ${lineNumber.toString()}`);
  }
  const value = Number(numericText);
  // A value reported as "<x" is below the reporting limit; use half the limit.
  return lessThan ? value / 2 : value;
}

/**
 * Load New Zealand FOODfiles `Standard DATA.AP` (tilde-delimited text).
 *
 * Expected layout (New Zealand FOODfiles 2024 Data Manual §3.6):
 *   line 1: copyright notice
 *   line 2: component names, starting FoodID~Food Name~...
 *   line 3: units, starting FoodID~Food Name~...
 *   line 4+: one food record per line
 *
 * Blank nutrient cells are treated as 0. Values prefixed with `<` are treated
 * as half the stated reporting limit. The data file itself is not committed;
 * tests use a small invented sample in the same format.
 */
export function loadFoodfiles(dataApText: string): FoodComposition[] {
  const lines = dataApText.replace(/^\uFEFF/, '').split(/\r\n|\n|\r/);
  const headerIndex = lines.findIndex((line) => {
    const cells = line.split('~').map(normaliseHeader);
    return (
      cells.includes('food name') ||
      cells.includes('foodid') ||
      cells.includes('public food key') ||
      cells.includes('name')
    );
  });
  if (headerIndex === -1) {
    throw new Error('FOODfiles DATA.AP header row not found');
  }
  const headerLine = lines[headerIndex] ?? '';
  const headers = headerLine.split('~');
  const idColumn = findIdColumn(headers);
  if (idColumn === -1) {
    throw new Error('FOODfiles DATA.AP is missing the FoodID column');
  }
  const nameColumn = findNameColumn(headers);
  if (nameColumn === -1) {
    throw new Error('FOODfiles DATA.AP is missing the Food Name column');
  }
  const nutrientColumns = {} as Record<NutrientKey, number>;
  for (const key of Object.keys(HEADER_CANDIDATES) as NutrientKey[]) {
    const column = findColumn(headers, key);
    if (column === -1) {
      throw new Error(`FOODfiles DATA.AP is missing the ${NUTRIENT_LABELS[key]} column`);
    }
    nutrientColumns[key] = column;
  }

  const foods: FoodComposition[] = [];
  const seenIds = new Set<string>();
  // Line after the header is the units row in DATA.AP.
  for (let lineIndex = headerIndex + 2; lineIndex < lines.length; lineIndex += 1) {
    const line = lines[lineIndex] ?? '';
    if (line.trim() === '' || line.trimStart().startsWith('©')) {
      continue;
    }
    const cells = line.split('~');
    const foodId = (cells[idColumn] ?? '').trim();
    if (foodId === '') {
      continue;
    }
    if (seenIds.has(foodId)) {
      throw new Error(
        `Duplicate FoodID "${foodId}" in FOODfiles line ${(lineIndex + 1).toString()}`,
      );
    }
    seenIds.add(foodId);
    const name = (cells[nameColumn] ?? '').trim();
    const food = FoodCompositionSchema.parse({
      foodId,
      name,
      energyKJ: parseNumber(
        cells[nutrientColumns.energyKJ],
        NUTRIENT_LABELS.energyKJ,
        lineIndex + 1,
      ),
      proteinG: parseNumber(
        cells[nutrientColumns.proteinG],
        NUTRIENT_LABELS.proteinG,
        lineIndex + 1,
      ),
      carbsG: parseNumber(cells[nutrientColumns.carbsG], NUTRIENT_LABELS.carbsG, lineIndex + 1),
      fatG: parseNumber(cells[nutrientColumns.fatG], NUTRIENT_LABELS.fatG, lineIndex + 1),
      fibreG: parseNumber(cells[nutrientColumns.fibreG], NUTRIENT_LABELS.fibreG, lineIndex + 1),
    });
    foods.push(food);
  }
  return foods;
}
