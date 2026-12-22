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

/** Base64url without padding, as used for PKCE values. */
const BASE64URL = /^[A-Za-z0-9_-]+$/;

export const SignInMethodsResponseSchema = z.strictObject({
  google: z.boolean(),
  emailCode: z.boolean(),
});
export type SignInMethods = z.infer<typeof SignInMethodsResponseSchema>;

export const StartGoogleSignInBodySchema = z.strictObject({
  /** base64url(SHA-256(codeVerifier)) without padding. */
  codeChallenge: z.string().length(43).regex(BASE64URL, 'Must be base64url without padding'),
});

export const StartGoogleSignInResponseSchema = z.strictObject({
  authorizationUrl: z.url(),
  state: NonEmptyString,
});

export const CompleteGoogleSignInBodySchema = z.strictObject({
  code: NonEmptyString.max(128),
  codeVerifier: z.string().min(43).max(128).regex(BASE64URL, 'Must be base64url without padding'),
});
