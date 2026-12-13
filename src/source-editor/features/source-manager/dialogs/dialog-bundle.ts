/**
 * @file src/source-editor/features/source-manager/dialogs/dialog-bundle.ts
 * Purpose: Template and styles owned by one Source Editor dialog.
 *
 * Contents: Asset contract and assembly order.
 */

export interface CitationDialogBundle {
    readonly styles?: string;
    readonly template: string;
}

/** Joins templates in document order and supplied styles in cascade order. */
export function assembleCitationDialogs(
    dialogs: readonly CitationDialogBundle[],
): Required<CitationDialogBundle> {
    return {
        styles: dialogs
            .map(({ styles }) => styles)
            .filter(Boolean)
            .join('\n'),
        template: dialogs.map(({ template }) => template).join(''),
    };
}
