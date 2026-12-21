import {
  RecipeSchema,
  recipeNutrition,
  type Aisle,
  type FoodComposition,
  type Ingredient,
  type Nutrition,
  type QuantityUnit,
  type Recipe,
} from '@fuelstride/core';

import { SEED_FOODS } from './foods.js';

interface SeedIngredient {
  foodId: string;
  quantity: number;
  unit: QuantityUnit;
  grams: number;
  category: Aisle;
}

interface SeedRecipe {
  title: string;
  servings: number;
  timeMin: number;
  ingredients: SeedIngredient[];
  steps: string[];
  tags: string[];
}

function ing(
  foodId: string,
  quantity: number,
  unit: QuantityUnit,
  grams: number,
  category: Aisle,
): SeedIngredient {
  return { foodId, quantity, unit, grams, category };
}

const SEED_RECIPES: readonly SeedRecipe[] = [
  {
    title: 'Overnight oats with berries',
    servings: 2,
    timeMin: 10,
    ingredients: [
      ing('FS-OATS', 80, 'g', 80, 'pantry'),
      ing('FS-MILK', 200, 'ml', 205, 'dairy_eggs'),
      ing('FS-GREEK-YOGHURT', 100, 'g', 100, 'dairy_eggs'),
      ing('FS-BERRIES', 100, 'g', 100, 'frozen'),
      ing('FS-CHIA', 10, 'g', 10, 'pantry'),
    ],
    steps: [
      'Combine the oats, milk, yoghurt and chia seeds in a jar.',
      'Chill overnight, then top with the berries before serving.',
    ],
    tags: ['breakfast', 'vegetarian', 'high-fibre', 'quick', 'contains:milk', 'contains:gluten'],
  },
  {
    title: 'Kumara and egg breakfast hash',
    servings: 2,
    timeMin: 20,
    ingredients: [
      ing('FS-KUMARA', 300, 'g', 300, 'produce'),
      ing('FS-EGG', 3, 'each', 150, 'dairy_eggs'),
      ing('FS-SPINACH', 80, 'g', 80, 'produce'),
      ing('FS-OLIVE-OIL', 15, 'ml', 14, 'pantry'),
      ing('FS-PAPRIKA', 2, 'tsp', 5, 'pantry'),
    ],
    steps: [
      'Dice the kumara and roast with oil and paprika until tender.',
      'Wilt the spinach in the pan, then add the eggs and cook to your liking.',
    ],
    tags: ['breakfast', 'vegetarian', 'gluten-free', 'high-protein', 'contains:egg'],
  },
  {
    title: 'Banana cottage cheese pancakes',
    servings: 2,
    timeMin: 15,
    ingredients: [
      ing('FS-BANANA', 2, 'each', 240, 'produce'),
      ing('FS-EGG', 2, 'each', 100, 'dairy_eggs'),
      ing('FS-COTTAGE-CHEESE', 120, 'g', 120, 'dairy_eggs'),
      ing('FS-OATS', 60, 'g', 60, 'pantry'),
      ing('FS-BAKING-POWDER', 1, 'tsp', 4, 'pantry'),
    ],
    steps: [
      'Mash the bananas and whisk in the eggs and cottage cheese.',
      'Stir through the oats and baking powder, then cook small pancakes in a non-stick pan.',
    ],
    tags: [
      'breakfast',
      'vegetarian',
      'high-protein',
      'quick',
      'contains:milk',
      'contains:egg',
      'contains:gluten',
    ],
  },
  {
    title: 'Hoki and egg rice bowl',
    servings: 2,
    timeMin: 20,
    ingredients: [
      ing('FS-HOKI', 160, 'g', 160, 'meat_seafood'),
      ing('FS-BROWN-RICE', 200, 'g', 200, 'pantry'),
      ing('FS-EGG', 2, 'each', 100, 'dairy_eggs'),
      ing('FS-SPRING-ONION', 2, 'each', 30, 'produce'),
      ing('FS-SOY-SAUCE', 2, 'tbsp', 30, 'pantry'),
      ing('FS-SESAME-OIL', 1, 'tsp', 5, 'pantry'),
    ],
    steps: [
      'Warm the cooked brown rice and divide between two bowls.',
      'Top with flaked smoked fish, a soft-boiled egg and spring onion, then drizzle with soy and sesame oil.',
    ],
    tags: [
      'breakfast',
      'pescatarian',
      'high-protein',
      'contains:fish',
      'contains:egg',
      'contains:soybeans',
      'contains:gluten',
      'contains:sesame',
    ],
  },
  {
    title: 'Berry chia pudding with yoghurt',
    servings: 2,
    timeMin: 10,
    ingredients: [
      ing('FS-CHIA', 30, 'g', 30, 'pantry'),
      ing('FS-GREEK-YOGHURT', 250, 'g', 250, 'dairy_eggs'),
      ing('FS-BERRIES', 150, 'g', 150, 'frozen'),
      ing('FS-HONEY', 1, 'tbsp', 21, 'pantry'),
    ],
    steps: [
      'Stir the chia seeds through half the yoghurt and rest for 10 minutes to thicken.',
      'Layer with the remaining yoghurt and berries, and finish with honey.',
    ],
    tags: ['breakfast', 'vegetarian', 'gluten-free', 'high-fibre', 'quick', 'contains:milk'],
  },
  {
    title: 'Tomato and cheese scrambled eggs on toast',
    servings: 2,
    timeMin: 15,
    ingredients: [
      ing('FS-EGG', 4, 'each', 200, 'dairy_eggs'),
      ing('FS-TOMATO', 2, 'each', 240, 'produce'),
      ing('FS-WHOLEGRAIN-BREAD', 4, 'each', 160, 'bakery'),
      ing('FS-BUTTER', 10, 'g', 10, 'dairy_eggs'),
      ing('FS-CHIVES', 10, 'g', 10, 'produce'),
    ],
    steps: [
      'Toast the bread and chop the tomatoes.',
      'Scramble the eggs gently in butter with the tomatoes and chives, then spoon over the toast.',
    ],
    tags: ['breakfast', 'vegetarian', 'quick', 'contains:milk', 'contains:egg', 'contains:gluten'],
  },
  {
    title: 'Feijoa and banana breakfast smoothie',
    servings: 2,
    timeMin: 5,
    ingredients: [
      ing('FS-FEIJOA', 4, 'each', 200, 'produce'),
      ing('FS-BANANA', 1, 'each', 120, 'produce'),
      ing('FS-MILK', 300, 'ml', 310, 'dairy_eggs'),
      ing('FS-GREEK-YOGHURT', 100, 'g', 100, 'dairy_eggs'),
    ],
    steps: [
      'Scoop the feijoa flesh into a blender.',
      'Add the banana, milk and yoghurt and blend until smooth.',
    ],
    tags: ['breakfast', 'vegetarian', 'gluten-free', 'quick', 'seasonal-autumn', 'contains:milk'],
  },
  {
    title: 'Tofu scramble with spinach and tomato',
    servings: 2,
    timeMin: 15,
    ingredients: [
      ing('FS-TOFU', 250, 'g', 250, 'chilled'),
      ing('FS-SPINACH', 100, 'g', 100, 'produce'),
      ing('FS-TOMATO', 2, 'each', 240, 'produce'),
      ing('FS-OLIVE-OIL', 15, 'ml', 14, 'pantry'),
      ing('FS-TURMERIC', 1, 'tsp', 3, 'pantry'),
    ],
    steps: [
      'Crumble the tofu into a hot oiled pan with turmeric and cook for 5 minutes.',
      'Fold in the spinach and chopped tomato until wilted and warmed through.',
    ],
    tags: ['breakfast', 'vegan', 'vegetarian', 'gluten-free', 'high-protein', 'contains:soybeans'],
  },
  {
    title: 'Silverbeet and feta omelette',
    servings: 2,
    timeMin: 15,
    ingredients: [
      ing('FS-EGG', 4, 'each', 200, 'dairy_eggs'),
      ing('FS-SILVERBEET', 120, 'g', 120, 'produce'),
      ing('FS-FETA', 60, 'g', 60, 'dairy_eggs'),
      ing('FS-OLIVE-OIL', 10, 'ml', 9, 'pantry'),
    ],
    steps: [
      'Wilt the shredded silverbeet in a little oil.',
      'Pour over beaten eggs, scatter with feta and fold once set.',
    ],
    tags: [
      'breakfast',
      'vegetarian',
      'gluten-free',
      'high-protein',
      'seasonal-spring',
      'contains:egg',
      'contains:milk',
    ],
  },
  {
    title: 'Peach and oat bircher',
    servings: 2,
    timeMin: 10,
    ingredients: [
      ing('FS-OATS', 80, 'g', 80, 'pantry'),
      ing('FS-GREEK-YOGHURT', 200, 'g', 200, 'dairy_eggs'),
      ing('FS-PEACH', 2, 'each', 300, 'produce'),
      ing('FS-PUMPKIN-SEEDS', 20, 'g', 20, 'pantry'),
      ing('FS-HONEY', 1, 'tbsp', 21, 'pantry'),
    ],
    steps: [
      'Mix the oats and yoghurt and leave in the fridge overnight.',
      'Top with sliced peach, pumpkin seeds and honey.',
    ],
    tags: ['breakfast', 'vegetarian', 'high-carb', 'seasonal-summer', 'contains:milk'],
  },
  {
    title: 'Chicken and kumara salad bowl',
    servings: 2,
    timeMin: 25,
    ingredients: [
      ing('FS-CHICKEN', 250, 'g', 250, 'meat_seafood'),
      ing('FS-KUMARA', 250, 'g', 250, 'produce'),
      ing('FS-SALAD-GREENS', 100, 'g', 100, 'produce'),
      ing('FS-CUCUMBER', 1, 'each', 150, 'produce'),
      ing('FS-OLIVE-OIL', 20, 'ml', 18, 'pantry'),
      ing('FS-LEMON', 1, 'each', 60, 'produce'),
    ],
    steps: [
      'Roast the kumara and cook the chicken until done, then slice.',
      'Toss the greens and cucumber with oil and lemon and top with the chicken and kumara.',
    ],
    tags: ['lunch', 'high-protein', 'gluten-free', 'seasonal-autumn'],
  },
  {
    title: 'Tuna and bean salad',
    servings: 2,
    timeMin: 10,
    ingredients: [
      ing('FS-TUNA', 185, 'g', 185, 'pantry'),
      ing('FS-CANNELLINI', 240, 'g', 240, 'pantry'),
      ing('FS-TOMATO', 2, 'each', 240, 'produce'),
      ing('FS-CUCUMBER', 1, 'each', 150, 'produce'),
      ing('FS-RED-ONION', 0.5, 'each', 60, 'produce'),
      ing('FS-OLIVE-OIL', 15, 'ml', 14, 'pantry'),
      ing('FS-LEMON', 1, 'each', 60, 'produce'),
    ],
    steps: [
      'Drain the tuna and beans and add to a bowl with chopped tomato, cucumber and onion.',
      'Dress with olive oil and lemon and toss gently.',
    ],
    tags: ['lunch', 'pescatarian', 'gluten-free', 'high-protein', 'quick', 'contains:fish'],
  },
  {
    title: 'Halloumi and roast vegetable couscous',
    servings: 2,
    timeMin: 30,
    ingredients: [
      ing('FS-HALLOUMI', 120, 'g', 120, 'dairy_eggs'),
      ing('FS-COUSCOUS', 150, 'g', 150, 'pantry'),
      ing('FS-COURGETTE', 1, 'each', 200, 'produce'),
      ing('FS-CAPSICUM', 1, 'each', 160, 'produce'),
      ing('FS-OLIVE-OIL', 20, 'ml', 18, 'pantry'),
      ing('FS-LEMON', 1, 'each', 60, 'produce'),
    ],
    steps: [
      'Roast the courgette and capsicum with oil until tender and prepare the couscous.',
      'Slice the cooked halloumi and toss everything with lemon.',
    ],
    tags: ['lunch', 'vegetarian', 'seasonal-summer', 'contains:milk', 'contains:gluten'],
  },
  {
    title: 'Lentil and kumara soup',
    servings: 4,
    timeMin: 35,
    ingredients: [
      ing('FS-BROWN-LENTILS', 200, 'g', 200, 'pantry'),
      ing('FS-KUMARA', 400, 'g', 400, 'produce'),
      ing('FS-CARROT', 2, 'each', 240, 'produce'),
      ing('FS-ONION', 1, 'each', 120, 'produce'),
      ing('FS-STOCK', 1000, 'ml', 1000, 'pantry'),
      ing('FS-OLIVE-OIL', 15, 'ml', 14, 'pantry'),
    ],
    steps: [
      'Soften the onion in oil, then add the diced kumara, carrot, lentils and stock.',
      'Simmer until the lentils and vegetables are tender, then season and serve.',
    ],
    tags: ['lunch', 'vegan', 'vegetarian', 'gluten-free', 'high-fibre', 'batch', 'seasonal-winter'],
  },
  {
    title: 'Chicken and rice noodle salad',
    servings: 2,
    timeMin: 25,
    ingredients: [
      ing('FS-CHICKEN', 220, 'g', 220, 'meat_seafood'),
      ing('FS-RICE-NOODLES', 120, 'g', 120, 'pantry'),
      ing('FS-CUCUMBER', 1, 'each', 150, 'produce'),
      ing('FS-CARROT', 2, 'each', 240, 'produce'),
      ing('FS-LIME', 1, 'each', 60, 'produce'),
      ing('FS-FISH-SAUCE', 1, 'tbsp', 15, 'pantry'),
      ing('FS-PEANUTS', 30, 'g', 30, 'pantry'),
    ],
    steps: [
      'Cook the rice noodles and cool, then poach and slice the chicken.',
      'Toss with shredded cucumber and carrot, lime and fish sauce, and top with peanuts.',
    ],
    tags: ['lunch', 'high-protein', 'seasonal-summer', 'contains:fish', 'contains:peanuts'],
  },
  {
    title: 'Chickpea and spinach curry with rice',
    servings: 4,
    timeMin: 30,
    ingredients: [
      ing('FS-CHICKPEAS', 480, 'g', 480, 'pantry'),
      ing('FS-SPINACH', 150, 'g', 150, 'produce'),
      ing('FS-ONION', 1, 'each', 120, 'produce'),
      ing('FS-GARLIC', 3, 'each', 12, 'produce'),
      ing('FS-CURRY-POWDER', 2, 'tbsp', 12, 'pantry'),
      ing('FS-TOMATO', 3, 'each', 360, 'produce'),
      ing('FS-BROWN-RICE', 300, 'g', 300, 'pantry'),
      ing('FS-OLIVE-OIL', 15, 'ml', 14, 'pantry'),
    ],
    steps: [
      'Fry the onion, garlic and curry powder in oil, then add the tomatoes and chickpeas.',
      'Simmer for 15 minutes, fold in the spinach and serve with cooked brown rice.',
    ],
    tags: ['lunch', 'vegan', 'vegetarian', 'gluten-free', 'high-fibre', 'batch'],
  },
  {
    title: 'Beef mince and vegetable lettuce cups',
    servings: 2,
    timeMin: 20,
    ingredients: [
      ing('FS-BEEF-MINCE', 250, 'g', 250, 'meat_seafood'),
      ing('FS-LETTUCE', 1, 'each', 200, 'produce'),
      ing('FS-CARROT', 1, 'each', 120, 'produce'),
      ing('FS-SOY-SAUCE', 2, 'tbsp', 30, 'pantry'),
      ing('FS-GINGER', 1, 'tbsp', 6, 'produce'),
      ing('FS-SESAME-OIL', 1, 'tsp', 5, 'pantry'),
    ],
    steps: [
      'Brown the beef mince with ginger, soy sauce and sesame oil.',
      'Spoon into lettuce cups with grated carrot and wrap to eat.',
    ],
    tags: [
      'lunch',
      'high-protein',
      'quick',
      'contains:soybeans',
      'contains:gluten',
      'contains:sesame',
    ],
  },
  {
    title: 'Smoked salmon and cream cheese bagel',
    servings: 2,
    timeMin: 10,
    ingredients: [
      ing('FS-SALMON', 120, 'g', 120, 'meat_seafood'),
      ing('FS-CREAM-CHEESE', 80, 'g', 80, 'dairy_eggs'),
      ing('FS-BAGEL', 2, 'each', 200, 'bakery'),
      ing('FS-CAPERS', 15, 'g', 15, 'pantry'),
      ing('FS-LEMON', 1, 'each', 60, 'produce'),
    ],
    steps: [
      'Split and lightly toast the bagels, then spread with cream cheese.',
      'Fill with smoked salmon, capers and a squeeze of lemon.',
    ],
    tags: ['lunch', 'pescatarian', 'quick', 'contains:fish', 'contains:milk', 'contains:gluten'],
  },
  {
    title: 'Roast pumpkin and feta salad',
    servings: 2,
    timeMin: 30,
    ingredients: [
      ing('FS-PUMPKIN', 400, 'g', 400, 'produce'),
      ing('FS-FETA', 80, 'g', 80, 'dairy_eggs'),
      ing('FS-SPINACH', 100, 'g', 100, 'produce'),
      ing('FS-PUMPKIN-SEEDS', 20, 'g', 20, 'pantry'),
      ing('FS-OLIVE-OIL', 15, 'ml', 14, 'pantry'),
      ing('FS-BALSAMIC', 1, 'tbsp', 15, 'pantry'),
    ],
    steps: [
      'Roast the pumpkin cubes with oil until golden and tender.',
      'Toss the spinach with roasted pumpkin, feta, seeds and balsamic.',
    ],
    tags: ['lunch', 'vegetarian', 'gluten-free', 'seasonal-autumn', 'contains:milk'],
  },
  {
    title: 'Egg and salad wrap',
    servings: 2,
    timeMin: 12,
    ingredients: [
      ing('FS-EGG', 3, 'each', 150, 'dairy_eggs'),
      ing('FS-TORTILLA', 2, 'each', 140, 'bakery'),
      ing('FS-LETTUCE', 0.5, 'each', 100, 'produce'),
      ing('FS-TOMATO', 1, 'each', 120, 'produce'),
      ing('FS-AVOCADO', 1, 'each', 150, 'produce'),
    ],
    steps: [
      'Boil the eggs, cool and slice.',
      'Fill the wraps with lettuce, tomato, avocado and egg, then roll up.',
    ],
    tags: ['lunch', 'vegetarian', 'quick', 'contains:egg', 'contains:gluten'],
  },
  {
    title: 'Baked hoki with kumara mash and peas',
    servings: 2,
    timeMin: 35,
    ingredients: [
      ing('FS-HOKI', 280, 'g', 280, 'meat_seafood'),
      ing('FS-KUMARA', 400, 'g', 400, 'produce'),
      ing('FS-PEAS', 150, 'g', 150, 'frozen'),
      ing('FS-MILK', 50, 'ml', 50, 'dairy_eggs'),
      ing('FS-BUTTER', 15, 'g', 15, 'dairy_eggs'),
      ing('FS-LEMON', 1, 'each', 60, 'produce'),
    ],
    steps: [
      'Bake the hoki with lemon until it flakes, and boil the kumara until tender.',
      'Mash the kumara with milk and butter and serve with the fish and steamed peas.',
    ],
    tags: [
      'dinner',
      'pescatarian',
      'gluten-free',
      'high-protein',
      'contains:fish',
      'contains:milk',
    ],
  },
  {
    title: 'Lamb chops with new potatoes and beans',
    servings: 2,
    timeMin: 30,
    ingredients: [
      ing('FS-LAMB', 300, 'g', 300, 'meat_seafood'),
      ing('FS-POTATO', 400, 'g', 400, 'produce'),
      ing('FS-GREEN-BEANS', 200, 'g', 200, 'produce'),
      ing('FS-OLIVE-OIL', 15, 'ml', 14, 'pantry'),
      ing('FS-GARLIC', 2, 'each', 8, 'produce'),
      ing('FS-ROSEMARY', 1, 'tsp', 2, 'produce'),
    ],
    steps: [
      'Boil the potatoes and green beans until just tender.',
      'Pan-fry the lamb with garlic, rosemary and oil, then rest and serve alongside.',
    ],
    tags: ['dinner', 'high-protein', 'gluten-free', 'seasonal-winter'],
  },
  {
    title: 'Chicken and vegetable stir-fry with rice',
    servings: 2,
    timeMin: 25,
    ingredients: [
      ing('FS-CHICKEN', 250, 'g', 250, 'meat_seafood'),
      ing('FS-BROCCOLI', 200, 'g', 200, 'produce'),
      ing('FS-CARROT', 2, 'each', 240, 'produce'),
      ing('FS-CAPSICUM', 1, 'each', 160, 'produce'),
      ing('FS-SOY-SAUCE', 2, 'tbsp', 30, 'pantry'),
      ing('FS-GINGER', 1, 'tbsp', 6, 'produce'),
      ing('FS-BROWN-RICE', 200, 'g', 200, 'pantry'),
      ing('FS-SESAME-OIL', 1, 'tsp', 5, 'pantry'),
    ],
    steps: [
      'Stir-fry the chicken in sesame oil until golden, then add the ginger and vegetables.',
      'Add soy sauce and serve over warm brown rice.',
    ],
    tags: [
      'dinner',
      'high-protein',
      'quick',
      'contains:soybeans',
      'contains:gluten',
      'contains:sesame',
    ],
  },
  {
    title: 'Beef bolognese with spaghetti',
    servings: 4,
    timeMin: 40,
    ingredients: [
      ing('FS-BEEF-MINCE', 500, 'g', 500, 'meat_seafood'),
      ing('FS-CANNED-TOMATOES', 400, 'g', 400, 'pantry'),
      ing('FS-ONION', 1, 'each', 120, 'produce'),
      ing('FS-CARROT', 2, 'each', 240, 'produce'),
      ing('FS-SPAGHETTI', 350, 'g', 350, 'pantry'),
      ing('FS-GARLIC', 3, 'each', 12, 'produce'),
      ing('FS-OLIVE-OIL', 15, 'ml', 14, 'pantry'),
    ],
    steps: [
      'Brown the mince, then add softened onion, carrot, garlic and tomatoes.',
      'Simmer for 20 minutes while the spaghetti cooks, then serve the sauce over the pasta.',
    ],
    tags: ['dinner', 'high-protein', 'batch', 'contains:gluten'],
  },
  {
    title: 'Steamed mussels in tomato and garlic',
    servings: 2,
    timeMin: 25,
    ingredients: [
      ing('FS-MUSSELS', 600, 'g', 600, 'meat_seafood'),
      ing('FS-CANNED-TOMATOES', 400, 'g', 400, 'pantry'),
      ing('FS-ONION', 1, 'each', 120, 'produce'),
      ing('FS-GARLIC', 3, 'each', 12, 'produce'),
      ing('FS-OLIVE-OIL', 15, 'ml', 14, 'pantry'),
      ing('FS-PARSLEY', 20, 'g', 20, 'produce'),
      ing('FS-WHOLEGRAIN-BREAD', 2, 'each', 160, 'bakery'),
    ],
    steps: [
      'Saute the onion and garlic in oil, then add the tomatoes and bring to a simmer.',
      'Add the mussels, cover until they open and scatter with parsley. Serve with bread.',
    ],
    tags: ['dinner', 'pescatarian', 'contains:molluscs', 'contains:gluten', 'seasonal-winter'],
  },
  {
    title: 'Roast chicken, pumpkin and kumara traybake',
    servings: 4,
    timeMin: 50,
    ingredients: [
      ing('FS-CHICKEN', 600, 'g', 600, 'meat_seafood'),
      ing('FS-PUMPKIN', 400, 'g', 400, 'produce'),
      ing('FS-KUMARA', 400, 'g', 400, 'produce'),
      ing('FS-RED-ONION', 1, 'each', 120, 'produce'),
      ing('FS-OLIVE-OIL', 30, 'ml', 27, 'pantry'),
      ing('FS-THYME', 1, 'tsp', 2, 'produce'),
    ],
    steps: [
      'Chop the pumpkin, kumara and onion and arrange on a tray with the chicken and thyme.',
      'Drizzle with oil and roast until the chicken is cooked and the vegetables are golden.',
    ],
    tags: ['dinner', 'high-protein', 'gluten-free', 'seasonal-autumn'],
  },
  {
    title: 'Vegetarian chilli with beans',
    servings: 4,
    timeMin: 35,
    ingredients: [
      ing('FS-KIDNEY-BEANS', 400, 'g', 400, 'pantry'),
      ing('FS-BLACK-BEANS', 400, 'g', 400, 'pantry'),
      ing('FS-CANNED-TOMATOES', 400, 'g', 400, 'pantry'),
      ing('FS-ONION', 1, 'each', 120, 'produce'),
      ing('FS-CAPSICUM', 1, 'each', 160, 'produce'),
      ing('FS-BROWN-RICE', 300, 'g', 300, 'pantry'),
      ing('FS-OLIVE-OIL', 15, 'ml', 14, 'pantry'),
      ing('FS-CUMIN', 2, 'tsp', 6, 'pantry'),
    ],
    steps: [
      'Fry the onion and capsicum in oil with cumin, then add the beans and tomatoes.',
      'Simmer for 20 minutes and serve with brown rice.',
    ],
    tags: ['dinner', 'vegan', 'vegetarian', 'gluten-free', 'high-fibre', 'batch'],
  },
  {
    title: 'Tofu and vegetable noodle stir-fry',
    servings: 2,
    timeMin: 25,
    ingredients: [
      ing('FS-TOFU', 250, 'g', 250, 'chilled'),
      ing('FS-BOK-CHOY', 200, 'g', 200, 'produce'),
      ing('FS-CARROT', 2, 'each', 240, 'produce'),
      ing('FS-RICE-NOODLES', 120, 'g', 120, 'pantry'),
      ing('FS-SOY-SAUCE', 2, 'tbsp', 30, 'pantry'),
      ing('FS-GINGER', 1, 'tbsp', 6, 'produce'),
      ing('FS-SESAME-OIL', 1, 'tsp', 5, 'pantry'),
    ],
    steps: [
      'Pan-fry the cubed tofu in sesame oil until golden, then add ginger, carrot and bok choy.',
      'Stir through cooked rice noodles and soy sauce and serve hot.',
    ],
    tags: [
      'dinner',
      'vegan',
      'vegetarian',
      'quick',
      'contains:soybeans',
      'contains:gluten',
      'contains:sesame',
    ],
  },
  {
    title: 'Pork sausages with warm potato salad',
    servings: 4,
    timeMin: 35,
    ingredients: [
      ing('FS-PORK-SAUSAGES', 8, 'each', 480, 'meat_seafood'),
      ing('FS-POTATO', 600, 'g', 600, 'produce'),
      ing('FS-GREEK-YOGHURT', 100, 'g', 100, 'dairy_eggs'),
      ing('FS-SPRING-ONION', 3, 'each', 45, 'produce'),
      ing('FS-PEAS', 150, 'g', 150, 'frozen'),
    ],
    steps: [
      'Boil the potatoes and peas until tender and cook the sausages until browned.',
      'Toss the warm potatoes with yoghurt and spring onion and serve with the sausages.',
    ],
    tags: ['dinner', 'high-protein', 'contains:milk', 'contains:gluten'],
  },
  {
    title: "Lentil and mushroom shepherd's pie",
    servings: 4,
    timeMin: 50,
    ingredients: [
      ing('FS-BROWN-LENTILS', 300, 'g', 300, 'pantry'),
      ing('FS-MUSHROOMS', 300, 'g', 300, 'produce'),
      ing('FS-PEAS', 150, 'g', 150, 'frozen'),
      ing('FS-CARROT', 2, 'each', 240, 'produce'),
      ing('FS-POTATO', 600, 'g', 600, 'produce'),
      ing('FS-MILK', 80, 'ml', 80, 'dairy_eggs'),
      ing('FS-BUTTER', 20, 'g', 20, 'dairy_eggs'),
    ],
    steps: [
      'Cook the lentils, mushrooms, peas and carrot until tender, then spoon into a baking dish.',
      'Top with mashed potato made with milk and butter and bake until golden.',
    ],
    tags: [
      'dinner',
      'vegetarian',
      'gluten-free',
      'high-fibre',
      'batch',
      'seasonal-winter',
      'contains:milk',
    ],
  },
  {
    title: 'Thai red curry with chicken and vegetables',
    servings: 4,
    timeMin: 35,
    ingredients: [
      ing('FS-CHICKEN', 500, 'g', 500, 'meat_seafood'),
      ing('FS-COCONUT-MILK', 400, 'ml', 390, 'pantry'),
      ing('FS-RED-CURRY-PASTE', 60, 'g', 60, 'pantry'),
      ing('FS-COURGETTE', 2, 'each', 400, 'produce'),
      ing('FS-CAPSICUM', 1, 'each', 160, 'produce'),
      ing('FS-BROWN-RICE', 300, 'g', 300, 'pantry'),
      ing('FS-FISH-SAUCE', 1, 'tbsp', 15, 'pantry'),
    ],
    steps: [
      'Fry the curry paste, add the chicken and coat, then pour in the coconut milk.',
      'Add the vegetables and simmer until tender. Season with fish sauce and serve with rice.',
    ],
    tags: ['dinner', 'high-protein', 'contains:fish', 'contains:crustaceans'],
  },
  {
    title: 'Hoki, potato and broccoli traybake',
    servings: 2,
    timeMin: 35,
    ingredients: [
      ing('FS-HOKI', 280, 'g', 280, 'meat_seafood'),
      ing('FS-POTATO', 400, 'g', 400, 'produce'),
      ing('FS-BROCCOLI', 200, 'g', 200, 'produce'),
      ing('FS-OLIVE-OIL', 20, 'ml', 18, 'pantry'),
      ing('FS-LEMON', 1, 'each', 60, 'produce'),
      ing('FS-GARLIC', 2, 'each', 8, 'produce'),
    ],
    steps: [
      'Roast the potatoes and garlic in oil until nearly tender.',
      'Add the fish and broccoli and bake until the fish flakes, then serve with lemon.',
    ],
    tags: ['dinner', 'pescatarian', 'gluten-free', 'high-protein', 'contains:fish'],
  },
  {
    title: 'Venison mince and kumara hash',
    servings: 2,
    timeMin: 30,
    ingredients: [
      ing('FS-VENISON', 280, 'g', 280, 'meat_seafood'),
      ing('FS-KUMARA', 300, 'g', 300, 'produce'),
      ing('FS-ONION', 1, 'each', 120, 'produce'),
      ing('FS-CAPSICUM', 1, 'each', 160, 'produce'),
      ing('FS-OLIVE-OIL', 15, 'ml', 14, 'pantry'),
      ing('FS-PAPRIKA', 2, 'tsp', 5, 'pantry'),
    ],
    steps: [
      'Fry the diced kumara and onion in oil until tender and golden.',
      'Add the venison, capsicum and paprika and cook through, then serve.',
    ],
    tags: ['dinner', 'high-protein', 'gluten-free', 'seasonal-autumn'],
  },
  {
    title: 'Cauliflower and chickpea curry',
    servings: 4,
    timeMin: 35,
    ingredients: [
      ing('FS-CAULIFLOWER', 1, 'each', 600, 'produce'),
      ing('FS-CHICKPEAS', 480, 'g', 480, 'pantry'),
      ing('FS-COCONUT-MILK', 400, 'ml', 390, 'pantry'),
      ing('FS-CANNED-TOMATOES', 400, 'g', 400, 'pantry'),
      ing('FS-ONION', 1, 'each', 120, 'produce'),
      ing('FS-CURRY-POWDER', 2, 'tbsp', 12, 'pantry'),
      ing('FS-BROWN-RICE', 300, 'g', 300, 'pantry'),
    ],
    steps: [
      'Brown the onion and curry powder, then add the cauliflower, chickpeas and tomatoes.',
      'Stir in the coconut milk and simmer until the cauliflower is tender. Serve with rice.',
    ],
    tags: ['dinner', 'vegan', 'vegetarian', 'gluten-free', 'batch'],
  },
  {
    title: 'Prawn and courgette pasta',
    servings: 2,
    timeMin: 25,
    ingredients: [
      ing('FS-PRAWNS', 240, 'g', 240, 'meat_seafood'),
      ing('FS-SPAGHETTI', 200, 'g', 200, 'pantry'),
      ing('FS-COURGETTE', 1, 'each', 200, 'produce'),
      ing('FS-GARLIC', 2, 'each', 8, 'produce'),
      ing('FS-TOMATO', 3, 'each', 360, 'produce'),
      ing('FS-OLIVE-OIL', 15, 'ml', 14, 'pantry'),
      ing('FS-LEMON', 1, 'each', 60, 'produce'),
    ],
    steps: [
      'Cook the spaghetti and drain, keeping the pan hot with oil and garlic.',
      'Toss in the prawns, courgette and tomato until cooked, then fold through the pasta and lemon.',
    ],
    tags: ['dinner', 'pescatarian', 'quick', 'contains:crustaceans', 'contains:gluten'],
  },
  {
    title: 'Stuffed kumara with beans and cheese',
    servings: 2,
    timeMin: 30,
    ingredients: [
      ing('FS-KUMARA', 400, 'g', 400, 'produce'),
      ing('FS-KIDNEY-BEANS', 240, 'g', 240, 'pantry'),
      ing('FS-CHEDDAR', 80, 'g', 80, 'dairy_eggs'),
      ing('FS-TOMATO', 1, 'each', 120, 'produce'),
      ing('FS-SPRING-ONION', 2, 'each', 30, 'produce'),
      ing('FS-OLIVE-OIL', 10, 'ml', 9, 'pantry'),
    ],
    steps: [
      'Bake the kumara until soft and mash the beans with chopped tomato.',
      'Split the kumara, fill with beans, sprinkle with cheese and spring onion and serve.',
    ],
    tags: ['dinner', 'vegetarian', 'gluten-free', 'high-fibre', 'seasonal-winter', 'contains:milk'],
  },
  {
    title: 'Beef and broccoli noodle bowl',
    servings: 2,
    timeMin: 25,
    ingredients: [
      ing('FS-BEEF-MINCE', 250, 'g', 250, 'meat_seafood'),
      ing('FS-BROCCOLI', 250, 'g', 250, 'produce'),
      ing('FS-RICE-NOODLES', 120, 'g', 120, 'pantry'),
      ing('FS-SOY-SAUCE', 2, 'tbsp', 30, 'pantry'),
      ing('FS-GINGER', 1, 'tbsp', 6, 'produce'),
      ing('FS-SESAME-OIL', 1, 'tsp', 5, 'pantry'),
    ],
    steps: [
      'Cook the rice noodles and drain, then stir-fry the beef with ginger and sesame oil.',
      'Add the broccoli and soy sauce and toss through the noodles.',
    ],
    tags: [
      'dinner',
      'high-protein',
      'quick',
      'contains:soybeans',
      'contains:gluten',
      'contains:sesame',
    ],
  },
  {
    title: 'Roast vegetable and chickpea traybake',
    servings: 4,
    timeMin: 45,
    ingredients: [
      ing('FS-KUMARA', 400, 'g', 400, 'produce'),
      ing('FS-CAULIFLOWER', 400, 'g', 400, 'produce'),
      ing('FS-RED-ONION', 2, 'each', 240, 'produce'),
      ing('FS-CHICKPEAS', 480, 'g', 480, 'pantry'),
      ing('FS-OLIVE-OIL', 30, 'ml', 27, 'pantry'),
      ing('FS-LEMON', 1, 'each', 60, 'produce'),
      ing('FS-CUMIN', 2, 'tsp', 6, 'pantry'),
    ],
    steps: [
      'Toss the chopped vegetables and chickpeas with oil and cumin on a tray.',
      'Roast until golden and tender, then squeeze over lemon before serving.',
    ],
    tags: ['dinner', 'vegan', 'vegetarian', 'gluten-free', 'batch', 'seasonal-winter'],
  },
  {
    title: 'Chicken, leek and potato soup',
    servings: 4,
    timeMin: 40,
    ingredients: [
      ing('FS-CHICKEN', 400, 'g', 400, 'meat_seafood'),
      ing('FS-LEEK', 2, 'each', 300, 'produce'),
      ing('FS-POTATO', 500, 'g', 500, 'produce'),
      ing('FS-CARROT', 2, 'each', 240, 'produce'),
      ing('FS-STOCK', 1000, 'ml', 1000, 'pantry'),
      ing('FS-MILK', 100, 'ml', 100, 'dairy_eggs'),
    ],
    steps: [
      'Soften the sliced leek, then add potato, carrot, chicken and stock.',
      'Simmer until the vegetables and chicken are cooked, stir in milk and shred the chicken.',
    ],
    tags: ['dinner', 'high-protein', 'gluten-free', 'batch', 'seasonal-winter', 'contains:milk'],
  },
  {
    title: 'Baked eggs in tomato and capsicum sauce',
    servings: 2,
    timeMin: 25,
    ingredients: [
      ing('FS-EGG', 4, 'each', 200, 'dairy_eggs'),
      ing('FS-CANNED-TOMATOES', 400, 'g', 400, 'pantry'),
      ing('FS-CAPSICUM', 1, 'each', 160, 'produce'),
      ing('FS-ONION', 1, 'each', 120, 'produce'),
      ing('FS-OLIVE-OIL', 15, 'ml', 14, 'pantry'),
      ing('FS-SPINACH', 100, 'g', 100, 'produce'),
    ],
    steps: [
      'Simmer the onion, capsicum and tomatoes in oil with the spinach until thick.',
      'Make four wells, crack in the eggs, cover and cook until the whites are set.',
    ],
    tags: ['dinner', 'vegetarian', 'gluten-free', 'quick', 'contains:egg'],
  },
  {
    title: 'Apple with peanut butter',
    servings: 2,
    timeMin: 5,
    ingredients: [
      ing('FS-APPLE', 2, 'each', 300, 'produce'),
      ing('FS-PEANUT-BUTTER', 40, 'g', 40, 'pantry'),
    ],
    steps: ['Slice the apples into wedges and serve with peanut butter for dipping.'],
    tags: ['snack', 'vegan', 'vegetarian', 'gluten-free', 'quick', 'contains:peanuts'],
  },
  {
    title: 'Yoghurt with walnuts and honey',
    servings: 2,
    timeMin: 5,
    ingredients: [
      ing('FS-GREEK-YOGHURT', 300, 'g', 300, 'dairy_eggs'),
      ing('FS-WALNUTS', 30, 'g', 30, 'pantry'),
      ing('FS-HONEY', 1, 'tbsp', 21, 'pantry'),
    ],
    steps: [
      'Divide the yoghurt between bowls.',
      'Top with chopped walnuts and a drizzle of honey.',
    ],
    tags: ['snack', 'vegetarian', 'gluten-free', 'quick', 'contains:tree_nuts', 'contains:milk'],
  },
  {
    title: 'Carrot and hummus snack pack',
    servings: 2,
    timeMin: 5,
    ingredients: [
      ing('FS-CARROT', 3, 'each', 360, 'produce'),
      ing('FS-HUMMUS', 120, 'g', 120, 'chilled'),
    ],
    steps: ['Cut the carrots into sticks.', 'Pack with hummus for dipping.'],
    tags: ['snack', 'vegan', 'vegetarian', 'gluten-free', 'quick', 'contains:sesame'],
  },
  {
    title: 'Boiled eggs with chives',
    servings: 2,
    timeMin: 10,
    ingredients: [
      ing('FS-EGG', 4, 'each', 200, 'dairy_eggs'),
      ing('FS-CHIVES', 10, 'g', 10, 'produce'),
    ],
    steps: [
      'Boil the eggs until just set, then peel and halve.',
      'Season and scatter with chopped chives.',
    ],
    tags: ['snack', 'vegetarian', 'gluten-free', 'high-protein', 'quick', 'contains:egg'],
  },
  {
    title: 'Banana and cocoa oat balls',
    servings: 6,
    timeMin: 15,
    ingredients: [
      ing('FS-OATS', 120, 'g', 120, 'pantry'),
      ing('FS-BANANA', 2, 'each', 240, 'produce'),
      ing('FS-PEANUT-BUTTER', 80, 'g', 80, 'pantry'),
      ing('FS-COCOA', 20, 'g', 20, 'pantry'),
    ],
    steps: [
      'Mash the bananas and mix with oats, peanut butter and cocoa.',
      'Roll into balls and chill until firm.',
    ],
    tags: ['snack', 'vegan', 'vegetarian', 'quick', 'contains:peanuts', 'contains:gluten'],
  },
  {
    title: 'Berry and yoghurt frozen cups',
    servings: 4,
    timeMin: 10,
    ingredients: [
      ing('FS-BERRIES', 200, 'g', 200, 'frozen'),
      ing('FS-GREEK-YOGHURT', 400, 'g', 400, 'dairy_eggs'),
      ing('FS-HONEY', 1, 'tbsp', 21, 'pantry'),
    ],
    steps: [
      'Mix the yoghurt and honey, then layer with berries in four small cups.',
      'Freeze until firm and let soften slightly before eating.',
    ],
    tags: ['snack', 'vegetarian', 'gluten-free', 'seasonal-summer', 'contains:milk'],
  },
];

