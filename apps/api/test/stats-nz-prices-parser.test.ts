import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { main, type CliIo } from '../src/cli/import-stats-nz-prices.js';
import {
  parseCsv,
  parseFigureNzQuantity,
  parseStatsNzPricesCsv,
  parseStatsNzPricesReport,
} from '../src/statsNzPrices.js';

const FIXTURE_PATH = fileURLToPath(
  new URL('./fixtures/stats-nz-figure-nz.sample.csv', import.meta.url),
);
const NORMALISED_FIXTURE_PATH = fileURLToPath(
  new URL('./fixtures/stats-nz-prices.sample.csv', import.meta.url),
);

function captureIo(): { io: CliIo; messages: string[] } {
  const messages: string[] = [];
  return {
    messages,
    io: {
      log: (message) => {
        messages.push(message);
      },
      error: (message) => {
        messages.push(message);
      },
    },
  };
}

describe('parseCsv', () => {
  it('handles quoted commas, newlines, escaped quotes, CRLF, blank rows and no trailing newline', () => {
    const text = 'a,b\r\n"x,y","line1\nline2"\r\n"say ""hi""",z\r\n,,\r\nlast,row';
    expect(parseCsv(text)).toEqual([
      ['a', 'b'],
      ['x,y', 'line1\nline2'],
      ['say "hi"', 'z'],
      ['last', 'row'],
    ]);
    expect(parseCsv('a,')).toEqual([['a', '']]);
    expect(parseCsv(',')).toEqual([]);
    expect(parseCsv('')).toEqual([]);
  });
});

describe('parseFigureNzQuantity', () => {
  it('parses every supported unit spelling and count shape', () => {
    const cases: [string, { quantity: number; unit: 'g' | 'ml' | 'each' }][] = [
      ['1kg', { quantity: 1000, unit: 'g' }],
      ['1 kilogram', { quantity: 1000, unit: 'g' }],
      ['2 kilograms', { quantity: 2000, unit: 'g' }],
      ['375g', { quantity: 375, unit: 'g' }],
      ['2 gram', { quantity: 2, unit: 'g' }],
      ['3 grams', { quantity: 3, unit: 'g' }],
      ['500mg', { quantity: 0.5, unit: 'g' }],
      ['1 milligram', { quantity: 0.001, unit: 'g' }],
      ['2 milligrams', { quantity: 0.002, unit: 'g' }],
      ['1l', { quantity: 1000, unit: 'ml' }],
      ['1 litre', { quantity: 1000, unit: 'ml' }],
      ['2 litres', { quantity: 2000, unit: 'ml' }],
      ['1 liter', { quantity: 1000, unit: 'ml' }],
      ['2 liters', { quantity: 2000, unit: 'ml' }],
      ['500ml', { quantity: 500, unit: 'ml' }],
      ['500 millilitre', { quantity: 500, unit: 'ml' }],
      ['600 millilitres', { quantity: 600, unit: 'ml' }],
      ['250 milliliter', { quantity: 250, unit: 'ml' }],
      ['250 milliliters', { quantity: 250, unit: 'ml' }],
      ['a box of 100', { quantity: 100, unit: 'each' }],
      ['box of 6', { quantity: 6, unit: 'each' }],
      ['pack of six 150 grams', { quantity: 900, unit: 'g' }],
      ['1 pack of 2 150 grams', { quantity: 300, unit: 'g' }],
      ['250ml 6 pack', { quantity: 1500, unit: 'ml' }],
      ['250ml, 6 pack', { quantity: 1500, unit: 'ml' }],
      ['2 dozen', { quantity: 24, unit: 'each' }],
      ['6 pack', { quantity: 6, unit: 'each' }],
      ['2 piece', { quantity: 2, unit: 'each' }],
      ['2 item', { quantity: 2, unit: 'each' }],
      ['2 each', { quantity: 2, unit: 'each' }],
      ['2 ea', { quantity: 2, unit: 'each' }],
      ['7', { quantity: 7, unit: 'each' }],
    ];
    for (const [raw, expected] of cases) {
      expect(parseFigureNzQuantity(raw), raw).toEqual(expected);
    }
  });

  it('skips zero, unknown and ambiguous quantities with a reason', () => {
    for (const raw of [
      '',
      '0g',
      'box of 0',
      'pack of six 150 widgets',
      '1 pack of many 150 grams',
      '250widgets, 6 pack',
      '0ml, 6 pack',
      '250ml, 0 pack',
      '0 dozen',
      '0 pack',
      '0 pieces',
      '0',
      '5 widgets',
      'Multipack of 5',
      '10-15g',
      '1 to 1.5 litre',
      '6 or 8 pack',
      'Multipack of 3 to 5',
      'No. 15',
      'mystery quantity',
    ]) {
      const parsed = parseFigureNzQuantity(raw);
      expect('skip' in parsed, raw).toBe(true);
      if ('skip' in parsed) expect(parsed.skip.length, raw).toBeGreaterThan(0);
    }
  });
});

