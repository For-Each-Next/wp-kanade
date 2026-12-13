<!--
@file src/source-editor/features/formatter/dialog.vue
Purpose: src / features / formatter / dialog module.

Table of contents:
1. Template
-->

<template>
    <cdx-dialog
        v-model:open="open"
        :close-button-label="msg('common.cancel')"
        :fixed-height="704"
        :lang="interfaceLocale"
        :title="msg('dialog.title')"
        class="kanade-source-editor-dialog"
        use-close-button
        @update:open="onOpenChange"
    >
        <!-- Native notifications can be inert while the modal is open. -->
        <div
            aria-atomic="true"
            aria-live="polite"
            class="kanade-source-editor-dialog__sr-only"
            role="status"
        >
            <span v-if="announcement" :key="announcement.id">{{
                announcement.message
            }}</span>
        </div>
        <div
            ref="controls"
            :aria-busy="applying || savingSettings"
            :inert="applying || savingSettings"
            class="kanade-source-editor-dialog__controls"
        >
            <cdx-tabs v-model:active="activeTab" @update:active="onTabChange">
                <cdx-tab
                    :disabled="applying || savingSettings"
                    :label="msg('dialog.formattingTab')"
                    name="formatting"
                >
                    <section
                        class="kanade-source-editor-dialog__formatting-groups"
                    >
                        <cdx-checkbox
                            v-if="codeMirrorAvailable"
                            v-model="enableCodeMirrorByDefault"
                            :disabled="applying || savingSettings"
                        >
                            {{ msg('dialog.enableCodeMirrorByDefault') }}
                        </cdx-checkbox>
                        <cdx-checkbox
                            v-model="referencePreviewsEnabled"
                            :disabled="applying || savingSettings"
                        >
                            {{ msg('dialog.referencePreviews') }}
                            <template #description>{{
                                msg('dialog.referencePreviewsDescription')
                            }}</template>
                        </cdx-checkbox>
                        <cdx-field
                            :disabled="applying || savingSettings"
                            :is-fieldset="true"
                            class="kanade-source-editor-dialog__section"
                        >
                            <template #label>{{
                                msg('dialog.formattingOptions')
                            }}</template>
                            <cdx-checkbox v-model="formatHtmlTags">
                                {{ msg('dialog.formatHtmlTags') }}
                                <template #description>{{
                                    msg('dialog.formatHtmlTagsDescription')
                                }}</template>
                            </cdx-checkbox>
                            <cdx-checkbox
                                v-if="canNormalizeConversion"
                                v-model="normalizeConversion"
                            >
                                {{ msg('dialog.normalizeConversion') }}
                                <template #description>{{
                                    msg(
                                        'dialog.normalizeConversionDescription',
                                    )
                                }}</template>
                            </cdx-checkbox>
                        </cdx-field>
                        <cdx-field
                            :disabled="applying || savingSettings"
                            :is-fieldset="true"
                            class="kanade-source-editor-dialog__section"
                        >
                            <template #label>
                                {{ msg('dialog.templateLayout') }}
                            </template>
                            <template #description>
                                {{ msg('dialog.templatesDescription') }}
                            </template>
                            <div class="kanade-source-editor-dialog__fields">
                                <cdx-field
                                    :disabled="applying || savingSettings"
                                    :is-fieldset="true"
                                >
                                    <template #label>{{
                                        msg('dialog.firstParameterGroup')
                                    }}</template>
                                    <cdx-radio
                                        :model-value="firstParameterMode"
                                        input-value="preserve"
                                        name="first-parameter-layout"
                                        @update:model-value="
                                            updateFirstParameterMode
                                        "
                                    >
                                        {{ msg('dialog.preserve') }}
                                    </cdx-radio>
                                    <cdx-radio
                                        :model-value="firstParameterMode"
                                        input-value="align-values"
                                        name="first-parameter-layout"
                                        @update:model-value="
                                            updateFirstParameterMode
                                        "
                                    >
                                        {{ msg('dialog.alignValues') }}
                                    </cdx-radio>
                                    <cdx-radio
                                        :model-value="firstParameterMode"
                                        input-value="compact"
                                        name="first-parameter-layout"
                                        @update:model-value="
                                            updateFirstParameterMode
                                        "
                                    >
                                        {{ msg('dialog.compact') }}
                                    </cdx-radio>
                                </cdx-field>
                                <cdx-field
                                    :disabled="applying || savingSettings"
                                    :is-fieldset="true"
                                >
                                    <template #label>{{
                                        msg('dialog.subsequentParameterGroup')
                                    }}</template>
                                    <cdx-radio
                                        :model-value="subsequentParameterMode"
                                        input-value="preserve"
                                        name="subsequent-parameter-layout"
                                        @update:model-value="
                                            updateSubsequentParameterMode
                                        "
                                    >
                                        {{ msg('dialog.preserve') }}
                                    </cdx-radio>
                                    <cdx-radio
                                        :model-value="subsequentParameterMode"
                                        input-value="align-names"
                                        name="subsequent-parameter-layout"
                                        @update:model-value="
                                            updateSubsequentParameterMode
                                        "
                                    >
                                        {{ msg('dialog.alignNames') }}
                                    </cdx-radio>
                                    <cdx-radio
                                        :model-value="subsequentParameterMode"
                                        input-value="align-names-and-values"
                                        name="subsequent-parameter-layout"
                                        @update:model-value="
                                            updateSubsequentParameterMode
                                        "
                                    >
                                        {{ msg('dialog.alignNamesAndValues') }}
                                    </cdx-radio>
                                    <cdx-radio
                                        :model-value="subsequentParameterMode"
                                        input-value="compact"
                                        name="subsequent-parameter-layout"
                                        @update:model-value="
                                            updateSubsequentParameterMode
                                        "
                                    >
                                        {{ msg('dialog.compact') }}
                                    </cdx-radio>
                                </cdx-field>
                                <cdx-field
                                    v-if="hasAlignment()"
                                    :disabled="applying || savingSettings"
                                    :is-fieldset="true"
                                >
                                    <template #label>{{
                                        msg('dialog.characterWidth')
                                    }}</template>
                                    <template #description>{{
                                        msg('dialog.characterWidthDescription')
                                    }}</template>
                                    <cdx-radio
                                        v-model="characterWidthRatio"
                                        input-value="5:3"
                                        name="character-width-ratio"
                                    >
                                        {{
                                            msg(
                                                'dialog.characterWidthThreeToFive',
                                            )
                                        }}
                                    </cdx-radio>
                                    <cdx-radio
                                        v-model="characterWidthRatio"
                                        input-value="2:1"
                                        name="character-width-ratio"
                                    >
                                        {{
                                            msg(
                                                'dialog.characterWidthOneToTwo',
                                            )
                                        }}
                                    </cdx-radio>
                                </cdx-field>
                                <div>
                                    <cdx-checkbox
                                        v-model="indentBlockTemplates"
                                    >
                                        {{
                                            msg('dialog.indentBlockTemplates')
                                        }}
                                    </cdx-checkbox>
                                    <div
                                        class="kanade-source-editor-dialog__dependent kanade-source-editor-dialog__fields"
                                    >
                                        <cdx-field
                                            :disabled="
                                                !indentBlockTemplates ||
                                                applying ||
                                                savingSettings
                                            "
                                            class="kanade-source-editor-dialog__indentation-width"
                                        >
                                            <template #label>{{
                                                msg('dialog.indentSpaces')
                                            }}</template>
                                            <cdx-text-input
                                                v-model="indentSpaces"
                                                :disabled="
                                                    !indentBlockTemplates ||
                                                    applying ||
                                                    savingSettings
                                                "
                                                input-type="number"
                                                min="0"
                                                step="1"
                                                @blur="onIndentSpacesBlur"
                                            />
                                        </cdx-field>
                                        <cdx-checkbox
                                            v-model="skipFirstLevelIndentation"
                                            :disabled="!indentBlockTemplates"
                                        >
                                            {{
                                                msg(
                                                    'dialog.skipFirstLevelIndentation',
                                                )
                                            }}
                                        </cdx-checkbox>
                                    </div>
                                </div>
                                <figure
                                    class="kanade-source-editor-dialog__example"
                                >
                                    <figcaption>
                                        <strong>{{
                                            msg('dialog.example')
                                        }}</strong>
                                    </figcaption>
                                    <pre
                                        :aria-label="msg('dialog.example')"
                                        dir="ltr"
                                        role="region"
                                        tabindex="0"
                                        >{{ templatePreview() }}</pre>
                                </figure>
                            </div>
                        </cdx-field>
                        <cdx-field
                            :disabled="applying || savingSettings"
                            :is-fieldset="true"
                            class="kanade-source-editor-dialog__section"
                        >
                            <template #label>{{
                                msg('dialog.redirectScope')
                            }}</template>
                            <template #description
                                >{{ msg('dialog.redirectDescription')
                                }}<a
                                    :href="redirectPolicyUrl"
                                    rel="noopener noreferrer"
                                    target="_blank"
                                    >{{ msg('dialog.redirectPolicy') }}</a
                                >{{
                                    msg('dialog.redirectDescriptionEnd')
                                }}</template
                            >
                            <cdx-checkbox v-model="resolveRedirects">
                                {{ msg('dialog.resolveRedirects') }}
                            </cdx-checkbox>
                            <div
                                v-if="resolveRedirects"
                                class="kanade-source-editor-dialog__dependent"
                            >
                                <cdx-checkbox
                                    v-model="resolveTemplateRedirects"
                                >
                                    {{
                                        msg('dialog.resolveTemplateRedirects')
                                    }}
                                </cdx-checkbox>
                            </div>
                        </cdx-field>
                    </section>
                </cdx-tab>
                <cdx-tab
                    :disabled="applying || savingSettings"
                    :label="msg('dialog.referencesTab')"
                    name="references"
                >
                    <section
                        class="kanade-source-editor-dialog__formatting-groups"
                    >
                        <div
                            v-if="referencesAvailable"
                            class="kanade-source-editor-dialog__fields"
                        >
                            <p class="kanade-source-editor-dialog__intro">
                                {{ msg('dialog.referencesDescription') }}
                            </p>
                            <cdx-button type="button" @click="openReferences">
                                {{ msg('dialog.manageReferences') }}
                            </cdx-button>
                        </div>
                        <cdx-field
                            :disabled="applying || savingSettings"
                            :is-fieldset="true"
                            class="kanade-source-editor-dialog__section"
                        >
                            <template #label>{{
                                msg('dialog.referenceFormatting')
                            }}</template>
                            <cdx-checkbox v-model="formatReferences">
                                {{ msg('dialog.formatReferences') }}
                                <template #description>{{
                                    msg('dialog.formatReferencesDescription')
                                }}</template>
                            </cdx-checkbox>
                            <div
                                class="kanade-source-editor-dialog__dependent kanade-source-editor-dialog__fields"
                            >
                                <cdx-field
                                    :disabled="
                                        !formatReferences ||
                                        applying ||
                                        savingSettings
                                    "
                                    :is-fieldset="true"
                                >
                                    <template #label>{{
                                        msg('dialog.referenceLayout')
                                    }}</template>
                                    <cdx-radio
                                        v-model="referenceLayout"
                                        input-value="inline"
                                        name="kanade-source-editor-reference-layout"
                                    >
                                        {{ msg('dialog.inlineReferences') }}
                                    </cdx-radio>
                                    <cdx-radio
                                        v-model="referenceLayout"
                                        input-value="block"
                                        name="kanade-source-editor-reference-layout"
                                    >
                                        {{ msg('dialog.blockReferences') }}
                                    </cdx-radio>
                                </cdx-field>
                                <div
                                    class="kanade-source-editor-dialog__options"
                                >
                                    <cdx-checkbox
                                        :disabled="
                                            !formatReferences ||
                                            applying ||
                                            savingSettings
                                        "
                                        v-model="compactReferences"
                                    >
                                        {{ msg('tools.compactReferences') }}
                                    </cdx-checkbox>
                                    <cdx-checkbox
                                        :disabled="
                                            !formatReferences ||
                                            applying ||
                                            savingSettings
                                        "
                                        v-model="convertAuthorNames"
                                    >
                                        {{ msg('dialog.convertAuthorNames') }}
                                        <template #description>{{
                                            msg(
                                                'dialog.convertAuthorNamesDescription',
                                            )
                                        }}</template>
                                    </cdx-checkbox>
                                    <cdx-checkbox
                                        :disabled="
                                            !formatReferences ||
                                            applying ||
                                            savingSettings
                                        "
                                        v-model="separateReferenceDefinitions"
                                    >
                                        {{
                                            msg(
                                                'tools.separateReferenceDefinitions',
                                            )
                                        }}
                                    </cdx-checkbox>
                                </div>
                                <cdx-field
                                    :disabled="
                                        !formatReferences ||
                                        applying ||
                                        savingSettings
                                    "
                                    :is-fieldset="true"
                                >
                                    <template #label>{{
                                        msg('tools.scriptTitle')
                                    }}</template>
                                    <cdx-checkbox v-model="formatScriptTitles">
                                        {{ msg('tools.formatScriptTitles') }}
                                    </cdx-checkbox>
                                    <cdx-radio
                                        v-model="scriptTitleMode"
                                        :disabled="!formatScriptTitles"
                                        input-value="non-latin"
                                        name="kanade-source-editor-script-title-mode"
                                    >
                                        {{ msg('tools.scriptTitleNonLatin') }}
                                        <template #description>{{
                                            msg('tools.scriptTitleLanguages', {
                                                languages:
                                                    scriptTitleExampleLanguages(
                                                        'non-latin',
                                                    ),
                                            })
                                        }}</template>
                                    </cdx-radio>
                                    <cdx-radio
                                        v-model="scriptTitleMode"
                                        :disabled="!formatScriptTitles"
                                        input-value="all-foreign"
                                        name="kanade-source-editor-script-title-mode"
                                    >
                                        {{
                                            msg('tools.scriptTitleAllForeign')
                                        }}
                                        <template #description>{{
                                            msg('tools.scriptTitleLanguages', {
                                                languages:
                                                    scriptTitleExampleLanguages(
                                                        'all-foreign',
                                                    ),
                                            })
                                        }}</template>
                                    </cdx-radio>
                                    <cdx-radio
                                        v-model="scriptTitleMode"
                                        :disabled="!formatScriptTitles"
                                        input-value="always"
                                        name="kanade-source-editor-script-title-mode"
                                    >
                                        {{ msg('tools.scriptTitleAlways') }}
                                        <template #description>{{
                                            msg('tools.scriptTitleLanguages', {
                                                languages:
                                                    scriptTitleExampleLanguages(
                                                        'always',
                                                    ),
                                            })
                                        }}</template>
                                    </cdx-radio>
                                </cdx-field>
                            </div>
                        </cdx-field>
                    </section>
                </cdx-tab>
            </cdx-tabs>
        </div>
        <template #footer>
            <div class="kanade-source-editor-dialog__footer">
                <div
                    v-if="error || applying || savingSettings"
                    class="kanade-source-editor-dialog__feedback"
                >
                    <cdx-message v-if="error" type="error">{{
                        error
                    }}</cdx-message>
                    <div
                        v-if="applying || savingSettings"
                        class="kanade-source-editor-dialog__progress"
                        role="status"
                    >
                        <span>{{ activityLabel() }}</span>
                        <cdx-progress-bar :aria-label="activityLabel()" />
                    </div>
                </div>
                <div class="kanade-source-editor-dialog__actions">
                    <template v-for="action in actionOrder()" :key="action">
                        <cdx-menu-button
                            v-if="action === 'more'"
                            v-model:selected="menuSelection"
                            :aria-label="msg('dialog.moreOptions')"
                            :disabled="applying || savingSettings"
                            :menu-items="menuItems"
                            class="kanade-source-editor-dialog__more"
                            weight="quiet"
                            @update:selected="onMenuAction"
                            >{{ msg('dialog.more') }}</cdx-menu-button
                        >
                        <cdx-button
                            v-else
                            :action="
                                action === 'primary'
                                    ? 'progressive'
                                    : 'default'
                            "
                            :class="
                                action === 'primary'
                                    ? 'kanade-source-editor-dialog__primary'
                                    : action === 'save'
                                      ? 'kanade-source-editor-dialog__save'
                                      : 'kanade-source-editor-dialog__cancel'
                            "
                            :disabled="applying || savingSettings"
                            :weight="
                                action === 'primary'
                                    ? 'primary'
                                    : action === 'save'
                                      ? 'normal'
                                      : 'quiet'
                            "
                            type="button"
                            @click="
                                action === 'primary'
                                    ? apply()
                                    : action === 'save'
                                      ? saveSettings()
                                      : onClose()
                            "
                        >
                            {{
                                action === 'primary'
                                    ? primaryLabel()
                                    : msg(
                                          action === 'save'
                                              ? 'dialog.saveSettings'
                                              : 'common.cancel',
                                      )
                            }}
                        </cdx-button>
                    </template>
                </div>
            </div>
        </template>
    </cdx-dialog>
</template>
