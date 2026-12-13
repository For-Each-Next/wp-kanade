/** Named reuse matching for source-editor reference previews. */

import assert from 'node:assert/strict';
import test from 'node:test';
import { indexReferenceReuses } from '../../src/source-editor/domain/reference-previews.ts';

test('indexes the exact reuse ranges and resolves definitions by decoded name and group', () => {
    const book =
        '<ref name="A &amp; B" group="book" details="pp. 7 &amp; 8" />';
    const ungrouped = "<ref name='A &#38; B' />";
    const note = '<ref group=note\n name=example />';
    const missing = '<ref name="A &amp; B" group="other" />';
    const source = [
        `文 ${book} ${ungrouped}`,
        `<!-- ${book} --> <nowiki>${ungrouped}</nowiki>`,
        note,
        missing,
        '<ref name="A &amp; B">Ungrouped citation</ref>',
        '<references group=book><ref name="A &#38; B">{{Cite book|title=Book}}</ref></references>',
        '{{Reflist|group=note|refs=<ref name=example>A note</ref>}}',
    ].join('\n');
    const reuses = indexReferenceReuses(source);
    assert.deepEqual(
        reuses.map(({ start, end }) => source.slice(start, end)),
        [book, ungrouped, note, missing],
    );
    assert.deepEqual(
        reuses.map((reuse) => reuse.source),
        [
            { wikitext: '{{Cite book|title=Book}}', details: 'pp. 7 & 8' },
            { wikitext: 'Ungrouped citation', details: '' },
            { wikitext: 'A note', details: '' },
            undefined,
        ],
    );
});
