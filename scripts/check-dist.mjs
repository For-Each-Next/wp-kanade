/** Verify the output inventory, provenance, integrity, and installation metadata. */

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { verifyDistributions } from '@for-each-next/wp/release';
import { validateArtifact } from '#kanade-tooling/artifacts.mjs';
import { distributionArtifactNames } from '#kanade-tooling/tools.mjs';
import {
    aggregateNotices,
    aggregateTool,
    compatibilityTools,
    indexName,
    kanadeRelease,
    releaseName,
    scriptIndex,
} from './distribution.mjs';
import {
    describeFile,
    projectRoot,
    readJson,
    readReleaseInputs,
} from './release-inputs.mjs';

const root = projectRoot;
const inputs = await readReleaseInputs({ root });
const dist = join(root, 'dist');
const manifest = await verifyDistributions(dist, {
    version: inputs.version,
    repository: inputs.integration.repository,
});
const outputs = new Map(manifest.files.map((file) => [file.name, file]));
const aggregate = aggregateTool(inputs);
const aliases = compatibilityTools(inputs, aggregate);
const aggregateNames = distributionArtifactNames(aggregate);
const expectedNames = [
    ...aggregateNames,
    ...aliases.flatMap(({ names }) => names),
    ...inputs.scripts.flatMap(({ files }) => [...files.keys()]),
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
    await readJson(join(dist, indexName)),
    scriptIndex(inputs, aggregate, aliases),
);
assert.deepEqual(
    await readJson(join(dist, releaseName)),
    kanadeRelease(
        inputs,
        manifest.files.filter(({ name }) => name !== releaseName),
    ),
);
assert.deepEqual(
    await readFile(join(root, 'LICENSE')),
    await readFile(join(dist, 'LICENSE.txt')),
);
for (const { files } of inputs.scripts) {
    for (const [name, content] of files) {
        assert.deepEqual(
            outputs.get(name),
            describeFile(name, content),
            `Verified script copy: ${name}`,
        );
    }
}
const notices = aggregateNotices(inputs);
for (const target of [
    { tool: aggregate, names: aggregateNames },
    ...aliases,
]) {
    for (const name of target.names) {
        const source = await readFile(join(dist, name), 'utf8');
        validateArtifact(name, source, {
            tool: target.tool,
            version: inputs.version,
            notices: target.handoff?.notices ?? notices,
        });
    }
}
for (const { basename } of [
    aggregate,
    ...inputs.scripts.map(({ handoff }) => handoff.tool),
]) {
    assert.ok(
        outputs.get(`${basename}.min.js`).bytes <
            outputs.get(`${basename}.user.js`).bytes,
        `${basename} compact script must be smaller than the readable script`,
    );
}
console.log(
    `Verified Kanade ${inputs.version} (${inputs.scripts.length} standalone scripts and compatibility installs)`,
);
