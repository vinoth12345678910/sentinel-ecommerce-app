import js from '@eslint/js';
import globals from 'globals';

export default [
  js.configs.recommended,
  { languageOptions: { ecmaVersion: 2023, sourceType: 'module', globals: globals.node } },
  { files: ['public/**/*.js'], languageOptions: { sourceType: 'script', globals: globals.browser } },
  { rules: { 'no-unused-vars': ['error', { argsIgnorePattern: '^_' }] } },
  { ignores: ['node_modules/', 'data/', 'coverage/'] },
];
