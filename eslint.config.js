import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/.output/**',
      '**/.wxt/**',
      '**/dist/**',
      'test-results/**',
      'playwright-report/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['packages/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '**/apps/**',
                '**/tests/**',
                'wxt',
                'wxt/*',
                '@portalfx/extension',
                '@portalfx/playground',
              ],
              message:
                'Shared packages must not depend on application or browser integration code.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['packages/renderer/**/*.ts', 'packages/audio/**/*.ts'],
    rules: { 'no-restricted-globals': ['error', 'chrome', 'browser'] },
  },
  {
    files: ['packages/effects/**/*.ts'],
    rules: {
      'no-restricted-globals': [
        'error',
        'chrome',
        'browser',
        'document',
        'window',
        'navigator',
        'requestAnimationFrame',
      ],
    },
  },
  {
    files: ['packages/core/**/*.ts', 'packages/contracts/**/*.ts'],
    rules: {
      'no-restricted-globals': [
        'error',
        'chrome',
        'browser',
        'document',
        'window',
        'navigator',
        'requestAnimationFrame',
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                'react',
                'react/*',
                'react-dom',
                'react-dom/*',
                'three',
                'three/*',
                'wxt',
                'wxt/*',
                '@webext-core/*',
                '**/apps/**',
                '**/fixtures/**',
                '**/tests/**',
                '@portalfx/ui',
                '@portalfx/fixtures',
                '@portalfx/renderer',
                '@portalfx/renderer/*',
                '@portalfx/audio',
              ],
              message: 'Core/contracts use browser-free ports and data only.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['**/*.mjs'],
    languageOptions: {
      globals: {
        console: 'readonly',
        process: 'readonly',
        URL: 'readonly',
        fetch: 'readonly',
        AbortSignal: 'readonly',
        setTimeout: 'readonly',
      },
    },
  },
);
