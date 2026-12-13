/**
 * @file src/library/mediawiki-edit-box/code-mirror.ts
 * Purpose: MediaWiki CodeMirror 6 discovery and editing operations.
 *
 * Contents: Host hooks, editor lookup, and document transactions.
 */

import type { CodeMirrorEditor, VisualEditorSurface } from './contracts.ts';

import { getVisualEditorSurface } from './visual-editor.ts';

type EditorTarget = HTMLTextAreaElement | VisualEditorSurface;

const codeMirrorEditors = new WeakMap<
    EditorTarget,
    { active: boolean; editor: CodeMirrorEditor }
>();
const observers = new WeakMap<EditorTarget, Set<() => void>>();
let hooksRegistered = false;

export function registerCodeMirrorHooks(): void {
    if (hooksRegistered || typeof mw === 'undefined') {
        return;
    }
    hooksRegistered = true;
    mw.hook('ext.CodeMirror.ready').add(trackCodeMirror);
    mw.hook('ext.CodeMirror.toggle').add(trackCodeMirrorToggle);
    mw.hook('ext.CodeMirror.destroy').add((target: EditorTarget) => {
        codeMirrorEditors.delete(target);
        observers.get(target)?.forEach((listener) => listener());
    });
}

/** Observe native editor changes after the tracking hooks update the instance. */
export function observeTextareaCodeMirror(
    textarea: HTMLTextAreaElement,
    listener: () => void,
): () => void {
    const listeners = observers.get(textarea) ?? new Set();
    listeners.add(listener);
    observers.set(textarea, listeners);
    return () => listeners.delete(listener);
}

export function findCodeMirror(
    element: HTMLTextAreaElement | null,
): CodeMirrorEditor | null {
    return (
        activeCodeMirror(element) ?? activeCodeMirror(getVisualEditorSurface())
    );
}

/** Returns the native instance even when the textarea is currently visible. */
export function findTextareaCodeMirror(
    textarea: HTMLTextAreaElement,
): CodeMirrorEditor | undefined {
    return codeMirrorEditors.get(textarea)?.editor;
}

export function readCodeMirror(editor: CodeMirrorEditor): string {
    return editor.view?.state?.doc?.toString() ?? '';
}

export function writeCodeMirror(editor: CodeMirrorEditor, text: string): void {
    const view = editor.view;
    const doc = view?.state?.doc;
    if (typeof view?.dispatch !== 'function' || doc == null) {
        throw new Error('The active CodeMirror document is unavailable.');
    }
    view.dispatch({
        changes: { from: 0, insert: text, to: doc.length },
    });
}

export function replaceCodeMirrorSelection(
    editor: CodeMirrorEditor,
    text: string,
): void {
    const view = editor.view;
    const doc = view?.state?.doc;
    if (typeof view?.dispatch !== 'function' || doc == null) {
        throw new Error('The active CodeMirror document is unavailable.');
    }
    const selection = view.state?.selection?.main;
    const from = selection?.from ?? doc.length;
    const to = selection?.to ?? from;
    view.dispatch({
        changes: { from, insert: text, to },
        scrollIntoView: true,
        selection: { anchor: from + text.length },
    });
}

export function focusCodeMirror(editor: CodeMirrorEditor): void {
    if (typeof editor.focus === 'function') {
        editor.focus();
        return;
    }
    editor.view?.focus?.();
}

function trackCodeMirror(editor: CodeMirrorEditor): void {
    trackCodeMirrorToggle(true, editor);
}

function trackCodeMirrorToggle(
    active: boolean,
    editor: CodeMirrorEditor,
): void {
    const instance = { active, editor };
    if (editor.surface) codeMirrorEditors.set(editor.surface, instance);
    if (editor.textarea) {
        codeMirrorEditors.set(editor.textarea, instance);
        observers.get(editor.textarea)?.forEach((listener) => listener());
    }
}

function activeCodeMirror(
    target: EditorTarget | null,
): CodeMirrorEditor | null {
    const instance = target && codeMirrorEditors.get(target);
    const editor = instance?.editor;
    return instance?.active && editor?.isActive !== false && editor?.view
        ? editor
        : null;
}
