/**
 * @file src/source-editor/features/source-manager/draft-alias-actions.ts
 * Purpose: Edit citation parameter spellings and creator rows.
 * Contents: Author fields, reference-name options, and known spellings.
 */

import {
    canJoinAuthorDraftRow,
    canSplitAuthorDraftRow,
    ensureNextAuthorDraftRows,
    findCreatorAliasSuggestions,
    isAuthorDraftParameter,
    joinAuthorDraftRow,
    type SourceDraftRow,
    splitAuthorDraftRow,
} from '../../domain/source-manager.ts';
import { msg } from '../../i18n/index.ts';
import type { DraftDialogActions, ParameterAliasActions } from './dialogs.ts';
import {
    clearDraftValidationSummary,
    resetParameterAliasDialog,
    type SourceManagerState,
} from './state.ts';

const REFERENCE_NAME_DIRECTIVES = [
    '!no-author',
    '!no-date',
    '!no-part',
] as const;
const AUTHOR_FLASH_DURATION_MS = 700;
const PARAMETER_ALIAS_INVALID_SELECTOR =
    '.kanade-source-editor-source-manager__parameter-alias-original .cdx-text-area__textarea';

type AuthorDraftActions = Pick<
    DraftDialogActions,
    | 'canJoinAuthor'
    | 'canSplitAuthor'
    | 'isAuthorDraftParameter'
    | 'joinAuthor'
    | 'splitAuthor'
    | 'updateParameterName'
    | 'updateParameterValue'
>;
type ParameterAliasMutationActions = Pick<
    ParameterAliasActions,
    | 'applyParameterAlias'
    | 'closeParameterAliasDialog'
    | 'onParameterAliasDialogOpenChange'
> & {
    openParameterAliasDialog(index: number): void;
};
type ParameterAliasPresentationActions = Pick<
    ParameterAliasActions,
    | 'canApplyParameterAlias'
    | 'getParameterAliasDialogError'
    | 'getParameterAliasDialogLabel'
    | 'getParameterAliasOriginalValueLabel'
> & {
    getParameterAliasActionLabel(row: SourceDraftRow): string;
};

type AliasDraftActions = Pick<
    DraftDialogActions,
    'getMatchingAlias' | 'reuseAlias'
> &
    ParameterAliasMutationActions &
    ParameterAliasPresentationActions;

/**
 * Creates author-row splitting and automatic next-slot actions.
 *
 * @param state - Mutable operation state.
 * @returns Author splitting and automatic next-slot actions.
 */
export function createAuthorDraftActions(
    state: SourceManagerState,
): AuthorDraftActions {
    function canJoinAuthor(index: number): boolean {
        const draft = state.draft.value;
        return draft != null && canJoinAuthorDraftRow(draft, index);
    }
    function canSplitAuthor(index: number): boolean {
        const draft = state.draft.value;
        return draft != null && canSplitAuthorDraftRow(draft, index);
    }
    function joinAuthor(index: number): void {
        const draft = state.draft.value;
        const row = draft?.rows[index];
        if (draft != null && row != null && joinAuthorDraftRow(draft, index)) {
            const slot =
                normalizeDraftName(row.name).replace(
                    /^(?:first|last|author)/u,
                    '',
                ) || '1';
            const combined = draft.rows.find(
                (candidate) =>
                    isAuthorDraftParameter(candidate.name) &&
                    (normalizeDraftName(candidate.name).slice(
                        'author'.length,
                    ) || '1') === slot,
            );
            if (combined != null) flashAuthorRows(state, [combined]);
        }
    }
    function splitAuthor(index: number): void {
        const draft = state.draft.value;
        const row = draft?.rows[index];
        if (
            draft != null &&
            row != null &&
            splitAuthorDraftRow(draft, index)
        ) {
            const currentIndex = draft.rows.indexOf(row);
            const first = draft.rows[currentIndex + 1];
            flashAuthorRows(state, first == null ? [row] : [row, first]);
        }
    }
    function updateParameterValue(index: number, value: string): void {
        const draft = state.draft.value;
        const row = draft?.rows[index];
        if (draft == null || row == null || row.value === value) {
            return;
        }
        clearDraftValidationSummary(state);
        row.value = value;
        if (row.automaticAlias === false && row.alias === '')
            delete row.automaticAlias;
        fillKnownCreatorAliases(state);
        ensureNextAuthorDraftRows(draft);
    }
    function updateParameterName(index: number, name: string | null): void {
        const row = state.draft.value?.rows[index];
        if (row == null || row.name === (name ?? '')) return;
        row.name = name ?? '';
        clearDraftValidationSummary(state);
        if (row.automaticAlias === false && row.alias === '')
            delete row.automaticAlias;
        fillKnownCreatorAliases(state);
    }
    return {
        canJoinAuthor,
        canSplitAuthor,
        isAuthorDraftParameter,
        joinAuthor,
        splitAuthor,
        updateParameterName,
        updateParameterValue,
    };
}

