import type { Allergen, DietaryPattern, DietaryPrefs } from '../schemas/identity.js';
import type { MealPlan, MealSlot, NutritionTargets, Recipe } from '../schemas/nutrition.js';
import { containsPhrase, normalizeText, stripDairyLookalikes } from './text.js';
import { parseLocalDate, roundTo, weekKey } from './validation.js';

/** Daily energy must be within ±10% of the target. */
export const ENERGY_TOLERANCE = 0.1;
/** Daily protein must be at least 90% of target and at most 125% of target. */
export const PROTEIN_LOWER_FACTOR = 0.9;
export const PROTEIN_UPPER_FACTOR = 1.25;
/** Absolute daily energy floor used by the validator (see targets.ts). */
export const MINIMUM_DAILY_ENERGY_KJ = 5000;

export type MealPlanViolation =
  | { type: 'missing_target'; date: string }
  | { type: 'unknown_recipe'; date: string; slot: MealSlot; recipeId: string }
  | {
      type: 'energy_out_of_range';
      date: string;
      actualKJ: number;
      targetKJ: number;
    }
  | { type: 'energy_below_floor'; date: string; actualKJ: number; floorKJ: number }
  | {
      type: 'protein_out_of_range';
      date: string;
      actualG: number;
      minG: number;
      maxG: number;
    }
  | {
      type: 'allergen';
      date: string;
      slot: MealSlot;
      recipeId: string;
      allergen: Allergen;
      ingredient: string;
    }
  | {
      type: 'excluded_food';
      date: string;
      slot: MealSlot;
      recipeId: string;
      food: string;
      ingredient: string;
    }
  | {
      type: 'dietary_pattern';
      date: string;
      slot: MealSlot;
      recipeId: string;
      pattern: DietaryPattern;
      ingredient: string;
    }
  | {
      type: 'weeknight_time_limit';
      date: string;
      slot: MealSlot;
      recipeId: string;
      timeMin: number;
      limitMin: number;
    }
  | { type: 'duplicate_dinner'; date: string; recipeId: string; previousDate: string };

const ALLERGEN_KEYWORDS: Record<Allergen, readonly string[]> = {
  gluten: [
    'wheat',
    'rye',
    'barley',
    'oats',
    'spelt',
    'flour',
    'bread',
    'pasta',
    'couscous',
    'bulgur',
    'semolina',
    'malt',
  ],
  crustaceans: ['crustacean', 'shrimp', 'prawn', 'crab', 'lobster', 'crayfish', 'koura'],
  egg: ['egg', 'mayonnaise', 'aioli', 'meringue'],
  fish: [
    'fish',
    'salmon',
    'tuna',
    'snapper',
    'cod',
    'hoki',
    'tarakihi',
    'sardine',
    'anchovy',
    'trout',
    'kahawai',
    'mackerel',
    'fish sauce',
  ],
  peanuts: ['peanut', 'peanut butter'],
  soybeans: [
    'soy',
    'soya',
    'soybean',
    'soyabean',
    'soymilk',
    'tofu',
    'tempeh',
    'edamame',
    'miso',
    'tamari',
  ],
  milk: [
    'milk',
    'butter',
    'buttermilk',
    'milkshake',
    'cheese',
    'cream',
    'yoghurt',
    'yogurt',
    'whey',
    'casein',
    'ghee',
    'kefir',
    'halloumi',
    'feta',
    'ricotta',
    'mascarpone',
    'paneer',
  ],
  tree_nuts: [
    'almond',
    'walnut',
    'cashew',
    'pistachio',
    'hazelnut',
    'pecan',
    'brazil nut',
    'macadamia',
    'pine nut',
    'chestnut',
  ],
  sesame: ['sesame', 'tahini'],
  lupin: ['lupin', 'lupini'],
  molluscs: [
    'mollusc',
    'mussel',
    'oyster',
    'scallop',
    'squid',
    'calamari',
    'octopus',
    'clam',
    'cockle',
    'paua',
    'pipi',
    'tuatua',
    'snail',
  ],
  sulphites: ['sulphite', 'sulfite', 'sulfur dioxide', 'sulphur dioxide'],
};

