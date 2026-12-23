import type { Aisle, PantryItem } from '../schemas/grocery.js';
import { AISLES } from '../schemas/grocery.js';
import type { QuantityUnit } from '../schemas/primitives.js';
import type { MealPlan, Recipe } from '../schemas/nutrition.js';
import { normalizeNameTokens } from './matching.js';
import type { CanonicalUnit } from './units.js';
import { roundUpToKitchenQuantity, toCanonical } from './units.js';

/**
 * A grocery item produced by the engine before the API assigns its id,
 * checked state and price estimate.
 */
export interface GroceryListItemDraft {
  name: string;
  quantity: number;
  unit: QuantityUnit;
  grams?: number;
  aisle: Aisle;
  fromRecipeIds: string[];
}

export interface GroceryListOptions {
  /** People the list feeds. A meal's servings are one person's portions. Default 1. */
  householdSize?: number;
}

interface Accumulator {
  name: string;
  nameKey: string;
  unit: CanonicalUnit;
  quantity: number;
  grams: number;
  allGramsKnown: boolean;
  /** A recipe measured it in teaspoons or tablespoons. */
  spooned: boolean;
  /** Grams in a millilitre, once a measure by volume has been added to one by weight. */
  density?: number;
  aisle: Aisle;
  fromRecipeIds: string[];
}

function nameKeyOf(name: string): string {
  const tokens = normalizeNameTokens(name);
  return tokens.length > 0 ? tokens.join(' ') : name.trim().toLowerCase();
}

function itemKey(nameKey: string, unit: CanonicalUnit): string {
  return `${nameKey}|${unit}`;
}

function roundGrams(grams: number): number {
  return Math.round(grams * 10) / 10;
}

function sumIngredients(
  mealPlan: MealPlan,
  recipes: readonly Recipe[],
  householdSize: number,
): Map<string, Accumulator> {
  const recipesById = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  const accumulators = new Map<string, Accumulator>();

  for (const day of mealPlan.days) {
    for (const meal of day.meals) {
      const recipe = recipesById.get(meal.recipeId);
      if (recipe === undefined) {
        throw new RangeError(`Unknown recipe in meal plan: ${meal.recipeId}`);
      }
      const scale = (meal.servings * householdSize) / recipe.servings;
      for (const ingredient of recipe.ingredients) {
        const canonical = toCanonical(ingredient.quantity * scale, ingredient.unit);
        const nameKey = nameKeyOf(ingredient.name);
        const key = itemKey(nameKey, canonical.unit);
        let entry = accumulators.get(key);
        if (entry === undefined) {
          entry = {
            name: ingredient.name.trim(),
            nameKey,
            unit: canonical.unit,
            quantity: 0,
            grams: 0,
            allGramsKnown: true,
            spooned: false,
            aisle: ingredient.category,
            fromRecipeIds: [],
          };
          accumulators.set(key, entry);
        }
        entry.quantity += canonical.quantity;
        entry.spooned ||= ingredient.unit === 'tsp' || ingredient.unit === 'tbsp';
        if (ingredient.grams > 0) {
          entry.grams += ingredient.grams * scale;
        } else {
          entry.allGramsKnown = false;
        }
        if (!entry.fromRecipeIds.includes(recipe.id)) {
          entry.fromRecipeIds.push(recipe.id);
        }
      }
    }
  }
  return accumulators;
}

/** One line for something recipes give both by weight and by volume, in grams. */
function mergeVolumeIntoMass(accumulators: Map<string, Accumulator>): void {
  for (const [key, volume] of accumulators) {
    if (volume.unit !== 'ml' || !volume.allGramsKnown || volume.quantity <= 0) continue;
    const mass = accumulators.get(itemKey(volume.nameKey, 'g'));
    if (mass === undefined) continue;
    mass.density = volume.grams / volume.quantity;
    mass.quantity += volume.grams;
    for (const id of volume.fromRecipeIds) {
      if (!mass.fromRecipeIds.includes(id)) mass.fromRecipeIds.push(id);
    }
    accumulators.delete(key);
  }
}

