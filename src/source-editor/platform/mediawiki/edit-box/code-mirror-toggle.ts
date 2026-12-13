/**
 * @file src/source-editor/platform/mediawiki/edit-box/code-mirror-toggle.ts
 * Purpose: Switch a wikitext textarea to and from MediaWiki CodeMirror.
 * Contents: Host module selection, native instance reuse, and position transfer.
 */

import {
    findCodeMirror,
    findTextareaCodeMirror,
    focusCodeMirror,
} from '#kanade-library/mediawiki-edit-box/code-mirror.ts';
import type { CodeMirrorEditor } from '#kanade-library/mediawiki-edit-box/contracts.ts';
import { loadHostModules } from '#kanade-library/mediawiki-runtime/modules.ts';
import { readCodeMirrorSelection } from './code-mirror.ts';
import { restoreDomScroll, restorePageScroll } from './native.ts';

const CODE_MIRROR = 'ext.CodeMirror';
const WIKI_EDITOR = 'ext.CodeMirror.WikiEditor';
const MEDIAWIKI_MODE = 'ext.CodeMirror.mode.mediawiki';

type NativeCodeMirrorConstructor = new (
    textarea: HTMLTextAreaElement,
    language: unknown,
) => CodeMirrorEditor & { mode: string };

function readTextareaSelection(textarea: HTMLTextAreaElement) {
    const { selectionStart, selectionEnd, selectionDirection } = textarea;
    return selectionDirection === 'backward'
        ? { anchor: selectionEnd, head: selectionStart }
        : { anchor: selectionStart, head: selectionEnd };
}

/** Reads MediaWiki's startup preference for the wikitext editor. */
export function getNativeCodeMirrorDefault(): boolean {
    return (
        mw.config.get('cmMode') === 'mediawiki' &&
        Number(mw.user?.options?.get('usecodemirror')) > 0
    );
}

/** Exposes the switch where the host provides CodeMirror for the textarea. */
export function getCodeMirrorToggle(textarea: HTMLTextAreaElement) {
    if (
        !findTextareaCodeMirror(textarea)?.toggle &&
        !(
            mw.loader.getState?.(CODE_MIRROR) &&
            mw.loader.getState?.(MEDIAWIKI_MODE)
        )
    ) {
        return undefined;
    }

    const isEnabled = (): boolean =>
        findCodeMirror(textarea)?.textarea === textarea;

    return {
        isEnabled,
        async setEnabled(
            enabled: boolean,
            isCurrent: () => boolean,
            focusEditor = false,
        ) {
            if (!isCurrent() || isEnabled() === enabled) return;

            const previousFocus = document.activeElement;
            let editor = findTextareaCodeMirror(textarea);
            if (!editor && enabled) {
                const module =
                    textarea.closest('.wikiEditor-ui') &&
                    mw.loader.getState?.(WIKI_EDITOR)
                        ? WIKI_EDITOR
                        : CODE_MIRROR;
                const require = await loadHostModules(mw.loader, [
                    module,
                    MEDIAWIKI_MODE,
                ]);
                if (!isCurrent() || isEnabled() === enabled) return;

                // The host may have initialized the same textarea while the modules loaded.
                editor = findTextareaCodeMirror(textarea);
                if (!editor) {
                    const CodeMirror = require(
                        module,
                    ) as NativeCodeMirrorConstructor;
                    const { mediawiki } = require(MEDIAWIKI_MODE) as {
                        mediawiki(options: {
                            languageVariants: string[];
                        }): unknown;
                    };
                    const variants = mw.config.get('cmLanguageVariants');
                    const created = new CodeMirror(
                        textarea,
                        mediawiki({
                            languageVariants: Array.isArray(variants)
                                ? variants.filter(
                                      (variant) => typeof variant === 'string',
                                  )
                                : [],
                        }),
                    );
                    created.mode = 'mediawiki';
                    editor = created;
                }
            }

            if (!editor?.toggle)
                throw new Error('MediaWiki CodeMirror is unavailable.');

            const previousView = enabled ? undefined : editor.view;
            const selection = enabled
                ? readTextareaSelection(textarea)
                : readCodeMirrorSelection(previousView);
            const { scrollLeft, scrollTop } =
                (enabled ? textarea : previousView?.scrollDOM) ?? {};
            const { scrollX, scrollY } = window;
            editor.toggle();
            if (isEnabled() !== enabled)
                throw new Error('MediaWiki CodeMirror did not switch.');

            const view = enabled ? editor.view : undefined;
            const doc = view?.state?.doc;
            if (enabled) {
                // MediaWiki restores its selection in the first frame after activation.
                await new Promise<void>((resolve) =>
                    window.requestAnimationFrame(() => resolve()),
                );
            }
            if (
                !isCurrent() ||
                isEnabled() !== enabled ||
                findTextareaCodeMirror(textarea) !== editor ||
                (view && (editor.view !== view || view.state?.doc !== doc))
            )
                return;

            const focus =
                focusEditor &&
                (document.activeElement === previousFocus ||
                    document.activeElement === document.body);
            if (view) {
                restoreDomScroll(view.scrollDOM, scrollLeft, scrollTop);
                if (doc && selection) {
                    view.dispatch?.({
                        selection: {
                            anchor: Math.min(selection.anchor, doc.length),
                            head: Math.min(selection.head, doc.length),
                        },
                        // Keep layout measurement from scrolling back to the host's selection.
                        effects: view.scrollSnapshot?.(),
                    });
                }
                if (focus) focusCodeMirror(editor);
            } else {
                if (selection) {
                    const { anchor, head } = selection;
                    textarea.setSelectionRange(
                        Math.min(anchor, head),
                        Math.max(anchor, head),
                        anchor > head ? 'backward' : 'forward',
                    );
                }
                if (focus) textarea.focus({ preventScroll: true });
                restoreDomScroll(textarea, scrollLeft, scrollTop);
            }
            restorePageScroll(scrollX, scrollY);
        },
    };
}
