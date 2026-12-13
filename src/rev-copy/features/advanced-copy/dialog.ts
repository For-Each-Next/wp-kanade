/**
 * @file src/rev-copy/features/advanced-copy/dialog.ts
 * Purpose: Present localized attribution options and selectable wikitext in a Codex dialog.
 *
 * Contents: Public contracts, form state, asynchronous actions, Codex rendering, and lifecycle.
 */

import type { Messages } from '../../i18n';
import type {
    CodexRuntime,
    SourceSection,
} from '../../app/contracts/advanced-copy.ts';
import { EditSummaryTooLongError } from '../../domain/attribution';
import {
    applyDefaultPagePrefix,
    normalizeSectionHeading,
} from '../../domain/page-reference';
import styles from './styles.css';

interface AdvancedCopySelection {
    mode: 'translate' | 'copy';
    notice: boolean;
    sourceSummary: boolean;
    partial: boolean;
    modified: boolean;
    sourceSections?: readonly string[];
}

interface AdvancedCopyResult {
    wikitext: string;
    fromTitle: string;
    toTitle: string;
}

interface SourceSectionLookup {
    from: string;
    to: string;
    status: 'loading' | 'ready' | 'failed';
    sections: readonly SourceSection[];
}

export interface AdvancedCopyOptions {
    messages: Messages;
    currentPageTitle: string;
    currentSitePrefix: string;

    loadRuntime(): Promise<CodexRuntime>;

    loadSourceSections(
        from: string,
        to: string,
    ): Promise<readonly SourceSection[]>;

    generate(
        from: string,
        to: string,
        options: AdvancedCopySelection,
    ): Promise<AdvancedCopyResult>;
    copy(text: string): Promise<void>;
}

export interface AdvancedCopy {
    open(sectionId?: string): Promise<void>;
    dispose(): void;
}

let dialogSequence = 0;

