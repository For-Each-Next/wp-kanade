/**
 * @file src/source-editor/app/editor-integration.ts
 * Purpose: Attach formatting and reference actions without replacing MediaWiki's editor.
 * Contents: Host discovery, native-editor compatibility, launchers, and action disposal.
 */

import type { EditorServices } from './editor-contracts.ts';
import { msg } from '../i18n/index.ts';
import { createFormatterActions } from './formatter.ts';
import {
    FORMATTER_DIALOG_STYLES,
    type FormatterDialogTab,
} from '../features/formatter/dialog.ts';
import { getFormatterEditor } from '../platform/mediawiki/formatter-editor.ts';
import { mountHoverPreviews } from '../features/reference-previews/preview.ts';
import { createArticlePreviewRenderer } from '../platform/mediawiki/article-preview.ts';
import { createReferencePreviewRenderer } from '../platform/mediawiki/reference-preview.ts';
import { observeHoverSurface } from '../platform/mediawiki/edit-box/hover-surface.ts';
import { registerEditBoxHooks } from '../platform/mediawiki/edit-box/index.ts';
import { getNativeCodeMirrorDefault } from '../platform/mediawiki/edit-box/code-mirror-toggle.ts';
import { registerQuickAccessAction } from '#kanade-library/quick-access/registry.ts';
import { documentReady } from '#kanade-library/browser-startup/wiki-startup.ts';
import {
    findTextareaCodeMirror,
    observeTextareaCodeMirror,
} from '#kanade-library/mediawiki-edit-box/code-mirror.ts';

const TEXTAREA_ID = 'wpTextbox1';
const TOOL_ID = 'kanade-source-editor-panel';

/** Attaches Source Editor actions to the native MediaWiki source page. */
export async function startEditorIntegration(
    services: EditorServices,
): Promise<void> {
    await documentReady(document);
    if (!isWikitextSourcePage()) return;
    registerEditBoxHooks();
    await mw.loader.using([
        'mediawiki.api',
        'mediawiki.util',
        '@wikimedia/codex',
    ]);
    if (!document.getElementById('kanade-source-editor-panel-styles')) {
        const style = document.createElement('style');
        style.id = 'kanade-source-editor-panel-styles';
        style.textContent = FORMATTER_DIALOG_STYLES;
        document.head.append(style);
    }
    let quickAccessEditor: HTMLTextAreaElement | null = null;
    let quickAccessPage: unknown;
    let releaseQuickAccess: (() => void) | undefined;
    let releaseHoverPreviews: (() => void) | undefined;
    let referencePreviewsEnabled =
        services.loadSavedReferencePreviewsPreference?.() ?? false;
    const renderArticlePreview = createArticlePreviewRenderer();
    const formatter = createFormatterActions(
        services,
        getFormatterEditor,
        (enabled) => {
            if (referencePreviewsEnabled === enabled) return;
            referencePreviewsEnabled = enabled;
            refreshHoverPreviews();
        },
    );
    services.registerPanelOpener?.(formatter.open);

    function refreshHoverPreviews(): void {
        releaseHoverPreviews?.();
        releaseHoverPreviews = undefined;
        const textarea = quickAccessEditor;
        const page = quickAccessPage;
        if (!textarea || typeof page !== 'string') return;
        const renderReferencePreview = referencePreviewsEnabled
            ? createReferencePreviewRenderer(page)
            : undefined;
        releaseHoverPreviews = observeHoverSurface(textarea, (surface) =>
            mountHoverPreviews(
                surface,
                {
                    article: renderArticlePreview,
                    reference: renderReferencePreview,
                },
                () =>
                    isWikitextSourcePage() &&
                    document.getElementById(TEXTAREA_ID) === textarea &&
                    mw.config.get('wgPageName') === page,
            ),
        );
    }

    function refresh(): void {
        installTool(formatter.open);
        const candidate = document.getElementById(TEXTAREA_ID);
        const textarea =
            candidate instanceof HTMLTextAreaElement && isWikitextSourcePage()
                ? candidate
                : null;
        const pageName = mw.config.get('wgPageName');
        if (textarea === quickAccessEditor && pageName === quickAccessPage)
            return;
        releaseQuickAccess?.();
        releaseQuickAccess = undefined;
        quickAccessEditor = textarea;
        quickAccessPage = pageName;
        refreshHoverPreviews();
        if (!textarea) return;
        const releaseFormat = registerQuickAccessAction({
            id: 'source-editor',
            label: msg('tool.format'),
            title: msg('tool.formatDescription'),
            activate: () => formatter.format(),
        });
        const openReferences = services.openReferences;
        const releaseReferences = openReferences
            ? registerQuickAccessAction({
                  id: 'source-editor-references',
                  label: msg('dialog.referencesTab'),
                  title: msg('dialog.manageReferences'),
                  activate: () => openReferences(),
              })
            : undefined;
        const releaseCodeMirror = installCodeMirrorShortcut(
            textarea,
            services,
        );
        releaseQuickAccess = () => {
            releaseFormat();
            releaseReferences?.();
            releaseCodeMirror();
        };
    }
    refresh();
    mw.hook('wikipage.content').add(refresh);
    mw.hook('ve.wikitextInteractive').add(refresh);
    window.addEventListener('pagehide', function dispose(event) {
        if (event.persisted) return;
        releaseHoverPreviews?.();
        releaseQuickAccess?.();
        mw.hook('wikipage.content').remove(refresh);
        mw.hook('ve.wikitextInteractive').remove(refresh);
        window.removeEventListener('pagehide', dispose);
    });
}

