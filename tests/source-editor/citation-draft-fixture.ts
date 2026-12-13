import assert from 'node:assert/strict';
import type { SourceDraft } from '../../src/source-editor/domain/source-manager.ts';

export function getRowIndex(draft: SourceDraft, name: string): number {
    const index = draft.rows.findIndex((row) => row.name === name);
    assert.notEqual(index, -1, `Missing ${name} row`);
    return index;
}