function wrapPreview(h: CodexRuntime['h'], text: string): unknown[] {
    return text.split(/(\[\[|\]\]|[/|#])/u).flatMap((part) => {
        if (part === '[[' || part === ']]') {
            return [
                h(
                    'span',
                    { class: 'kanade-rev-copy-advanced-preview-brackets' },
                    part,
                ),
            ];
        }
        if (part === '/' || part === '|' || part === '#')
            return [part, h('wbr')];
        return [part];
    });
}

function selectPreviewText(event: KeyboardEvent): void {
    if (event.key.toLowerCase() !== 'a' || (!event.ctrlKey && !event.metaKey))
        return;
    const preview = event.currentTarget;
    if (!(preview instanceof HTMLElement)) return;
    event.preventDefault();
    window.getSelection()?.selectAllChildren(preview);
}

function sectionInputText({ anchor, label }: SourceSection): string {
    if (anchor === 'top') return '#top';
    return normalizeSectionHeading(label) === anchor ? label : anchor;
}

export function createAdvancedCopy(
    options: AdvancedCopyOptions,
): AdvancedCopy {
    const messages = options.messages;
    const name = `kanade-rev-copy-advanced-${++dialogSequence}`;
    const sectionInputId = `${name}-source-sections`;
    const selection: AdvancedCopySelection = {
        mode: 'translate',
        notice: false,
        sourceSummary: false,
        partial: false,
        modified: false,
    };
    const endpoints = {
        from: { value: '', title: '' },
        to: { value: '', title: '' },
    };
    const leadSection: SourceSection = {
        anchor: 'top',
        label: messages.advancedLeadSection,
        level: 1,
        number: '0',
    };
    let sourceSections = '';
    let sectionSearch = '';
    let sectionLookup: SourceSectionLookup | undefined;
    let output = '';
    let feedback = '';
    let feedbackType: 'error' | 'success' = 'error';
    let generating = false;
    let copying = false;
    let opened = false;
    let disposed = false;
    let version = 0;
    let runtime: CodexRuntime | undefined;
    let loading: Promise<void> | undefined;
    let mount: HTMLDivElement | undefined;
    let style: HTMLStyleElement | undefined;
    let opener: HTMLElement | undefined;
    let context: string | undefined;
    let generationKey: string | undefined;
    let generationTimer: number | undefined;
    let generationAfterComposition = false;
    const composing = new Set<string>();
    const currentPrefix = options.currentSitePrefix.replace(/^w:/u, '');
    const sourcePrefix = currentPrefix === 'zh' ? 'en' : currentPrefix;

    function defaultPrefix(kind: 'from' | 'to'): string {
        if (selection.mode === 'copy') return currentPrefix;
        return kind === 'from'
            ? context
                ? currentPrefix
                : sourcePrefix
            : 'zh';
    }

    function resetSectionLookup(): void {
        sectionLookup = undefined;
        sectionSearch = '';
    }

    function current(ticket: number): boolean {
        return !disposed && opened && version === ticket;
    }

    function invalidate(): void {
        version += 1;
        output = '';
        endpoints.from.title = '';
        endpoints.to.title = '';
        feedback = '';
        generating = false;
        generationKey = undefined;
    }

    function changed(regenerate = false): void {
        invalidate();
        if (regenerate) void generate();
        else draw();
    }

    function cancelScheduledGeneration(): void {
        if (generationTimer !== undefined)
            window.clearTimeout(generationTimer);
        generationTimer = undefined;
    }

    function scheduleGeneration(): void {
        if (disposed || !opened) return;
        cancelScheduledGeneration();
        generationTimer = window.setTimeout(() => {
            generationTimer = undefined;
            if (composing.size > 0) {
                generationAfterComposition = true;
                return;
            }
            void generate();
        }, 0);
    }

    function inputCompletion(id: string) {
        return {
            onPaste: scheduleGeneration,
            onBlur: scheduleGeneration,
            onCompositionstart: () => {
                if (id !== sectionInputId) resetSectionLookup();
                composing.add(id);
                changed();
            },
            onCompositionend: () => {
                composing.delete(id);
                if (composing.size === 0 && generationAfterComposition) {
                    generationAfterComposition = false;
                    scheduleGeneration();
                }
            },
        };
    }

    function close(): void {
        opened = false;
        resetSectionLookup();
        composing.clear();
        generationAfterComposition = false;
        cancelScheduledGeneration();
        invalidate();
        draw();
        void runtime?.nextTick().then(() => {
            if (!opened && opener?.isConnected) opener.focus();
        });
    }

    function readSourceSections(): string[] {
        return sourceSections
            .split(/\r\n?|\n/u)
            .map((name) => name.trim())
            .filter(Boolean);
    }

    async function loadSectionChoices(
        from: string,
        to: string,
    ): Promise<void> {
        if (disposed || !opened) return;
        if (
            sectionLookup?.from === from &&
            sectionLookup.to === to &&
            sectionLookup.status !== 'failed'
        )
            return;
        const lookup: SourceSectionLookup = {
            from,
            to,
            status: 'loading',
            sections: [],
        };
        sectionSearch = '';
        sectionLookup = lookup;
        draw();
        try {
            lookup.sections = await options.loadSourceSections(from, to);
            lookup.status = 'ready';
        } catch {
            lookup.status = 'failed';
        }
        if (sectionLookup === lookup) draw();
    }

    function holdActionFocus(): HTMLElement | undefined {
        const dialog = document.getElementById(name);
        const primary = dialog?.querySelector(
            '.cdx-dialog__footer__primary-action',
        );
        if (
            document.activeElement !== primary &&
            document.activeElement !== document.body
        ) {
            return;
        }
        const form = dialog?.querySelector<HTMLElement>(
            '.kanade-rev-copy-advanced-form',
        );
        form?.focus();
        return form ?? undefined;
    }

    function finishActionFocus(
        held: HTMLElement | undefined,
        ticket: number,
    ): void {
        if (!held) return;
        void runtime?.nextTick().then(() => {
            if (!current(ticket) || document.activeElement !== held) return;
            const dialog = document.getElementById(name);
            const next = dialog?.querySelector<HTMLElement>(
                output
                    ? '.kanade-rev-copy-advanced-preview'
                    : '.cdx-dialog__footer__primary-action',
            );
            next?.focus();
        });
    }

    async function generate(): Promise<void> {
        cancelScheduledGeneration();
        if (disposed || !opened || composing.size > 0) return;
        const sections = readSourceSections();
        const choices = {
            ...selection,
            ...(sections.length ? { sourceSections: sections } : {}),
        };
        const from = applyDefaultPagePrefix(
            endpoints.from.value,
            defaultPrefix('from'),
            currentPrefix,
        );
        const to = applyDefaultPagePrefix(
            endpoints.to.value,
            defaultPrefix('to'),
            currentPrefix,
        );
        const key = JSON.stringify([from, to, choices]);
        if (generationKey === key && (generating || output)) return;
        invalidate();
        const ticket = version;
        generationKey = key;
        generating = true;
        draw();
        try {
            void loadSectionChoices(from, to);
            const result = await options.generate(from, to, choices);
            if (!current(ticket)) return;
            if (!result.wikitext)
                throw new Error('No attribution text was generated.');
            output = result.wikitext;
            endpoints.from.title = result.fromTitle;
            endpoints.to.title = result.toTitle;
        } catch (error) {
            if (!current(ticket)) return;
            feedback =
                error instanceof EditSummaryTooLongError
                    ? messages.advancedSummaryTooLong
                    : messages.advancedGenerateFailed;
            feedbackType = 'error';
        } finally {
            if (current(ticket)) {
                generating = false;
                draw();
            }
        }
    }

    async function copy(): Promise<void> {
        if (disposed || !opened || !output || generating || copying) return;
        const ticket = version;
        const heldFocus = holdActionFocus();
        copying = true;
        feedback = '';
        draw();
        try {
            await options.copy(output);
            if (!current(ticket)) return;
            feedback = messages.copied;
            feedbackType = 'success';
        } catch {
            if (!current(ticket)) return;
            feedback = messages.copyFailed;
            feedbackType = 'error';
        } finally {
            copying = false;
            if (!disposed && opened) draw();
            if (current(ticket)) {
                finishActionFocus(heldFocus, ticket);
            }
        }
    }

    function draw(): void {
        if (!runtime || !mount || disposed) return;
        const { h, render, components: c } = runtime;
        const translation = selection.mode === 'translate';
        const purposes = [
            {
                value: 'summary',
                label: translation
                    ? messages.advancedTranslationSummary
                    : messages.advancedCopySummary,
            },
            ...(!translation
                ? [
                      {
                          value: 'cut-summary',
                          label: messages.advancedCutSummary,
                      },
                  ]
                : []),
            {
                value: 'notice',
                label: translation
                    ? messages.advancedTranslationNotice
                    : messages.advancedCopyNotice,
            },
        ];
        const field = (
            label: string,
            control: () => unknown,
            props: Record<string, unknown> = {},
            help?: string,
        ) =>
            h(c.CdxField, props, {
                label: () => label,
                default: control,
                ...(help ? { 'help-text': () => help } : {}),
            });
        const sectionsInput = () =>
            field(
                messages.advancedSourceSections,
                () =>
                    h(c.CdxTextArea, {
                        modelValue: sourceSections,
                        name: sectionInputId,
                        'aria-label': messages.advancedSourceSections,
                        rows: 2,
                        dir: 'auto',
                        ...inputCompletion(sectionInputId),
                        'onUpdate:modelValue': (value: string) => {
                            if (sourceSections === value) return;
                            sourceSections = value;
                            changed();
                        },
                    }),
                {},
                messages.advancedSourceSectionsHelp,
            );
        const sectionPicker = () => {
            const lookup = sectionLookup;
            if (lookup?.status === 'failed') {
                return h(
                    c.CdxButton,
                    {
                        type: 'button',
                        weight: 'quiet',
                        onClick: () =>
                            void loadSectionChoices(lookup.from, lookup.to),
                    },
                    { default: () => messages.advancedRetrySourceSections },
                );
            }
            const inserted = new Set(
                readSourceSections().map(normalizeSectionHeading),
            );
            const ready = lookup?.status === 'ready';
            const query = sectionSearch.trim().toLowerCase();
            const matches = (ready ? [leadSection, ...lookup.sections] : [])
                .map((section) => ({
                    section,
                    value: section.anchor,
                    label: `§${section.number} ${section.label}`,
                    disabled: inserted.has(
                        normalizeSectionHeading(sectionInputText(section)),
                    ),
                }))
                .filter(({ label, value }) =>
                    `${label} #${value} ${value.replaceAll('_', ' ')}`
                        .toLowerCase()
                        .includes(query),
                );
            const label = messages.advancedAddSourceSection;
            return field(label, () =>
                h(
                    c.CdxLookup,
                    {
                        key: ready ? 'ready' : 'pending',
                        'aria-label': label,
                        'aria-busy': lookup?.status === 'loading',
                        placeholder:
                            lookup?.status === 'loading'
                                ? messages.advancedLoadingSourceSections
                                : messages.advancedSearchSourceSections,
                        disabled: !ready,
                        dir: 'auto',
                        inputValue: sectionSearch,
                        selected: null,
                        menuConfig: { visibleItemLimit: 6 },
                        menuItems: matches,
                        'onUpdate:inputValue': (value: string) => {
                            if (lookup !== sectionLookup) return;
                            sectionSearch = value;
                            // Codex marks the lookup pending after this event.
                            queueMicrotask(draw);
                        },
                        'onUpdate:selected': (anchor: string | null) => {
                            if (lookup !== sectionLookup) return;
                            const item = matches.find(
                                ({ value }) => value === anchor,
                            );
                            if (!item || item.disabled) return;
                            const separator =
                                sourceSections &&
                                !sourceSections.endsWith('\n')
                                    ? '\n'
                                    : '';
                            sourceSections +=
                                separator + sectionInputText(item.section);
                            sectionSearch = '';
                            changed(true);
                        },
                    },
                    {
                        'menu-item': ({
                            menuItem,
                        }: {
                            menuItem: (typeof matches)[number];
                        }) =>
                            h(
                                'span',
                                {
                                    class: 'kanade-rev-copy-advanced-section-option',
                                    style: {
                                        paddingInlineStart: `${(menuItem.section.level - 1) * 0.875}rem`,
                                    },
                                },
                                [
                                    `§${menuItem.section.number} `,
                                    h('bdi', null, menuItem.section.label),
                                ],
                            ),
                        'no-results': () => messages.advancedNoSourceSections,
                    },
                ),
            );
        };
        const pageInput = (kind: 'from' | 'to') => {
            const endpoint = endpoints[kind];
            const label =
                kind === 'from' ? messages.advancedFrom : messages.advancedTo;
            const inputId = `${name}-${kind}`;
            const prefix = defaultPrefix(kind);
            const titleLabel = messages.advancedPageReference.replace(
                '$1',
                prefix,
            );
            const example =
                (!endpoint.value && endpoint.title) ||
                (prefix === currentPrefix
                    ? options.currentPageTitle.replaceAll('_', ' ')
                    : messages.advancedPageTitleExample);
            const input = () =>
                h(c.CdxTextInput, {
                    id: inputId,
                    modelValue: endpoint.value,
                    name: inputId,
                    placeholder: `${prefix}:${example}`,
                    'aria-label': `${label}: ${titleLabel}`,
                    dir: 'auto',
                    ...inputCompletion(inputId),
                    onKeydown: (event: KeyboardEvent) => {
                        if (
                            event.key !== 'Enter' ||
                            event.isComposing ||
                            event.keyCode === 229 ||
                            composing.has(inputId)
                        )
                            return;
                        event.preventDefault();
                        void generate();
                    },
                    'onUpdate:modelValue': (nextValue: string) => {
                        if (nextValue === endpoint.value) return;
                        endpoint.value = nextValue;
                        resetSectionLookup();
                        changed();
                    },
                });
            return field(
                label,
                () => [
                    field(titleLabel, input),
                    ...(kind === 'from'
                        ? [sectionsInput(), sectionPicker()]
                        : []),
                ],
                {
                    isFieldset: true,
                    class: 'kanade-rev-copy-advanced-page-field',
                },
            );
        };
        const modeField = () =>
            field(
                messages.advancedMode,
                () =>
                    h(c.CdxToggleButtonGroup, {
                        modelValue: selection.mode,
                        buttons: [
                            {
                                value: 'translate',
                                label: messages.advancedTranslate,
                            },
                            {
                                value: 'copy',
                                label: messages.advancedCopy,
                            },
                        ],
                        'aria-label': messages.advancedMode,
                        'onUpdate:modelValue': (value: string | null) => {
                            if (value === 'translate' || value === 'copy') {
                                if (selection.mode === value) return;
                                selection.mode = value;
                                if (value === 'translate') {
                                    selection.sourceSummary = false;
                                }
                                changed(true);
                            }
                        },
                    }),
                { isFieldset: true },
            );
        const purposeField = () =>
            field(
                messages.advancedPurpose,
                () =>
                    purposes.map(({ value, label }) =>
                        h(
                            c.CdxRadio,
                            {
                                name: `${name}-purpose`,
                                modelValue: selection.notice
                                    ? 'notice'
                                    : selection.sourceSummary
                                      ? 'cut-summary'
                                      : 'summary',
                                inputValue: value,
                                'onUpdate:modelValue': (selected: string) => {
                                    if (
                                        selection.notice ===
                                            (selected === 'notice') &&
                                        selection.sourceSummary ===
                                            (selected === 'cut-summary')
                                    )
                                        return;
                                    selection.notice = selected === 'notice';
                                    selection.sourceSummary =
                                        selected === 'cut-summary';
                                    changed(true);
                                },
                            },
                            { default: () => label },
                        ),
                    ),
                {
                    isFieldset: true,
                    class: 'kanade-rev-copy-advanced-option-field',
                },
            );
        const checkbox = (key: 'partial' | 'modified', label: string) =>
            h(
                c.CdxCheckbox,
                {
                    modelValue: selection[key],
                    'onUpdate:modelValue': (value: boolean) => {
                        if (selection[key] === value) return;
                        selection[key] = value;
                        changed(true);
                    },
                },
                { default: () => label },
            );
        render(
            h(
                c.CdxDialog,
                {
                    class: 'kanade-rev-copy-advanced-dialog',
                    id: name,
                    open: opened,
                    title: messages.advancedTitle,
                    subtitle: messages.advancedDescription,
                    useCloseButton: true,
                    closeButtonLabel: messages.advancedClose,
                    defaultAction: { label: messages.advancedClose },
                    primaryAction: {
                        label: messages.advancedCopyWikitext,
                        actionType: 'progressive',
                        disabled: !output || generating || copying,
                    },
                    'onUpdate:open': (value: boolean) => {
                        if (!value) close();
                    },
                    onDefault: close,
                    onPrimary: () => void copy(),
                },
                {
                    default: () =>
                        h(
                            'form',
                            {
                                class: 'kanade-rev-copy-advanced-form',
                                tabindex: -1,
                                'aria-busy': generating,
                                onSubmit: (event: Event) => {
                                    event.preventDefault();
                                    void generate();
                                },
                            },
                            [
                                modeField(),
                                purposeField(),
                                pageInput('from'),
                                pageInput('to'),
                                field(
                                    messages.advancedOptions,
                                    () => [
                                        checkbox(
                                            'partial',
                                            translation
                                                ? messages.advancedPartialTranslation
                                                : messages.advancedPartialCopy,
                                        ),
                                        checkbox(
                                            'modified',
                                            messages.advancedModified,
                                        ),
                                    ],
                                    {
                                        isFieldset: true,
                                        class: 'kanade-rev-copy-advanced-option-field',
                                    },
                                ),
                                field(
                                    messages.advancedOutput,
                                    () =>
                                        h(
                                            'div',
                                            {
                                                class: 'kanade-rev-copy-advanced-output-control',
                                            },
                                            [
                                                h(
                                                    'pre',
                                                    {
                                                        class: 'kanade-rev-copy-advanced-preview',
                                                        style: {
                                                            '--kanade-rev-copy-preview-lines':
                                                                selection.notice
                                                                    ? '5'
                                                                    : '3',
                                                        },
                                                        role: 'textbox',
                                                        'aria-label':
                                                            messages.advancedOutput,
                                                        'aria-readonly':
                                                            'true',
                                                        'aria-multiline':
                                                            'true',
                                                        tabindex: 0,
                                                        dir: 'auto',
                                                        onKeydown:
                                                            selectPreviewText,
                                                    },
                                                    wrapPreview(h, output),
                                                ),
                                                h(
                                                    'div',
                                                    {
                                                        class: 'kanade-rev-copy-advanced-progress',
                                                        role: generating
                                                            ? 'progressbar'
                                                            : undefined,
                                                        'aria-label':
                                                            generating
                                                                ? messages.advancedGenerating
                                                                : undefined,
                                                    },
                                                    generating
                                                        ? h(c.CdxProgressBar, {
                                                              inline: true,
                                                              'aria-hidden': true,
                                                          })
                                                        : null,
                                                ),
                                            ],
                                        ),
                                    {
                                        class: 'kanade-rev-copy-advanced-output',
                                        'aria-busy': generating,
                                    },
                                    selection.notice
                                        ? messages.advancedNoticeHelp
                                        : selection.sourceSummary
                                          ? messages.advancedSourceSummaryHelp
                                          : messages.advancedSummaryHelp,
                                ),
                            ],
                        ),
                    ...(feedback
                        ? {
                              'footer-text': () =>
                                  h(
                                      c.CdxMessage,
                                      { type: feedbackType, inline: true },
                                      { default: () => feedback },
                                  ),
                          }
                        : {}),
                },
            ),
            mount,
        );
    }

    return {
        async open(sectionId) {
            if (disposed || opened) return;
            if (loading) return loading;
            const nextContext = sectionId ?? '';
            if (nextContext !== context) {
                context = nextContext;
                endpoints.from.value = sectionId ? `#${sectionId}` : '';
                endpoints.to.value = '';
                sourceSections = '';
                selection.mode = 'translate';
                selection.notice = false;
                selection.sourceSummary = false;
                selection.partial = false;
                selection.modified = false;
                invalidate();
            }
            opener =
                document.activeElement instanceof HTMLElement
                    ? document.activeElement
                    : undefined;
            loading = (async () => {
                try {
                    runtime ??= await options.loadRuntime();
                    if (disposed || (sectionId && !opener?.isConnected))
                        return;
                    if (!mount) {
                        mount = document.createElement('div');
                        mount.className = 'kanade-rev-copy-advanced-mount';
                        document.body.append(mount);
                        style = document.createElement('style');
                        style.textContent = styles;
                        document.head.append(style);
                    }
                    opened = true;
                    draw();
                    void generate();
                } catch {
                    if (!disposed) {
                        mw.notify(messages.advancedLoadFailed, {
                            type: 'error',
                        });
                    }
                }
            })();
            try {
                await loading;
            } finally {
                loading = undefined;
            }
        },
        dispose() {
            if (disposed) return;
            const restoreFocus = opened;
            disposed = true;
            opened = false;
            resetSectionLookup();
            composing.clear();
            generationAfterComposition = false;
            cancelScheduledGeneration();
            invalidate();
            if (runtime && mount) runtime.render(null, mount);
            mount?.remove();
            style?.remove();
            if (restoreFocus && opener?.isConnected) opener.focus();
        },
    };
}
