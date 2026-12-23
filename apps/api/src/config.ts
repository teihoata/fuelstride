import { resolveGeminiModel } from '@fuelstride/ai';
import { z } from 'zod';

import { parseAllowedEmails, type AllowedEmails } from './auth/allowList.js';

const LogLevelSchema = z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']);
export type LogLevel = z.infer<typeof LogLevelSchema>;

export const PROVIDER_NAMES = [
  'oura',
  'whoop',
  'polar',
  'withings',
  'garmin',
  'strava',
  'google_health',
] as const;
export type ProviderName = (typeof PROVIDER_NAMES)[number];

const PROVIDER_LABELS: Record<ProviderName, string> = {
  oura: 'Oura',
  whoop: 'WHOOP',
  polar: 'Polar',
  withings: 'Withings',
  garmin: 'Garmin',
  strava: 'Strava',
  google_health: 'Google Health',
};

const PROVIDER_ENV_PREFIX: Record<ProviderName, string> = {
  oura: 'OURA',
  whoop: 'WHOOP',
  polar: 'POLAR',
  withings: 'WITHINGS',
  garmin: 'GARMIN',
  strava: 'STRAVA',
  google_health: 'GOOGLE_HEALTH',
};

const EmailProviderSchema = z.enum(['log', 'resend']);
const AiProviderSchema = z.enum(['anthropic', 'gemini']);

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().min(1).default('0.0.0.0'),
  PORT: z.coerce.number().int().min(1).max(65535).default(8787),
  LOG_LEVEL: LogLevelSchema.default('info'),
  DATABASE_URL: z.string().refine((value) => /^postgres(?:ql)?:\/\//.test(value), {
    error: 'must be a postgres:// or postgresql:// URL',
  }),
  JWT_SECRET: z.string().min(32, 'must be at least 32 characters'),
  TOKEN_ENCRYPTION_KEY: z.string().refine(isValidEncryptionKey, {
    error: 'must be 32 bytes encoded as base64 or hex',
  }),
  FUELSTRIDE_AI_PROVIDER: AiProviderSchema.default('anthropic'),
  ANTHROPIC_API_KEY: z.string().min(1).optional(),
  FUELSTRIDE_AI_MODEL: z.string().min(1).optional(),
  GEMINI_API_KEY: z.string().min(1).optional(),
  FUELSTRIDE_GEMINI_MODEL: z.string().min(1).optional(),
  EMAIL_PROVIDER: EmailProviderSchema.optional(),
  RESEND_API_KEY: z.string().min(1).optional(),
  EMAIL_FROM: z.string().min(3).optional(),
  CORS_ALLOWED_ORIGINS: z.string().default(''),
  // Empty counts as off, so a blank line in .env or a compose default does not stop the server.
  GARMIN_PERSONAL_API_ENABLED: z
    .enum(['true', 'false', ''])
    .default('false')
    .transform((value) => value === 'true'),
  PUBLIC_URL: z.string().default(''),
  LEGAL_OPERATOR_NAME: z.string().trim().default(''),
  LEGAL_CONTACT_EMAIL: z
    .string()
    .trim()
    .pipe(z.union([z.literal(''), z.email()]))
    .default(''),
  GOOGLE_SIGNIN_CLIENT_ID: z.string().default(''),
  GOOGLE_SIGNIN_CLIENT_SECRET: z.string().default(''),
  AUTH_ALLOWED_EMAILS: z.string().optional(),
  BODY_LIMIT_BYTES: z.coerce.number().int().positive().default(1_048_576),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
  RATE_LIMIT_IP_MAX: z.coerce.number().int().positive().default(300),
  RATE_LIMIT_USER_MAX: z.coerce.number().int().positive().default(120),
  RATE_LIMIT_AUTH_MAX: z.coerce.number().int().positive().default(15),
  TRUST_PROXY: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  OTP_TTL_SECONDS: z.coerce.number().int().positive().default(600),
  OTP_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
  REFRESH_REUSE_GRACE_SECONDS: z.coerce.number().int().nonnegative().default(30),
  COACH_DAILY_MESSAGE_LIMIT: z.coerce.number().int().positive().default(50),
  SSE_HEARTBEAT_MS: z.coerce.number().int().positive().default(15_000),
});

function isValidEncryptionKey(value: string): boolean {
  if (/^[0-9a-fA-F]{64}$/.test(value)) return true;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(value)) return false;
  return Buffer.from(value, 'base64').length === 32;
}

function parseEncryptionKey(value: string): Buffer {
  if (/^[0-9a-fA-F]{64}$/.test(value)) return Buffer.from(value, 'hex');
  return Buffer.from(value, 'base64');
}

