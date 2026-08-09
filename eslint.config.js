const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  ...expoConfig,
  {
    ignores: ['artifacts/**', 'coverage/**', 'dist/**', 'node_modules/**', 'test-results/**'],
  },
  {
    files: ['app.config.ts', 'src/**/*.{ts,tsx}', 'tests/**/*.{ts,tsx}'],
    rules: {
      'no-console': 'error',
      'no-restricted-syntax': [
        'error',
        {
          selector: "CallExpression[callee.name='fetch']:not([arguments.0.value^='https://'])",
          message: 'Use the typed transport layer instead of raw fetch.',
        },
      ],
    },
  },
]);
