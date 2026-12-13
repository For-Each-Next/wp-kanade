/** Source Editor ports for reading source positions and rendering previews. */

import type { REFERENCE_PREVIEW_KINDS } from '../../domain/reference-previews.ts';

export interface ReferencePreviewSurface {
    element: HTMLElement;
    getVersion(): string | object | undefined;
    read(): string;
    hitTest(x: number, y: number): SourceCharacter | undefined;
    observeEdits?(listener: () => void): () => void;
}

export interface SourceCharacter {
    offset: number;
    rect: Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>;
}

export interface RenderedReferencePreview {
    kind: 'reference' | (typeof REFERENCE_PREVIEW_KINDS)[number];
    content: DocumentFragment;
    details?: DocumentFragment;
}

export interface RenderedArticlePreview {
    title: string;
    extract: string;
    language?: string;
    direction?: 'ltr' | 'rtl';
    thumbnail?: string;
    url: string;
}
