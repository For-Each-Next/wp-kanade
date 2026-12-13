/**
 * @file src/wpvg-assessor/app/interface.ts
 * Purpose: Mounts the assessor UI in supported MediaWiki pages.
 *
 * Contents: Host startup, page actions, asynchronous dialog loading, and scoped mounts.
 */

import { consumeAssessorLauncher } from '../platform/browser/source-links.ts';
import { loadHostModules } from '#kanade-library/mediawiki-runtime/modules.ts';

import type { PageAssessorRuntime } from './contracts/dialog.ts';
import type { CategoryAssessmentMode } from './contracts/category.ts';
import { ASSESSMENT_CATEGORY_NAMES } from '../domain/project-config.ts';
import {
    ASSESSMENT_DIALOG_STYLES,
    createAssessmentDialogComponent,
} from '../features/assessment/dialogs/assessment-dialog.ts';
import * as Comparison from '../features/assessment/components/wikitext-comparison.ts';
import {
    LOADING_DIALOG_STYLES,
    createLoadingDialogComponent,
} from '../features/assessment/dialogs/loading-dialog.ts';
import {
    type ResourceLoaderRequire,
    type VueModule,
} from '../features/assessment/codex.ts';
import { mountAssessorDialog } from '../features/assessment/dialog-mount.ts';
import { msg } from '../i18n/index.ts';
import {
    CATEGORY_DIALOG_STYLES,
    createCategoryDialogComponent,
} from '../features/assessment/dialogs/category-dialog.ts';
import {
    ARCHIVE_DIALOG_STYLES,
    createArchiveDialogComponent,
} from '../features/archive/dialogs/archive-dialog.ts';

const STYLE_ID = 'kanade-wpvg-assessor-styles';
const LAUNCHER_ID = 'wp-kanade-wpvg-assessor-launcher';

let activeAssessmentRestore: (() => void) | null = null;
let activeDialogCleanup: (() => void) | null = null;
let dialogGeneration = 0;
type PageRuntime = PageAssessorRuntime & { wiki: typeof mw; page: Window };
let runtime: PageRuntime | null = null;
let dialogTrigger: HTMLElement | null = null;

/**
 * Starts the dialog UI with composed workflow dependencies.
 */
export async function startPageAssessor(
    dependencies: PageAssessorRuntime,
    wiki: typeof mw,
    page: Window,
): Promise<boolean> {
    if (runtime != null) return true;

    const owner = { ...dependencies, wiki, page };
    runtime = owner;
    let initialized = false;
    try {
        initialized = await initializePageAssessorRuntime(
            dependencies,
            () =>
                loadHostModules(wiki.loader, [
                    'mediawiki.api',
                    'mediawiki.Title',
                    'mediawiki.util',
                ]),
            init,
        );
        return initialized;
    } finally {
        if (!initialized && runtime === owner) runtime = null;
    }
}

/** Reports ResourceLoader or initialization failures during startup. */
export async function initializePageAssessorRuntime(
    feedback: Pick<PageAssessorRuntime, 'logger' | 'notify'>,
    loadDependencies: () => PromiseLike<unknown> | unknown,
    initialize: () => void,
): Promise<boolean> {
    try {
        await loadDependencies();
        initialize();
        return true;
    } catch (error) {
        feedback.logger.error('initialize.failed', { error });
        feedback.notify({
            key: 'initialize-failed',
            message: msg('tool.startFailed', {
                error: getErrorMessage(error),
            }),
            type: 'error',
        });
        return false;
    }
}

/**
 * Mounts the page action after MediaWiki is ready.
 */
function init(): void {
    const { wiki, page, logger } = getRuntime();
    const dbName = wiki.config.get('wgDBname');
    const namespaceNumber = wiki.config.get('wgNamespaceNumber');

    logger.debug('initialize.started', {
        dbName,
        namespaceNumber,
    });
    if (dbName !== 'zhwiki' || namespaceNumber < 0) {
        logger.debug('initialize.skipped');
        return;
    }

    installDialogStyles();
    addPageActionLink();
    if (consumeAssessorLauncher(page)) {
        openPageDialog();
    }
}

function addPageActionLink(): void {
    const { wiki, logger } = getRuntime();
    logger.debug('page-action-link.install.started');
    const categoryMode = getCategoryMode();
    const label = msg(
        isNewPageList()
            ? 'tool.archiveName'
            : categoryMode === 'importance'
              ? 'tool.batchImportanceName'
              : categoryMode === 'class'
                ? 'tool.batchName'
                : 'tool.name',
    );
    const link = wiki.util.addPortletLink(
        'p-cactions',
        '#',
        label,
        LAUNCHER_ID,
    );
    if (!link) return;
    const anchor = link.querySelector('a');
    if (!anchor) return;
    anchor.addEventListener('click', handlePageActionClick);
}

