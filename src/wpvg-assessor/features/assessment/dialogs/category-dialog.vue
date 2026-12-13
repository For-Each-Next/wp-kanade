<!--
@file src/wpvg-assessor/features/assessment/dialogs/category-dialog.vue
Purpose: src / features / assessment / dialogs / category dialog module.

Table of contents:
1. Template
-->

<template>
    <cdx-dialog
        v-model:open="batchOpen"
        class="kanade-wpvg-assessor-category-dialog"
        :class="{
            'kanade-wpvg-assessor-category-dialog--with-contents':
                batchDocument?.hasContents,
        }"
        :style="{
            '--kanade-wpvg-assessor-category-preview-width': articleFrameWidth,
        }"
        :title="
            msg(isImportanceBatch ? 'tool.batchImportanceName' : 'batch.title')
        "
        :lang="interfaceLocale"
        :close-button-label="msg('dialog.cancel')"
        :fixed-height="true"
        @update:open="onBatchOpenChange"
    >
        <div class="kanade-wpvg-assessor-category-body" :aria-busy="batchBusy">
            <div
                class="kanade-wpvg-assessor-category-status"
                aria-live="polite"
                aria-atomic="true"
            >
                <cdx-message v-if="batchError" type="error">{{
                    batchError
                }}</cdx-message>
                <cdx-progress-bar
                    v-if="batchBusy"
                    :aria-label="msg('batch.loading')"
                />
            </div>
            <template v-if="batchArticle">
                <div class="kanade-wpvg-assessor-category-article">
                    <h2 class="kanade-wpvg-assessor-category-title">
                        {{ batchArticleLabel }}
                    </h2>
                    <iframe
                        :key="batchArticle.state.talkTitle"
                        class="kanade-wpvg-assessor-category-preview"
                        :title="msg('batch.articlePreview')"
                        sandbox=""
                        referrerpolicy="no-referrer"
                        :srcdoc="batchDocument?.html"
                    ></iframe>
                </div>
                <div class="kanade-wpvg-assessor-category-form">
                    <template v-if="isImportanceBatch">
                        <cdx-field
                            v-if="batchArticle.importance?.editable"
                            :is-fieldset="true"
                            :disabled="batchBusy"
                        >
                            <template #label>{{
                                msg('dialog.importance')
                            }}</template>
                            <template v-if="batchEnglishSource" #description>
                                <a
                                    :href="batchEnglishSource.url"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    >{{ batchEnglishSource.label }}</a
                                >
                            </template>
                            <div class="kanade-wpvg-assessor-category-ratings">
                                <cdx-button
                                    v-for="button in batchImportanceButtons"
                                    :key="button.value"
                                    :action="
                                        button.suggested
                                            ? 'progressive'
                                            : 'default'
                                    "
                                    :weight="
                                        button.suggested ? 'primary' : 'normal'
                                    "
                                    :disabled="batchBusy"
                                    @click="onBatchImportance(button.value)"
                                >
                                    {{ button.label }}
                                </cdx-button>
                                <cdx-button
                                    :disabled="batchBusy"
                                    @click="onBatchAction('Skip')"
                                >
                                    {{ msg('batch.skip') }}
                                </cdx-button>
                            </div>
                        </cdx-field>
                        <template v-else>
                            <cdx-message type="notice">{{
                                msg('batch.importanceUnavailable')
                            }}</cdx-message>
                            <div class="kanade-wpvg-assessor-category-ratings">
                                <cdx-button
                                    :disabled="batchBusy"
                                    @click="onBatchAction('Skip')"
                                >
                                    {{ msg('batch.skip') }}
                                </cdx-button>
                            </div>
                        </template>
                    </template>
                    <cdx-field
                        v-else
                        :is-fieldset="true"
                        :disabled="batchBusy"
                    >
                        <template #label>{{ msg('batch.class') }}</template>
                        <div class="kanade-wpvg-assessor-category-ratings">
                            <cdx-button-group
                                v-for="(buttons, index) in batchButtonGroups"
                                :key="index"
                                class="kanade-wpvg-assessor-category-rating-group"
                                :buttons="buttons"
                                :aria-label="
                                    buttons
                                        .map((button) => button.label)
                                        .join(', ')
                                "
                                :disabled="batchBusy"
                                @click="onBatchAction"
                            />
                        </div>
                    </cdx-field>
                    <cdx-accordion
                        v-if="
                            !isImportanceBatch ||
                            batchArticle.importance?.editable
                        "
                        class="kanade-wpvg-assessor-category-review"
                        separation="minimal"
                    >
                        <template #title>{{
                            msg('batch.reviewLead')
                        }}</template>
                        <div
                            class="kanade-wpvg-assessor-category-review-content"
                        >
                            <pre>{{ batchPreview }}</pre>
                            <cdx-field :disabled="batchBusy">
                                <template #label>{{
                                    msg('dialog.talkSummary')
                                }}</template>
                                <cdx-text-input
                                    :model-value="batchSummary"
                                    :disabled="batchBusy"
                                    @update:model-value="setBatchSummary"
                                />
                            </cdx-field>
                        </div>
                    </cdx-accordion>
                </div>
            </template>
            <cdx-message v-else-if="!batchBusy && !batchError" type="notice">{{
                batchPendingSaves > 0
                    ? msg('batch.pendingSaves', { count: batchPendingSaves })
                    : batchFinished
                      ? msg('batch.finished')
                      : msg('batch.empty')
            }}</cdx-message>
        </div>
        <template #footer>
            <div class="kanade-wpvg-assessor-category-footer">
                <p
                    v-if="
                        !isImportanceBatch ||
                        batchArticle?.importance?.editable
                    "
                    class="cdx-dialog__footer__text"
                >
                    {{
                        msg(
                            isImportanceBatch
                                ? 'batch.importanceHelp'
                                : 'batch.help',
                        )
                    }}
                </p>
                <p
                    v-if="batchArticle && batchPendingSaves > 0"
                    class="cdx-dialog__footer__text"
                    role="status"
                >
                    {{
                        msg('batch.pendingSaves', { count: batchPendingSaves })
                    }}
                </p>
                <div class="kanade-wpvg-assessor-category-actions">
                    <cdx-button
                        action="default"
                        weight="quiet"
                        @click="onBatchCancel"
                        >{{ msg('dialog.cancel') }}</cdx-button
                    >
                    <cdx-button
                        v-if="batchError && !batchArticle"
                        action="progressive"
                        weight="primary"
                        :disabled="batchBusy"
                        @click="onBatchRetry"
                        >{{ msg('batch.retry') }}</cdx-button
                    >
                </div>
            </div>
        </template>
    </cdx-dialog>
</template>
