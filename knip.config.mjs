import { tools } from './tools/registry.mjs';

export default {
    entry: [
        'src/*/types/**/*.d.ts',
        'src/library/browser-startup/wiki-program.ts',
        ...tools.flatMap(({ id, assets, startupEntrypoint }) => [
            `src/${id}/index.ts`,
            `src/${id}/app/browser.ts`,
            `src/${id}/${startupEntrypoint ?? 'app/main.ts'}`,
            ...Object.values(assets)
                .filter((filename) => filename.endsWith('.vue'))
                .map((filename) => `src/${id}/${filename}`),
        ]),
        'scripts/*/capture-live.mjs',
        'tests/**/*.test.{ts,mjs}',
        'tests/**/ui/*.spec.{ts,mjs}',
    ],
    project: [
        'src/**/*.{ts,vue}',
        'tests/**/*.{ts,mjs}',
        'scripts/**/*.{ts,mjs}',
        'tools/*.mjs',
    ],
    ignoreBinaries: ['scutil'],
};