function pantryTotalsByKey(pantry: readonly PantryItem[], weekStart: string): Map<string, number> {
  const totals = new Map<string, number>();
  for (const item of pantry) {
    if (item.expiresOn !== undefined && item.expiresOn < weekStart) {
      continue;
    }
    const canonical = toCanonical(item.quantity, item.unit);
    if (canonical.quantity <= 0) {
      continue;
    }
    const key = itemKey(nameKeyOf(item.name), canonical.unit);
    totals.set(key, (totals.get(key) ?? 0) + canonical.quantity);
  }
  return totals;
}

/** What the pantry holds of one line, in the line's unit: weight and volume convert when known. */
function heldInPantry(entry: Accumulator, totals: ReadonlyMap<string, number>): number {
  const same = totals.get(itemKey(entry.nameKey, entry.unit)) ?? 0;
  const density =
    entry.density ??
    (entry.unit === 'ml' && entry.allGramsKnown ? entry.grams / entry.quantity : undefined);
  if (density === undefined || entry.unit === 'each') return same;
  if (entry.unit === 'g') {
    return same + (totals.get(itemKey(entry.nameKey, 'ml')) ?? 0) * density;
  }
  return same + (totals.get(itemKey(entry.nameKey, 'g')) ?? 0) / density;
}

/**
 * Build a weekly grocery list from a meal plan.
 *
 * A meal's servings are one person's portions, so ingredients are scaled by the
 * planned servings times the household size, over the portions the recipe
 * makes. They are summed per normalised ingredient name and canonical unit (g,
 * ml or each), and a volume joins a weight of the same ingredient when its
 * grams are known. Valid pantry items are subtracted. What is left is rounded
 * up to an amount a person can measure (spoons for small spooned amounts),
 * grouped and sorted in the aisle order, and each item records the recipes it
 * came from.
 */
export function buildGroceryList(
  mealPlan: MealPlan,
  recipes: readonly Recipe[],
  pantry: readonly PantryItem[],
  options: GroceryListOptions = {},
): GroceryListItemDraft[] {
  const householdSize = options.householdSize ?? 1;
  if (!Number.isInteger(householdSize) || householdSize < 1) {
    throw new RangeError('Household size must be a whole number of people, one or more');
  }
  const accumulators = sumIngredients(mealPlan, recipes, householdSize);
  mergeVolumeIntoMass(accumulators);
  const pantryTotals = pantryTotalsByKey(pantry, mealPlan.weekStart);

  const items: GroceryListItemDraft[] = [];
  for (const entry of accumulators.values()) {
    const remaining = entry.quantity - heldInPantry(entry, pantryTotals);
    if (remaining <= 1e-9) {
      continue;
    }
    const amount = roundUpToKitchenQuantity(remaining, entry.unit, entry.spooned);
    let grams: number | undefined;
    if (entry.unit === 'g') {
      grams = amount.quantity;
    } else if (entry.allGramsKnown && entry.quantity > 0) {
      const bought = toCanonical(amount.quantity, amount.unit).quantity;
      grams = roundGrams((entry.grams / entry.quantity) * bought);
    }
    const item: GroceryListItemDraft = {
      name: entry.name,
      quantity: amount.quantity,
      unit: amount.unit,
      aisle: entry.aisle,
      fromRecipeIds: entry.fromRecipeIds,
    };
    if (grams !== undefined) {
      item.grams = grams;
    }
    items.push(item);
  }

  items.sort((left, right) => {
    const aisleDifference = AISLES.indexOf(left.aisle) - AISLES.indexOf(right.aisle);
    if (aisleDifference !== 0) {
      return aisleDifference;
    }
    return left.name.toLowerCase().localeCompare(right.name.toLowerCase(), 'en-NZ');
  });

  return items;
}
