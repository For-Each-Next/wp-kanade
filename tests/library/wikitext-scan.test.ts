/**
 * @file tests/library/wikitext-scan.test.ts
 * Purpose: Verify source offsets and nesting used by Draft Copy and Meta Profile Editor.
 * Contents: Template parts, extension tags, and traversal.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import {
    scanWikitext,
    visitWikitext,
} from '../../src/library/wikitext/scan.ts';

test('template parts retain nested delimiters and their source positions', () => {
    const values = [
        '[[頁面|文字=值]]',
        '[https://example.test/?a=1 text|label]',
        '-{zh-hans:甲|乙=丙;zh-hant:丁;}-',
        '{{inner|x=y}}',
        '{{{parameter|default=1}}}',
        '<!-- x|y=z -->',
    ];
    const args = values.map((value, index) => `p${index}=${value}`);
    const template = `{{outer|${args.join('|')}}}`;
    const source = `☀️ ${template}\r\n`;
    const [outer] = scanWikitext(source);
    assert.ok(outer?.kind === 'template');
    assert.equal(outer.start, '☀️ '.length);
    assert.equal(source.slice(outer.start, outer.end), template);
    assert.equal(
        source.slice(outer.openEnd, outer.closeStart),
        `outer|${args.join('|')}`,
    );
    assert.deepEqual(
        outer.parts.map(({ start, end }) => source.slice(start, end)),
        ['outer', ...args],
    );
    assert.deepEqual(
        outer.parts
            .slice(1)
            .map(({ start, equals, end }) => [
                source.slice(start, equals),
                source.slice(equals === undefined ? end : equals + 1, end),
            ]),
        values.map((value, index) => [`p${index}`, value]),
    );
    assert.deepEqual(
        outer.children.map(({ kind }) => kind),
        [
            'link',
            'external-link',
            'language-converter',
            'template',
            'parameter',
            'comment',
        ],
    );
});

test('extension tags preserve balanced children and literal ranges', () => {
    const reference = '<REF name="x|y>z">{{open|[[Target|label]]</REF>';
    const literal = '<nowiki>[[Hidden]]{{Hidden|x=1}}</nowiki>';
    const gallery = '<gallery>File:Example.png|{{Caption|a=b}}</gallery>';
    const source = `{{outer|${reference}|${literal}|${gallery}}}`;
    const nodes = scanWikitext(source);
    const ranges: [string, string][] = [];
    visitWikitext(nodes, ({ kind, start, end }) => {
        ranges.push([kind, source.slice(start, end)]);
        if (kind === 'gallery') return false;
    });
    assert.deepEqual(ranges, [
        ['template', source],
        ['ref', reference],
        ['link', '[[Target|label]]'],
        ['literal', literal],
        ['gallery', gallery],
    ]);
});
