/** Define public assets and the provenance added to each Kanade release. */

import { homepage, createIntegratedTool } from '#kanade-tooling/tools.mjs';

export const indexName = 'script-index.json';
export const releaseName = 'kanade-release.json';

export function aggregateTool(inputs) {
    return createIntegratedTool(
        inputs.scripts.map(({ handoff }) => handoff.tool),
    );
}

export function compatibilityTools(inputs, aggregate) {
    const assessor = inputs.scripts.find(
        ({ handoff }) => handoff.tool.id === 'wpvg-assessor',
    );
    const tools = [
        {
            tool: {
                ...aggregate,
                name: 'Kanade (self-contained)',
                basename: 'kanade-standalone',
            },
            variant: 'aggregate',
            names: ['kanade-standalone.user.js'],
        },
    ];
    if (assessor) {
        tools.push({
            tool: {
                ...assessor.handoff.tool,
                basename: 'kanade-wpvg-assessor',
            },
            variant: 'standalone',
            handoff: assessor.handoff,
            names: [
                'kanade-wpvg-assessor.min.js',
                'kanade-wpvg-assessor.user.js',
            ],
        });
    }
    return tools;
}

function locations(tag, name) {
    return {
        path: name,
        latest: `${homepage}/releases/latest/download/${name}`,
        versioned: `${homepage}/releases/download/${tag}/${name}`,
    };
}

export function scriptIndex(inputs, aggregate, aliases) {
    const { tag, version, mode, scripts } = inputs;
    return {
        schema: 1,
        version,
        tag,
        mode,
        aggregate: ['kanade.min.js', 'kanade.user.js'].map((name) =>
            locations(tag, name),
        ),
        scripts: scripts.map(({ source, handoff, files }) => {
            const {
                id,
                basename,
                name,
                namespace = id,
                description,
                matches,
            } = handoff.tool;
            return {
                id,
                basename,
                name,
                namespace,
                description,
                matches,
                repository: source.repository,
                revision: source.revision,
                installs: [...files.keys()].map((name) =>
                    locations(tag, name),
                ),
            };
        }),
        compatibility: aliases.map(({ tool, names }) => ({
            id: tool.id,
            name: tool.name,
            namespace: tool.namespace ?? tool.id,
            installs: names.map((name) => locations(tag, name)),
        })),
        permissions: { grants: aggregate.grants, connect: aggregate.connect },
    };
}

export function kanadeRelease(inputs, assets) {
    return {
        schema: 1,
        version: inputs.version,
        mode: inputs.mode,
        tag: inputs.tag,
        source: inputs.integration,
        dependencies: inputs.dependencies,
        scripts: inputs.scripts.map(({ handoff, source }) => ({
            ...source,
            script: handoff.tool.id,
            basename: handoff.tool.basename,
        })),
        assets,
    };
}

/** Preserve each distinct third-party notice from its owning script. */
export function aggregateNotices(inputs) {
    const notices = new Set(
        inputs.scripts.flatMap(({ handoff }) =>
            handoff.notices
                .split(/(?=^## )/mu)
                .slice(1)
                .map((part) => part.trim()),
        ),
    );
    return notices.size
        ? ['# Bundled third-party notices', ...notices].join('\n\n')
        : '';
}

export function serialize(data) {
    return JSON.stringify(data, null, 2) + '\n';
}
