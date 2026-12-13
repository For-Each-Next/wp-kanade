/** Build standalone and aggregate installations from the registered sources. */

import { buildDistributions } from '@for-each-next/wp/build';
import { readPackageReleaseVersion } from '@for-each-next/wp/release';
import {
    createArtifacts,
    readToolNotices,
} from '#kanade-tooling/artifacts.mjs';
import { compilePrograms } from '#kanade-tooling/startup-programs.mjs';
import { createIntegratedTool } from '#kanade-tooling/tools.mjs';
import packageInfo from '../package.json' with { type: 'json' };
import { tools } from '../tools/registry.mjs';
import {
    aggregateNotices,
    compatibilityTools,
    indexName,
    kanadeRelease,
    releaseName,
    scriptIndex,
    serialize,
} from './distribution.mjs';
import { composeStartup } from './integrated-entry.mjs';
import { projectRoot as root } from './run-command.mjs';

const version = readPackageReleaseVersion(packageInfo);
const release = kanadeRelease(version, root);
const aggregate = createIntegratedTool(tools);
const aliases = compatibilityTools(tools, aggregate);
const startups = await Promise.all(
    tools.map(async (tool) => {
        const [compact, readable, notices] = await Promise.all([
            compilePrograms(tool, root, true),
            compilePrograms(tool, root, false),
            readToolNotices(tool, root),
        ]);
        return { tool, compact, readable, notices };
    }),
);
const [compact, readable] = await Promise.all(
    [true, false].map((minify) =>
        composeStartup(root, aggregate, startups, minify),
    ),
);
const programs = new Map(
    startups.map(({ tool, compact, readable, notices }) => [
        tool.id,
        {
            compact: compact.standalone,
            readable: readable.standalone,
            notices,
        },
    ]),
);
programs.set(aggregate.id, {
    compact: compact.dispatcher,
    readable: readable.dispatcher,
    wiki: { compact: compact.wiki, readable: readable.wiki },
    notices: aggregateNotices(startups.map(({ notices }) => notices)),
});

const installations = await Promise.all(
    [...[aggregate, ...tools].map((tool) => ({ tool })), ...aliases].map(
        async ({ tool, names }) => {
            const artifacts = await createArtifacts({
                ...programs.get(tool.id),
                tool,
                version,
            });
            return names
                ? new Map(names.map((name) => [name, artifacts.get(name)]))
                : artifacts;
        },
    ),
);
const manifest = await buildDistributions({
    root,
    version,
    targets: [
        ...installations,
        new Map([
            [
                indexName,
                serialize(scriptIndex(version, tools, aggregate, aliases)),
            ],
            [releaseName, serialize(release)],
        ]),
    ],
    buildArtifacts: (artifacts) => artifacts,
});
for (const { name, bytes } of manifest.files) {
    console.log(`Built dist/${name} (${bytes} bytes)`);
}