describe('Figure.NZ CSV edge cases', () => {
  it('returns nothing for an empty file or a header with no rows', () => {
    expect(parseStatsNzPricesReport('')).toEqual({ prices: [], skipped: [] });
    expect(parseStatsNzPricesReport('Month,Item,Quantity,Value\n')).toEqual({
      prices: [],
      skipped: [],
    });
  });

  it('accepts missing optional columns, NZ dollars and skips rows with an empty item', () => {
    const text = [
      'Month,Item,Quantity,Value,Value Unit',
      '2026-06,Apples,1kg,4.50,NZ dollars',
      '2026-06,,1kg,9.99,nzd',
    ].join('\n');
    const report = parseStatsNzPricesReport(text);
    expect(report.prices).toHaveLength(1);
    expect(report.prices[0]).toMatchObject({ name: 'Apples', unitPriceCents: 450 });
    expect(report.skipped).toEqual([]);

    const withoutUnit = parseStatsNzPricesReport(
      'Month,Item,Quantity,Value\n2026-06,Pears,2kg,6.00\n',
    );
    expect(withoutUnit.prices[0]).toMatchObject({
      name: 'Pears',
      unitPriceCents: 300,
      unitPriceBasis: 'kg',
    });
  });

  it('rejects a Figure.NZ header without a Value column and bad months, units or values', () => {
    expect(() => parseStatsNzPricesReport('Month,Item,Quantity\n2026-06,Apples,1kg\n')).toThrow(
      'Month, Item, Quantity and Value',
    );
    const header = 'Month,Item,Quantity,Measure,Value,Value Unit\n';
    expect(() => parseStatsNzPricesReport(`${header}nonsense,Apples,1kg,,4.50,nzd\n`)).toThrow(
      'invalid Month',
    );
    expect(() => parseStatsNzPricesReport(`${header}2026-06,Apples,1kg,,4.50,usd\n`)).toThrow(
      'Value Unit must be NZD',
    );
    expect(() => parseStatsNzPricesReport(`${header}2026-06,Apples,1kg,,abc,nzd\n`)).toThrow(
      'invalid Value',
    );
    expect(() => parseStatsNzPricesReport(`${header}2026-06,Apples,1kg,,-1,nzd\n`)).toThrow(
      'invalid Value',
    );
  });

  it('skips zero values and unit prices that round to zero', () => {
    const report = parseStatsNzPricesReport(
      [
        'Month,Item,Quantity,Value',
        '2026-06,Free item,1kg,0',
        '2026-06,Tiny item,1 dozen,0.01',
      ].join('\n'),
    );
    expect(report.prices).toEqual([]);
    expect(report.skipped.map((skip) => `${skip.item}: ${skip.reason}`)).toEqual([
      'Free item: value is missing or zero',
      'Tiny item: unit price rounds to zero',
    ]);
  });

  it('sorts several skipped rows for the same item by quantity', () => {
    const report = parseStatsNzPricesReport(
      [
        'Month,Item,Quantity,Value',
        '2026-06,Ranged,3 to 4kg,4.00',
        '2026-06,Ranged,1 to 2kg,4.00',
      ].join('\n'),
    );
    expect(report.skipped.map((skip) => skip.quantity)).toEqual(['1 to 2kg', '3 to 4kg']);
  });

  it('stores both mass and volume bases for an item that has both in its newest month', () => {
    const report = parseStatsNzPricesReport(
      [
        'Month,Item,Quantity,Value',
        '2026-06,Olive oil,500ml,4.00',
        '2026-06,Olive oil,500g,4.00',
      ].join('\n'),
    );
    expect(report.prices.map((price) => price.unitPriceBasis).sort()).toEqual(['kg', 'l']);
    expect(report.prices).toHaveLength(2);
  });
});

