/**
 * @file src/source-editor/platform/mediawiki/edit-box/code-mirror.ts
 * Purpose: Preserve Source Editor selection and viewport when replacing CodeMirror source.
 * Contents: Selection offsets and position-preserving CodeMirror transactions.
 */

import type { CodeMirrorEditor } from '#kanade-library/mediawiki-edit-box/contracts.ts';
import { clampEditBoxOffset, restoreDomScroll } from './native.ts';

export function readCodeMirrorSelection(view: CodeMirrorEditor['view']) {
    const range = view?.state?.selection?.main;
    if (!range) return undefined;
    return {
        anchor: range.anchor ?? range.from,
        head: range.head ?? range.to,
    };
}

export function writeCodeMirrorPreservingPosition(
    editor: CodeMirrorEditor,
    text: string,
    caret?: number,
): void {
    const view = editor.view;
    const doc = view?.state?.doc;
    if (typeof view?.dispatch !== 'function' || doc == null) {
        throw new Error('The active CodeMirror document is unavailable.');
    }
    const { anchor, head } = readCodeMirrorSelection(view) ?? {
        anchor: 0,
        head: 0,
    };
    const scrollLeft = view.scrollDOM?.scrollLeft;
    const scrollTop = view.scrollDOM?.scrollTop;
    view.dispatch({
        changes: { from: 0, insert: text, to: doc.length },
        scrollIntoView: caret !== undefined,
        selection: {
            anchor: clampEditBoxOffset(caret ?? anchor, text),
            head: clampEditBoxOffset(caret ?? head, text),
        },
    });
    restoreDomScroll(view.scrollDOM, scrollLeft, scrollTop);
}