function flashAuthorRows(
    state: SourceManagerState,
    rows: SourceDraftRow[],
): void {
    const highlighted = new Set(rows);
    state.flashingAuthorRows.value = highlighted;
    setTimeout(function clearAuthorFlash(): void {
        if (state.flashingAuthorRows.value === highlighted) {
            state.flashingAuthorRows.value = new Set();
        }
    }, AUTHOR_FLASH_DURATION_MS);
}

/**
 * Creates reference-name controls and an explicit way to reuse a known spelling.
 *
 * @param state - Mutable operation state.
 * @param scheduleTextAreaAutosize - Schedule text area autosize value.
 * @returns Reference-name actions.
 */
export function createAliasDraftActions(
    state: SourceManagerState,
    scheduleTextAreaAutosize: () => void,
): AliasDraftActions {
    return {
        ...createParameterAliasDialogActions(state, scheduleTextAreaAutosize),
        ...createParameterAliasPresentationActions(state),
        getMatchingAlias(index) {
            const row = state.draft.value?.rows[index];
            return row == null ? '' : findUniqueCreatorAlias(state, row);
        },
        reuseAlias(index) {
            const row = state.draft.value?.rows[index];
            if (row == null) return;
            const alias = findUniqueCreatorAlias(state, row);
            if (alias === '') return;
            clearDraftValidationSummary(state);
            row.alias = alias;
            row.automaticAlias = true;
        },
    };
}

/**
 * Creates mutating actions for the compact parameter-alias dialog.
 *
 * @param state - Mutable operation state.
 * @param scheduleTextAreaAutosize - Schedule text area autosize value.
 * @returns Mutating actions for the parameter-alias dialog.
 */
function createParameterAliasDialogActions(
    state: SourceManagerState,
    scheduleTextAreaAutosize: () => void,
): ParameterAliasMutationActions {
    function closeParameterAliasDialog(): void {
        resetParameterAliasDialog(state);
    }
    function openParameterAliasDialog(index: number): void {
        const row = state.draft.value?.rows[index];
        if (row == null) {
            return;
        }
        state.parameterAliasDialogRowIndex.value = index;
        state.parameterAliasDialogDirectives.value =
            listSelectedReferenceNameDirectives(row.directive);
        state.parameterAliasDialogOriginalValue.value = row.value;
        state.parameterAliasDialogValidationAttempted.value = false;
        state.parameterAliasDialogValue.value = row.alias;
        state.parameterAliasDialogOpen.value = true;
        scheduleTextAreaAutosize();
    }
    function onParameterAliasDialogOpenChange(open: boolean): void {
        if (!open) {
            closeParameterAliasDialog();
        }
    }
    function applyParameterAlias(): void {
        state.parameterAliasDialogValidationAttempted.value = true;
        if (applyParameterAliasDialogValues(state)) {
            closeParameterAliasDialog();
            return;
        }
        focusInvalidParameterAliasField();
    }
    return {
        applyParameterAlias,
        closeParameterAliasDialog,
        onParameterAliasDialogOpenChange,
        openParameterAliasDialog,
    };
}

function focusInvalidParameterAliasField(): void {
    document
        .querySelector<HTMLTextAreaElement>(PARAMETER_ALIAS_INVALID_SELECTOR)
        ?.focus({ preventScroll: true });
}

/**
 * Applies both editable values held by the reference-naming dialog.
 *
 * @param state - Mutable operation state.
 * @returns Whether the condition is met.
 */
function applyParameterAliasDialogValues(state: SourceManagerState): boolean {
    const draft = state.draft.value;
    const row = getParameterAliasDialogRow(state);
    if (draft == null || row == null || !canApplyParameterAlias(state)) {
        return false;
    }
    clearDraftValidationSummary(state);
    row.value = state.parameterAliasDialogOriginalValue.value;
    row.alias = state.parameterAliasDialogValue.value.trim();
    row.automaticAlias = false;
    row.directive = mergeReferenceNameDirectives(
        row.directive,
        state.parameterAliasDialogDirectives.value,
    );
    ensureNextAuthorDraftRows(draft);
    fillKnownCreatorAliases(state, row);
    return true;
}

function listSelectedReferenceNameDirectives(directive: string): string[] {
    const tokens = new Set(directive.trim().split(/\s+/u));
    return REFERENCE_NAME_DIRECTIVES.filter((entry) => tokens.has(entry));
}

function mergeReferenceNameDirectives(
    current: string,
    selected: string[],
): string {
    const known = new Set<string>(REFERENCE_NAME_DIRECTIVES);
    const unknown = current
        .trim()
        .split(/\s+/u)
        .filter((entry) => entry !== '' && !known.has(entry));
    const selectedSet = new Set(selected);
    const ordered = REFERENCE_NAME_DIRECTIVES.filter((entry) =>
        selectedSet.has(entry),
    );
    return [...ordered, ...unknown].join(' ');
}