describe('legacy Stats NZ CSV shapes', () => {
  it('parses all supported period spellings', () => {
    const text = [
      'name,unit_price_cents,unit_price_basis,observed_at',
      'Iso day,100,kg,2026-11-15',
      'Iso month,100,kg,2026-11',
      'Dotted,100,kg,2026.11',
      'Month hyphen,100,kg,Nov-2026',
      'Month space,100,kg,November 2026',
      'Fallback,100,kg,2026-11-15T00:00:00Z',
      'Undated,100,kg,',
    ].join('\n');
    const prices = parseStatsNzPricesCsv(text);
    expect(prices.map((price) => price.observedAt?.toISOString() ?? null)).toEqual([
      '2026-11-15T00:00:00.000Z',
      '2026-11-01T00:00:00.000Z',
      '2026-11-01T00:00:00.000Z',
      '2026-11-01T00:00:00.000Z',
      '2026-11-01T00:00:00.000Z',
      '2026-11-15T00:00:00.000Z',
      null,
    ]);
  });

  it('rejects unparseable dates', () => {
    for (const date of ['nonsense', 'Foo-2026']) {
      expect(() =>
        parseStatsNzPricesCsv(
          `name,unit_price_cents,unit_price_basis,observed_at\nBad,100,kg,${date}\n`,
        ),
      ).toThrow('invalid date');
    }
  });

  it('derives bases from Units and Basis columns and title suffixes', () => {
    const unitCases: [string, string][] = [
      ['kg', 'kg'],
      ['dollars per 100 kilograms', '100g'],
      ['NZ dollars per 100 grams', '100g'],
      ['NZ dollars per 100 litres', '100ml'],
      ['price in kilograms', 'kg'],
      ['NZ kg', 'kg'],
      ['measured in litres', 'l'],
      ['measured in liters', 'l'],
      ['count each', 'each'],
      ['count units', 'each'],
      ['per dozen', 'each'],
    ];
    for (const [units, expected] of unitCases) {
      const prices = parseStatsNzPricesCsv(`name,unit_price_cents,Units\nItem,100,${units}\n`);
      expect(prices[0]?.unitPriceBasis, units).toBe(expected);
    }
    expect(
      parseStatsNzPricesCsv('name,unit_price_cents,basis\nItem,100, KG \n')[0]?.unitPriceBasis,
    ).toBe('kg');
    expect(
      parseStatsNzPricesCsv('name,unit_price_cents,basis\nItem,100,price per 100 kilograms\n')[0]
        ?.unitPriceBasis,
    ).toBe('100g');
    const titleBasis = parseStatsNzPricesCsv(
      'Series Title,Units,Data Value\n"Milk, per litre",unknown,2.85\n',
    );
    expect(titleBasis[0]).toMatchObject({ name: 'Milk', unitPriceBasis: 'l', unitPriceCents: 285 });
    const titleUnitBasis = parseStatsNzPricesCsv(
      'Series Title,Units,Data Value\n"Milk, per 2 litres",unknown,5.70\n',
    );
    expect(titleUnitBasis[0]).toMatchObject({ name: 'Milk', unitPriceBasis: 'l' });
    const commaTitleWithoutBasis = parseStatsNzPricesCsv(
      'Series Title,Units,Data Value\n"Cookies, chocolate",kg,2.00\n',
    );
    expect(commaTitleWithoutBasis[0]).toMatchObject({ name: 'Cookies, chocolate' });
  });

  it('reads dollar values and rejects missing columns, bases, prices and names', () => {
    expect(parseStatsNzPricesCsv('name,value,basis\nMilk,2.85,l\n')[0]).toMatchObject({
      name: 'Milk',
      unitPriceCents: 285,
      unitPriceBasis: 'l',
    });
    expect(() => parseStatsNzPricesCsv('value,basis\n2.85,l\n')).toThrow('name or Series Title');
    expect(() => parseStatsNzPricesCsv('name,basis\nMilk,l\n')).toThrow(
      'unit_price_cents or Data Value',
    );
    expect(() =>
      parseStatsNzPricesCsv('name,unit_price_cents,unit_price_basis\nMilk,,kg\n'),
    ).toThrow('invalid unit price');
    expect(() =>
      parseStatsNzPricesCsv('name,unit_price_cents,unit_price_basis\nMilk,abc,kg\n'),
    ).toThrow('invalid unit price');
    expect(() =>
      parseStatsNzPricesCsv('name,unit_price_cents,unit_price_basis\nMilk,1.5,kg\n'),
    ).toThrow('whole cents');
    expect(() =>
      parseStatsNzPricesCsv('name,unit_price_cents,unit_price_basis\nMilk,-1,kg\n'),
    ).toThrow('whole cents');
    expect(() => parseStatsNzPricesCsv('name,value,unit_price_basis\nMilk,,kg\n')).toThrow(
      'invalid Data Value',
    );
    expect(() => parseStatsNzPricesCsv('name,value,unit_price_basis\nMilk,abc,kg\n')).toThrow(
      'invalid Data Value',
    );
    expect(() =>
      parseStatsNzPricesCsv('name,unit_price_cents,unit_price_basis\nMilk,100,bushel\n'),
    ).toThrow('cannot determine unit price basis');
    expect(() => parseStatsNzPricesCsv('name,unit_price_cents,Units\nMilk,100,\n')).toThrow(
      'cannot determine unit price basis',
    );
    expect(parseStatsNzPricesCsv('name,unit_price_cents,unit_price_basis\n,100,kg\n')).toEqual([]);
  });
});

