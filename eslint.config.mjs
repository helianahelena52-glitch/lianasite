import { FlatCompat } from '@eslint/eslintrc';

const compat = new FlatCompat({ baseDirectory: import.meta.dirname });

const config = [
  { ignores: ['.next/**', 'out/**', 'public/**', 'data/**', 'test-results/**', 'playwright-report/**', 'next-env.d.ts'] },
  ...compat.extends('next/core-web-vitals', 'next/typescript'),
  // Diagnóstico e testes de navegador leem JSON e objetos da página sem tipo.
  { files: ['e2e/**', 'scripts/dev/**'], rules: { '@typescript-eslint/no-explicit-any': 'off' } },
  // Fontes carregadas no layout raiz (App Router): a regra é voltada ao Pages Router.
  { files: ['app/layout.tsx'], rules: { '@next/next/no-page-custom-font': 'off' } },
];

export default config;
