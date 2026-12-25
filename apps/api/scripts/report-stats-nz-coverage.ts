/**
 * Reports, for every ingredient in the shipped recipe library, which Stats NZ national average
 * price it gets (and the estimate for the recipe's first use of it), or none.
 *
 *   npx tsx apps/api/scripts/report-stats-nz-coverage.ts /path/to/figure-nz-weighted-average-prices.csv
 */
import { readFileSync } from 'node:fs';

import {
  estimateItem,
  matchNationalAverageName,
  type NationalAveragePrice,
  type QuantityUnit,
} from '@fuelstride/core';

import { SEED_RECIPE_LIBRARY } from '../src/jobs/meals/library.js';
import { parseStatsNzPricesReport } from '../src/statsNzPrices.js';

interface IngredientUse {
  name: string;
  quantity: number;
  unit: QuantityUnit;
  grams: number;
}

function firstUses(): IngredientUse[] {
  const uses = new Map<string, IngredientUse>();
  for (const recipe of SEED_RECIPE_LIBRARY) {
    for (const ingredient of recipe.ingredients) {
      if (uses.has(ingredient.name)) continue;
      uses.set(ingredient.name, {
        name: ingredient.name,
        quantity: ingredient.quantity,
        unit: ingredient.unit,
        grams: ingredient.grams,
      });
    }
  }
  return [...uses.values()].sort((left, right) => left.name.localeCompare(right.name));
}

function main(): void {
  const file = process.argv[2];
  if (file === undefined || file.length === 0) {
    throw new Error(
      'Usage: npx tsx apps/api/scripts/report-stats-nz-coverage.ts <stats-nz-prices.csv>',
    );
  }
  const parsed = parseStatsNzPricesReport(readFileSync(file, 'utf8'));
  const averages: NationalAveragePrice[] = parsed.prices.map((price) => ({
    name: price.name,
    unitPriceCents: price.unitPriceCents,
    unitPriceBasis: price.unitPriceBasis,
    ...(price.observedAt === null ? {} : { observedAt: price.observedAt.toISOString() }),
  }));
  const uses = firstUses();
  let priced = 0;
  for (const use of uses) {
    const estimate = estimateItem(use, [], averages);
    const matched = averages.find(
      (average) => matchNationalAverageName(use.name, average.name) !== undefined,
    );
    const used = `${String(use.quantity)} ${use.unit}${use.grams > 0 ? ` (${String(use.grams)} g)` : ''}`;
    if (estimate.basis === 'national_average' && matched !== undefined) {
      priced += 1;
      const month =
        matched.observedAt === undefined ? 'month unknown' : matched.observedAt.slice(0, 7);
      console.log(
        `${use.name.padEnd(24)} -> ${matched.name} ${matched.unitPriceBasis}, ${month}; ${used} = ${String(estimate.cents)} cents`,
      );
    } else if (matched !== undefined) {
      console.log(
        `${use.name.padEnd(24)} -> none (matched ${matched.name} ${matched.unitPriceBasis}, incompatible with ${used})`,
      );
    } else {
      console.log(`${use.name.padEnd(24)} -> none`);
    }
  }
  console.log(
    `\nCoverage: ${String(priced)} of ${String(uses.length)} recipe ingredients get a national average estimate.`,
  );
}

main();
