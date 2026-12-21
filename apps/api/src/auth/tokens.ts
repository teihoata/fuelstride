import { SignJWT, jwtVerify } from 'jose';

export const JWT_ISSUER = 'fuelstride';
export const JWT_AUDIENCE = 'fuelstride-api';

function secretKey(secret: string): Uint8Array {
  return new TextEncoder().encode(secret);
}

/** Signs a 15-minute (by default) HS256 access token for a user. */
export async function issueAccessToken(
  userId: string,
  options: { secret: string; ttlSeconds: number; now?: Date },
): Promise<string> {
  const nowSeconds = Math.floor((options.now ?? new Date()).getTime() / 1000);
  return new SignJWT({})
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(userId)
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setIssuedAt(nowSeconds)
    .setExpirationTime(nowSeconds + options.ttlSeconds)
    .sign(secretKey(options.secret));
}

/** Verifies an access token and returns the user id, or null when it is not valid. */
export async function verifyAccessToken(
  token: string,
  options: { secret: string; now?: Date },
): Promise<string | null> {
  try {
    const verified = await jwtVerify(token, secretKey(options.secret), {
      algorithms: ['HS256'],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      currentDate: options.now ?? new Date(),
    });
    return typeof verified.payload.sub === 'string' ? verified.payload.sub : null;
  } catch {
    return null;
  }
}
