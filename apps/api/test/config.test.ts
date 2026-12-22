import { describe, expect, it } from 'vitest';

import { loadConfig, PROVIDER_NAMES } from '../src/config.js';
import { BASE_TEST_ENV } from './harness.js';

const REQUIRED = {
  DATABASE_URL: 'postgres://user:pass@localhost:5432/fuelstride',
  JWT_SECRET: 'a-secret-that-is-at-least-thirty-two-characters-long',
  TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
};

describe('loadConfig', () => {
  it('applies the development defaults when only required values are given', () => {
    const config = loadConfig(REQUIRED);
    expect(config).toMatchObject({
      nodeEnv: 'development',
      host: '0.0.0.0',
      port: 8787,
      logLevel: 'info',
      databaseUrl: REQUIRED.DATABASE_URL,
      jwtSecret: REQUIRED.JWT_SECRET,
      corsAllowedOrigins: [],
      bodyLimitBytes: 1_048_576,
      rateLimits: { windowMs: 60_000, ipMax: 300, userMax: 120, authMax: 15 },
      trustProxy: false,
      otp: { ttlSeconds: 600, maxAttempts: 5 },
      tokens: { accessTtlSeconds: 900, refreshTtlDays: 30, reuseGraceSeconds: 30 },
    });
    expect(config.tokenEncryptionKey).toHaveLength(32);
    expect(config.email).toEqual({ provider: 'log' });
    expect(config.anthropicApiKey).toBeUndefined();
    expect(config.providers).toEqual(
      Object.fromEntries(PROVIDER_NAMES.map((name) => [name, null])),
    );
  });

  it('reads values from the environment', () => {
    const hexKey = 'ab'.repeat(32);
    const config = loadConfig({
      ...REQUIRED,
      NODE_ENV: 'production',
      HOST: '127.0.0.1',
      PORT: '3000',
      LOG_LEVEL: 'debug',
      TOKEN_ENCRYPTION_KEY: hexKey,
      CORS_ALLOWED_ORIGINS: 'https://app.example.test, http://localhost:3000',
      BODY_LIMIT_BYTES: '2048',
      RATE_LIMIT_WINDOW_MS: '1000',
      RATE_LIMIT_IP_MAX: '10',
      RATE_LIMIT_USER_MAX: '5',
      RATE_LIMIT_AUTH_MAX: '3',
      TRUST_PROXY: 'true',
      OTP_TTL_SECONDS: '120',
      OTP_MAX_ATTEMPTS: '2',
      ACCESS_TOKEN_TTL_SECONDS: '60',
      REFRESH_TOKEN_TTL_DAYS: '7',
      REFRESH_REUSE_GRACE_SECONDS: '45',
      ANTHROPIC_API_KEY: 'test-anthropic-key',
      OURA_CLIENT_ID: 'oura-id',
      OURA_CLIENT_SECRET: 'oura-secret',
      GOOGLE_HEALTH_CLIENT_ID: 'google-id',
      GOOGLE_HEALTH_CLIENT_SECRET: 'google-secret',
      EMAIL_PROVIDER: 'resend',
      RESEND_API_KEY: 're_test_key',
      EMAIL_FROM: 'Fuelstride <noreply@example.test>',
    });

    expect(config.nodeEnv).toBe('production');
    expect(config.host).toBe('127.0.0.1');
    expect(config.port).toBe(3000);
    expect(config.logLevel).toBe('debug');
    expect(config.tokenEncryptionKey.toString('hex')).toBe(hexKey);
    expect(config.corsAllowedOrigins).toEqual([
      'https://app.example.test',
      'http://localhost:3000',
    ]);
    expect(config.bodyLimitBytes).toBe(2048);
    expect(config.rateLimits).toEqual({ windowMs: 1000, ipMax: 10, userMax: 5, authMax: 3 });
    expect(config.trustProxy).toBe(true);
    expect(config.otp).toEqual({ ttlSeconds: 120, maxAttempts: 2 });
    expect(config.tokens).toEqual({
      accessTtlSeconds: 60,
      refreshTtlDays: 7,
      reuseGraceSeconds: 45,
    });
    expect(config.anthropicApiKey).toBe('test-anthropic-key');
    expect(config.providers.oura).toEqual({ clientId: 'oura-id', clientSecret: 'oura-secret' });
    expect(config.providers.google_health).toEqual({
      clientId: 'google-id',
      clientSecret: 'google-secret',
    });
    expect(config.email).toEqual({
      provider: 'resend',
      apiKey: 're_test_key',
      from: 'Fuelstride <noreply@example.test>',
    });
  });

  it('reports one warning for each optional feature that is switched off', () => {
    const config = loadConfig(REQUIRED);
    expect(config.warnings).toHaveLength(PROVIDER_NAMES.length + 1);
    expect(config.warnings).toContain(
      'AI features have no operator key: provider "anthropic" is configured but ANTHROPIC_API_KEY is not set.',
    );
    expect(config.warnings.some((warning) => warning.startsWith('Oura is disabled'))).toBe(true);
    expect(config.warnings.some((warning) => warning.startsWith('Google Health is disabled'))).toBe(
      true,
    );
    expect(config.warnings.some((warning) => warning.includes('Email is disabled'))).toBe(false);
  });

  it('turns email off in production when no email provider is configured', () => {
    const config = loadConfig({ ...REQUIRED, NODE_ENV: 'production' });
    expect(config.email).toBeNull();
    expect(config.warnings).toContain(
      'Email is disabled: set EMAIL_PROVIDER=resend with RESEND_API_KEY and EMAIL_FROM to send sign-in codes.',
    );
  });

  it('uses the logging sender by default outside production', () => {
    const config = loadConfig({ ...REQUIRED, NODE_ENV: 'test' });
    expect(config.email).toEqual({ provider: 'log' });
  });

  it('allows the logging sender to be chosen explicitly in production', () => {
    const config = loadConfig({ ...REQUIRED, NODE_ENV: 'production', EMAIL_PROVIDER: 'log' });
    expect(config.email).toEqual({ provider: 'log' });
  });

  it('chooses Resend when its key is present without an explicit provider', () => {
    const config = loadConfig({
      ...REQUIRED,
      NODE_ENV: 'production',
      RESEND_API_KEY: 're_key',
      EMAIL_FROM: 'noreply@example.test',
    });
    expect(config.email).toEqual({
      provider: 'resend',
      apiKey: 're_key',
      from: 'noreply@example.test',
    });
  });

  it('turns email off and warns when Resend is chosen but a value is missing', () => {
    const missingFrom = loadConfig({
      ...REQUIRED,
      NODE_ENV: 'production',
      EMAIL_PROVIDER: 'resend',
      RESEND_API_KEY: 're_key',
    });
    expect(missingFrom.email).toBeNull();
    expect(missingFrom.warnings).toContain(
      'Email is disabled: RESEND_API_KEY and EMAIL_FROM are required for the Resend email sender.',
    );

    const missingKey = loadConfig({
      ...REQUIRED,
      EMAIL_PROVIDER: 'resend',
      EMAIL_FROM: 'noreply@example.test',
    });
    expect(missingKey.email).toBeNull();
  });

  it('rejects missing required values', () => {
    expect(() => loadConfig({})).toThrow(/DATABASE_URL/);
    expect(() => loadConfig({ ...REQUIRED, JWT_SECRET: undefined })).toThrow(/JWT_SECRET/);
    expect(() => loadConfig({ ...REQUIRED, TOKEN_ENCRYPTION_KEY: undefined })).toThrow(
      /TOKEN_ENCRYPTION_KEY/,
    );
  });

  it('rejects a port that is not a number or outside the valid range', () => {
    expect(() => loadConfig({ ...REQUIRED, PORT: 'not-a-port' })).toThrow(
      /Invalid configuration: PORT/,
    );
    expect(() => loadConfig({ ...REQUIRED, PORT: '70000' })).toThrow(/Invalid configuration: PORT/);
  });

  it('rejects an unknown log level', () => {
    expect(() => loadConfig({ ...REQUIRED, LOG_LEVEL: 'loud' })).toThrow(
      /Invalid configuration: LOG_LEVEL/,
    );
  });

  it('rejects a database URL that is not Postgres', () => {
    expect(() => loadConfig({ ...REQUIRED, DATABASE_URL: 'mysql://localhost/db' })).toThrow(
      /DATABASE_URL/,
    );
  });

  it('rejects a short JWT secret', () => {
    expect(() => loadConfig({ ...REQUIRED, JWT_SECRET: 'too-short' })).toThrow(/JWT_SECRET/);
  });

  it('rejects token encryption keys that are not 32 bytes', () => {
    expect(() => loadConfig({ ...REQUIRED, TOKEN_ENCRYPTION_KEY: 'short' })).toThrow(
      /TOKEN_ENCRYPTION_KEY/,
    );
    expect(() =>
      loadConfig({ ...REQUIRED, TOKEN_ENCRYPTION_KEY: Buffer.alloc(16, 1).toString('base64') }),
    ).toThrow(/TOKEN_ENCRYPTION_KEY/);
    expect(() => loadConfig({ ...REQUIRED, TOKEN_ENCRYPTION_KEY: `${'a'.repeat(63)}!` })).toThrow(
      /TOKEN_ENCRYPTION_KEY/,
    );
  });

  it('rejects a malformed CORS origin', () => {
    expect(() => loadConfig({ ...REQUIRED, CORS_ALLOWED_ORIGINS: 'not a url' })).toThrow(
      /CORS_ALLOWED_ORIGINS/,
    );
    expect(() =>
      loadConfig({ ...REQUIRED, CORS_ALLOWED_ORIGINS: 'https://app.example.test/path' }),
    ).toThrow(/CORS_ALLOWED_ORIGINS/);
  });

  it('names the root when the whole environment is malformed', () => {
    expect(() => loadConfig([] as unknown as NodeJS.ProcessEnv)).toThrow(
      /Invalid configuration: \(root\)/,
    );
  });

  it('configures the AI provider, Gemini key and model', () => {
    const provider = loadConfig({
      ...REQUIRED,
      FUELSTRIDE_AI_PROVIDER: 'gemini',
      GEMINI_API_KEY: 'test-gemini-key',
      FUELSTRIDE_GEMINI_MODEL: 'gemini-test-model',
      FUELSTRIDE_AI_MODEL: 'claude-test-model',
    });
    expect(provider.aiProvider).toBe('gemini');
    expect(provider.geminiApiKey).toBe('test-gemini-key');
    expect(provider.geminiModel).toBe('gemini-test-model');
    expect(provider.aiModel).toBe('claude-test-model');
    expect(provider.anthropicApiKey).toBeUndefined();
    expect(provider.warnings.some((warning) => warning.includes('AI features'))).toBe(false);

    const defaults = loadConfig({ ...REQUIRED, FUELSTRIDE_AI_PROVIDER: 'gemini' });
    expect(defaults.geminiModel).toBe('gemini-helium');
    expect(defaults.warnings).toContain(
      'AI features have no operator key: provider "gemini" is configured but GEMINI_API_KEY is not set.',
    );

    const anthropic = loadConfig({ ...REQUIRED, FUELSTRIDE_AI_PROVIDER: 'anthropic' });
    expect(anthropic.aiProvider).toBe('anthropic');
    expect(anthropic.warnings).toContain(
      'AI features have no operator key: provider "anthropic" is configured but ANTHROPIC_API_KEY is not set.',
    );
  });

  it('reads the shared base test environment', () => {
    const config = loadConfig(BASE_TEST_ENV);
    expect(config.nodeEnv).toBe('test');
  });
});
