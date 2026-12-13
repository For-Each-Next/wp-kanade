/**
 * @file tests/library/browser-startup.test.ts
 * Purpose: Verify URL controls for independent and integrated startup.
 * Contents: URL controls and supported hosts.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import {
    assessorHosts,
    draftHosts,
    isRevisionCopyUrl,
    isWikimediaUrl,
    reviewHosts,
    wikiExclusions,
} from '../../src/library/browser-startup/hosts.ts';
import { isToolEnabled } from '../../src/library/browser-startup/selection.ts';

const kanadeTools = ['source-editor', 'rev-copy'];
const sumireTools = [
    'draft-copy',
    'meta-contributions',
    'wpvg-assessor',
    'wpvg-source-labels',
];
const tools = [...kanadeTools, ...sumireTools];

test('URL selection leaves eligible tools enabled by default', () => {
    for (const search of [
        '',
        '?oldid=100',
        '?kanade-disallow=unknown,kanade-rev-copy',
    ]) {
        assert.deepEqual(enabled(search), tools);
    }
});

test('an allowlist selects tool IDs or all tools', () => {
    assert.deepEqual(enabled('?kanade-allow=source-editor'), [
        'source-editor',
    ]);
    assert.deepEqual(
        enabled(
            '?kanade-allow=%20rev-copy%20,unknown&kanade-allow=source-editor',
        ),
        kanadeTools,
    );
    assert.deepEqual(enabled('?kanade-allow=all'), tools);
    assert.deepEqual(
        enabled('?kanade-allow=kanade-source-editor,source_editor'),
        [],
    );
    assert.deepEqual(enabled('?kanade-allow='), []);
});

test('disallow takes precedence and supports individual tools and all', () => {
    assert.deepEqual(enabled('?kanade-disallow=rev-copy,unknown'), [
        'source-editor',
        ...sumireTools,
    ]);
    assert.deepEqual(
        enabled(
            '?kanade-allow=source-editor,rev-copy&kanade-disallow=source-editor',
        ),
        ['rev-copy'],
    );
    assert.deepEqual(enabled('?kanade-allow=all&kanade-disallow=all'), []);
});

test('Sumire parameters select only the tools with a Sumire URL scope', () => {
    assert.deepEqual(enabled('?sumire-disallow=all'), kanadeTools);
    assert.deepEqual(enabled('?sumire-allow='), kanadeTools);
    assert.deepEqual(enabled('?sumire-allow=all'), tools);
    assert.deepEqual(enabled('?sumire-allow=DRAFT-COPY,unknown'), kanadeTools);
    assert.deepEqual(
        enabled(
            '?sumire-allow=%20draft-copy%20,unknown&sumire-allow=wpvg-assessor&sumire-disallow=meta-contributions',
        ),
        [...kanadeTools, 'draft-copy', 'wpvg-assessor'],
    );
});

test('tools with both URL scopes must pass both selections', () => {
    assert.deepEqual(
        enabled(
            '?kanade-allow=rev-copy,meta-contributions,wpvg-source-labels,wpvg-assessor' +
                '&sumire-allow=source-editor,meta-contributions,wpvg-source-labels,draft-copy' +
                '&sumire-disallow=foo&sumire-disallow=%20meta-contributions%20',
        ),
        ['rev-copy', 'wpvg-source-labels'],
    );
    assert.deepEqual(
        enabled('?kanade-disallow=wpvg-assessor&sumire-allow=wpvg-assessor'),
        kanadeTools,
    );
    assert.deepEqual(enabled('?kanade-allow=&sumire-allow=all'), []);
    assert.deepEqual(enabled('?kanade-allow=all&sumire-allow='), kanadeTools);
});

test('host lists distinguish the wiki, PetScan, and review entrypoints', () => {
    assert.deepEqual(draftHosts, ['zh.wikipedia.org', 'zh.m.wikipedia.org']);
    assert.deepEqual(assessorHosts, [
        'zh.wikipedia.org',
        'petscan.toolforge.org',
        'petscan.wmcloud.org',
    ]);
    assert.deepEqual(reviewHosts, [
        'metacritic.com',
        'www.metacritic.com',
        'opencritic.com',
        'www.opencritic.com',
    ]);
    for (const host of [
        ...draftHosts,
        'wikisource.org',
        'meta.m.wikimedia.org',
    ]) {
        assert.equal(isWikimediaUrl(new URL(`https://${host}/`)), true, host);
    }
    for (const url of [
        'http://zh.wikipedia.org/',
        'https://zh.wikipedia.org.example.test/',
        'https://petscan.toolforge.org/',
        'https://metacritic.com/',
    ]) {
        assert.equal(isWikimediaUrl(new URL(url)), false, url);
    }
    for (const exclusion of wikiExclusions) {
        const host = exclusion.replace('*', 'example');
        assert.equal(isWikimediaUrl(new URL(`https://${host}/`)), false, host);
    }
});

test('Revision Copy uses its registered wiki matches on desktop and mobile', () => {
    for (const host of [
        'zh.wikipedia.org',
        'en.m.wikipedia.org',
        'ja.wiktionary.org',
        'commons.wikimedia.org',
        'meta.m.wikimedia.org',
        'species.m.wikimedia.org',
        'wikidata.org',
        'm.mediawiki.org',
    ]) {
        assert.equal(
            isRevisionCopyUrl(new URL(`https://${host}/`)),
            true,
            host,
        );
    }
    for (const url of [
        'http://zh.wikipedia.org/',
        'https://en.wikipedia.org.example.test/',
        'https://foundation.wikimedia.org/',
        'https://www.wikifunctions.org/',
        'https://petscan.toolforge.org/',
        'https://opencritic.com/',
    ]) {
        assert.equal(isRevisionCopyUrl(new URL(url)), false, url);
    }
});

function enabled(search: string): string[] {
    return tools.filter((tool) => isToolEnabled(tool, search));
}
