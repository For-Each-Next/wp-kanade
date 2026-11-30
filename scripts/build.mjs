/** Assemble Kanade from checked, revision-pinned script artifacts. */

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { buildDistributions } from '@for-each-next/wp/build';
import { createArtifacts } from '#kanade-tooling/artifacts.mjs';
import {
    aggregateNotices,
    aggregateTool,
    compatibilityTools,
    indexName,
    kanadeRelease,
    releaseName,
    scriptIndex,
    serialize,
} from './distribution.mjs';
import { composeStartup } from './integrated-entry.mjs';
import {
    describeFile,
    projectRoot,
    readReleaseInputs,
} from './release-inputs.mjs';

async function assemble(root, inputs) {
    const aggregate = aggregateTool(inputs);
    const aliases = compatibilityTools(inputs, aggregate);
    const handoffs = inputs.scripts.map(({ handoff }) => handoff);
    const [compact, readable] = await Promise.all(
        [true, false].map((minify) =>
            composeStartup(root, aggregate, handoffs, minify),
        ),
    );
    const program = {
        compact: compact.dispatcher,
        readable: readable.dispatcher,
        wiki: { compact: compact.wiki, readable: readable.wiki },
        notices: aggregateNotices(inputs),
        version: inputs.version,
    };
    const files = await createArtifacts({ ...program, tool: aggregate });
    for (const { tool, variant, handoff, names } of aliases) {
        const options =
            variant === 'aggregate'
                ? program
                : {
                      compact: handoff.compact.standalone,
                      readable: handoff.readable.standalone,
                      notices: handoff.notices,
                      version: inputs.version,
                  };
        const artifacts = await createArtifacts({ ...options, tool });
        for (const name of names) files.set(name, artifacts.get(name));
    }
    for (const script of inputs.scripts) {
        for (const [name, bytes] of script.files) files.set(name, bytes);
    }
    files.set(indexName, serialize(scriptIndex(inputs, aggregate, aliases)));
    const outputs = new Map(files);
    outputs.set('LICENSE.txt', await readFile(join(root, 'LICENSE')));
    const assets = [...outputs.keys()]
        .sort()
        .map((name) => describeFile(name, Buffer.from(outputs.get(name))));
    files.set(releaseName, serialize(kanadeRelease(inputs, assets)));
    return files;
}

const root = projectRoot;
const inputs = await readReleaseInputs({ root });
const manifest = await buildDistributions({
    root,
    version: inputs.version,
    targets: [inputs],
    buildArtifacts: (release) => assemble(root, release),
});
for (const { name, bytes } of manifest.files) {
    console.log(`Built dist/${name} (${bytes} bytes)`);
}
