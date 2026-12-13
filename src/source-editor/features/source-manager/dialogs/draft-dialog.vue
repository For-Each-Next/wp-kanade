<!--
@file src/source-editor/features/source-manager/dialogs/draft-dialog.vue
Purpose: Edit a citation's parameters and review the resulting wikitext.
Contents: Template caption, parameter table, preview, and save actions.
-->

<template>
    <cdx-dialog
        v-model:open="draftPopupOpen"
        :close-button-label="msg('common.cancel')"
        :fixed-height="704"
        :lang="interfaceLocale"
        :title="
            editingSource
                ? msg('draft.editSourceTitle')
                : msg('draft.createSourceTitle')
        "
        class="kanade-source-editor-source-manager__draft-dialog"
        use-close-button
        @update:open="onDraftPopupOpenChange"
    >
        <div class="kanade-source-editor-source-manager__dialog-body-content">
            <cdx-message v-if="error" type="error">{{ error }}</cdx-message>
            <cdx-message v-if="warning" type="warning">{{
                warning
            }}</cdx-message>
            <section
                v-if="draftCs1Checking"
                aria-live="polite"
                class="kanade-source-editor-source-manager__loading"
            >
                <small>{{ msg('checker.checking') }}</small>
                <cdx-progress-bar :aria-label="msg('checker.checking')" />
            </section>
            <section
                v-if="draft"
                :aria-busy="loading"
                class="kanade-source-editor-source-manager__draft-editor"
            >
                <section
                    v-if="editingSource?.status === 'non-standard'"
                    class="kanade-source-editor-source-manager__original-source"
                >
                    <h3>{{ msg('draft.originalSource') }}</h3>
                    <pre>{{ editingSource.rawReference }}</pre>
                </section>
                <table
                    :aria-label="msg('draft.parametersCaption')"
                    class="kanade-source-editor-source-manager__parameter-table"
                    role="table"
                >
                    <caption>
                        <cdx-field
                            :disabled="loading"
                            class="kanade-source-editor-source-manager__template-field"
                        >
                            <template #label>{{
                                msg('draft.citationTemplate')
                            }}</template>
                            <cdx-combobox
                                v-if="!editingSource"
                                :menu-config="{ visibleItemLimit: 8 }"
                                :menu-items="draftTemplateSuggestions"
                                :selected="
                                    draftTemplateQuery ??
                                    sourceTemplateLabel(draft.template)
                                "
                                @blur="clearDraftTemplateQuery"
                                @update:selected="selectDraftTemplate"
                            />
                            <cdx-select
                                v-else
                                :menu-config="{ visibleItemLimit: 8 }"
                                :menu-items="templateOptions"
                                :selected="draft.template"
                                @update:selected="changeDraftTemplate"
                            />
                        </cdx-field>
                    </caption>
                    <colgroup>
                        <col
                            class="kanade-source-editor-source-manager__parameter-name-column"
                        />
                        <col />
                        <col
                            class="kanade-source-editor-source-manager__parameter-action-column"
                        />
                    </colgroup>
                    <thead role="rowgroup">
                        <tr role="row">
                            <td
                                class="kanade-source-editor-source-manager__parameter-toolbar"
                                colspan="3"
                                role="cell"
                            >
                                <span
                                    class="kanade-source-editor-source-manager__parameter-table-actions"
                                >
                                    <cdx-button
                                        :aria-label="msg('draft.addParameter')"
                                        :disabled="loading"
                                        :title="msg('draft.addParameter')"
                                        data-add-parameter
                                        type="button"
                                        @click="addParameter"
                                    >
                                        <cdx-icon :icon="addParameterIcon" />
                                        <span
                                            class="kanade-source-editor-source-manager__parameter-action-label"
                                            >{{
                                                msg('draft.addParameter')
                                            }}</span
                                        >
                                    </cdx-button>
                                    <cdx-button
                                        :aria-label="
                                            msg('draft.sortParameters')
                                        "
                                        :disabled="loading"
                                        :title="msg('draft.sortParameters')"
                                        type="button"
                                        weight="quiet"
                                        @click="sortParameters"
                                    >
                                        <cdx-icon :icon="sortParametersIcon" />
                                        <span
                                            class="kanade-source-editor-source-manager__parameter-action-label"
                                            >{{
                                                msg('draft.sortParameters')
                                            }}</span
                                        >
                                    </cdx-button>
                                    <cdx-button
                                        v-if="
                                            editingSource?.status ===
                                                'standard' && !draftReviewTool
                                        "
                                        :aria-label="msg('draft.duplicate')"
                                        :disabled="loading"
                                        :title="msg('draft.duplicate')"
                                        type="button"
                                        weight="quiet"
                                        @click="openSourceCopyDialog"
                                    >
                                        <cdx-icon
                                            :icon="duplicateSourceIcon"
                                        />
                                        <span
                                            class="kanade-source-editor-source-manager__parameter-action-label"
                                            >{{ msg('draft.duplicate') }}</span
                                        >
                                    </cdx-button>
                                </span>
                            </td>
                        </tr>
                        <tr
                            class="kanade-source-editor-source-manager__parameter-headings"
                            role="row"
                        >
                            <th role="columnheader" scope="col">
                                {{ msg('draft.parameterName') }}
                            </th>
                            <th role="columnheader" scope="col">
                                {{ msg('draft.value') }}
                            </th>
                            <th role="columnheader" scope="col">
                                {{ msg('lookup.actions') }}
                            </th>
                        </tr>
                    </thead>
                    <tbody role="rowgroup">
                        <tr
                            v-for="(row, index) in draft.rows"
                            :key="draftRowKey(row)"
                            :class="{
                                'kanade-source-editor-source-manager__parameter-row--reference-name':
                                    needsReferenceSpelling(index, row),
                                'kanade-source-editor-source-manager__parameter-row--author-change':
                                    flashingAuthorRows.has(row),
                            }"
                            :data-parameter-index="index"
                            :title="
                                needsReferenceSpelling(index, row)
                                    ? msg('draft.spellingHint')
                                    : undefined
                            "
                            class="kanade-source-editor-source-manager__parameter-row"
                            role="row"
                        >
                            <td role="cell">
                                <cdx-field :hide-label="true">
                                    <template #label>{{
                                        msg('draft.parameterName')
                                    }}</template>
                                    <cdx-combobox
                                        :selected="row.name"
                                        :aria-label="
                                            getDraftFieldLabel(
                                                index,
                                                'name',
                                                row.name,
                                            )
                                        "
                                        :disabled="loading"
                                        :menu-config="{ visibleItemLimit: 8 }"
                                        :menu-items="parameterNameOptions"
                                        :placeholder="
                                            msg('draft.parameterPlaceholder')
                                        "
                                        :status="
                                            draftCellErrors.get(index)?.name
                                                ? 'error'
                                                : 'default'
                                        "
                                        :title="
                                            getParameterNameTooltip(row.name)
                                        "
                                        class="kanade-source-editor-source-manager__parameter-name"
                                        @update:selected="
                                            updateParameterName(index, $event)
                                        "
                                    >
                                        <template #no-results>{{
                                            msg('draft.customParameter')
                                        }}</template>
                                    </cdx-combobox>
                                    <small
                                        v-if="draftCellErrors.get(index)?.name"
                                        class="kanade-source-editor-source-manager__field-error"
                                    >
                                        {{ draftCellErrors.get(index)?.name }}
                                    </small>
                                </cdx-field>
                            </td>
                            <td
                                class="kanade-source-editor-source-manager__parameter-value-cell"
                                role="cell"
                            >
                                <cdx-field
                                    :hide-label="true"
                                    class="kanade-source-editor-source-manager__parameter-value"
                                >
                                    <template #label>{{
                                        msg('draft.value')
                                    }}</template>
                                    <cdx-text-area
                                        :aria-label="
                                            getDraftFieldLabel(
                                                index,
                                                'value',
                                                row.name,
                                            )
                                        "
                                        :autosize="true"
                                        :class="{
                                            'kanade-source-editor-source-manager__parameter-value--with-alias':
                                                row.alias.trim() !== '',
                                        }"
                                        :disabled="loading"
                                        :model-value="row.value"
                                        :placeholder="
                                            getParameterDescription(row.name)
                                        "
                                        :status="
                                            draftCellErrors.get(index)?.value
                                                ? 'error'
                                                : 'default'
                                        "
                                        rows="1"
                                        wrap="soft"
                                        @paste="
                                            isUrlDraftParameter(row.name) &&
                                            onSourceUrlPaste($event)
                                        "
                                        @update:model-value="
                                            updateParameterValue(index, $event)
                                        "
                                    />
                                    <span
                                        v-if="row.alias.trim() !== ''"
                                        aria-hidden="true"
                                        class="kanade-source-editor-source-manager__parameter-value-display"
                                        >{{ row.value
                                        }}<em>{{ row.alias }}</em></span
                                    >
                                    <small
                                        v-if="
                                            draftCellErrors.get(index)?.value
                                        "
                                        class="kanade-source-editor-source-manager__field-error"
                                    >
                                        {{ draftCellErrors.get(index)?.value }}
                                    </small>
                                    <small
                                        v-if="
                                            draftCellErrors.get(index)?.alias
                                        "
                                        class="kanade-source-editor-source-manager__field-error"
                                    >
                                        {{ draftCellErrors.get(index)?.alias }}
                                    </small>
                                </cdx-field>
                            </td>
                            <td
                                class="kanade-source-editor-source-manager__parameter-action-cell"
                                role="cell"
                            >
                                <cdx-menu-button
                                    :aria-label="
                                        msg('draft.rowActions', {
                                            parameter:
                                                row.name ||
                                                msg('draft.parameter'),
                                        })
                                    "
                                    :disabled="loading"
                                    :menu-items="getParameterActions(index)"
                                    :selected="null"
                                    class="kanade-source-editor-source-manager__parameter-menu"
                                    weight="quiet"
                                    @update:selected="
                                        runParameterAction(index, $event)
                                    "
                                >
                                    <cdx-icon :icon="moreActionsIcon" />
                                </cdx-menu-button>
                            </td>
                        </tr>
                    </tbody>
                </table>
                <section
                    aria-labelledby="kanade-source-editor-source-preview-label"
                    class="kanade-source-editor-source-manager__source-preview-section"
                >
                    <h3 id="kanade-source-editor-source-preview-label">
                        {{ msg('draft.sourceCode') }}
                    </h3>
                    <pre
                        class="kanade-source-editor-source-manager__source-preview"
                        tabindex="0"
                    ><code><span
                        v-for="(part, index) in draftSourcePreview"
                        :key="index"
                        :class="'kanade-source-editor-source-manager__source-preview--' + part.kind"
                    >{{ part.text }}</span></code></pre>
                </section>
            </section>
        </div>
        <template #footer>
            <footer class="kanade-source-editor-source-manager__footer">
                <p class="kanade-source-editor-source-manager__footer-note">
                    {{ msg('tool.editorScope') }}
                </p>
                <span
                    class="kanade-source-editor-source-manager__footer-actions"
                >
                    <template
                        v-for="action in getDialogActionOrder(
                            editingSource
                                ? ['cancel', 'apply', 'save', 'edit-article']
                                : ['cancel', 'insert'],
                        )"
                        :key="action"
                    >
                        <cdx-button
                            v-if="action === 'cancel'"
                            :disabled="loading"
                            type="button"
                            weight="quiet"
                            @click="closeDraftPopup"
                        >
                            {{ msg('common.cancel') }}
                        </cdx-button>
                        <cdx-button
                            v-else-if="action === 'apply'"
                            :disabled="loading"
                            type="button"
                            @click="applyDraft"
                        >
                            {{ msg('common.apply') }}
                        </cdx-button>
                        <cdx-button
                            v-else-if="action === 'save'"
                            :disabled="loading"
                            type="button"
                            @click="saveDraft()"
                        >
                            {{ msg('common.save') }}
                        </cdx-button>
                        <cdx-button
                            v-else
                            :disabled="loading"
                            action="progressive"
                            type="button"
                            weight="primary"
                            @click="saveDraft(action === 'edit-article')"
                        >
                            {{
                                msg(
                                    action === 'insert'
                                        ? 'draft.insertCitation'
                                        : 'draft.saveAndEditArticle',
                                )
                            }}
                        </cdx-button>
                    </template>
                </span>
            </footer>
        </template>
    </cdx-dialog>
    <cdx-dialog
        :open="sourceCopyFields !== null"
        :title="msg('draft.duplicate')"
        :lang="interfaceLocale"
        :close-button-label="msg('common.close')"
        class="kanade-source-editor-source-manager__source-copy-dialog"
        @update:open="sourceCopyFields = null"
    >
        <table
            v-if="sourceCopyFields"
            :aria-label="msg('draft.parametersCaption')"
            class="kanade-source-editor-source-manager__source-copy-table"
            role="table"
        >
            <colgroup>
                <col
                    class="kanade-source-editor-source-manager__source-copy-name-column"
                />
                <col />
                <col
                    class="kanade-source-editor-source-manager__source-copy-mode-column"
                />
            </colgroup>
            <thead role="rowgroup">
                <tr role="row">
                    <th scope="col" role="columnheader">
                        {{ msg('draft.parameterName') }}
                    </th>
                    <th scope="col" role="columnheader">
                        {{ msg('draft.value') }}
                    </th>
                    <th scope="col" role="columnheader">
                        {{ msg('draft.copyInheritance') }}
                    </th>
                </tr>
            </thead>
            <tbody role="rowgroup">
                <tr
                    v-for="(field, index) in sourceCopyFields"
                    :key="draftRowKey(field.row)"
                    role="row"
                >
                    <th scope="row" role="rowheader">
                        <code v-if="field.row.name">{{ field.row.name }}</code>
                        <span v-else>{{ msg('draft.parameter') }}</span>
                    </th>
                    <td
                        class="kanade-source-editor-source-manager__source-copy-value"
                        role="cell"
                    >
                        <div>{{ field.row.value || '—' }}</div>
                        <small
                            v-if="field.row.alias"
                            class="kanade-source-editor-source-manager__source-copy-key"
                        >
                            {{
                                msg('draft.copyExistingKey', {
                                    key: field.row.alias,
                                })
                            }}
                        </small>
                    </td>
                    <td role="cell">
                        <cdx-select
                            :aria-label="
                                msg('draft.copyFieldInheritance', {
                                    parameter:
                                        field.row.name ||
                                        msg('draft.parameter'),
                                })
                            "
                            :menu-items="sourceCopyModeOptions"
                            :selected="field.mode"
                            @update:selected="setSourceCopyMode(index, $event)"
                        />
                    </td>
                </tr>
            </tbody>
        </table>
        <template #footer>
            <div class="kanade-source-editor-source-manager__footer-actions">
                <template
                    v-for="action in getDialogActionOrder(['cancel', 'copy'])"
                    :key="action"
                >
                    <cdx-button
                        v-if="action === 'cancel'"
                        type="button"
                        weight="quiet"
                        @click="sourceCopyFields = null"
                    >
                        {{ msg('common.cancel') }}
                    </cdx-button>
                    <cdx-button
                        v-else
                        action="progressive"
                        type="button"
                        weight="primary"
                        @click="duplicateDraft"
                    >
                        {{ msg('draft.duplicate') }}
                    </cdx-button>
                </template>
            </div>
        </template>
    </cdx-dialog>
</template>
