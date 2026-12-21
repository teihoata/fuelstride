import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const restrictedImports = (message, group) => [
  'error',
  {
    patterns: [{ group, message }],
  },
];

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/coverage/**',
      '**/node_modules/**',
      'contracts/**',
      'android/**',
      'ios/**',
    ],
  },
  {
    files: ['**/*.{ts,mts,cts}'],
    extends: [
      js.configs.recommended,
      ...tseslint.configs.strictTypeChecked,
      ...tseslint.configs.stylisticTypeChecked,
    ],
    languageOptions: {
      globals: globals.node,
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    files: ['**/*.{js,mjs,cjs}'],
    extends: [js.configs.recommended],
    languageOptions: {
      globals: globals.node,
    },
  },
  {
    files: ['**/*.test.ts'],
    rules: {
      '@typescript-eslint/no-non-null-assertion': 'off',
    },
  },
  {
    files: ['packages/core/src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^(?!\\.{1,2}(?:/|$)|zod(?:/|$))',
              message:
                'core is the pure base package: it may import only zod and its own relative modules.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['packages/connectors/src/**/*.ts'],
    rules: {
      'no-restricted-imports': restrictedImports(
        'connectors sits below ai and the API: import only core.',
        ['@fuelstride/ai', '@fuelstride/api'],
      ),
    },
  },
  {
    files: ['packages/ai/src/**/*.ts'],
    rules: {
      'no-restricted-imports': restrictedImports('ai sits below the API: import only core.', [
        '@fuelstride/connectors',
        '@fuelstride/api',
      ]),
    },
  },
  {
    files: ['design/src/**/*.ts'],
    rules: {
      'no-restricted-imports': restrictedImports(
        'design is shared by the apps and the server: it must not import a server package.',
        ['@fuelstride/*', 'node:*'],
      ),
    },
  },
  prettier,
);
