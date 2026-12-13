<!--
@file src/source-editor/features/source-manager/dialogs/main-dialog.vue
Purpose: Source browsing, lookup, reference reuse, and shared-tool navigation.

Contents: Main reference manager and reference-details dialog templates.
-->

<template>
    <cdx-dialog
        v-model:open="open"
        :close-button-label="msg('common.close')"
        :fixed-height="704"
        :lang="interfaceLocale"
        :subtitle="msg('references.description')"
        :title="msg('references.title')"
        class="kanade-source-editor-source-manager"
        use-close-button
        @update:open="onOpenChange"
    >
        <div
            :ref="setSourceManagerContent"
            class="kanade-source-editor-source-manager__dialog-body-content"
        >
            <cdx-message v-if="error" type="error">
                {{ error }}
            </cdx-message>
            <cdx-message v-if="warning" type="warning">
                {{ warning }}
            </cdx-message>
            <cdx-tabs
                v-model:active="activeLookupTab"
                class="kanade-source-editor-source-manager__tabs"
            >
                <cdx-tab
                    :label="
                        msg('tabs.sourcesList', {
                            count: existingSources.length,
                        })
                    "
                    name="sources"
                >
                    <div class="kanade-source-editor-source-manager__sources">
                        <section
                            class="kanade-source-editor-source-manager__source-filters"
                        >
                            <form
                                class="kanade-source-editor-source-manager__source-lookup"
                                @submit.prevent="resolveEnteredSource()"
                            >
                                <cdx-field
                                    :messages="{
                                        error:
                                            error ===
                                            msg('lookup.sourceRequired')
                                                ? error
                                                : '',
                                    }"
                                    :status="
                                        error === msg('lookup.sourceRequired')
                                            ? 'error'
                                            : 'default'
                                    "
                                >
                                    <template #label>
                                        {{ msg('lookup.source') }}
                                    </template>
                                    <template #description>{{
                                        msg('lookup.sourceHelpText')
                                    }}</template>
                                    <div
                                        class="kanade-source-editor-source-manager__source-lookup-controls"
                                    >
                                        <cdx-text-input
                                            v-model="sourceInput"
                                            :disabled="loading"
                                            :placeholder="
                                                msg('lookup.sourcePlaceholder')
                                            "
                                            autofocus
                                            input-type="search"
                                            @keydown.enter="onSourceInputEnter"
                                            @paste="onSourceUrlPaste"
                                        />
                                        <cdx-button
                                            :disabled="loading"
                                            action="progressive"
                                            type="submit"
                                            weight="primary"
                                        >
                                            {{ msg('lookup.findSource') }}
                                        </cdx-button>
                                    </div>
                                </cdx-field>
                            </form>
                            <cdx-field
                                v-if="sourceSectionSelectors.length > 0"
                                :is-fieldset="true"
                            >
                                <template #label>
                                    {{ sectionFilterLabel }}
                                </template>
                                <div
                                    class="kanade-source-editor-source-manager__filter-controls"
                                >
                                    <cdx-field
                                        v-for="selector in sourceSectionSelectors"
                                        :key="selector.level"
                                    >
                                        <template #label>{{
                                            selector.label
                                        }}</template>
                                        <cdx-combobox
                                            :aria-label="selector.label"
                                            :menu-config="{
                                                visibleItemLimit: 8,
                                            }"
                                            :menu-items="selector.menuItems"
                                            :selected="selector.selected"
                                            @update:selected="
                                                selectSourceSection(
                                                    selector,
                                                    $event,
                                                )
                                            "
                                        />
                                    </cdx-field>
                                </div>
                            </cdx-field>
                        </section>
                        <div
                            v-if="loading"
                            class="kanade-source-editor-source-manager__loading"
                        >
                            <small>{{ msg('lookup.loading') }}</small>
                            <cdx-progress-bar
                                :aria-label="msg('lookup.loading')"
                            />
                        </div>
                        <p v-if="existingSources.length === 0">
                            {{ msg('lookup.noDefinitions') }}
                        </p>
                        <p v-else-if="filteredExistingSources.length === 0">
                            {{ msg('lookup.noMatches') }}
                        </p>
                        <cdx-table
                            v-else
                            :key="sourceTablePaginationKey"
                            :caption="msg('lookup.tableCaption')"
                            :columns="sourceTableColumns"
                            :data="sourceTableRows"
                            :hide-caption="true"
                            :paginate="
                                sourceTableRows.length > 100 &&
                                sourceTableRows.every(
                                    (row) => row.subReferenceId === '',
                                )
                            "
                            :pagination-size-default="100"
                            :pagination-size-options="[
                                { value: 10 },
                                { value: 20 },
                                { value: 50 },
                                { value: 100 },
                            ]"
                            :use-row-headers="true"
                            class="kanade-source-editor-source-manager__source-table"
                        >
                            <template #item-reference="{ item, row }">
                                <small
                                    v-if="row.subReferenceId"
                                    :title="row.usageTitle"
                                    class="kanade-source-editor-source-manager__source-details"
                                >
                                    <span
                                        class="kanade-source-editor-source-manager__visually-hidden"
                                        >{{ item }}</span
                                    >
                                    {{ row.usageSummary }}
                                </small>
                                <span
                                    v-else
                                    class="kanade-source-editor-source-manager__source-reference"
                                >
                                    <span
                                        :title="row.detailsTitle"
                                        class="kanade-source-editor-source-manager__source-reference-name"
                                    >
                                        {{ item }}
                                    </span>
                                    <small
                                        :title="row.usageTitle"
                                        class="kanade-source-editor-source-manager__source-details"
                                    >
                                        {{ row.usageSummary }}
                                    </small>
                                </span>
                            </template>
                            <template #item-source="{ item, row }">
                                <span
                                    :class="{
                                        'kanade-source-editor-source-manager__sub-reference-details':
                                            row.subReferenceId !== '',
                                    }"
                                    :lang="row.titleLanguage || undefined"
                                    :title="
                                        row.sourceUrl
                                            ? undefined
                                            : row.subReferenceId
                                              ? row.usageTitle
                                              : item
                                    "
                                    class="kanade-source-editor-source-manager__source-title"
                                >
                                    <template v-if="row.subReferenceId">
                                        ({{ item }})
                                    </template>
                                    <a
                                        v-else-if="row.sourceUrl"
                                        :href="row.sourceUrl"
                                        :title="row.sourceUrl"
                                        rel="noopener noreferrer"
                                        target="_blank"
                                        >{{ item }}</a
                                    >
                                    <template v-else>{{ item }}</template>
                                </span>
                                <template v-if="row.sourceLanguage">
                                    {{ ` (${row.sourceLanguage})` }}
                                </template>
                                <div
                                    v-if="row.sourceMetadata.length"
                                    class="kanade-source-editor-source-manager__source-metadata"
                                >
                                    <cdx-button
                                        v-for="(
                                            value, index
                                        ) in row.sourceMetadata"
                                        :key="index"
                                        class="kanade-source-editor-source-manager__source-metadata-chip"
                                        dir="auto"
                                        size="small"
                                        type="button"
                                        @click="selectSourceMetadata"
                                    >
                                        {{ value }}
                                    </cdx-button>
                                </div>
                            </template>
                            <template #item-actions="{ row }">
                                <span
                                    class="kanade-source-editor-source-manager__source-actions"
                                >
                                    <cdx-button
                                        v-if="!row.subReferenceId"
                                        :aria-label="msg('lookup.useSource')"
                                        :disabled="loading"
                                        :title="
                                            canReuseListedSourceWithDetails(
                                                row.sourceId,
                                            )
                                                ? msg('lookup.useSourceHint')
                                                : msg('lookup.useSource')
                                        "
                                        action="progressive"
                                        type="button"
                                        weight="quiet"
                                        @click="
                                            insertListedSource(
                                                row.sourceId,
                                                $event,
                                            )
                                        "
                                    >
                                        <cdx-icon :icon="useSourceIcon" />
                                    </cdx-button>
                                    <cdx-button
                                        v-else
                                        :aria-label="
                                            msg('lookup.reuseSubReference')
                                        "
                                        :disabled="loading"
                                        :title="
                                            msg('lookup.reuseSubReference')
                                        "
                                        action="progressive"
                                        type="button"
                                        weight="quiet"
                                        @click="
                                            reuseListedSubReference(
                                                row.sourceId,
                                                row.subReferenceId,
                                            )
                                        "
                                    >
                                        <cdx-icon :icon="useSourceIcon" />
                                    </cdx-button>
                                    <cdx-button
                                        :aria-label="
                                            row.subReferenceId
                                                ? msg(
                                                      'lookup.editSubReference',
                                                  )
                                                : msg('lookup.editSource')
                                        "
                                        :disabled="loading"
                                        :title="
                                            row.subReferenceId
                                                ? msg(
                                                      'lookup.editSubReference',
                                                  )
                                                : msg('lookup.editSource')
                                        "
                                        type="button"
                                        weight="quiet"
                                        @click="
                                            row.subReferenceId
                                                ? editListedSubReference(
                                                      row.sourceId,
                                                      row.subReferenceId,
                                                  )
                                                : editListedSource(
                                                      row.sourceId,
                                                  )
                                        "
                                    >
                                        <cdx-icon :icon="editSourceIcon" />
                                    </cdx-button>
                                    <cdx-button
                                        v-if="row.canDelete"
                                        :aria-label="
                                            msg('lookup.deleteSource')
                                        "
                                        :disabled="loading"
                                        :title="msg('lookup.deleteSource')"
                                        action="destructive"
                                        type="button"
                                        weight="quiet"
                                        @click="
                                            reviewSourceRemoval(row.sourceId)
                                        "
                                    >
                                        <cdx-icon :icon="deleteSourceIcon" />
                                    </cdx-button>
                                </span>
                            </template>
                        </cdx-table>
                    </div>
                </cdx-tab>
                <cdx-tab :label="msg('tabs.tools')" name="tools">
                    <div class="kanade-source-editor-source-manager__tools">
                        <section
                            class="kanade-source-editor-source-manager__tool-section"
                        >
                            <h3>{{ msg('tools.checks') }}</h3>
                            <div
                                class="kanade-source-editor-source-manager__tool-launchers"
                            >
                                <cdx-button
                                    type="button"
                                    @click="openAnalysisTool"
                                >
                                    {{ msg('tools.analyze') }}
                                </cdx-button>
                                <cdx-button
                                    v-if="canCheckCs1Tool"
                                    :disabled="cs1ToolStatus === 'checking'"
                                    type="button"
                                    @click="openCs1Tool"
                                >
                                    {{ msg('tools.checkCs1') }}
                                </cdx-button>
                                <cdx-button
                                    type="button"
                                    @click="openNonCs1Tool"
                                >
                                    {{ msg('tools.checkNonCs1') }}
                                </cdx-button>
                            </div>
                        </section>
                        <section
                            v-if="formattingSettingsAvailable"
                            class="kanade-source-editor-source-manager__tool-section"
                        >
                            <h3>{{ msg('tools.advanced') }}</h3>
                            <cdx-button
                                :disabled="loading"
                                type="button"
                                @click="openFormattingSettings"
                            >
                                {{ msg('tools.openFormattingSettings') }}
                            </cdx-button>
                        </section>
                    </div>
                </cdx-tab>
            </cdx-tabs>
        </div>
        <template #footer>
            <div class="kanade-source-editor-source-manager__footer">
                <p class="kanade-source-editor-source-manager__footer-note">
                    {{ msg('tool.editorScope') }}
                </p>
                <div
                    class="kanade-source-editor-source-manager__footer-actions"
                >
                    <template
                        v-for="dialogAction in getDialogActionOrder([
                            'undo',
                            'close',
                        ])"
                        :key="dialogAction"
                    >
                        <cdx-button
                            v-if="dialogAction === 'undo'"
                            :disabled="loading"
                            type="button"
                            weight="quiet"
                            @click="cancelAllChanges"
                        >
                            {{ msg('tool.undoSession') }}
                        </cdx-button>
                        <cdx-button
                            v-if="dialogAction === 'close'"
                            type="button"
                            @click="close"
                        >
                            {{ msg('common.close') }}
                        </cdx-button>
                    </template>
                </div>
            </div>
        </template>
    </cdx-dialog>
    <cdx-dialog
        :open="sourceRemovalReview !== null"
        :title="msg('lookup.deleteSource')"
        :close-button-label="msg('common.cancel')"
        :lang="interfaceLocale"
        use-close-button
        @update:open="$event || cancelSourceRemoval()"
    >
        <div
            class="kanade-source-editor-source-manager__dialog-body-content"
            v-if="sourceRemovalReview"
        >
            <p>
                {{
                    msg('lookup.deleteSourcePrompt', {
                        source: sourceRemovalReview.title,
                    })
                }}
            </p>
            <pre
                class="kanade-source-editor-source-manager__source-preview"
                tabindex="0"
            ><code>{{ sourceRemovalReview.definition }}</code></pre>
        </div>
        <template #footer>
            <div class="kanade-source-editor-source-manager__footer-actions">
                <template
                    v-for="action in getDialogActionOrder([
                        'cancel',
                        'delete',
                    ])"
                    :key="action"
                >
                    <cdx-button
                        v-if="action === 'cancel'"
                        type="button"
                        @click="cancelSourceRemoval"
                    >
                        {{ msg('common.cancel') }}
                    </cdx-button>
                    <cdx-button
                        v-else
                        action="destructive"
                        type="button"
                        weight="primary"
                        @click="confirmSourceRemoval"
                    >
                        {{ msg('lookup.deleteSource') }}
                    </cdx-button>
                </template>
            </div>
        </template>
    </cdx-dialog>
    <cdx-dialog
        v-model:open="referenceReuseDialogOpen"
        :close-button-label="msg('common.cancel')"
        :lang="interfaceLocale"
        :title="
            referenceReuseSubReference
                ? msg('lookup.editSubReference')
                : msg('lookup.useWithDetails')
        "
        class="kanade-source-editor-source-manager__reference-reuse-dialog"
        use-close-button
        @update:open="onReferenceReuseDialogOpenChange"
    >
        <div class="kanade-source-editor-source-manager__dialog-body-content">
            <cdx-message v-if="referenceReuseError" type="error">
                {{ referenceReuseError }}
            </cdx-message>
            <p
                class="kanade-source-editor-source-manager__reference-reuse-name"
            >
                {{ referenceReuseSource?.referenceName }}
                <small v-if="referenceReuseSource?.group">
                    {{
                        msg('lookup.group', {
                            group: referenceReuseSource.group,
                        })
                    }}
                </small>
            </p>
            <cdx-field>
                <template #label>
                    {{ msg('lookup.referenceDetails') }}
                </template>
                <template #description>
                    {{ msg('lookup.referenceDetailsDescription') }}
                </template>
                <cdx-text-area
                    v-model="referenceReuseDetails"
                    :aria-label="msg('lookup.referenceDetails')"
                    :autosize="true"
                    :disabled="loading"
                    autofocus
                    rows="2"
                />
            </cdx-field>
            <p v-if="referenceReuseSubReferences.length > 1">
                {{
                    msg('lookup.editSubReferenceUses', {
                        count: referenceReuseSubReferences.length,
                    })
                }}
            </p>
            <section
                class="kanade-source-editor-source-manager__reference-reuse-preview"
            >
                <h3
                    class="kanade-source-editor-source-manager__section-heading"
                >
                    {{ msg('lookup.referencePreview') }}
                </h3>
                <code>{{ getReferenceReusePreview() }}</code>
            </section>
        </div>
        <template #footer>
            <div class="kanade-source-editor-source-manager__footer-actions">
                <template
                    v-for="dialogAction in getDialogActionOrder([
                        'cancel',
                        'use',
                    ])"
                    :key="dialogAction"
                >
                    <cdx-button
                        v-if="dialogAction === 'cancel'"
                        type="button"
                        @click="closeReferenceReuseDialog"
                    >
                        {{ msg('common.cancel') }}
                    </cdx-button>
                    <cdx-button
                        v-if="dialogAction === 'use'"
                        :disabled="loading || referenceReuseSource == null"
                        action="progressive"
                        class="kanade-source-editor-source-manager__primary-action"
                        type="button"
                        weight="primary"
                        @click="insertReferenceWithDetails"
                    >
                        {{
                            referenceReuseSubReference
                                ? msg('common.saveChanges')
                                : msg('lookup.useSource')
                        }}
                    </cdx-button>
                </template>
            </div>
        </template>
    </cdx-dialog>
</template>
