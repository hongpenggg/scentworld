import js from '@eslint/js';
import globals from 'globals';

export default [
  // assets/vendor is generated.
  { ignores: ['node_modules/', 'assets/vendor/', 'test-results/', 'playwright-report/'] },
  js.configs.recommended,
  {
    languageOptions: { ecmaVersion: 2023, sourceType: 'module' },
    rules: {
      'no-unused-vars': ['error', { args: 'after-used', caughtErrors: 'none' }],
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },
  { files: ['assets/**/*.js'], languageOptions: { globals: globals.browser } },
  { files: ['scripts/**/*.mjs', 'tests/unit/**/*.js', '*.config.js'], languageOptions: { globals: globals.node } },
  // page.evaluate callbacks run in the browser.
  { files: ['tests/e2e/**/*.js'], languageOptions: { globals: { ...globals.node, ...globals.browser } } },
];