const ALLERGEN_ALIASES: Record<string, Allergen> = {
  gluten: 'gluten',
  wheat: 'gluten',
  crustacean: 'crustaceans',
  crustaceans: 'crustaceans',
  shellfish: 'crustaceans',
  egg: 'egg',
  eggs: 'egg',
  fish: 'fish',
  peanut: 'peanuts',
  peanuts: 'peanuts',
  soy: 'soybeans',
  soya: 'soybeans',
  soybean: 'soybeans',
  soybeans: 'soybeans',
  milk: 'milk',
  dairy: 'milk',
  'tree nut': 'tree_nuts',
  'tree nuts': 'tree_nuts',
  nuts: 'tree_nuts',
  sesame: 'sesame',
  lupin: 'lupin',
  mollusc: 'molluscs',
  molluscs: 'molluscs',
  sulphite: 'sulphites',
  sulphites: 'sulphites',
  sulfite: 'sulphites',
  sulfites: 'sulphites',
};

const MEAT_KEYWORDS = [
  'beef',
  'pork',
  'lamb',
  'chicken',
  'turkey',
  'mince',
  'bacon',
  'ham',
  'sausage',
  'salami',
  'steak',
  'venison',
  'duck',
  'goat',
  'meat',
  'poultry',
  'chorizo',
  'prosciutto',
  'mutton',
  'liver',
  'offal',
  'pate',
  'terrine',
  'pastrami',
  'hamburger',
];

const FISH_KEYWORDS = [
  ...ALLERGEN_KEYWORDS.fish,
  ...ALLERGEN_KEYWORDS.crustaceans,
  ...ALLERGEN_KEYWORDS.molluscs,
];

const DAIRY_KEYWORDS = ALLERGEN_KEYWORDS.milk;

const EGG_KEYWORDS = [...ALLERGEN_KEYWORDS.egg, 'custard'];

const ANIMAL_OTHER_KEYWORDS = [
  'honey',
  'gelatin',
  'gelatine',
  'lard',
  'tallow',
  'fish sauce',
  'oyster sauce',
  'worcestershire sauce',
  'rennet',
  'isinglass',
];

type AnimalCategory = 'meat' | 'fish' | 'dairy' | 'egg' | 'animal_other';

const DIETARY_TAG_CATEGORIES: Record<string, readonly AnimalCategory[]> = {
  meat: ['meat'],
  poultry: ['meat'],
  chicken: ['meat'],
  beef: ['meat'],
  pork: ['meat'],
  fish: ['fish'],
  seafood: ['fish'],
  shellfish: ['fish'],
  crustacean: ['fish'],
  crustaceans: ['fish'],
  mollusc: ['fish'],
  molluscs: ['fish'],
  dairy: ['dairy'],
  milk: ['dairy'],
  cheese: ['dairy'],
  egg: ['egg'],
  eggs: ['egg'],
  honey: ['animal_other'],
  gelatin: ['animal_other'],
  gelatine: ['animal_other'],
};

function tagToken(tag: string): string {
  const normalised = normalizeText(tag);
  const match = /^(?:contains|allergen) (.+)$/.exec(normalised);
  return match?.[1] ?? normalised;
}

function tagAllergens(tags: readonly string[]): Map<Allergen, string> {
  const found = new Map<Allergen, string>();
  for (const tag of tags) {
    const allergen = ALLERGEN_ALIASES[tagToken(tag)];
    if (allergen !== undefined && !found.has(allergen)) {
      found.set(allergen, `tag:${tag}`);
    }
  }
  return found;
}

function allergenSource(recipe: Recipe, allergen: Allergen): string | undefined {
  const fromTag = tagAllergens(recipe.tags).get(allergen);
  if (fromTag !== undefined) {
    return fromTag;
  }
  for (const ingredient of recipe.ingredients) {
    const normalised = normalizeText(ingredient.name);
    const text = allergen === 'milk' ? stripDairyLookalikes(normalised) : normalised;
    if (ALLERGEN_KEYWORDS[allergen].some((keyword) => containsPhrase(text, keyword))) {
      return ingredient.name;
    }
  }
  return undefined;
}

function forbiddenAnimalCategories(pattern: DietaryPattern): ReadonlySet<AnimalCategory> {
  switch (pattern) {
    case 'omnivore':
      return new Set();
    case 'vegetarian':
      return new Set(['meat', 'fish']);
    case 'vegan':
      return new Set(['meat', 'fish', 'dairy', 'egg', 'animal_other']);
    case 'pescatarian':
      return new Set(['meat']);
  }
}

