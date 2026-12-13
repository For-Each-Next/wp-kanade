/**
 * @file src/source-editor/platform/mediawiki/formatter-editor.ts
 * Purpose: Apply formatter edits through the active native textarea or MediaWiki CodeMirror.
 * Contents: Stable host identity, live source and selection, composition guards, and transactions.
 */

import {
    findCodeMirror,
    focusCodeMirror,
    readCodeMirror,
    registerCodeMirrorHooks,
} from '#kanade-library/mediawiki-edit-box/code-mirror.ts';
import type { CodeMirrorEditor } from '#kanade-library/mediawiki-edit-box/contracts.ts';
import { dispatchNativeInput } from '../browser/events.ts';
import { getEditBoxBackend } from './edit-box/backend.ts';
import { readCodeMirrorSelection } from './edit-box/code-mirror.ts';
import { getCodeMirrorToggle } from './edit-box/code-mirror-toggle.ts';
import { restoreDomScroll, restorePageScroll } from './edit-box/native.ts';

const compositions = new WeakMap<HTMLTextAreaElement, { active: boolean }>();

const adapters = new WeakMap<
    HTMLTextAreaElement,
    {
        owner: CodeMirrorEditor | null;
        adapter: ReturnType<typeof createFormatterEditor>;
    }
>();

/** Binds each formatter operation to the current host editor. */
export function getFormatterEditor(textarea: HTMLTextAreaElement) {
    registerCodeMirrorHooks();
    if (!compositions.has(textarea)) {
        const state = { active: false };
        compositions.set(textarea, state);
        textarea.addEventListener('compositionstart', () => {
            state.active = true;
        });
        textarea.addEventListener('compositionend', () => {
            state.active = false;
        });
    }
    const owner = findCodeMirror(textarea);
    const existing = adapters.get(textarea);
    if (existing?.owner === owner) return existing.adapter;
    const adapter = createFormatterEditor(textarea, owner);
    adapters.set(textarea, { owner, adapter });
    return adapter;
}

function createFormatterEditor(
    textarea: HTMLTextAreaElement,
    owner: CodeMirrorEditor | null,
) {
    return {
        focus(): void {
            const scroller = owner ? owner.view?.scrollDOM : textarea;
            const { scrollLeft, scrollTop } = scroller ?? {};
            const { scrollX, scrollY } = window;
            if (owner) focusCodeMirror(owner);
            else textarea.focus({ preventScroll: true });
            restoreDomScroll(scroller, scrollLeft, scrollTop);
            restorePageScroll(scrollX, scrollY);
        },
        getCodeMirrorToggle: () => getCodeMirrorToggle(textarea),
        getVersion: () => owner?.view?.state,
        read: () => (owner ? readCodeMirror(owner) : textarea.value),
        getSelection: () => {
            const range = owner?.view?.state?.selection?.main;
            return range
                ? { start: range.from, end: range.to }
                : {
                      start: textarea.selectionStart,
                      end: textarea.selectionEnd,
                  };
        },
        isAttached: () =>
            textarea.isConnected &&
            findCodeMirror(textarea) === owner &&
            !getEditBoxBackend(textarea) &&
            !window.wikEd?.useWikEd &&
            (owner != null ||
                (!textarea.hidden &&
                    textarea.getAttribute('aria-hidden') !== 'true')),
        isComposing: () =>
            owner?.view?.composing === true ||
            compositions.get(textarea)?.active === true,
        replace(start: number, end: number, value: string): void {
            if (
                !this.isAttached() ||
                this.isComposing() ||
                textarea.readOnly ||
                textarea.disabled
            ) {
                throw new Error(
                    'The source editor changed or is unavailable.',
                );
            }
            if (owner) {
                const view = owner.view;
                if (!view?.dispatch)
                    throw new Error(
                        'The active CodeMirror document is unavailable.',
                    );
                const { scrollLeft, scrollTop } = view.scrollDOM ?? {};
                const { scrollX, scrollY } = window;
                const changes = changedRange(
                    readCodeMirror(owner),
                    start,
                    end,
                    value,
                );
                const { anchor, head } = readCodeMirrorSelection(view) ?? {
                    anchor: start,
                    head: start,
                };
                view.dispatch({
                    changes,
                    selection: {
                        anchor: offsetAfterChange(anchor, changes),
                        head: offsetAfterChange(head, changes),
                    },
                });
                focusCodeMirror(owner);
                restoreDomScroll(view.scrollDOM, scrollLeft, scrollTop);
                restorePageScroll(scrollX, scrollY);
            } else {
                replaceTextareaRange(textarea, start, end, value);
            }
        },
    };
}

export function replaceTextareaRange(
    textarea: HTMLTextAreaElement,
    start: number,
    end: number,
    value: string,
): void {
    const {
        selectionStart,
        selectionEnd,
        selectionDirection,
        scrollLeft,
        scrollTop,
    } = textarea;
    const { scrollX, scrollY } = window;
    const change = changedRange(textarea.value, start, end, value);
    textarea.setRangeText(change.insert, change.from, change.to, 'start');
    textarea.setSelectionRange(
        offsetAfterChange(selectionStart, change),
        offsetAfterChange(selectionEnd, change),
        selectionDirection,
    );
    dispatchNativeInput(textarea);
    textarea.focus({ preventScroll: true });
    restoreDomScroll(textarea, scrollLeft, scrollTop);
    restorePageScroll(scrollX, scrollY);
}

function changedRange(
    source: string,
    start: number,
    end: number,
    value: string,
) {
    let from = start;
    let to = end;
    let first = 0;
    let last = value.length;
    while (from < to && first < last && source[from] === value[first]) {
        from++;
        first++;
    }
    while (from < to && first < last && source[to - 1] === value[last - 1]) {
        to--;
        last--;
    }
    return { from, to, insert: value.slice(first, last) };
}

function offsetAfterChange(
    offset: number,
    { from, to, insert }: ReturnType<typeof changedRange>,
): number {
    if (offset <= from) return offset;
    if (offset >= to) return offset + insert.length - (to - from);
    return Math.min(offset, from + insert.length);
}
