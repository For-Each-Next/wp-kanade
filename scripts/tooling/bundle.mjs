/** Bundle Kanade's browser entrypoints and embedded Vue and CSS assets. */

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse } from '@vue/compiler-sfc';
import { transform } from 'esbuild';
import { rolldown } from 'rolldown';
import {
    compactVueTemplate,
    createReadableAssetLiteral,
} from './build-assets.ts';
import { scriptTarget } from './artifacts.mjs';

async function prepareAsset(filename, compact) {
    const source = await readFile(filename, 'utf8');
    if (filename.endsWith('.css')) {
        return compact
            ? (
                  await transform(source, {
                      loader: 'css',
                      minify: true,
                      legalComments: 'none',
                  })
              ).code.trim()
            : source.trim();
    }
    const { descriptor, errors } = parse(source, {
        filename,
        sourceMap: false,
    });
    if (
        errors.length ||
        !descriptor.template?.ast ||
        descriptor.script ||
        descriptor.scriptSetup ||
        descriptor.styles.length ||
        descriptor.customBlocks.length
    ) {
        throw new Error(`${filename} must contain one Vue template only.`);
    }
    return compact
        ? compactVueTemplate(descriptor.template)
        : descriptor.template.content.trim();
}

function assetLiteral(source, compact) {
    return compact
        ? JSON.stringify(source)
        : createReadableAssetLiteral(source);
}

/** Production Vue/Codex remain host supplied; allow only explicitly licensed data. */
function assertRuntimeDependencies(inputs, tool) {
    const unexpected = [...inputs].filter((input) => {
        const normalized = input.replaceAll('\\', '/');
        const packages = [
            ...normalized.matchAll(
                /(?:^|\/)node_modules\/((?:@[^/]+\/)?[^/]+)/gu,
            ),
        ];
        const packageName = packages.at(-1)?.[1];
        return (
            packageName !== undefined &&
            packageName !== '@for-each-next/wp' &&
            !tool.packages.includes(packageName)
        );
    });
    if (unexpected.length) {
        throw new Error(
            `${tool.id}: Runtime dependencies must come from MediaWiki: ${unexpected.join(', ')}`,
        );
    }
}

/** Produce one self-contained browser application. */
export async function bundleScript(
    tool,
    { root, entrypoint = 'app/browser.ts', define, compact = false },
) {
    const virtual = typeof entrypoint === 'object' ? entrypoint : undefined;
    const bundle = await rolldown({
        cwd: root,
        input: virtual?.id ?? `src/${tool.id}/${entrypoint}`,
        platform: 'browser',
        resolve: { symlinks: false },
        transform: { target: scriptTarget, define },
        plugins: [
            {
                name: 'kanade-embedded-assets',
                resolveId(id) {
                    if (id === virtual?.id) return virtual.id;
                },
                async load(id) {
                    if (id === virtual?.id) {
                        return { code: virtual.code, moduleType: 'js' };
                    }
                    if (!id.endsWith('.css')) return;
                    const source = compact
                        ? await prepareAsset(id, true)
                        : await readFile(id, 'utf8');
                    return {
                        code: `const stylesheet = ${assetLiteral(source, compact)}; export { stylesheet as default };`,
                        moduleType: 'js',
                    };
                },
                generateBundle() {
                    assertRuntimeDependencies(this.getModuleIds(), tool);
                },
            },
        ],
    });
    try {
        const { output } = await bundle.generate({
            format: 'esm',
            strict: false,
            comments: { jsdoc: !compact, legal: false },
        });
        const [script] = output;
        if (
            output.length !== 1 ||
            script.imports.length ||
            script.dynamicImports.length ||
            script.exports.length
        ) {
            throw new Error(`${tool.id}: Expected one standalone script.`);
        }
        return script.code;
    } finally {
        await bundle.close();
    }
}

/** Prepare the definitions shared by the standalone and integration programs. */
export async function prepareDefinitions(tool, root, compact) {
    return Object.fromEntries(
        await Promise.all(
            Object.entries(tool.assets).map(async ([constant, filename]) => {
                const source = await prepareAsset(
                    join(root, 'src', tool.id, filename),
                    compact,
                );
                return [constant, assetLiteral(source, compact)];
            }),
        ),
    );
}
