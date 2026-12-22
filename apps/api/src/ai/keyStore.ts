import { eq } from 'drizzle-orm';
import type { AiProvider } from '@fuelstride/core';

import type { Database } from '../db/client.js';
import { personalAiKeys, type PersonalAiKeyRow } from '../db/schema.js';
import { decryptSecret, encryptSecret, type EncryptedTokens } from '../jobs/sync/tokens.js';

/** AAD binding a personal key ciphertext to its owner and provider. */
export function personalAiKeyAad(userId: string, provider: AiProvider): string {
  return `ai_key:${userId}:${provider}`;
}

export function encryptPersonalAiKey(
  apiKey: string,
  key: Buffer,
  userId: string,
  provider: AiProvider,
): EncryptedTokens {
  return encryptSecret(apiKey, key, personalAiKeyAad(userId, provider));
}

export function decryptPersonalAiKey(row: PersonalAiKeyRow, key: Buffer): string {
  return decryptSecret(
    row.encryptedApiKey,
    row.tokenKeyId,
    key,
    personalAiKeyAad(row.userId, row.provider),
  );
}

export function personalApiKeyHint(apiKey: string): string {
  return apiKey.slice(-4);
}

export interface SavePersonalAiKeyInput {
  userId: string;
  provider: AiProvider;
  apiKey: string;
  key: Buffer;
  now: Date;
}

export async function savePersonalAiKey(
  db: Database,
  input: SavePersonalAiKeyInput,
): Promise<PersonalAiKeyRow> {
  const { userId, provider, apiKey, key, now } = input;
  const encrypted = encryptPersonalAiKey(apiKey, key, userId, provider);
  const rows = await db
    .insert(personalAiKeys)
    .values({
      userId,
      provider,
      tokenKeyId: encrypted.keyId,
      encryptedApiKey: encrypted.encrypted,
      keyHint: personalApiKeyHint(apiKey),
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: personalAiKeys.userId,
      set: {
        provider,
        tokenKeyId: encrypted.keyId,
        encryptedApiKey: encrypted.encrypted,
        keyHint: personalApiKeyHint(apiKey),
        updatedAt: now,
      },
    })
    .returning();
  const row = rows[0];
  if (row === undefined) throw new Error('Failed to save the personal AI key');
  return row;
}

export async function loadPersonalAiKey(
  db: Database,
  userId: string,
): Promise<PersonalAiKeyRow | null> {
  const rows = await db
    .select()
    .from(personalAiKeys)
    .where(eq(personalAiKeys.userId, userId))
    .limit(1);
  return rows[0] ?? null;
}

export async function deletePersonalAiKey(db: Database, userId: string): Promise<void> {
  await db.delete(personalAiKeys).where(eq(personalAiKeys.userId, userId));
}
