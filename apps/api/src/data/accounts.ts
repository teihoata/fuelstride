import { uuidv7 } from '../crypto.js';
import type { Database } from '../db/client.js';
import { consents, profiles, users, type UserRow } from '../db/schema.js';
import { DEFAULT_DIETARY } from '../routes/mappers.js';

/** Creates a person with their empty profile and consent. Run it inside a transaction. */
export async function createAccount(
  db: Pick<Database, 'insert'>,
  input: { email: string; googleSub?: string; at: Date },
): Promise<UserRow> {
  const { email, at } = input;
  const googleSub = input.googleSub ?? null;
  const userId = uuidv7(at.getTime());
  await db.insert(users).values({ id: userId, email, googleSub, createdAt: at });
  await db.insert(profiles).values({
    userId,
    dietary: DEFAULT_DIETARY,
    createdAt: at,
    updatedAt: at,
  });
  await db.insert(consents).values({
    userId,
    aiProcessing: false,
    aiSources: [],
    grantedAt: at,
  });
  return { id: userId, email, googleSub, createdAt: at };
}
