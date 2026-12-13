export const contributionDialogStyles = `
.cdx-dialog.kanade-meta-contributions-dialog {
    --contrib-muted: var(--color-subtle, #54595d);
    --contrib-gap: var(--spacing-200, 2rem);
    width: min(56rem, calc(100% - 2rem));
    max-width: 56rem;
}

.cdx-dialog.kanade-meta-contributions-dialog--short {
    width: min(32rem, calc(100% - 2rem));
}

.kanade-meta-contributions-dialog .contrib-workspace {
    display: grid;
    grid-template-columns: clamp(13.5rem, 34%, 17rem) minmax(0, 1fr);
    gap: var(--contrib-gap);
    min-block-size: 0;
    padding-block-start: var(--spacing-150, 1.5rem);
}

.kanade-meta-contributions-dialog .contrib-navigation {
    display: flex;
    flex-direction: column;
    min-inline-size: 0;
    min-block-size: 0;
    gap: var(--spacing-75, .75rem);
}

.kanade-meta-contributions-dialog :is(.contrib-section-choices, .contrib-list-controls) {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--spacing-50, .5rem);
    flex: none;
}

.kanade-meta-contributions-dialog .contrib-section-choices {
    gap: var(--spacing-25, .25rem);
}

.kanade-meta-contributions-dialog .contrib-section-choice {
    padding-inline: var(--spacing-50, .5rem);
    font-size: var(--font-size-small, .875rem);
    white-space: normal;
}

.kanade-meta-contributions-dialog .contrib-list-controls .cdx-text-input {
    flex: 1 1 8rem;
    min-inline-size: 0;
}

.kanade-meta-contributions-dialog .contrib-list-controls .cdx-button {
    flex: none;
    max-inline-size: 100%;
    white-space: normal;
}

.kanade-meta-contributions-dialog .contrib-list {
    display: grid;
    align-content: start;
    gap: var(--spacing-25, .25rem);
    margin: 0;
    padding: 0;
    list-style: none;
}

.kanade-meta-contributions-dialog .contrib-list li {
    margin: 0;
    min-inline-size: 0;
}

.kanade-meta-contributions-dialog .contrib-list .contrib-entry-choice {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr);
    align-items: baseline;
    gap: var(--spacing-50, .5rem);
    inline-size: 100%;
    max-inline-size: none;
    padding: var(--spacing-50, .5rem);
    font-weight: var(--font-weight-normal, 400);
    line-height: var(--line-height-small, 1.375rem);
    text-align: start;
    white-space: normal;
    overflow-wrap: anywhere;
}

.kanade-meta-contributions-dialog .cdx-button:is(.contrib-entry-choice, .contrib-section-choice)[aria-pressed="true"]:enabled {
    background-color: var(--background-color-progressive-subtle, #e8eeff);
    color: var(--color-progressive, #36c);
}

.kanade-meta-contributions-dialog .contrib-entry-number {
    color: var(--contrib-muted);
    font-size: var(--font-size-small, .875rem);
    font-variant-numeric: tabular-nums;
}

.kanade-meta-contributions-dialog .contrib-entry-text {
    display: grid;
    gap: var(--spacing-12, .125rem);
}

.kanade-meta-contributions-dialog .contrib-entry-choice[aria-pressed="true"] .contrib-entry-name {
    font-weight: var(--font-weight-bold, 700);
}

.kanade-meta-contributions-dialog .contrib-entry-meta {
    display: flex;
    flex-wrap: wrap;
    column-gap: var(--spacing-75, .75rem);
    color: var(--contrib-muted);
    font-size: var(--font-size-small, .875rem);
    line-height: var(--line-height-x-small, 1.25rem);
}

.kanade-meta-contributions-dialog .contrib-help {
    margin: 0;
    color: var(--contrib-muted);
    font-size: var(--font-size-small, .875rem);
}

.kanade-meta-contributions-dialog .contrib-editor {
    display: flex;
    flex-direction: column;
    gap: var(--contrib-gap);
    min-inline-size: 0;
    min-block-size: 0;
}

.kanade-meta-contributions-dialog .contrib-editor > * {
    flex: none;
    min-inline-size: 0;
}

.kanade-meta-contributions-dialog .contrib-editor .contrib-back-to-list {
    display: none;
}

.kanade-meta-contributions-dialog .contrib-fieldset {
    min-inline-size: 0;
    margin: 0;
    padding: 0;
    border: 0;
}

.kanade-meta-contributions-dialog .contrib-heading {
    margin: 0;
    border: 0;
    padding: 0;
    color: inherit;
    font: inherit;
    font-weight: var(--font-weight-bold, 700);
}

.kanade-meta-contributions-dialog .contrib-fieldset > legend {
    margin-block-end: var(--spacing-100, 1rem);
    padding: 0;
}

.kanade-meta-contributions-dialog .contrib-fields {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--spacing-100, 1rem);
}

.kanade-meta-contributions-dialog .contrib-fields .cdx-field {
    min-inline-size: 0;
    margin: 0;
}

.kanade-meta-contributions-dialog .contrib-fields > :is(.contrib-entry-type, .contrib-field-wide) {
    grid-column: 1 / -1;
}

.kanade-meta-contributions-dialog .contrib-fields :is(.cdx-text-input, .cdx-combobox, .cdx-text-area),
.kanade-meta-contributions-dialog .contrib-edit-summary .cdx-text-area {
    inline-size: 100%;
    min-inline-size: 0;
}

.kanade-meta-contributions-dialog .contrib-translation-authors .cdx-text-area__textarea[rows="1"] {
    min-block-size: 0;
}

.kanade-meta-contributions-dialog .contrib-add-note-button {
    align-self: flex-start;
}

.kanade-meta-contributions-dialog :is(.contrib-note-actions, .contrib-entry-actions) {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: var(--spacing-75, .75rem);
}

.kanade-meta-contributions-dialog .contrib-entry-actions .contrib-delete-entry {
    margin-inline-end: auto;
}

.kanade-meta-contributions-dialog .contrib-entry-actions .cdx-message {
    inline-size: 100%;
}

.kanade-meta-contributions-dialog .contrib-item-preview summary {
    cursor: pointer;
}

.kanade-meta-contributions-dialog :is(.contrib-item-preview-frame, .contrib-preview-frame) {
    display: block;
    inline-size: 100%;
    block-size: 0;
    border: 0;
}

.kanade-meta-contributions-dialog .contrib-item-preview-frame {
    margin-block-start: var(--spacing-75, .75rem);
}

.kanade-meta-contributions-dialog .contrib-item-preview-status {
    margin-block: var(--spacing-75, .75rem) 0;
    color: var(--contrib-muted);
}

.kanade-meta-contributions-dialog .contrib-item-preview-source {
    margin-block-start: var(--spacing-75, .75rem);
    font-size: var(--font-size-small, .875rem);
}

.kanade-meta-contributions-dialog .contrib-item-preview-source pre {
    margin-block: var(--spacing-50, .5rem) 0;
    padding: var(--spacing-75, .75rem);
    overflow: auto;
    border: 0;
    background-color: var(--background-color-interactive-subtle, #f8f9fa);
    color: inherit;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
}

.kanade-meta-contributions-dialog .contrib-item-preview-source [data-syntax="comment"] {
    color: var(--contrib-muted);
}

.kanade-meta-contributions-dialog .contrib-item-preview-source [data-syntax="template"] {
    color: var(--color-visited, #6b4ba1);
}

.kanade-meta-contributions-dialog .contrib-item-preview-source [data-syntax="link"] {
    color: var(--color-progressive, #36c);
}

.kanade-meta-contributions-dialog .contrib-item-preview-source [data-syntax="field"] {
    font-weight: var(--font-weight-bold, 700);
}

.kanade-meta-contributions-dialog .contrib-request-error {
    flex: none;
    margin-block-end: var(--spacing-100, 1rem);
}

.kanade-meta-contributions-dialog .contrib-unavailable {
    margin-block-start: var(--spacing-100, 1rem);
}

.kanade-meta-contributions-dialog .contrib-revision-link {
    margin-block-end: 0;
}

.kanade-meta-contributions-dialog :is(.contrib-footer, .contrib-footer-actions) {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--spacing-75, .75rem);
}

.kanade-meta-contributions-dialog .contrib-footer {
    inline-size: 100%;
    justify-content: space-between;
}

.kanade-meta-contributions-dialog .contrib-footer-actions {
    margin-inline-start: auto;
}

.kanade-meta-contributions-dialog .contrib-preview-footer {
    display: grid;
    gap: var(--spacing-100, 1rem);
}

@media (min-width: 720px) and (min-height: 480px) {
    .cdx-dialog.kanade-meta-contributions-dialog--editor:not(.kanade-meta-contributions-dialog--short) {
        height: min(46rem, calc(100vh - 2rem));
        height: min(46rem, calc(100dvh - 2rem));
    }

    .kanade-meta-contributions-dialog--editor:not(.kanade-meta-contributions-dialog--short) :is(.cdx-dialog__body, .cdx-tabs, .cdx-tabs__content, .cdx-tab) {
        display: flex;
        flex: 1;
        flex-direction: column;
        min-block-size: 0;
    }

    .kanade-meta-contributions-dialog--editor:not(.kanade-meta-contributions-dialog--short) .cdx-dialog__body {
        overflow: hidden;
    }

    .kanade-meta-contributions-dialog .contrib-workspace {
        flex: 1;
        grid-template-rows: minmax(0, 1fr);
    }

    .kanade-meta-contributions-dialog :is(.contrib-list, .contrib-editor) {
        overflow: auto;
        padding-inline-end: var(--spacing-50, .5rem);
    }
}

@media (max-width: 719px) {
    .kanade-meta-contributions-dialog .contrib-workspace {
        grid-template-columns: minmax(0, 1fr);
    }

    .kanade-meta-contributions-dialog .contrib-workspace[data-mobile-editing="false"] .contrib-editor,
    .kanade-meta-contributions-dialog .contrib-workspace[data-mobile-editing="true"] .contrib-navigation {
        display: none;
    }

    .kanade-meta-contributions-dialog .contrib-editor .contrib-back-to-list {
        display: inline-flex;
        align-self: flex-start;
        margin-block-end: calc(var(--spacing-75, .75rem) - var(--contrib-gap));
    }
}

@media (max-width: 480px) {
    .cdx-dialog.kanade-meta-contributions-dialog {
        width: 100%;
    }

    .kanade-meta-contributions-dialog :is(.cdx-dialog__header, .cdx-dialog__body, .cdx-dialog__footer) {
        padding-inline: var(--spacing-100, 1rem);
    }

    .kanade-meta-contributions-dialog .contrib-fields {
        grid-template-columns: minmax(0, 1fr);
    }
}
`;
