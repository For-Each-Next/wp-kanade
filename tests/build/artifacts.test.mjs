import assert from 'node:assert/strict';
import test from 'node:test';
import { createContext, runInContext } from 'node:vm';
import { createArtifacts } from '#kanade-tooling/artifacts.mjs';
import { matchHosts, createIntegratedTool } from '#kanade-tooling/tools.mjs';
import { composeStartup } from '../../scripts/integrated-entry.mjs';
import { projectRoot } from '../../scripts/release-inputs.mjs';

function tool(id, matches, extra = {}) {
    return {
        id,
        name: id,
        matches: matchHosts(matches),
        license: 'CC0-1.0',
        ...extra,
    };
}

const petScan = ['petscan.toolforge.org', 'petscan.wmcloud.org'];
const tools = [
    tool('source-editor', ['*.wikipedia.org', '*.wikidata.org']),
    tool('rev-copy', ['*.wikipedia.org', 'wikidata.org'], { noFrames: true }),
    tool('draft-copy', ['zh.wikipedia.org', 'zh.m.wikipedia.org'], {
        noFrames: true,
    }),
    tool('meta-contributions', ['*.wikipedia.org'], {
        nativeWikiFallback: true,
        noFrames: true,
    }),
    tool('wpvg-assessor', ['zh.wikipedia.org', ...petScan], {
        externalMatches: matchHosts(petScan),
        domStart: 'startLinks',
        noFrames: true,
    }),
    tool('wpvg-source-labels', ['www.metacritic.com', 'opencritic.com'], {
        externalMatches: matchHosts(['www.metacritic.com', 'opencritic.com']),
        noFrames: true,
    }),
];

const handoffs = tools.map((tool) => {
    const programs = {};
    const external = tool.externalMatches ?? [];
    if (tool.matches.some((match) => !external.includes(match))) {
        programs.wiki =
            'window.starts.push(' +
            JSON.stringify(tool.id) +
            ');' +
            'window.rawText = String.raw`first\nlast`;';
    }
    if (tool.domStart || external.length) {
        programs.dom =
            'window.starts.push(' +
            JSON.stringify(tool.domStart ? tool.id + '-links' : tool.id) +
            ');';
    }
    return { tool, compact: programs, readable: programs };
});

function runAggregate(source, url, mode) {
    const starts = [];
    const warnings = [];
    const console = { warn: (message) => warnings.push(message) };
    const page = createContext({
        location: new URL(url),
        URLSearchParams,
        console,
        starts,
        document: { currentScript: null },
    });
    const window = runInContext('window = globalThis', page);
    page.top = mode === 'iframe' ? {} : window;
    const isolated = [
        'bridge',
        'blocked',
        'missing',
        'unreadable-bridge',
    ].includes(mode);
    const context = isolated
        ? createContext({ window, URLSearchParams, console })
        : page;
    const bindings = {};
    let realmReads = 0;
    if (
        isolated ||
        ['manager', 'external', 'disabled', 'unreadable-page'].includes(mode)
    ) {
        Object.defineProperty(bindings, 'unsafeWindow', {
            get() {
                realmReads++;
                if (mode === 'unreadable-page') {
                    throw new Error('The manager does not expose the page.');
                }
                return window;
            },
        });
    }

    let insertions = 0;
    let removals = 0;
    if (mode === 'unreadable-bridge') {
        Object.defineProperty(bindings, 'GM_addElement', {
            get() {
                throw new Error(
                    'The manager does not expose script insertion.',
                );
            },
        });
    } else if (
        (isolated && mode !== 'missing') ||
        mode === 'unreadable-page'
    ) {
        bindings.GM_addElement = (tag, { textContent }) => {
            assert.equal(tag, 'script');
            insertions++;
            const attributes = new Map();
            const script = {
                setAttribute: (name, value) => attributes.set(name, value),
                hasAttribute: (name) => attributes.has(name),
                remove: () => removals++,
            };
            if (mode !== 'blocked') {
                page.document.currentScript = script;
                runInContext(textContent, page);
                page.document.currentScript = null;
            }
            return script;
        };
    }
    const execute = runInContext(
        `(bindings) => { with (bindings) {\n${source}\n} }`,
        context,
    );
    execute(bindings);
    return {
        starts,
        rawText: page.rawText,
        warnings,
        realmReads,
        insertions,
        removals,
    };
}