function animalCategoriesInName(name: string): AnimalCategory[] {
  const normalised = normalizeText(name);
  const categories: AnimalCategory[] = [];
  if (MEAT_KEYWORDS.some((keyword) => containsPhrase(normalised, keyword))) {
    categories.push('meat');
  }
  if (FISH_KEYWORDS.some((keyword) => containsPhrase(normalised, keyword))) {
    categories.push('fish');
  }
  if (DAIRY_KEYWORDS.some((keyword) => containsPhrase(stripDairyLookalikes(normalised), keyword))) {
    categories.push('dairy');
  }
  if (EGG_KEYWORDS.some((keyword) => containsPhrase(normalised, keyword))) {
    categories.push('egg');
  }
  if (ANIMAL_OTHER_KEYWORDS.some((keyword) => containsPhrase(normalised, keyword))) {
    categories.push('animal_other');
  }
  return categories;
}

function dietaryPatternSource(recipe: Recipe, pattern: DietaryPattern): string | undefined {
  const forbidden = forbiddenAnimalCategories(pattern);
  if (forbidden.size === 0) {
    return undefined;
  }
  for (const tag of recipe.tags) {
    const categories = DIETARY_TAG_CATEGORIES[tagToken(tag)] ?? [];
    if (categories.some((category) => forbidden.has(category))) {
      return `tag:${tag}`;
    }
  }
  for (const ingredient of recipe.ingredients) {
    const categories = animalCategoriesInName(ingredient.name);
    if (categories.some((category) => forbidden.has(category))) {
      return ingredient.name;
    }
  }
  return undefined;
}

function indexRecipes(
  recipes: ReadonlyMap<string, Recipe> | readonly Recipe[],
): ReadonlyMap<string, Recipe> {
  if (Array.isArray(recipes)) {
    const map = new Map<string, Recipe>();
    for (const recipe of recipes as readonly Recipe[]) {
      map.set(recipe.id, recipe);
    }
    return map;
  }
  return recipes as ReadonlyMap<string, Recipe>;
}

function targetLookup(targets: NutritionTargets | readonly NutritionTargets[]): {
  single?: NutritionTargets;
  byDate: Map<string, NutritionTargets>;
} {
  if (Array.isArray(targets)) {
    return {
      byDate: new Map(
        (targets as readonly NutritionTargets[]).map((target) => [target.date, target]),
      ),
    };
  }
  return { single: targets as NutritionTargets, byDate: new Map() };
}

/**
 * Validate a meal plan against its daily targets and the user's dietary prefs.
 *
 * Checks:
 * - daily energy within 10% of target (`ENERGY_TOLERANCE`), and never below
 *   the absolute daily energy floor
 * - daily protein within 90–125% of target
 * - no declared allergens (ingredient keywords and `contains:<allergen>` tags)
 * - no dislikes (whole-word ingredient match)
 * - dietary pattern respected (ingredient keywords and `contains:<food>` tags)
 * - weeknight dinners (Monday–Friday) within `maxWeeknightMinutes`
 * - no dinner recipe repeated in the same calendar week
 *
 * `targets` may be one target applied to every day or a list matched by date.
 * `recipes` supplies the recipe lookup (array or map by id). All violations
 * are returned; an empty array means the plan is valid.
 */
