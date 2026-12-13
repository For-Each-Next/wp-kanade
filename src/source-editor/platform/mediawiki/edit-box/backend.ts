/**
 * @file src/source-editor/platform/mediawiki/edit-box/backend.ts
 * Purpose: Extend the host editor contract for Source Editor's position-preserving operations.
 * Contents: Backend requirements and lookup.
 */

import type { EditBoxBackend as HostEditBoxBackend } from '#kanade-library/mediawiki-edit-box/contracts.ts';
import { getEditBoxBackend as getHostEditBoxBackend } from '#kanade-library/mediawiki-edit-box/index.ts';

export interface EditBoxBackend extends HostEditBoxBackend {
    writePreservingPosition(text: string): void;
}

/** Returns an existing backend that can keep the selection and viewport during writes. */
export function getEditBoxBackend(
    textarea: HTMLTextAreaElement | null,
): EditBoxBackend | null {
    const backend = getHostEditBoxBackend(textarea);
    return backend != null &&
        'writePreservingPosition' in backend &&
        typeof backend.writePreservingPosition === 'function'
        ? (backend as EditBoxBackend)
        : null;
}
