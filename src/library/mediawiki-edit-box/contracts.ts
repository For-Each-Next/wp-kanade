/**
 * @file src/library/mediawiki-edit-box/contracts.ts
 * Purpose: Public editor contracts and narrow host-editor shapes.
 *
 * Table of contents:
 * 1. CodeMirrorEditor
 * 2. VisualEditorFragment
 * 3. VisualEditorScrollContainer
 * 4. VisualEditorSurface
 * 5. VisualEditorGlobal
 * 6. EditBox
 * 7. EditBoxBackend
 */

export interface CodeMirrorEditor {
    isActive?: boolean;
    focus?: () => void;
    surface?: VisualEditorSurface | null;
    textarea?: HTMLTextAreaElement | null;
    toggle?: () => void;
    view?: {
        composing?: boolean;
        contentDOM?: HTMLElement;
        coordsForChar?: (
            position: number,
        ) => Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'> | null;
        dispatch?: (transaction: {
            changes?: { from: number; insert: string; to: number };
            effects?: unknown;
            scrollIntoView?: boolean;
            selection?: { anchor: number; head?: number };
        }) => void;
        focus?: () => void;
        posAtCoords?: (coords: { x: number; y: number }) => number | null;
        scrollDOM?: {
            scrollLeft: number;
            scrollTop: number;
        };
        scrollSnapshot?: () => unknown;
        state?: {
            doc?: { length: number; toString(): string };
            selection?: {
                main?: {
                    anchor?: number;
                    from: number;
                    head?: number;
                    to: number;
                };
            };
        };
    };
}

export interface VisualEditorFragment {
    collapseToEnd(): VisualEditorFragment;
    expandLinearSelection(scope: 'root'): VisualEditorFragment;
    getSelection?(): {
        getRange(): { end: number; start: number };
    };
    insertContent(text: string): VisualEditorFragment;
    select(): VisualEditorFragment;
}

export interface VisualEditorScrollContainer {
    scrollLeft(): number;
    scrollLeft(value: number): unknown;
    scrollTop(): number;
    scrollTop(value: number): unknown;
}

export interface VisualEditorSurface {
    getDom(): string | Document;
    getMode(): string;
    getModel(): {
        getFragment(): VisualEditorFragment;
        getLinearFragment(
            range: unknown,
            noAutoSelect?: boolean,
        ): VisualEditorFragment;
        getRangeFromSourceOffsets(from: number, to?: number): unknown;
        getSourceOffsetFromOffset(offset: number): number;
    };
    getView(): {
        focus(): void;
        getSurface?(): {
            $scrollContainer?: VisualEditorScrollContainer;
        };
    };
}

export interface VisualEditorGlobal {
    Range: new (start: number, end?: number) => unknown;
    init?: {
        target?: {
            active?: boolean;
            getSurface?: () => VisualEditorSurface | null;
        };
    };
}

/** Editor-independent access to a MediaWiki source edit box. */
export interface EditBox {
    readonly element: HTMLTextAreaElement | null;
    focus(): void;
    getSelection?(): { start: number; end: number } | null;
    read(): string;
    replaceSelection(text: string): void;
    write(text: string): void;
}

/** Operations supplied by an editor backed by a native textarea. */
export interface EditBoxBackend {
    focus(): void;
    getSelection?(): { start: number; end: number } | null;
    read(): string;
    replaceSelection(text: string): void;
    write(text: string): void;
}