function parseOrigins(value: string): string[] {
  return value
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0)
    .map((origin) => {
      let parsed: URL;
      try {
        parsed = new URL(origin);
      } catch {
        throw new Error(`Invalid configuration: CORS_ALLOWED_ORIGINS: "${origin}" is not a URL`);
      }
      if (parsed.origin !== origin) {
        throw new Error(
          `Invalid configuration: CORS_ALLOWED_ORIGINS: "${origin}" must be an origin with no path`,
        );
      }
      return origin;
    });
}

export interface GoogleSignInConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

function parsePublicUrl(value: string): string | null {
  const given = value.trim().replace(/\/$/, '');
  if (given === '') return null;
  if (!URL.canParse(given) || !/^https?:/.test(given) || new URL(given).origin !== given) {
    throw new Error(
      'Invalid configuration: PUBLIC_URL must be an origin such as https://api.example.test',
    );
  }
  return given;
}

function resolveGoogleSignIn(
  env: z.infer<typeof EnvSchema>,
  publicUrl: string | null,
  allowedEmails: AllowedEmails,
): { googleSignIn: GoogleSignInConfig | null; warning: string | null } {
  const off = (reason: string) => ({
    googleSignIn: null,
    warning: `Google sign-in is disabled: ${reason}`,
  });
  const clientId = env.GOOGLE_SIGNIN_CLIENT_ID;
  const clientSecret = env.GOOGLE_SIGNIN_CLIENT_SECRET;
  if (clientId === '' || clientSecret === '') {
    return off('GOOGLE_SIGNIN_CLIENT_ID and GOOGLE_SIGNIN_CLIENT_SECRET are not set.');
  }
  if (publicUrl === null) return off('PUBLIC_URL is not set.');
  const nobody = allowedEmails === null || (allowedEmails !== '*' && allowedEmails.size === 0);
  if (env.NODE_ENV === 'production' && nobody) {
    return off('AUTH_ALLOWED_EMAILS lists nobody. Set the allowed addresses, or * for anyone.');
  }
  const redirectUri = `${publicUrl}/v1/auth/google/callback`;
  return { googleSignIn: { clientId, clientSecret, redirectUri }, warning: null };
}

export interface ProviderCredentials {
  clientId: string;
  clientSecret: string;
}

export type EmailConfig =
  { provider: 'log' } | { provider: 'resend'; apiKey: string; from: string };

export interface RateLimits {
  windowMs: number;
  ipMax: number;
  userMax: number;
  authMax: number;
}

export interface Config {
  nodeEnv: z.infer<typeof EnvSchema>['NODE_ENV'];
  host: string;
  port: number;
  logLevel: LogLevel;
  databaseUrl: string;
  jwtSecret: string;
  tokenEncryptionKey: Buffer;
  aiProvider: 'anthropic' | 'gemini';
  anthropicApiKey: string | undefined;
  aiModel: string | undefined;
  geminiApiKey: string | undefined;
  geminiModel: string;
  email: EmailConfig | null;
  /** The server's public origin, for when it cannot be read from the request. */
  publicUrl: string | null;
  /** Who `/privacy` and `/terms` say to contact. */
  legal: { operatorName: string | null; contactEmail: string | null };
  googleSignIn: GoogleSignInConfig | null;
  allowedEmails: AllowedEmails;
  providers: Record<ProviderName, ProviderCredentials | null>;
  /** People may connect Garmin with their own key: for personal, non-commercial use only. */
  garminPersonalApi: boolean;
  corsAllowedOrigins: string[];
  bodyLimitBytes: number;
  rateLimits: RateLimits;
  trustProxy: boolean;
  otp: { ttlSeconds: number; maxAttempts: number };
  tokens: { accessTtlSeconds: number; refreshTtlDays: number; reuseGraceSeconds: number };
  coachDailyMessageLimit: number;
  sseHeartbeatMs: number;
  /** One line per optional feature that is switched off, logged once at startup. */
  warnings: string[];
}

function resolveEmail(env: z.infer<typeof EnvSchema>): {
  email: EmailConfig | null;
  warning: string | null;
} {
  const explicit = env.EMAIL_PROVIDER;
  if (explicit === 'log') return { email: { provider: 'log' }, warning: null };

  if (explicit === 'resend' || env.RESEND_API_KEY !== undefined) {
    if (env.RESEND_API_KEY === undefined || env.EMAIL_FROM === undefined) {
      return {
        email: null,
        warning:
          'Email is disabled: RESEND_API_KEY and EMAIL_FROM are required for the Resend email sender.',
      };
    }
    return {
      email: { provider: 'resend', apiKey: env.RESEND_API_KEY, from: env.EMAIL_FROM },
      warning: null,
    };
  }

  if (env.NODE_ENV === 'production') {
    return {
      email: null,
      warning:
        'Email is disabled: set EMAIL_PROVIDER=resend with RESEND_API_KEY and EMAIL_FROM to send sign-in codes.',
    };
  }
  return { email: { provider: 'log' }, warning: null };
}

