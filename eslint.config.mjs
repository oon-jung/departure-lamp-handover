import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export const domainRestrictions = {
  rules: {
    'no-restricted-imports': [
      'error',
      {
        paths: ['react', 'react-dom', 'next', 'fs', 'path'],
        patterns: ['next/*', 'node:*'],
      },
    ],
  },
};

export default [
  { ignores: ['**/node_modules/**', '**/dist/**', '**/.next/**', '**/.pio/**', '.superpowers/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended.map((c) => ({ ...c, files: ['**/*.ts'] })),
  // Flat config does not cascade into package configs: enforce the §11 domain rule from the root too.
  { ...domainRestrictions, files: ['packages/*/src/**/*.ts'] },
];