const FOODS_BY_ID: ReadonlyMap<string, FoodComposition> = new Map(
  SEED_FOODS.map((food) => [food.foodId, food]),
);

/** Stable UUID v7 identifiers for the seed library, so reseeding updates the same rows. */
export function seedRecipeId(index: number): string {
  return `01936c8e-1c2a-7000-8000-${(index + 1).toString(16).padStart(12, '0')}`;
}

/** Round calculated nutrition for storage and display (whole kJ, one decimal place for grams). */
export function roundNutrition(nutrition: Nutrition): Nutrition {
  const round1 = (value: number): number => Math.round(value * 10) / 10;
  return {
    energyKJ: Math.round(nutrition.energyKJ),
    proteinG: round1(nutrition.proteinG),
    carbsG: round1(nutrition.carbsG),
    fatG: round1(nutrition.fatG),
    fibreG: round1(nutrition.fibreG),
  };
}

/**
 * Build the complete seed recipe library. Ingredient names and per-serving nutrition are derived
 * from `SEED_FOODS` using the core `recipeNutrition` engine, so stored nutrition always matches
 * the ingredient gram weights.
 */
export function buildSeedRecipes(): Recipe[] {
  return SEED_RECIPES.map((seed, index) => {
    const ingredients: Ingredient[] = seed.ingredients.map((item) => {
      const food = FOODS_BY_ID.get(item.foodId);
      if (food === undefined) {
        throw new Error(`Seed recipe "${seed.title}" references unknown food ${item.foodId}`);
      }
      return {
        name: food.name,
        quantity: item.quantity,
        unit: item.unit,
        grams: item.grams,
        category: item.category,
        foodId: item.foodId,
      };
    });
    const base: Recipe = {
      id: seedRecipeId(index),
      title: seed.title,
      servings: seed.servings,
      timeMin: seed.timeMin,
      ingredients,
      steps: seed.steps,
      perServing: { energyKJ: 0, proteinG: 0, carbsG: 0, fatG: 0, fibreG: 0 },
      tags: seed.tags,
      origin: 'library',
    };
    return RecipeSchema.parse({
      ...base,
      perServing: roundNutrition(recipeNutrition(base, SEED_FOODS)),
    });
  });
}

/** The seed library, in its stored form. At least 40 original recipes suited to NZ seasons. */
export const SEED_RECIPE_LIBRARY: readonly Recipe[] = buildSeedRecipes();
