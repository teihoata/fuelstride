import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: [
      {
        find: /^@fuelstride\/core$/,
        replacement: fileURLToPath(new URL('../../packages/core/src/index.ts', import.meta.url)),
      },
      {
        find: /^@fuelstride\/design$/,
        replacement: fileURLToPath(new URL('../../design/src/index.ts', import.meta.url)),
      },
      {
        find: /^@fuelstride\/connectors$/,
        replacement: fileURLToPath(
          new URL('../../packages/connectors/src/index.ts', import.meta.url),
        ),
      },
      {
        find: /^@fuelstride\/ai$/,
        replacement: fileURLToPath(new URL('../../packages/ai/src/index.ts', import.meta.url)),
      },
      {
        find: /^@fuelstride\/ai\/testing$/,
        replacement: fileURLToPath(
          new URL('../../packages/ai/src/testing/index.ts', import.meta.url),
        ),
      },
    ],
  },
  test: {
    include: ['test/**/*.test.ts'],
    testTimeout: 30_000,
    hookTimeout: 60_000,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/server.ts'],
      reporter: ['text', 'lcov'],
      thresholds: {
        lines: 90,
        functions: 90,
        branches: 90,
        statements: 90,
      },
    },
  },
});
