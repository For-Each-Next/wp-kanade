/**
 * @file src/source-editor/app/main.ts
 * Purpose: Compose Source Editor editing, reference workflows, and the control panel.
 *
 * Contents: Shared startup, active-editor access, and reference navigation.
 */

import { createEditorServices } from './editor-services.ts';
import { startEditorIntegration } from './editor-integration.ts';
import { createReferenceManagement } from './reference-management.ts';
import type { FormatterSettings } from '../domain/formatter-settings.ts';
import { getEditBox } from '../platform/mediawiki/edit-box/index.ts';
import { initializeSourceEditorI18n, msg } from '../i18n/index.ts';
import { createFormatterSettingsStore } from '../platform/browser/formatter-settings.ts';
import {
    getDatabaseName,
    isSectionEditing,
} from '../platform/mediawiki/editor-context.ts';
import { createWikiNamespaceResolver } from '../platform/mediawiki/namespaces.ts';
import { createMediaWikiActionNotifier } from '#kanade-library/mediawiki-runtime/notifications.ts';
import { lookupRedirects } from '../platform/mediawiki/redirects.ts';
import { getCurrentContentLanguage } from '../platform/wiki-policy.ts';
import { createLogger } from '#kanade-library/logging/logger.ts';
import { resolveSourceEditorOptions } from '../domain/runtime-options.ts';
import { isToolEnabled } from '#kanade-library/browser-startup/selection.ts';
import {
    getWikiPage,
    startOnWiki,
} from '#kanade-library/browser-startup/wiki-startup.ts';

/** Starts the editor and binds every references entry to the same active source. */
export function start(): Promise<void> {
    if (!isToolEnabled('source-editor', window.location.search))
        return Promise.resolve();
    const page = getWikiPage(window);
    return page
        ? startOnWiki(window, page, 'source-editor', initialize)
        : Promise.resolve();
}

async function initialize(): Promise<void> {
    initializeSourceEditorI18n();
    const runtimeOptions = resolveSourceEditorOptions(
        window.sourceEditorConfig,
    );
    const logger = createLogger('source-editor', {
        level: runtimeOptions.logLevel,
    });
    const notify = createMediaWikiActionNotifier('source-editor');
    let openPanel:
        | ((initialTab?: 'formatting' | 'references') => Promise<void>)
        | undefined;
    const references = createReferenceManagement(logger, notify, async () => {
        await openPanel?.('references');
    });
    async function manageReferences(
        settings?: FormatterSettings,
    ): Promise<void> {
        const editor = getEditBox();
        if (editor == null) {
            mw.notify(msg('feedback.noEditor'), {
                type: 'warn',
                tag: 'source-editor',
            });
            return;
        }
        try {
            const citations = (settings ?? services.loadFormatterSettings())
                .citationFormatting;
            await references.open(editor, {
                citationLayout: citations.layout,
                referenceStyle: citations.compactReferences ? 'r' : 'ref',
                sectionEditing: isSectionEditing(),
                separateReferenceDefinitions:
                    citations.separateReferenceDefinitions,
                formatScriptTitles: citations.formatScriptTitles,
                scriptTitleMode: citations.scriptTitleMode,
            });
        } catch (error) {
            mw.notify(msg('feedback.openFailed'), {
                type: 'error',
                tag: 'source-editor',
            });
            throw error;
        }
    }
    const mediaWikiLogger = logger.child('mediawiki');
    const databaseName = getDatabaseName();
    const namespaces = createWikiNamespaceResolver(
        databaseName,
        mediaWikiLogger.child('namespaces'),
    );
    const services = createEditorServices({
        databaseName,
        isSectionEditing,
        logger: mediaWikiLogger,
        uiLogger: logger.child('ui'),
        notify,
        namespaces: {
            load: () => namespaces.load(new mw.Api()),
        },
        settings: createFormatterSettingsStore(),
        lookupRedirects: (titles) => lookupRedirects(new mw.Api(), titles),
    });
    await startEditorIntegration({
        ...services,
        contentLanguage: getCurrentContentLanguage(),
        openReferences: manageReferences,
        loadCitationFormattingContext: references.loadFormattingContext,
        registerPanelOpener(opener) {
            openPanel = opener;
        },
    });
    // VisualEditor's source mode has no native textarea for formatter actions.
    mw.hook('ve.wikitextInteractive').add(() => {
        void mw.loader
            .using(['mediawiki.util'])
            .then(() => {
                if (
                    document.getElementById('kanade-source-editor-panel') ||
                    !getEditBox()
                )
                    return;
                const item =
                    mw.util.addPortletLink(
                        'p-cactions',
                        '#',
                        msg('tool.name'),
                        'kanade-source-editor-panel',
                        msg('tool.description'),
                    ) ??
                    mw.util.addPortletLink(
                        'p-tb',
                        '#',
                        msg('tool.name'),
                        'kanade-source-editor-panel',
                        msg('tool.description'),
                    );
                const link = item?.matches('a')
                    ? item
                    : item?.querySelector('a');
                link?.addEventListener('click', (event) => {
                    event.preventDefault();
                    void manageReferences().catch(() => undefined);
                });
            })
            .catch((error: unknown) => {
                console.error(
                    '[Source Editor] Source-mode launcher failed',
                    error,
                );
                mw.notify(msg('feedback.openFailed'), {
                    type: 'error',
                    tag: 'source-editor',
                });
            });
    });
}