function handlePageActionClick(event: Event): void {
    event.preventDefault();
    dialogTrigger =
        event.currentTarget instanceof window.HTMLElement
            ? event.currentTarget
            : null;
    getRuntime().logger.info('page-action-link.activated');
    openPageDialog();
}

function openPageDialog(): void {
    if (activeAssessmentRestore != null) {
        activeAssessmentRestore();
        return;
    }
    const categoryMode = getCategoryMode();
    (isNewPageList()
        ? openArchiveDialog()
        : categoryMode != null
          ? openCategoryDialog(categoryMode)
          : openDialog()
    ).catch(handleOpenDialogError);
}

function isNewPageList(): boolean {
    const { wiki } = getRuntime();
    if (wiki.config.get('wgNamespaceNumber') !== 102) return false;
    const title = wiki.Title.newFromText(wiki.config.get('wgPageName'));
    return (
        title != null &&
        ['电子游戏/新进条目', '電子遊戲/新進條目'].includes(
            title.getMainText(),
        )
    );
}

async function openArchiveDialog(): Promise<void> {
    const generation = ++dialogGeneration;
    const assessorRuntime = getRuntime();
    const workflow = assessorRuntime.archiveNewPages;
    if (workflow == null)
        throw new Error('New-page archiving is unavailable.');
    const require = await loadVueAndCodex();
    if (generation !== dialogGeneration) return;
    activeDialogCleanup?.();
    mountDialog(require, (Vue, onClose) =>
        createArchiveDialogComponent(Vue, {
            api: assessorRuntime.createDialogPageContext().api,
            runtime: assessorRuntime,
            workflow,
            onClose,
        }),
    );
}

function getCategoryMode(): CategoryAssessmentMode | undefined {
    const { wiki } = getRuntime();
    if (wiki.config.get('wgNamespaceNumber') !== 14) return undefined;
    const name = wiki.Title.newFromText(
        wiki.config.get('wgPageName'),
    )?.getMainText();
    return (['class', 'importance'] as const).find((mode) =>
        ASSESSMENT_CATEGORY_NAMES[mode].some((category) => category === name),
    );
}

async function openCategoryDialog(
    mode: CategoryAssessmentMode,
): Promise<void> {
    const generation = ++dialogGeneration;
    const assessorRuntime = getRuntime();
    const workflow = assessorRuntime.categoryAssessment;
    if (workflow == null) {
        throw new Error('Category assessment is unavailable.');
    }
    const sessionPromise = workflow.open(
        assessorRuntime.createDialogPageContext().api,
        mode,
    );
    void sessionPromise.catch(() => undefined);
    function releasePendingSession(): void {
        void sessionPromise
            .then(
                (session) => session.dispose(),
                () => undefined,
            )
            .catch((error: unknown) => {
                assessorRuntime.logger.warn(
                    'category.session.dispose.failed',
                    {
                        error,
                    },
                );
            });
    }
    let require: ResourceLoaderRequire;
    try {
        require = await loadVueAndCodex();
        if (generation !== dialogGeneration) {
            releasePendingSession();
            return;
        }
        activeDialogCleanup?.();
        await mountLoadingDialog(require);
    } catch (error) {
        releasePendingSession();
        throw error;
    }
    let session: Awaited<ReturnType<typeof workflow.open>>;
    try {
        session = await sessionPromise;
    } catch (error) {
        if (generation !== dialogGeneration) return;
        activeDialogCleanup?.();
        throw error;
    }
    if (generation !== dialogGeneration) {
        session.dispose();
        return;
    }
    try {
        activeDialogCleanup?.();
    } catch (error) {
        releasePendingSession();
        throw error;
    }
    mountDialog(
        require,
        (Vue, onClose) =>
            createCategoryDialogComponent(Vue, {
                runtime: assessorRuntime,
                session,
                mode,
                onClose,
            }),
        () => session.dispose(),
    );
}

function handleOpenDialogError(error: unknown): void {
    const assessorRuntime = getRuntime();
    assessorRuntime.logger.error('dialog.open.failed', { error });
    assessorRuntime.notify({
        key: 'dialog-open-failed',
        message: msg('tool.openFailed', { error: getErrorMessage(error) }),
        type: 'error',
    });
}

