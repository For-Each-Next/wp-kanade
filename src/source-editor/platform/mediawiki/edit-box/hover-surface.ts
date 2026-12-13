/** Read-only text hit testing for the native source editor surfaces. */

import {
    findCodeMirror,
    observeTextareaCodeMirror,
} from '#kanade-library/mediawiki-edit-box/code-mirror.ts';
import type { CodeMirrorEditor } from '#kanade-library/mediawiki-edit-box/contracts.ts';
import type {
    ReferencePreviewSurface,
    SourceCharacter,
} from '../../../app/contracts/reference-previews.ts';

const TEXTAREA_LAYOUT = [
    'direction',
    'font',
    'font-feature-settings',
    'font-kerning',
    'font-variation-settings',
    'letter-spacing',
    'line-height',
    'overflow-wrap',
    'padding-bottom',
    'padding-left',
    'padding-right',
    'padding-top',
    'tab-size',
    'text-align',
    'text-indent',
    'text-transform',
    'unicode-bidi',
    'white-space',
    'word-break',
    'word-spacing',
];

export function observeHoverSurface(
    textarea: HTMLTextAreaElement,
    mount: (surface: ReferencePreviewSurface) => () => void,
): () => void {
    let view: CodeMirrorEditor['view'];
    let unmount: (() => void) | undefined;
    const mirror = document.createElement('div');
    mirror.setAttribute('aria-hidden', 'true');
    const text = document.createTextNode('');
    mirror.append(text);
    Object.assign(mirror.style, {
        position: 'fixed',
        boxSizing: 'border-box',
        overflow: 'hidden',
        opacity: '0',
        pointerEvents: 'none',
        zIndex: '2147483647',
    });

    function refresh(): void {
        const codeMirror = findCodeMirror(textarea);
        const nextView =
            codeMirror?.textarea === textarea ? codeMirror.view : undefined;
        if (unmount && nextView === view) return;
        unmount?.();
        mirror.remove();
        view = nextView;
        const surface = view
            ? codeMirrorSurface(view)
            : {
                  element: textarea,
                  getVersion: () => textarea.value,
                  read: () => textarea.value,
                  hitTest: (x: number, y: number) =>
                      textareaCharacterAt(textarea, mirror, text, x, y),
              };
        unmount = surface && mount(surface);
    }

    const unobserve = observeTextareaCodeMirror(textarea, refresh);
    refresh();
    return () => {
        unobserve();
        unmount?.();
        mirror.remove();
    };
}

function codeMirrorSurface(
    view: NonNullable<CodeMirrorEditor['view']>,
): ReferencePreviewSurface | undefined {
    if (!view.contentDOM || !view.posAtCoords || !view.coordsForChar) {
        return undefined;
    }
    return {
        element: view.contentDOM,
        getVersion: () => view.state?.doc,
        read: () => view.state?.doc?.toString() ?? '',
        hitTest(x, y) {
            const position = view.posAtCoords?.({ x, y });
            return characterAt(
                x,
                y,
                position,
                view.state?.doc?.length ?? 0,
                (offset) => view.coordsForChar?.(offset),
            );
        },
        observeEdits(listener) {
            const input = mw.hook('ext.CodeMirror.input');
            function onInput(update: unknown): void {
                if (
                    update &&
                    typeof update === 'object' &&
                    'view' in update &&
                    update.view === view
                ) {
                    listener();
                }
            }
            input.add(onInput);
            return () => input.remove(onInput);
        },
    };
}

function textareaCharacterAt(
    textarea: HTMLTextAreaElement,
    mirror: HTMLDivElement,
    text: Text,
    x: number,
    y: number,
): SourceCharacter | undefined {
    const bounds = textarea.getBoundingClientRect();
    const left = bounds.left + textarea.clientLeft;
    const top = bounds.top + textarea.clientTop;
    const { clientWidth, clientHeight } = textarea;
    if (
        x < left ||
        x >= left + clientWidth ||
        y < top ||
        y >= top + clientHeight
    ) {
        return undefined;
    }
    if (!mirror.isConnected) document.body.append(mirror);
    const style = getComputedStyle(textarea);
    for (const property of TEXTAREA_LAYOUT) {
        mirror.style.setProperty(property, style.getPropertyValue(property));
    }
    Object.assign(mirror.style, {
        left: `${left}px`,
        top: `${top}px`,
        width: `${clientWidth}px`,
        height: `${clientHeight}px`,
    });
    if (text.data !== textarea.value) text.data = textarea.value;
    mirror.scrollLeft = textarea.scrollLeft;
    mirror.scrollTop = textarea.scrollTop;

    // Make the invisible mirror hit-testable only for the synchronous coordinate lookup.
    mirror.style.pointerEvents = 'auto';
    let position: number | undefined;
    try {
        if (document.caretPositionFromPoint) {
            const caret = document.caretPositionFromPoint(x, y);
            if (caret?.offsetNode === text) position = caret.offset;
        } else {
            const caret = document.caretRangeFromPoint?.(x, y);
            if (caret?.startContainer === text) position = caret.startOffset;
        }
    } finally {
        mirror.style.pointerEvents = 'none';
    }
    const range = document.createRange();
    return characterAt(x, y, position, text.length, (offset) => {
        range.setStart(text, offset);
        range.setEnd(text, offset + 1);
        return range.getClientRects()[0];
    });
}

function characterAt(
    x: number,
    y: number,
    position: number | null | undefined,
    length: number,
    measure: (offset: number) => SourceCharacter['rect'] | null | undefined,
): SourceCharacter | undefined {
    if (position == null) return undefined;
    // Both coordinate APIs return a caret boundary, even in trailing whitespace.
    for (const offset of [position, position - 1]) {
        if (offset < 0 || offset >= length) continue;
        const rect = measure(offset);
        if (
            rect &&
            x >= rect.left &&
            x < rect.right &&
            y >= rect.top &&
            y < rect.bottom
        ) {
            return { offset, rect };
        }
    }
    return undefined;
}