describe('import CLI options', () => {
  it('prints usage for help and rejects unknown or missing arguments', async () => {
    for (const flag of ['--help', '-h']) {
      const { io, messages } = captureIo();
      await main([flag], io);
      expect(messages[0]).toContain('Usage:');
    }
    const { io } = captureIo();
    await expect(main(['--bogus', FIXTURE_PATH], io)).rejects.toThrow('Unknown option --bogus');
    await expect(main([], io)).rejects.toThrow('Usage:');
    await expect(main([''], io)).rejects.toThrow('Usage:');
    await expect(main([FIXTURE_PATH, FIXTURE_PATH], io)).rejects.toThrow('Usage:');
  });

  it('dry run with no skipped rows and no prices logs the right messages', async () => {
    const { io, messages } = captureIo();
    await main(['--dry-run', NORMALISED_FIXTURE_PATH], io);
    expect(messages.join('\n')).toContain('Dry run: parsed 4 national average prices');
    expect(messages.join('\n')).not.toContain('Skipped');

    const stdinDescriptor = Object.getOwnPropertyDescriptor(process, 'stdin');
    Object.defineProperty(process, 'stdin', {
      value: Readable.from([Buffer.from('name,unit_price_cents,unit_price_basis\n')]),
      configurable: true,
    });
    try {
      const empty = captureIo();
      await main(['--dry-run', '-'], empty.io);
      expect(empty.messages).toEqual(['No price averages found in the CSV.']);
    } finally {
      if (stdinDescriptor !== undefined) {
        Object.defineProperty(process, 'stdin', stdinDescriptor);
      }
    }
  });

  it('requires a postgres DATABASE_URL when importing', async () => {
    const original = process.env.DATABASE_URL;
    try {
      delete process.env.DATABASE_URL;
      const missing = captureIo();
      await expect(main([FIXTURE_PATH], missing.io)).rejects.toThrow('DATABASE_URL must be set');
      process.env.DATABASE_URL = 'mysql://example.test/db';
      const invalid = captureIo();
      await expect(main([FIXTURE_PATH], invalid.io)).rejects.toThrow('DATABASE_URL must be set');
    } finally {
      if (original === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = original;
    }
  });
});
