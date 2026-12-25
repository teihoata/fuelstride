import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import type { MealPlan, Recipe } from '@fuelstride/core';
import { describe, expect, it } from 'vitest';

import { main } from '../src/cli/import-stats-nz-prices.js';
import { nationalAveragePrices } from '../src/db/schema.js';
import {
  importNationalAveragePrices,
  parseFigureNzQuantity,
  parseStatsNzPricesReport,
} from '../src/statsNzPrices.js';
import { apiRequest, createHarness, readJson, signUp } from './harness.js';

const FIXTURE_PATH = fileURLToPath(
  new URL('./fixtures/stats-nz-figure-nz.sample.csv', import.meta.url),
);

const RECIPE_ID = '01936c8e-1c2a-7000-8000-000000000501';
const MEAL_PLAN_ID = '01936c8e-1c2a-7000-8000-000000000502';

interface GroceryListBody {
  id: string;
  items: {
    id: string;
    name: string;
    quantity: number;
    unit: string;
    grams?: number;
  }[];
}

interface EstimateBody {
  items: {
    itemId: string;
    estimate: {
      cents: number;
      basis: string;
      observedAt?: string;
      retailer?: string;
    };
    ageDays?: number;
  }[];
}

describe('Figure.NZ Stats NZ price CSV', () => {
  it('turns quantities into honest unit prices', () => {
    expect(parseFigureNzQuantity('1kg')).toEqual({ quantity: 1000, unit: 'g' });
    expect(parseFigureNzQuantity('375g')).toEqual({ quantity: 375, unit: 'g' });
    expect(parseFigureNzQuantity('2 litres')).toEqual({ quantity: 2000, unit: 'ml' });
    expect(parseFigureNzQuantity('1 dozen')).toEqual({ quantity: 12, unit: 'each' });
    expect(parseFigureNzQuantity('6 pack')).toEqual({ quantity: 6, unit: 'each' });
    expect(parseFigureNzQuantity('1.5 litres')).toEqual({ quantity: 1500, unit: 'ml' });
    expect(parseFigureNzQuantity('1 pack of six 150 grams pottles')).toEqual({
      quantity: 900,
      unit: 'g',
    });
    expect(parseFigureNzQuantity('250ml, 6 pack')).toEqual({ quantity: 1500, unit: 'ml' });
    expect(parseFigureNzQuantity('a box of 100')).toEqual({ quantity: 100, unit: 'each' });
    expect(parseFigureNzQuantity('1')).toEqual({ quantity: 1, unit: 'each' });
    expect(parseFigureNzQuantity('5 pieces')).toEqual({ quantity: 5, unit: 'each' });
  });

  it('skips ranges, sizeless multipacks and chicken size numbers', () => {
    for (const raw of [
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

  it('reads the newest month with a value for each item and converts to kg, l or each', async () => {
    const text = await readFile(FIXTURE_PATH, 'utf8');
    const report = parseStatsNzPricesReport(text);
    expect(report.prices).toHaveLength(29);
    const byName = new Map(report.prices.map((price) => [price.name, price]));
    expect(byName.get('Apples')).toEqual({
      name: 'Apples',
      unitPriceCents: 450,
      unitPriceBasis: 'kg',
      observedAt: new Date('2026-06-01T00:00:00.000Z'),
    });
    expect(byName.get('Bacon (middle rashers)')).toMatchObject({
      unitPriceCents: 1500,
      unitPriceBasis: 'kg',
    });
    expect(byName.get('Celery')).toMatchObject({
      unitPriceCents: 400,
      unitPriceBasis: 'kg',
      observedAt: new Date('2025-01-01T00:00:00.000Z'),
    });
    expect(byName.get('Eggs')).toMatchObject({ unitPriceCents: 75, unitPriceBasis: 'each' });
    expect(byName.get('Flavoured yoghurt')).toMatchObject({
      unitPriceCents: 800,
      unitPriceBasis: 'kg',
    });
    expect(byName.get('Breakfast drink')).toMatchObject({
      unitPriceCents: 640,
      unitPriceBasis: 'l',
    });
    expect(byName.get('Soft drink')).toMatchObject({ unitPriceCents: 200, unitPriceBasis: 'l' });
    expect(byName.get('Tea bags')).toMatchObject({ unitPriceCents: 6, unitPriceBasis: 'each' });

    const skipped = new Map(
      report.skipped.map((skip) => [`${skip.item}|${skip.quantity}`, skip.reason]),
    );
    expect(skipped.get('Alfalfa sprouts|')).toContain('no month has a value');
    expect(skipped.get('Burger|1')).toContain('takeaway or restaurant');
    expect(skipped.get('Coffee|1')).toContain('takeaway or restaurant');
    expect(skipped.get('Chilled fruit juice or smoothies|1 to 1.5 litre')).toContain('range');
    expect(skipped.get('Two minute noodles|Multipack of 5')).toContain('multipack');
    expect(skipped.get('Whole cooked chicken|No. 15')).toContain('chicken size');
    expect(skipped.get('Soft drink|600ml')).toContain('another pack size');
    expect(skipped.get('Tea bags|a box of 25')).toContain('another pack size');
  });

  it('dry run reports skipped rows and changes nothing without a database', async () => {
    const logs: string[] = [];
    await main(['--dry-run', FIXTURE_PATH], {
      log: (message) => logs.push(message),
      error: (message) => logs.push(message),
    });
    const output = logs.join('\n');
    expect(output).toContain('Skipped Alfalfa sprouts: no month has a value');
    expect(output).toContain('Skipped Burger [2026-06, 1]: takeaway or restaurant item');
    expect(output).toContain('Skipped 8 rows.');
    expect(output).toContain('Dry run: parsed 29 national average prices for 29 items');
    expect(output).toContain('No database changes made.');
    expect(output).not.toContain('Imported');
  });
});

describe('Stats NZ import into the grocery estimate', () => {
  it('imports idempotently', async () => {
    const harness = await createHarness();
    try {
      const report = parseStatsNzPricesReport(await readFile(FIXTURE_PATH, 'utf8'));
      expect(
        await importNationalAveragePrices(harness.db, report.prices, harness.clock.now()),
      ).toBe(report.prices.length);
      const first = await harness.db.select().from(nationalAveragePrices);
      expect(first).toHaveLength(report.prices.length);

      const later = new Date(harness.clock.now().getTime() + 60_000);
      expect(await importNationalAveragePrices(harness.db, report.prices, later)).toBe(
        report.prices.length,
      );
      const second = await harness.db.select().from(nationalAveragePrices);
      expect(second).toHaveLength(report.prices.length);
      const apples = second.find((row) => row.name === 'Apples');
      expect(apples).toMatchObject({
        unitPriceCents: 450,
        unitPriceBasis: 'kg',
        updatedAt: later,
      });
      expect(apples?.observedAt?.toISOString()).toBe('2026-06-01T00:00:00.000Z');
    } finally {
      await harness.close();
    }
  });

  it('prices counted items by their grams and refuses wrong matches end to end', async () => {
    const harness = await createHarness();
    try {
      const user = await signUp(harness);
      const report = parseStatsNzPricesReport(await readFile(FIXTURE_PATH, 'utf8'));
      await importNationalAveragePrices(harness.db, report.prices, harness.clock.now());

      const recipe: Recipe = {
        id: RECIPE_ID,
        title: 'Price check plate',
        servings: 1,
        timeMin: 5,
        ingredients: [
          { name: 'Apple', quantity: 2, unit: 'each', grams: 300, category: 'produce' },
          { name: 'Cucumber', quantity: 1, unit: 'each', grams: 200, category: 'produce' },
          { name: 'Tomato', quantity: 1, unit: 'each', grams: 100, category: 'produce' },
          { name: 'Water', quantity: 100, unit: 'ml', grams: 100, category: 'other' },
          { name: 'Broccoli', quantity: 100, unit: 'g', grams: 100, category: 'produce' },
          { name: 'Milk', quantity: 200, unit: 'ml', grams: 205, category: 'dairy_eggs' },
          {
            name: 'Wholegrain bread',
            quantity: 1,
            unit: 'each',
            grams: 40,
            category: 'bakery',
          },
        ],
        steps: ['Serve.'],
        perServing: { energyKJ: 1000, proteinG: 10, carbsG: 20, fatG: 5, fibreG: 4 },
        tags: ['lunch'],
        origin: 'library',
      };
      const mealPlan: MealPlan = {
        id: MEAL_PLAN_ID,
        userId: user.userId,
        weekStart: '2026-12-21',
        status: 'active',
        days: [
          { date: '2026-12-21', meals: [{ slot: 'lunch', recipeId: RECIPE_ID, servings: 1 }] },
        ],
      };
      const created = await apiRequest(harness.app, '/v1/grocery-lists', {
        method: 'POST',
        token: user.accessToken,
        body: { title: 'Price check', mealPlanId: MEAL_PLAN_ID, mealPlan, recipes: [recipe] },
      });
      expect(created.status).toBe(201);
      const list = await readJson<GroceryListBody>(created);
      const apple = list.items.find((item) => item.name === 'Apple');
      expect(apple).toMatchObject({ quantity: 2, unit: 'each', grams: 300 });

      const response = await apiRequest(harness.app, `/v1/grocery-lists/${list.id}/estimate`, {
        token: user.accessToken,
      });
      expect(response.status).toBe(200);
      const estimate = await readJson<EstimateBody>(response);
      const nameById = new Map(list.items.map((item) => [item.id, item.name]));
      const byName = new Map(
        estimate.items.map((item) => [nameById.get(item.itemId) ?? item.itemId, item]),
      );
      expect(byName.get('Apple')?.estimate).toEqual({
        cents: 135,
        basis: 'national_average',
        observedAt: '2026-06-01T00:00:00.000Z',
      });
      expect(byName.get('Apple')?.ageDays).toBeGreaterThan(0);
      expect(byName.get('Cucumber')?.estimate).toMatchObject({
        cents: 240,
        basis: 'national_average',
      });
      expect(byName.get('Tomato')?.estimate).toMatchObject({
        cents: 100,
        basis: 'national_average',
      });
      expect(byName.get('Water')?.estimate).toEqual({ cents: 0, basis: 'none' });
      expect(byName.get('Broccoli')?.estimate).toMatchObject({
        cents: 80,
        basis: 'national_average',
      });
      expect(byName.get('Milk')?.estimate).toMatchObject({
        cents: 48,
        basis: 'national_average',
      });
      expect(byName.get('Wholegrain bread')?.estimate).toMatchObject({
        cents: 24,
        basis: 'national_average',
      });
    } finally {
      await harness.close();
    }
  });
});
