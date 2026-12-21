import { sql } from 'drizzle-orm';

import type { Database } from '../../db/client.js';
import { recipes } from '../../db/schema.js';
import { SEED_RECIPE_LIBRARY } from './library.js';

/**
 * Insert or update the original seed recipe library. Existing rows with the same ids are updated
 * in place, so running the seed again after editing the data is safe and idempotent.
 */
export async function seedRecipeLibrary(db: Database, now: Date = new Date()): Promise<number> {
  if (SEED_RECIPE_LIBRARY.length === 0) return 0;
  const rows = SEED_RECIPE_LIBRARY.map((recipe) => ({
    id: recipe.id,
    title: recipe.title,
    servings: recipe.servings,
    timeMin: recipe.timeMin,
    ingredients: recipe.ingredients,
    steps: recipe.steps,
    perServing: recipe.perServing,
    tags: recipe.tags,
    origin: recipe.origin,
    createdAt: now,
    updatedAt: now,
  }));
  await db
    .insert(recipes)
    .values(rows)
    .onConflictDoUpdate({
      target: recipes.id,
      set: {
        title: sql`excluded.title`,
        servings: sql`excluded.servings`,
        timeMin: sql`excluded.time_min`,
        ingredients: sql`excluded.ingredients`,
        steps: sql`excluded.steps`,
        perServing: sql`excluded.per_serving`,
        tags: sql`excluded.tags`,
        origin: sql`excluded.origin`,
        updatedAt: now,
      },
    });
  return rows.length;
}
