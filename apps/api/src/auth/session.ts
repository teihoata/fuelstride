import type { Config } from '../config.js';
import { generateOpaqueToken, hashToken, uuidv7 } from '../crypto.js';
import type { Database } from '../db/client.js';
import { refreshTokens } from '../db/schema.js';
import { issueAccessToken } from './tokens.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Starts a new refresh token family for a person who has just signed in. */
export async function startSession(
  db: Database,
  config: Config,
  userId: string,
  at: Date,
): Promise<{ accessToken: string; refreshToken: string }> {
  const accessToken = await issueAccessToken(userId, {
    secret: config.jwtSecret,
    ttlSeconds: config.tokens.accessTtlSeconds,
    now: at,
  });
  const refreshToken = generateOpaqueToken();
  await db.insert(refreshTokens).values({
    id: uuidv7(at.getTime()),
    userId,
    familyId: uuidv7(at.getTime()),
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(at.getTime() + config.tokens.refreshTtlDays * DAY_MS),
    createdAt: at,
  });
  return { accessToken, refreshToken };
}
