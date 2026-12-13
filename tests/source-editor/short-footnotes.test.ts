/**
 * @file tests/source-editor/short-footnotes.test.ts
 * Purpose: Tests shared short-footnote citation resolution.
 *
 * Table of contents:
 * 1. Imports
 * 2. Constants and state
 * 3. Test scenarios
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import { wikitext } from '#kanade-library/wikitext/index.ts';
import { formatArticleSource } from '../../src/source-editor/domain/formatting.ts';
import { findShortFootnoteCitations } from '../../src/source-editor/domain/short-footnotes.ts';
import { resolveWikiPolicy } from '../../src/source-editor/domain/wiki-policy.ts';

const CITATION = '{{cite book|last=Smith|year=2020|title=Example}}';
const SOURCE = `Lead {{sfn|Smith|2020}}.\n\n* ${CITATION}`;

test('finds bibliography entries referenced by short footnotes', () => {
    const citations = findShortFootnoteCitations(SOURCE);

    assert.equal(citations.length, 1);
    assert.equal(citations[0].raw, CITATION);
    assert.equal(citations[0].reuseText, '{{sfn|Smith|2020}}');
    assert.deepEqual(citations[0].usePositions, [5]);
});

test('ignores bibliography entries without a matching short footnote', () => {
    assert.deepEqual(
        findShortFootnoteCitations(SOURCE.replace('sfn|Smith', 'sfn|Other')),
        [],
    );
});

test('supports a site-specific template name normalizer', () => {
    const localized = `{{短脚注|Smith|2020}}\n${CITATION}`;
    const normalize = (name: string) =>
        name.trim() === '短脚注' ? 'sfn' : name.trim().toLowerCase();

    assert.equal(findShortFootnoteCitations(localized, normalize).length, 1);
});

test('moves the Poland industry report into one named reference with all six Sfn locators', () => {
    const report =
        '{{Cite report |url=https://gic.gd/d/The_Game_Industry_of_Poland_report_2021.pdf |title=The Game Industry of Poland — Report 2021 |last=Rutkowski |first=Eryk |last2=Marszałkowski |first2=Jakub |date=2021 |publisher=Polish Agency for Enterprise Development |last3=Biedermann |first3=Sławomir}}';
    const sfn = '{{Sfn|Rutkowski|Marszałkowski|Biedermann|2021';
    const source = [
        '== 市场 ==',
        `2021年时，波兰97%的电子游戏消费都用来购买外国游戏${sfn}|p=7}}。`,
        `2020年，波兰游戏市场规模约为9.242亿美元${sfn}|p=37}}。`,
        `波兰有2000万电子游戏玩家${sfn}|pp=38–39}}。`,
        '== 研发 ==',
        `As of 2021, the Polish gaming industry employed 12,110 people.${sfn}|pp=7–8}}`,
        `The largest video game company in Poland is CD Projekt.${sfn}|p=10}}`,
        `2021年，波兰有470家游戏公司${sfn}|pp=7–8}}。`,
        '== References ==',
        '<references responsive></references>',
        '== Bibliography ==',
        `* ${report}`,
        '{{Video games by country}}',
    ].join('\n');

    for (const compactReferences of [false, true]) {
        const options = {
            references: {
                layout: 'inline' as const,
                compactReferences,
                wikiPolicy: resolveWikiPolicy('zhwiki'),
            },
        };
        const { text, references } = formatArticleSource(source, options);
        const tags = wikitext(text).reference.getAll();
        const definition = tags.find((tag) => !tag.selfClosing);
        assert.ok(definition?.attributes.name);
        assert.equal(definition.attributes.details, undefined);
        assert.match(definition.content, /The Game Industry of Poland/u);
        assert.equal(text.match(/<references responsive>/gu)?.length, 1);
        assert.equal(text.match(/\{\{Cite report\b/gu)?.length, 1);
        assert.doesNotMatch(text, /\{\{Sfn\b/u);
        assert.deepEqual(
            tags.filter((tag) => tag.selfClosing).map((tag) => tag.attributes),
            ['p. 7', 'p. 37', 'pp. 38–39', 'pp. 7–8', 'p. 10', 'pp. 7–8'].map(
                (details) => ({
                    name: definition.attributes.name,
                    details,
                }),
            ),
        );
        assert.equal(references?.referenceCallsFound, 6);
        assert.equal(formatArticleSource(text, options).text, text);
    }
});

test('preserves explicit bibliography anchors and quotes locations in native details', () => {
    const source = [
        '{{Template:Sfn| 机构 | n.d. |loc=Chapter "A" & B}}',
        '{{sfn|2=n.d.|1=机构}}',
        '<references />',
        '* {{Cite book|title=Book|ref={{SfnRef|机构|n.d.}}}}',
    ].join('\n');
    const { text } = formatArticleSource(source, {
        references: { layout: 'inline', compactReferences: false },
    });
    assert.match(text, /details="Chapter &quot;A&quot; &amp; B"/u);
    const [withDetails, plain, definition] = wikitext(text).reference.getAll();
    assert.equal(withDetails.attributes.name, definition.attributes.name);
    assert.equal(plain.attributes.name, definition.attributes.name);
    assert.equal(plain.attributes.details, undefined);
    assert.match(definition.content, /\{\{SfnRef\|机构\|n\.d\.\}\}/u);
});

test('leaves unresolved, ambiguous, protected and unsupported short footnotes intact', () => {
    const kept = [
        '{{sfn|Missing|2020|p=1}}',
        '{{sfn|Smith|2020|p=2}}',
        '{{sfn|Doe|2020|p=3|group=notes}}',
        '{{sfn|Doe|2020|p=4|ps=Additional context}}',
        '{{sfn|Brown|2020|p=5}}',
        '<nowiki>{{sfn|Doe|2020|p=6}}</nowiki>',
        '<!-- {{sfn|Doe|2020|p=7}} -->',
        '<span title="{{sfn|Doe|2020|p=8}}">Example</span>',
        '{{Example|{{sfn|Doe|2020|p=9}}}}',
        '[[Example|{{sfn|Doe|2020|p=10}}]]',
        '* {{Cite book|last=Smith|year=2020|title=First}}',
        '* {{Cite book|last=Smith|year=2020|title=Second}}',
        '* {{Cite book|last=Brown|last2=Black|year=2020|title=Third}}',
    ];
    const source = [
        '{{sfn|Doe|2020|page=11}}',
        '<references />',
        '* {{Cite book|last=Doe|year=2020|title=Fourth}}',
        ...kept,
    ].join('\n');
    const { text } = formatArticleSource(source, {
        references: { layout: 'inline', compactReferences: false },
    });
    for (const line of kept) assert.ok(text.includes(line), line);
    assert.match(text, /<ref name="Doe, 2020" details="p\. 11" \/>/u);
});
