import { z } from 'zod';

import { NonEmptyString } from '../schemas/primitives.js';
import { UserSchema } from '../schemas/identity.js';

export const RequestOtpBodySchema = z.strictObject({
  email: z.email(),
});

export const VerifyOtpBodySchema = z.strictObject({
  email: z.email(),
  code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code'),
});

export const RefreshTokenBodySchema = z.strictObject({
  refreshToken: NonEmptyString,
});

export const LogoutBodySchema = z.strictObject({
  refreshToken: NonEmptyString,
});

export const AuthTokensSchema = z.strictObject({
  accessToken: NonEmptyString,
  refreshToken: NonEmptyString,
});
export type AuthTokens = z.infer<typeof AuthTokensSchema>;

export const VerifyOtpResponseSchema = z.strictObject({
  accessToken: NonEmptyString,
  refreshToken: NonEmptyString,
  user: UserSchema,
});