/**
 * Reads and validates the API's environment at boot. A bad value stops the process with a list of
 * what is wrong, instead of failing later on a request. Optional features without a key are
 * switched off and reported in `warnings`, so the server still starts.
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const result = EnvSchema.safeParse(env);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid configuration: ${details}`);
  }
  const data = result.data;
  const warnings: string[] = [];
  const providers = {} as Record<ProviderName, ProviderCredentials | null>;
  for (const provider of PROVIDER_NAMES) {
    const prefix = PROVIDER_ENV_PREFIX[provider];
    const clientId = env[`${prefix}_CLIENT_ID`];
    const clientSecret = env[`${prefix}_CLIENT_SECRET`];
    if (
      clientId !== undefined &&
      clientId.length > 0 &&
      clientSecret !== undefined &&
      clientSecret.length > 0
    ) {
      providers[provider] = { clientId, clientSecret };
    } else {
      providers[provider] = null;
      if (provider === 'garmin' && data.GARMIN_PERSONAL_API_ENABLED) continue;
      warnings.push(
        `${PROVIDER_LABELS[provider]} is disabled: ${prefix}_CLIENT_ID and ${prefix}_CLIENT_SECRET are not set.`,
      );
    }
  }

  const operatorAiKey =
    data.FUELSTRIDE_AI_PROVIDER === 'anthropic' ? data.ANTHROPIC_API_KEY : data.GEMINI_API_KEY;
  if (operatorAiKey === undefined) {
    const missing =
      data.FUELSTRIDE_AI_PROVIDER === 'anthropic' ? 'ANTHROPIC_API_KEY' : 'GEMINI_API_KEY';
    warnings.push(
      `AI features have no operator key: provider "${data.FUELSTRIDE_AI_PROVIDER}" is configured but ${missing} is not set.`,
    );
  }

  const { email, warning } = resolveEmail(data);
  if (warning !== null) warnings.push(warning);

  const publicUrl = parsePublicUrl(data.PUBLIC_URL);
  const allowedEmails = parseAllowedEmails(data.AUTH_ALLOWED_EMAILS);
  const google = resolveGoogleSignIn(data, publicUrl, allowedEmails);
  if (google.warning !== null) warnings.push(google.warning);

  return {
    nodeEnv: data.NODE_ENV,
    host: data.HOST,
    port: data.PORT,
    logLevel: data.LOG_LEVEL,
    databaseUrl: data.DATABASE_URL,
    jwtSecret: data.JWT_SECRET,
    tokenEncryptionKey: parseEncryptionKey(data.TOKEN_ENCRYPTION_KEY),
    aiProvider: data.FUELSTRIDE_AI_PROVIDER,
    anthropicApiKey: data.ANTHROPIC_API_KEY,
    aiModel: data.FUELSTRIDE_AI_MODEL,
    geminiApiKey: data.GEMINI_API_KEY,
    geminiModel: resolveGeminiModel(data.FUELSTRIDE_GEMINI_MODEL),
    email,
    publicUrl,
    legal: {
      operatorName: data.LEGAL_OPERATOR_NAME || null,
      contactEmail: data.LEGAL_CONTACT_EMAIL || null,
    },
    googleSignIn: google.googleSignIn,
    allowedEmails,
    providers,
    garminPersonalApi: data.GARMIN_PERSONAL_API_ENABLED,
    corsAllowedOrigins: parseOrigins(data.CORS_ALLOWED_ORIGINS),
    bodyLimitBytes: data.BODY_LIMIT_BYTES,
    rateLimits: {
      windowMs: data.RATE_LIMIT_WINDOW_MS,
      ipMax: data.RATE_LIMIT_IP_MAX,
      userMax: data.RATE_LIMIT_USER_MAX,
      authMax: data.RATE_LIMIT_AUTH_MAX,
    },
    trustProxy: data.TRUST_PROXY,
    otp: { ttlSeconds: data.OTP_TTL_SECONDS, maxAttempts: data.OTP_MAX_ATTEMPTS },
    tokens: {
      accessTtlSeconds: data.ACCESS_TOKEN_TTL_SECONDS,
      refreshTtlDays: data.REFRESH_TOKEN_TTL_DAYS,
      reuseGraceSeconds: data.REFRESH_REUSE_GRACE_SECONDS,
    },
    coachDailyMessageLimit: data.COACH_DAILY_MESSAGE_LIMIT,
    sseHeartbeatMs: data.SSE_HEARTBEAT_MS,
    warnings,
  };
}
