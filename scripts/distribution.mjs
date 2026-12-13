/** Define public assets and the provenance added to each Kanade release. */

import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import {
    distributionArtifactNames,
    homepage,
    repository,
} from '#kanade-tooling/tools.mjs';

export const indexName = 'script-index.json';
export const releaseName = 'kanade-release.json';

export function compatibilityTools(tools, aggregate) {
    const assessor = tools.find(({ id }) => id === 'wpvg-assessor');
    const aliases = [
        {
            tool: {
                ...aggregate,
                name: 'Kanade (self-contained)',
                basename: 'kanade-standalone',
            },
            names: ['kanade-standalone.user.js'],
        },
    ];
    if (assessor) {
        const tool = { ...assessor, basename: 'kanade-wpvg-assessor' };
        aliases.push({
            tool,
            names: distributionArtifactNames(tool),
        });
    }
    return aliases;
}

function locations(tag, name) {
    return {
        path: name,
        latest: `${homepage}/releases/latest/download/${name}`,
        versioned: `${homepage}/releases/download/${tag}/${name}`,
    };
}

export function scriptIndex(version, tools, aggregate, aliases) {
    const tag = `v${version}`;
    return {
        schema: 1,
        version,
        tag,
        aggregate: distributionArtifactNames(aggregate).map((name) =>
            locations(tag, name),
        ),
        scripts: tools.map((tool) => {
            const {
                id,
                basename,
                name,
                namespace = id,
                description,
                matches,
            } = tool;
            return {
                id,
                basename,
                name,
                namespace,
                description,
                matches,
                installs: distributionArtifactNames(tool).map((name) =>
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

export function kanadeRelease(version, root) {
    const git = (...args) =>
        execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
    if (git('rev-parse', '--show-toplevel') !== realpathSync(root))
        throw new Error('Kanade builds require their own Git checkout.');
    return {
        schema: 1,
        version,
        tag: `v${version}`,
        source: {
            repository,
            revision: git('rev-parse', 'HEAD'),
            tree: git('rev-parse', 'HEAD^{tree}'),
        },
    };
}

/** Preserve each distinct third-party notice from its owning script. */
export function aggregateNotices(toolNotices) {
    const notices = new Set(
        toolNotices.flatMap((notices) =>
            notices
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
