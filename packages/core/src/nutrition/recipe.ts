import type { Ingredient, Nutrition, Recipe } from '../schemas/nutrition.js';
import type { FoodComposition } from './foodfiles.js';
import { normalizeText } from './text.js';
import { requireNonNegativeNumber, requirePositiveNumber } from './validation.js';

export type FoodLookup = ReadonlyMap<string, FoodComposition> | readonly FoodComposition[];

function indexFoods(foods: FoodLookup): {
  byId: Map<string, FoodComposition>;
  byName: Map<string, FoodComposition>;
} {
  const list: readonly FoodComposition[] = Array.isArray(foods)
    ? foods
    : [...(foods as ReadonlyMap<string, FoodComposition>).values()];
  const byId = new Map<string, FoodComposition>();
  const byName = new Map<string, FoodComposition>();
  for (const food of list) {
    byId.set(normalizeText(food.foodId).toUpperCase(), food);
    byName.set(normalizeText(food.name), food);
  }
  return { byId, byName };
}

function findFood(
  ingredient: Ingredient,
  index: { byId: Map<string, FoodComposition>; byName: Map<string, FoodComposition> },
): FoodComposition {
  if (ingredient.foodId !== undefined) {
    const byId = index.byId.get(normalizeText(ingredient.foodId).toUpperCase());
    if (byId !== undefined) {
      return byId;
    }
  }
  const byName = index.byName.get(normalizeText(ingredient.name));
  if (byName === undefined) {
    const key = ingredient.foodId ?? ingredient.name;
    throw new Error(`No food composition found for ingredient "${ingredient.name}" (${key})`);
  }
  return byName;
}

/**
 * Sum the FOODfiles composition of a recipe's ingredients and return the
 * nutrition per serving. Ingredients are scaled by `grams / 100`; `foodId` is
 * matched first, then the ingredient name (case-insensitive, exact name).
 */
export function recipeNutrition(recipe: Recipe, foods: FoodLookup): Nutrition {
  requirePositiveNumber(recipe.servings, 'recipe.servings');
  if (!Number.isInteger(recipe.servings)) {
    throw new RangeError('recipe.servings must be an integer');
  }
  const index = indexFoods(foods);
  const totals: Nutrition = {
    energyKJ: 0,
    proteinG: 0,
    carbsG: 0,
    fatG: 0,
    fibreG: 0,
  };
  for (const ingredient of recipe.ingredients) {
    const food = findFood(ingredient, index);
    const scale = requireNonNegativeNumber(ingredient.grams, 'ingredient.grams') / 100;
    totals.energyKJ += food.energyKJ * scale;
    totals.proteinG += food.proteinG * scale;
    totals.carbsG += food.carbsG * scale;
    totals.fatG += food.fatG * scale;
    totals.fibreG += food.fibreG * scale;
  }
  return {
    energyKJ: totals.energyKJ / recipe.servings,
    proteinG: totals.proteinG / recipe.servings,
    carbsG: totals.carbsG / recipe.servings,
    fatG: totals.fatG / recipe.servings,
    fibreG: totals.fibreG / recipe.servings,
  };
}

/**
 * Return a copy of the recipe that makes `servings` servings instead of its
 * original count. Ingredient quantities and gram weights are scaled; steps,
 * tags and per-serving nutrition stay the same. The original is not mutated.
 */
export function scaleRecipe(recipe: Recipe, servings: number): Recipe {
  requirePositiveNumber(servings, 'servings');
  if (!Number.isInteger(servings)) {
    throw new RangeError('servings must be an integer');
  }
  const factor = servings / recipe.servings;
  return {
    ...recipe,
    servings,
    ingredients: recipe.ingredients.map((ingredient) => ({
      ...ingredient,
      quantity: ingredient.quantity * factor,
      grams: ingredient.grams * factor,
    })),
  };
}