/**
 * Creates labels and validation for the parameter-alias dialog.
 *
 * @param state - Mutable operation state.
 * @returns Labels and validation for the parameter-alias dialog.
 */
function createParameterAliasPresentationActions(
    state: SourceManagerState,
): ParameterAliasPresentationActions {
    function canApply(): boolean {
        return canApplyParameterAlias(state);
    }
    function getDialogError(): string {
        return getParameterAliasDialogError(state);
    }
    function getDialogLabel(): string {
        const row = getParameterAliasDialogRow(state);
        return row == null
            ? msg('draft.alias')
            : getParameterAliasLabel(row.name);
    }
    function getOriginalValueLabel(): string {
        const row = getParameterAliasDialogRow(state);
        return msg('draft.originalValueLabel', {
            parameter: row?.name || msg('draft.parameter'),
        });
    }
    return {
        canApplyParameterAlias: canApply,
        getParameterAliasActionLabel,
        getParameterAliasDialogError: getDialogError,
        getParameterAliasDialogLabel: getDialogLabel,
        getParameterAliasOriginalValueLabel: getOriginalValueLabel,
    };
}

/**
 * Gets the draft row targeted by the compact alias dialog.
 *
 * @param state - Mutable operation state.
 * @returns Operation result.
 */
function getParameterAliasDialogRow(
    state: SourceManagerState,
): SourceDraftRow | null {
    const index = state.parameterAliasDialogRowIndex.value;
    return index == null ? null : (state.draft.value?.rows[index] ?? null);
}

/**
 * Gets the localized alias or source-key label for a parameter.
 *
 * @param parameter - Parameter value.
 * @returns Resulting text.
 */
function getParameterAliasLabel(parameter: string): string {
    return normalizeDraftName(parameter) === 'url'
        ? msg('draft.sourceKeyLabel')
        : msg('draft.aliasLabel', { parameter });
}

/**
 * Gets an accessible action label for the parameter alias button.
 *
 * @param row - Row value.
 * @returns Resulting text.
 */
function getParameterAliasActionLabel(row: SourceDraftRow): string {
    const label = getParameterAliasLabel(row.name);
    const directives = listSelectedReferenceNameDirectives(row.directive);
    return directives.length === 0
        ? msg(
              row.alias.trim() === ''
                  ? 'draft.setAliasLabel'
                  : 'draft.editAliasLabel',
              { label },
          )
        : msg('draft.editAliasExcludedLabel', {
              directives: directives.join(', '),
              label,
          });
}

/**
 * Gets the current alias-dialog validation error.
 *
 * @param state - Mutable operation state.
 * @returns Resulting text.
 */
function getParameterAliasDialogError(state: SourceManagerState): string {
    if (!state.parameterAliasDialogValidationAttempted.value) {
        return '';
    }
    return getParameterAliasValidationError(state);
}

function getParameterAliasValidationError(state: SourceManagerState): string {
    const row = getParameterAliasDialogRow(state);
    if (
        row == null ||
        state.parameterAliasDialogValue.value.trim() === '' ||
        state.parameterAliasDialogOriginalValue.value.trim() !== ''
    ) {
        return '';
    }
    return msg('draft.aliasNeedsValue', {
        parameter: row.name || msg('draft.parameter'),
    });
}

/**
 * Whether the current alias-dialog value can be applied.
 *
 * @param state - Mutable operation state.
 * @returns Whether the condition is met.
 */
function canApplyParameterAlias(state: SourceManagerState): boolean {
    return (
        getParameterAliasDialogRow(state) != null &&
        getParameterAliasValidationError(state) === ''
    );
}

/** Populates an unambiguous spelling from the article or another entered row. */
export function fillKnownCreatorAliases(
    state: SourceManagerState,
    skip?: SourceDraftRow,
): void {
    for (const row of state.draft.value?.rows ?? []) {
        if (row !== skip) refreshAutomaticAlias(state, row);
    }
}

function refreshAutomaticAlias(
    state: SourceManagerState,
    row: SourceDraftRow,
): void {
    if (
        row.automaticAlias === false ||
        (!row.automaticAlias && row.alias.trim() !== '')
    )
        return;
    row.alias = findUniqueCreatorAlias(state, row);
    if (row.alias === '') delete row.automaticAlias;
    else row.automaticAlias = true;
}

function findUniqueCreatorAlias(
    state: SourceManagerState,
    row: SourceDraftRow,
): string {
    const aliases = findCreatorAliasSuggestions(
        state.existingSources.value,
        row,
        state.draft.value?.rows,
    );
    return aliases.length === 1 ? aliases[0].alias : '';
}

function normalizeDraftName(name: string): string {
    return name.trim().toLowerCase().replaceAll('_', '-');
}
