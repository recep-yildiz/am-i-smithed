const readable = {
  'no-undef': 'error', 'no-unused-vars': 'error', 'no-shadow': 'error', 'prefer-const': 'error',
  eqeqeq: 'error', 'no-var': 'error', 'no-else-return': 'error', complexity: ['error', 18],
  'no-unused-expressions': 'error', 'no-control-regex': 'error', 'no-useless-escape': 'error',
};
const globals = Object.fromEntries(['process', 'console', 'Buffer', 'URL', 'fetch', 'Intl', 'Blob', 'DecompressionStream', 'TextDecoder', 'TextEncoder', 'atob', 'globalThis', 'setTimeout'].map((name) => [name, 'readonly']));

export default [
  { ignores: ['dist/'] },
  { files: ['**/*.js'], languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals }, rules: readable },
];
