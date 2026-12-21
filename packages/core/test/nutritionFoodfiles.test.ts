import { describe, expect, it } from 'vitest';

import { loadFoodfiles } from '../src/nutrition/index.js';

const HEADER =
  'FoodID~Food Name~Energy, total metabolisable, carbohydrate by difference, FSANZ (kJ)~' +
  'Protein, total; calculated from total nitrogen~Fat, total~Available carbohydrate, FSANZ~' +
  'Fibre, total dietary';
const UNITS = 'FoodID~Food Name~kJ/100 g~g/100 g~g/100 g~g/100 g~g/100 g';

function sample(rows: string[]): string {
  return ['© Copyright invented sample', HEADER, UNITS, ...rows].join('\n');
}

describe('FOODfiles DATA.AP loader', () => {
  it('loads invented FOODfiles rows in the tilde-delimited DATA.AP format', () => {
    const text = sample([
      'A1119~Crumpet, white, as purchased, commercial~1030~8.5~2.1~44.2~2.4',
      'A1118~Crumpet, wholemeal~1010~9.2~1.8~40.1~4.1',
      '',
      'B1001~Blank and below limit test~~~~~<0.5',
      '~No food ID row~100~1~1~1~1',
      '© Copyright repeated',
    ]);
    expect(loadFoodfiles(text)).toEqual([
      {
        foodId: 'A1119',
        name: 'Crumpet, white, as purchased, commercial',
        energyKJ: 1030,
        proteinG: 8.5,
        carbsG: 44.2,
        fatG: 2.1,
        fibreG: 2.4,
      },
      {
        foodId: 'A1118',
        name: 'Crumpet, wholemeal',
        energyKJ: 1010,
        proteinG: 9.2,
        carbsG: 40.1,
        fatG: 1.8,
        fibreG: 4.1,
      },
      {
        foodId: 'B1001',
        name: 'Blank and below limit test',
        energyKJ: 0,
        proteinG: 0,
        carbsG: 0,
        fatG: 0,
        fibreG: 0.25,
      },
    ]);
  });

  it('handles BOM, CRLF, dash blanks and trailing blank cells', () => {
    const text = `\uFEFF${['© Copyright', HEADER, UNITS, 'C2001~Test food~500~5~-~20~2', ''].join('\r\n')}`;
    const foods = loadFoodfiles(text);
    expect(foods).toEqual([
      {
        foodId: 'C2001',
        name: 'Test food',
        energyKJ: 500,
        proteinG: 5,
        carbsG: 20,
        fatG: 0,
        fibreG: 2,
      },
    ]);
  });

  it('supports alternative standard headers', () => {
    const text = [
      '© Copyright',
      'FoodID~Food Name~Energy, total metabolisable (kJ, including dietary fibre)~Protein, total~Fat, total~Available carbohydrates by weight~Dairy Fibre',
      'FoodID~Food Name~kJ/100 g~g/100 g~g/100 g~g/100 g~g/100 g',
      'D3001~Kumara~620~1.5~0.2~27~3.1',
    ].join('\n');
    expect(loadFoodfiles(text)).toEqual([
      {
        foodId: 'D3001',
        name: 'Kumara',
        energyKJ: 620,
        proteinG: 1.5,
        carbsG: 27,
        fatG: 0.2,
        fibreG: 3.1,
      },
    ]);
  });

  it('falls back to fuzzy header matching when exact names differ', () => {
    const text = [
      'copyright row without a header',
      'Public Food Key~Name~Energy kJ per 100g~Protein content~Carbohydrate content~Total fat content~Fibre content',
      'units',
      'E4001~Test food~400~4~12~5~3',
    ].join('\n');
    expect(loadFoodfiles(text)).toEqual([
      {
        foodId: 'E4001',
        name: 'Test food',
        energyKJ: 400,
        proteinG: 4,
        carbsG: 12,
        fatG: 5,
        fibreG: 3,
      },
    ]);
  });

  it('returns an empty list when there are no data rows', () => {
    expect(loadFoodfiles([HEADER, UNITS].join('\n'))).toEqual([]);
  });

  it('rejects missing headers, columns, bad numbers and duplicate ids', () => {
    expect(() => loadFoodfiles('no header here\nstill nothing')).toThrow(/header row not found/);

    const missingIdHeader =
      'Food Name~Energy (kJ)~Protein~Fat~Carbohydrate~Fibre\nunits\nX~1~1~1~1~1';
    expect(() => loadFoodfiles(missingIdHeader)).toThrow(/FoodID column/);

    const missingNameHeader =
      'FoodID~Energy (kJ)~Protein~Fat~Carbohydrate~Fibre\nunits\nX~1~1~1~1~1';
    expect(() => loadFoodfiles(missingNameHeader)).toThrow(/Food Name column/);

    const missingNutrientHeader =
      'FoodID~Food Name~Energy (kJ)~Protein~Fat~Carbohydrate\nunits\nX~Food~1~1~1~1';
    expect(() => loadFoodfiles(missingNutrientHeader)).toThrow(/fibre column/);

    expect(() => loadFoodfiles(sample(['A1~Bad number~abc~1~1~1~1']))).toThrow(
      /Invalid energy \(kJ\) "abc"/,
    );
    expect(() => loadFoodfiles(sample(['A1~One~1~1~1~1~1', 'A1~Two~2~2~2~2~2']))).toThrow(
      /Duplicate FoodID "A1"/,
    );
  });

  it('rejects a row with an empty food name via schema validation', () => {
    expect(() => loadFoodfiles(sample(['A1~~1~1~1~1~1']))).toThrow();
  });
});
