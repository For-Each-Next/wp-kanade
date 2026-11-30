import assert from 'node:assert/strict';
import test from 'node:test';
import { selectReleaseInputs } from '../../scripts/release-inputs.mjs';

const version = '2026.1130.0';

function member(id, kind, extra) {
    return {
        id,
        kind,
        repository: `For-Each-Next/${id}`,
        revision: 'a'.repeat(40),
        tree: 'b'.repeat(40),
        ...extra,
    };
}

function script(id, basename = id) {
    return member(`wp-kanade-${id}`, 'script', { artifact: { id, basename } });
}

function plan() {
    const first = script('source-editor', 'kanade-source-editor');
    const second = script('draft-copy');
    const integration = member('wp-kanade', 'integration', {
        dependsOn: [first.id, second.id],
    });
    return {
        version,
        mode: 'development',
        tag: `v${version}`,
        members: [integration, second, first],
    };
}

test('orders scripts by the declared integration dependencies', () => {
    assert.deepEqual(
        selectReleaseInputs(plan(), version).scripts.map(
            ({ artifact }) => artifact.id,
        ),
        ['source-editor', 'draft-copy'],
    );
});

test('requires the exact canonical version and tag', () => {
    assert.throws(() =>
        selectReleaseInputs({ ...plan(), version: '2026.11.30.0' }, version),
    );
    assert.throws(() =>
        selectReleaseInputs({ ...plan(), tag: 'v2026.1130.1' }, version),
    );
});

test('rejects an incomplete script graph, path traversal, and duplicate basenames', () => {
    const omitted = plan();
    omitted.members[0].dependsOn.pop();
    assert.throws(
        () => selectReleaseInputs(omitted, version),
        /include every release script/u,
    );

    const traversal = plan();
    traversal.members[1].artifact.basename = '../../draft-copy';
    assert.throws(
        () => selectReleaseInputs(traversal, version),
        /artifact contract/u,
    );

    const duplicates = plan();
    duplicates.members[1].artifact.basename =
        duplicates.members[2].artifact.basename;
    assert.throws(
        () => selectReleaseInputs(duplicates, version),
        /artifact contract/u,
    );
});
