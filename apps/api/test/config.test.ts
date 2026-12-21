import { describe, expect, it } from 'vitest';

import { loadConfig } from '../src/config.js';

describe('loadConfig', () => {
  it('applies the development defaults', () => {
    expect(loadConfig({})).toEqual({
      nodeEnv: 'development',
      host: '0.0.0.0',
      port: 8787,
      logLevel: 'info',
    });
  });

  it('reads values from the environment', () => {
    expect(
      loadConfig({
        NODE_ENV: 'production',
        HOST: '127.0.0.1',
        PORT: '3000',
        LOG_LEVEL: 'debug',
      }),
    ).toEqual({
      nodeEnv: 'production',
      host: '127.0.0.1',
      port: 3000,
      logLevel: 'debug',
    });
  });

  it('rejects a port that is not a number', () => {
    expect(() => loadConfig({ PORT: 'not-a-port' })).toThrow(/Invalid configuration: PORT/);
  });

  it('rejects a port outside the valid range', () => {
    expect(() => loadConfig({ PORT: '70000' })).toThrow(/Invalid configuration: PORT/);
  });

  it('rejects an unknown log level', () => {
    expect(() => loadConfig({ LOG_LEVEL: 'loud' })).toThrow(/Invalid configuration: LOG_LEVEL/);
  });

  it('names the root when the whole environment is malformed', () => {
    expect(() => loadConfig([] as unknown as NodeJS.ProcessEnv)).toThrow(
      /Invalid configuration: \(root\)/,
    );
  });
});
