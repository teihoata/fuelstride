import type { Aisle, PantryItem } from '../schemas/grocery.js';
import { AISLES } from '../schemas/grocery.js';
import type { MealPlan, Recipe } from '../schemas/nutrition.js';
import { normalizeNameTokens } from './matching.js';
import type { CanonicalUnit } from './units.js';
import { roundUpToBuyingQuantity, toCanonical } from './units.js';

/**
 * A grocery item produced by the engine before the API assigns its id,
 * checked state and price estimate.
 */
export interface GroceryListItemDraft {
  name: string;
  quantity: number;
  unit: CanonicalUnit;
  grams?: number;
  aisle: Aisle;
  fromRecipeIds: string[];
}

interface Accumulator {
  name: string;
  unit: CanonicalUnit;
  quantity: number;
  grams: number;
  allGramsKnown: boolean;
  aisle: Aisle;
  fromRecipeIds: string[];
}

function itemKey(name: string, unit: CanonicalUnit): string {
  const tokens = normalizeNameTokens(name);
  const base = tokens.length > 0 ? tokens.join(' ') : name.trim().toLowerCase();
  return `${base}|${unit}`;
}

function roundGrams(grams: number): number {
  return Math.round(grams * 10) / 10;
}

/**
 * Build a weekly grocery list from a meal plan.
 *
 * Ingredients are scaled by the planned servings and summed per normalised
 * ingredient name and canonical unit (g, ml or each; teaspoons, tablespoons
 * and cups convert to ml). Valid pantry items are subtracted by the same
 * normalised name and compatible unit. Quantities are then rounded up to a
 * sensible buying increment, grouped and sorted in the aisle order, and each
 * item records the recipes it came from.
 */
export function buildGroceryList(
  mealPlan: MealPlan,
  recipes: readonly Recipe[],
  pantry: readonly PantryItem[],
): GroceryListItemDraft[] {
  const recipesById = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  const accumulators = new Map<string, Accumulator>();

  for (const day of mealPlan.days) {
    for (const meal of day.meals) {
      const recipe = recipesById.get(meal.recipeId);
      if (recipe === undefined) {
        throw new RangeError(`Unknown recipe in meal plan: ${meal.recipeId}`);
      }
      const scale = meal.servings / recipe.servings;
      for (const ingredient of recipe.ingredients) {
        const canonical = toCanonical(ingredient.quantity * scale, ingredient.unit);
        const key = itemKey(ingredient.name, canonical.unit);
        let entry = accumulators.get(key);
        if (entry === undefined) {
          entry = {
            name: ingredient.name.trim(),
            unit: canonical.unit,
            quantity: 0,
            grams: 0,
            allGramsKnown: true,
            aisle: ingredient.category,
            fromRecipeIds: [],
          };
          accumulators.set(key, entry);
        }
        entry.quantity += canonical.quantity;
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

  const pantryTotals = new Map<string, number>();
  for (const item of pantry) {
    if (item.expiresOn !== undefined && item.expiresOn < mealPlan.weekStart) {
      continue;
    }
    const canonical = toCanonical(item.quantity, item.unit);
    if (canonical.quantity <= 0) {
      continue;
    }
    const key = itemKey(item.name, canonical.unit);
    pantryTotals.set(key, (pantryTotals.get(key) ?? 0) + canonical.quantity);
  }

  const items: GroceryListItemDraft[] = [];
  for (const [key, entry] of accumulators) {
    const inPantry = pantryTotals.get(key) ?? 0;
    const remaining = entry.quantity - inPantry;
    if (remaining <= 1e-9) {
      continue;
    }
    const quantity = roundUpToBuyingQuantity(remaining, entry.unit);
    let grams: number | undefined;
    if (entry.unit === 'g') {
      grams = quantity;
    } else if (entry.allGramsKnown && entry.quantity > 0) {
      grams = roundGrams((entry.grams / entry.quantity) * quantity);
    }
    const item: GroceryListItemDraft = {
      name: entry.name,
      quantity,
      unit: entry.unit,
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