async function openDialog(): Promise<void> {
    const generation = ++dialogGeneration;
    const assessorRuntime = getRuntime();

    assessorRuntime.logger.info('dialog.open.started');
    const statePromise = loadDialogStateForCurrentPage(assessorRuntime);
    // Observe early failures while ResourceLoader is still preparing the UI.
    // The original promise is awaited below so the normal failure UI still runs.
    void statePromise.catch(function observeEarlyStateFailure() {
        return undefined;
    });
    const require = await loadVueAndCodex();
    if (generation !== dialogGeneration) {
        return;
    }

    activeDialogCleanup?.();
    await mountLoadingDialog(require);
    let state: Awaited<ReturnType<PageAssessorRuntime['loadDialogState']>>;
    try {
        state = await statePromise;
    } catch (error) {
        if (generation !== dialogGeneration) {
            return;
        }
        activeDialogCleanup?.();
        throw error;
    }
    if (generation !== dialogGeneration) {
        return;
    }
    activeDialogCleanup?.();
    mountAssessmentDialog(require, state, assessorRuntime);
    assessorRuntime.logger.info('dialog.open.completed');
}

/** Loads state with browser values supplied by the composition root. */
function loadDialogStateForCurrentPage(
    assessorRuntime: Pick<
        PageAssessorRuntime,
        'createDialogPageContext' | 'loadDialogState'
    >,
): ReturnType<PageAssessorRuntime['loadDialogState']> {
    const { api, pageName, title } = assessorRuntime.createDialogPageContext();

    if (title == null) {
        throw new Error(`Unable to resolve the current page: ${pageName}`);
    }
    return assessorRuntime.loadDialogState(api, title);
}

async function loadVueAndCodex(): Promise<ResourceLoaderRequire> {
    return (await loadHostModules(getRuntime().wiki.loader, [
        'vue',
        '@wikimedia/codex',
        'mediawiki.diff.styles',
    ])) as ResourceLoaderRequire;
}

async function mountLoadingDialog(
    require: ResourceLoaderRequire,
): Promise<void> {
    const cleanup = mountDialog(require, (Vue, close) =>
        createLoadingDialogComponent(Vue, () => {
            dialogGeneration += 1;
            close();
        }),
    );
    // Codex needs its backdrop in place after the initial Vue update.
    try {
        await require('vue').nextTick();
    } catch (error) {
        cleanup();
        throw error;
    }
}

function mountAssessmentDialog(
    require: ResourceLoaderRequire,
    state: Awaited<ReturnType<PageAssessorRuntime['loadDialogState']>>,
    assessorRuntime: PageAssessorRuntime,
): void {
    mountDialog(require, (Vue, onClose) =>
        createAssessmentDialogComponent(Vue, {
            onClose,
            onSaved: refreshPage,
            registerRestore(handler) {
                activeAssessmentRestore = handler;
            },
            runtime: assessorRuntime,
            state,
        }),
    );
}

function mountDialog(
    require: ResourceLoaderRequire,
    createComponent: (Vue: VueModule, close: () => void) => unknown,
    onDispose?: () => void,
): () => void {
    let disposed = false;
    const cleanup = mountAssessorDialog({
        require,
        createComponent,
        onClose: restoreLauncherFocus,
        onDispose() {
            disposed = true;
            activeDialogCleanup = null;
            onDispose?.();
        },
    });
    if (!disposed) activeDialogCleanup = cleanup;
    return cleanup;
}

function refreshPage(): void {
    location.reload();
}

function restoreLauncherFocus(): void {
    if (dialogTrigger?.isConnected) {
        dialogTrigger.focus();
        return;
    }
    document.querySelector<HTMLElement>(`#${LAUNCHER_ID} a`)?.focus();
}

function installDialogStyles(): void {
    if (document.getElementById(STYLE_ID) != null) {
        getRuntime().logger.debug('styles.install.skipped');
        return;
    }

    const style = document.createElement('style');

    style.id = STYLE_ID;
    style.textContent = [
        ASSESSMENT_DIALOG_STYLES,
        LOADING_DIALOG_STYLES,
        Comparison.WIKITEXT_COMPARISON_STYLES,
        CATEGORY_DIALOG_STYLES,
        ARCHIVE_DIALOG_STYLES,
    ].join('\n');
    document.head.append(style);
    getRuntime().logger.debug('styles.install.completed');
}

function getRuntime(): PageRuntime {
    if (runtime == null) {
        throw new Error('Page assessor UI has not been composed.');
    }
    return runtime;
}

function getErrorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}
