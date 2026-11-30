import js from '@eslint/js';
import { typescriptConfig } from '@for-each-next/wp/configs/eslint';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const shared = typescriptConfig(tseslint);
export default defineConfig(
    globalIgnores([
        '.kanade/**',
        'dist/**',
        'node_modules/**',
        'playwright-report/**',
        'test-results/**',
    ]),
    {
        ...shared,
        extends: [js.configs.recommended, ...shared.extends],
        languageOptions: { globals: { ...globals.browser, ...globals.node } },
    },
    {
        files: ['tests/**/*.{ts,mjs}'],
        rules: {
            '@typescript-eslint/no-explicit-any': 'off',
            '@typescript-eslint/no-empty-function': 'off',
        },
    },
);