test('aggregate dispatches checked wiki programs through each page realm and keeps external startup independent', async () => {
    const variant = createIntegratedTool(tools);
    const [compact, readable] = await Promise.all(
        [true, false].map((mode) =>
            composeStartup(projectRoot, variant, handoffs, mode),
        ),
    );
    const artifacts = await createArtifacts({
        tool: variant,
        compact: compact.dispatcher,
        readable: readable.dispatcher,
        wiki: { compact: compact.wiki, readable: readable.wiki },
        version: '2026.1130.0',
    });
    const zh = 'https://zh.wikipedia.org/wiki/Example';
    const assessorAndRevision = `${zh}?kanade-allow=wpvg-assessor,rev-copy`;
    const cases = [
        [
            zh,
            'manager',
            [
                'wpvg-assessor-links',
                'source-editor',
                'rev-copy',
                'draft-copy',
                'meta-contributions',
                'wpvg-assessor',
            ],
        ],
        [`${zh}?kanade-allow=rev-copy`, 'native', ['rev-copy']],
        [`${zh}?kanade-allow=rev-copy`, 'iframe', []],
        [`${zh}?kanade-disallow=all`, 'disabled', []],
        [
            `${zh}?kanade-allow=wpvg-assessor&sumire-disallow=all`,
            'disabled',
            [],
        ],
        [
            assessorAndRevision,
            'bridge',
            ['wpvg-assessor-links', 'rev-copy', 'wpvg-assessor'],
        ],
        [assessorAndRevision, 'blocked', ['wpvg-assessor-links']],
        [assessorAndRevision, 'missing', ['wpvg-assessor-links']],
        [assessorAndRevision, 'unreadable-bridge', ['wpvg-assessor-links']],
        [
            'https://wikidata.org/wiki/Q42',
            'unreadable-page',
            ['source-editor', 'rev-copy'],
        ],
        [
            'http://zh.wikipedia.org/wiki/Example',
            'native',
            ['meta-contributions'],
        ],
        ['http://zh.wikipedia.org/wiki/Example', 'manager', []],
        [
            'https://strategy.wikimedia.org/wiki/User:Test?kanade-allow=meta-contributions',
            'native',
            ['meta-contributions'],
        ],
        [
            'https://strategy.wikimedia.org/wiki/User:Test?kanade-allow=meta-contributions',
            'manager',
            [],
        ],
        [
            'https://test.wikipedia.org/wiki/User:Test?kanade-allow=meta-contributions',
            'manager',
            [],
        ],
        [
            'https://petscan.toolforge.org/',
            'external',
            ['wpvg-assessor-links'],
        ],
        [
            'https://petscan.wmcloud.org/?sumire-disallow=wpvg-assessor',
            'external',
            [],
        ],
        ['https://www.metacritic.com/', 'external', ['wpvg-source-labels']],
        ['http://opencritic.com/', 'external', []],
    ];
    for (const [name, source] of artifacts) {
        for (const [url, mode, starts] of cases) {
            const result = runAggregate(source, url, mode);
            const message = `${name}: ${mode} at ${url}`;
            assert.deepEqual(result.starts, starts, message);
            const inserts = ['bridge', 'blocked', 'unreadable-page'].includes(
                mode,
            );
            assert.equal(result.insertions, Number(inserts), message);
            assert.equal(result.removals, Number(inserts), message);
            if (mode === 'external' || mode === 'disabled') {
                assert.equal(result.realmReads, 0, message);
            }
            if (mode === 'bridge' || mode === 'unreadable-page') {
                assert.equal(result.rawText, 'first\nlast', message);
            }
            assert.deepEqual(
                result.warnings,
                ['blocked', 'missing', 'unreadable-bridge'].includes(mode)
                    ? [
                          '[Kanade] Wiki tools could not start in the page context',
                      ]
                    : [],
                message,
            );
        }
    }
});
