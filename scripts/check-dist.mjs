/** Verify the distribution against the registered tools and checked-out source. */

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
    readPackageReleaseVersion,
    verifyDistributions,
} from '@for-each-next/wp/release';
import {
    readToolNotices,
    validateArtifact,
} from '#kanade-tooling/artifacts.mjs';
import {
    createIntegratedTool,
    distributionArtifactNames,
    repository,
} from '#kanade-tooling/tools.mjs';
import packageInfo from '../package.json' with { type: 'json' };
import { tools } from '../tools/registry.mjs';
import {
    aggregateNotices,
    compatibilityTools,
    indexName,
    kanadeRelease,
    releaseName,
    scriptIndex,
} from './distribution.mjs';
import { projectRoot as root } from './run-command.mjs';

const version = readPackageReleaseVersion(packageInfo);
const dist = join(root, 'dist');
const manifest = await verifyDistributions(dist, { version, repository });
const outputs = new Map(manifest.files.map((file) => [file.name, file]));
const aggregate = createIntegratedTool(tools);
const aliases = compatibilityTools(tools, aggregate);
const targets = [
    ...[aggregate, ...tools].map((tool) => ({
        tool,
        names: distributionArtifactNames(tool),
    })),
    ...aliases,
];
const expectedNames = [
    ...targets.flatMap(({ names }) => names),
    indexName,
    releaseName,
    'LICENSE.txt',
];
assert.deepEqual(
    [...outputs.keys()].sort(),
    expectedNames.sort(),
    'Kanade output inventory',
);
assert.deepEqual(
    JSON.parse(await readFile(join(dist, indexName), 'utf8')),
    scriptIndex(version, tools, aggregate, aliases),
);
assert.deepEqual(
    JSON.parse(await readFile(join(dist, releaseName), 'utf8')),
    kanadeRelease(version, root),
);
assert.deepEqual(
    await readFile(join(root, 'LICENSE')),
    await readFile(join(dist, 'LICENSE.txt')),
);
const notices = new Map(
    await Promise.all(
        tools.map(async (tool) => [
            tool.id,
            await readToolNotices(tool, root),
        ]),
    ),
);
notices.set(aggregate.id, aggregateNotices([...notices.values()]));
for (const { tool, names } of targets) {
    for (const name of names) {
        const source = await readFile(join(dist, name), 'utf8');
        validateArtifact(name, source, {
            tool,
            version,
            notices: notices.get(tool.id),
        });
    }
}
for (const { basename } of [aggregate, ...tools]) {
    assert.ok(
        outputs.get(`${basename}.min.js`).bytes <
            outputs.get(`${basename}.user.js`).bytes,
        `${basename} compact script must be smaller than the readable script`,
    );
}
console.log(
    `Verified Kanade ${version} (${tools.length} standalone scripts and compatibility installs)`,
);