function installCodeMirrorShortcut(
    textarea: HTMLTextAreaElement,
    services: EditorServices,
): () => void {
    const pageName = mw.config.get('wgPageName');
    const nativeStartupExpected = getNativeCodeMirrorDefault();
    let preference = services.loadSavedCodeMirrorPreference?.();
    let releaseAction: (() => void) | undefined;
    let observedEditor: ReturnType<typeof findTextareaCodeMirror>;
    let observedEnabled: boolean | undefined;
    let editorChange = 0;
    let switching = false;
    let disposed = false;
    const isCurrent = (): boolean =>
        !disposed &&
        isWikitextSourcePage() &&
        document.getElementById(TEXTAREA_ID) === textarea &&
        mw.config.get('wgPageName') === pageName;
    const canSwitch = (): boolean => {
        if (!isCurrent()) return false;
        const editor = getFormatterEditor(textarea);
        return editor.isAttached() && !editor.isComposing();
    };

    async function switchCodeMirror(
        enabled: boolean,
        focusEditor = false,
    ): Promise<void> {
        if (switching || !canSwitch()) return;
        const codeMirror = getFormatterEditor(textarea).getCodeMirrorToggle();
        if (!codeMirror || codeMirror.isEnabled() === enabled) return;
        switching = true;
        refresh();
        try {
            await codeMirror.setEnabled(enabled, canSwitch, focusEditor);
        } catch (error) {
            if (!isCurrent()) return;
            services.logger.error('switch-editor.failed', { error });
            services.notify({
                key: 'switch-editor-failed',
                message: msg('feedback.switchEditorFailed'),
                type: 'error',
            });
        } finally {
            switching = false;
            refresh();
        }
    }

    function refresh(): void {
        if (!isCurrent()) return;
        const editor = getFormatterEditor(textarea);
        const codeMirror = editor.isAttached()
            ? editor.getCodeMirrorToggle()
            : undefined;
        const nativeEditor = findTextareaCodeMirror(textarea);
        const enabled = codeMirror?.isEnabled();
        // The native toggle and ready hooks can report the same startup state.
        if (nativeEditor !== observedEditor || enabled !== observedEnabled) {
            observedEditor = nativeEditor;
            observedEnabled = enabled;
            editorChange++;
        }
        if (!codeMirror) {
            releaseAction?.();
            releaseAction = undefined;
            return;
        }
        releaseAction = registerQuickAccessAction({
            id: 'source-editor-codemirror',
            label: msg(
                enabled
                    ? 'dialog.disableCodeMirror'
                    : 'dialog.enableCodeMirror',
            ),
            disabled: switching,
            activate: () => {
                preference = undefined;
                editorChange++;
                return switchCodeMirror(!codeMirror.isEnabled(), true);
            },
        });
        if (preference === undefined || switching) return;
        if (nativeStartupExpected && !nativeEditor) return;
        const saved = preference;
        preference = undefined;
        const currentChange = editorChange;
        // Let MediaWiki finish initializing before changing its editor.
        queueMicrotask(() => {
            if (editorChange === currentChange) void switchCodeMirror(saved);
        });
    }

    const unobserve = observeTextareaCodeMirror(textarea, refresh);
    refresh();
    return () => {
        disposed = true;
        unobserve();
        releaseAction?.();
    };
}

function installTool(
    openFormatter: (initialTab?: FormatterDialogTab) => Promise<void>,
): void {
    if (document.getElementById(TOOL_ID) || !isWikitextSourcePage()) return;
    const add = (portlet: string): HTMLElement | null =>
        mw.util.addPortletLink(
            portlet,
            '#',
            msg('tool.name'),
            TOOL_ID,
            msg('tool.description'),
        );
    const item = add('p-cactions') ?? add('p-tb');
    const link = item?.matches('a') ? item : item?.querySelector('a');
    link?.addEventListener('click', (event) => {
        event.preventDefault();
        void openFormatter();
    });
}

function isWikitextSourcePage(): boolean {
    return (
        mw.config.get('wgPageContentModel') === 'wikitext' &&
        ['edit', 'submit'].includes(String(mw.config.get('wgAction')))
    );
}