export function validateMealPlan(
  plan: MealPlan,
  targets: NutritionTargets | readonly NutritionTargets[],
  prefs: DietaryPrefs,
  recipes: ReadonlyMap<string, Recipe> | readonly Recipe[],
): MealPlanViolation[] {
  const recipeMap = indexRecipes(recipes);
  const targetSource = targetLookup(targets);
  const violations: MealPlanViolation[] = [];
  const dinnersByWeek = new Map<string, Map<string, string>>();

  for (const day of plan.days) {
    const parsedDate = parseLocalDate(day.date, 'mealPlan.days.date');
    const target = targetSource.single ?? targetSource.byDate.get(day.date);
    if (target === undefined) {
      violations.push({ type: 'missing_target', date: day.date });
    }
    const week = weekKey(day.date);
    let weekDinners = dinnersByWeek.get(week);
    if (weekDinners === undefined) {
      weekDinners = new Map();
      dinnersByWeek.set(week, weekDinners);
    }

    let energyKJ = 0;
    let proteinG = 0;
    for (const meal of day.meals) {
      const recipe = recipeMap.get(meal.recipeId);
      if (recipe === undefined) {
        violations.push({
          type: 'unknown_recipe',
          date: day.date,
          slot: meal.slot,
          recipeId: meal.recipeId,
        });
        continue;
      }
      energyKJ += recipe.perServing.energyKJ * meal.servings;
      proteinG += recipe.perServing.proteinG * meal.servings;

      for (const allergen of prefs.allergens) {
        const source = allergenSource(recipe, allergen);
        if (source !== undefined) {
          violations.push({
            type: 'allergen',
            date: day.date,
            slot: meal.slot,
            recipeId: meal.recipeId,
            allergen,
            ingredient: source,
          });
        }
      }

      const reportedDislikes = new Set<string>();
      for (const ingredient of recipe.ingredients) {
        for (const dislike of prefs.dislikes) {
          if (!reportedDislikes.has(dislike) && containsPhrase(ingredient.name, dislike)) {
            reportedDislikes.add(dislike);
            violations.push({
              type: 'excluded_food',
              date: day.date,
              slot: meal.slot,
              recipeId: meal.recipeId,
              food: dislike,
              ingredient: ingredient.name,
            });
          }
        }
      }

      const patternSource = dietaryPatternSource(recipe, prefs.pattern);
      if (patternSource !== undefined) {
        violations.push({
          type: 'dietary_pattern',
          date: day.date,
          slot: meal.slot,
          recipeId: meal.recipeId,
          pattern: prefs.pattern,
          ingredient: patternSource,
        });
      }

      if (
        meal.slot === 'dinner' &&
        parsedDate.dayOfWeek <= 5 &&
        recipe.timeMin > prefs.maxWeeknightMinutes
      ) {
        violations.push({
          type: 'weeknight_time_limit',
          date: day.date,
          slot: meal.slot,
          recipeId: meal.recipeId,
          timeMin: recipe.timeMin,
          limitMin: prefs.maxWeeknightMinutes,
        });
      }

      if (meal.slot === 'dinner') {
        const previousDate = weekDinners.get(meal.recipeId);
        if (previousDate !== undefined) {
          violations.push({
            type: 'duplicate_dinner',
            date: day.date,
            recipeId: meal.recipeId,
            previousDate,
          });
        } else {
          weekDinners.set(meal.recipeId, day.date);
        }
      }
    }

    if (target === undefined) {
      continue;
    }
    const roundedEnergyKJ = Math.round(energyKJ);
    if (roundedEnergyKJ < MINIMUM_DAILY_ENERGY_KJ) {
      violations.push({
        type: 'energy_below_floor',
        date: day.date,
        actualKJ: roundedEnergyKJ,
        floorKJ: MINIMUM_DAILY_ENERGY_KJ,
      });
    }
    if (Math.abs(energyKJ - target.energyKJ) > target.energyKJ * ENERGY_TOLERANCE) {
      violations.push({
        type: 'energy_out_of_range',
        date: day.date,
        actualKJ: roundedEnergyKJ,
        targetKJ: target.energyKJ,
      });
    }
    const minProteinG = target.proteinG * PROTEIN_LOWER_FACTOR;
    const maxProteinG = target.proteinG * PROTEIN_UPPER_FACTOR;
    if (proteinG < minProteinG || proteinG > maxProteinG) {
      violations.push({
        type: 'protein_out_of_range',
        date: day.date,
        actualG: roundTo(proteinG, 1),
        minG: roundTo(minProteinG, 1),
        maxG: roundTo(maxProteinG, 1),
      });
    }
  }
  return violations;
}

/** The violations that mean a person must not be served a recipe: what they cannot or will not eat. */
export function unsuitableMeals(
  plan: MealPlan,
  prefs: DietaryPrefs,
  recipes: ReadonlyMap<string, Recipe> | readonly Recipe[],
): MealPlanViolation[] {
  const anyTarget: NutritionTargets = {
    date: plan.weekStart,
    dayType: 'rest',
    energyKJ: 0,
    proteinG: 0,
    carbsG: 0,
    fatG: 0,
    fibreG: 0,
    fluidMl: 0,
  };
  return validateMealPlan(plan, anyTarget, prefs, recipes).filter(
    (violation) =>
      violation.type === 'allergen' ||
      violation.type === 'excluded_food' ||
      violation.type === 'dietary_pattern',
  );
}
