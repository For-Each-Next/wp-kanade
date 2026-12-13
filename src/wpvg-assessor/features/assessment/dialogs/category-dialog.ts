/**
 * @file src/wpvg-assessor/features/assessment/dialogs/category-dialog.ts
 * Purpose: Sequential article reading with background saves and later failure recovery.
 *
 * Contents: Article previews, class and importance actions, and session lifecycle.
 */

import type {
    CategoryAssessmentMode,
    CategoryAssessmentPage,
    CategoryAssessmentSession,
    CategoryArticleStyles,
} from '../../../app/contracts/category.ts';
import type { PageAssessorRuntime } from '../../../app/contracts/dialog.ts';
import type { AssessmentSaveReview } from '../../../app/contracts/assessment.ts';
import { escapePreviewHtml } from '../../../domain/article-preview-html.ts';
import {
    getTalkPageTopSection,
    previewTalkPageTopSection,
    updateVideoGamesImportance,
} from '../../../domain/assessment.ts';
import projectConfig from '../../../domain/project-config.ts';
import {
    RATED_IMPORTANCE_VALUES,
    type RatedAssessmentImportance,
} from '../../../domain/types.ts';
import { interfaceLocale, msg } from '../../../i18n/index.ts';
import type { VueModule } from '../codex.ts';
import { buildEditSummary } from '../assessment-summary.ts';
import { IMPORTANCE_OPTIONS } from '../assessment-options.ts';

const CATEGORY_DIALOG_TEMPLATE =
    typeof __WPVG_ASSESSOR_CATEGORY_DIALOG_TEMPLATE__ === 'undefined'
        ? ''
        : __WPVG_ASSESSOR_CATEGORY_DIALOG_TEMPLATE__;

export const CATEGORY_DIALOG_STYLES =
    typeof __WPVG_ASSESSOR_CATEGORY_DIALOG_STYLES__ === 'undefined'
        ? ''
        : __WPVG_ASSESSOR_CATEGORY_DIALOG_STYLES__;

const ARTICLE_PREVIEW_STYLES =
    typeof __WPVG_ASSESSOR_ARTICLE_PREVIEW_STYLES__ === 'undefined'
        ? ''
        : __WPVG_ASSESSOR_ARTICLE_PREVIEW_STYLES__;

const CLASS_GROUPS = [
    ['Stub', 'Start', 'D', 'C', 'B'],
    ['SL', 'List', 'CL', 'BL'],
    ['Unassessed'],
] as const;

const ARTICLE_FRAME_WIDTH = '960px';

interface ArticleDocument {
    html: string;
    hasContents: boolean;
}

interface CategoryDialogOptions {
    runtime: Pick<PageAssessorRuntime, 'getArticlePreviewStyles' | 'logger'>;
    session: CategoryAssessmentSession;
    mode: CategoryAssessmentMode;
    onClose(): void;
}

export function createCategoryDialogComponent(
    Vue: VueModule,
    options: CategoryDialogOptions,
): unknown {
    return Vue.defineComponent({
        name: 'VgCategoryAssessmentDialog',
        setup: () => createCategoryDialogBindings(Vue, options),
        template: CATEGORY_DIALOG_TEMPLATE,
    });
}

/** Captures each reviewed save before moving to the next article. */
export function createCategoryDialogBindings(
    Vue: VueModule,
    options: CategoryDialogOptions,
) {
    const { runtime, session, mode } = options;
    const isImportanceBatch = mode === 'importance';
    const batchOpen = Vue.ref(true);
    const batchBusy = Vue.ref(false);
    const batchError = Vue.ref('');
    const batchArticle = Vue.ref<CategoryAssessmentPage | null>(null);
    const batchPreview = Vue.ref('');
    const batchSummary = Vue.ref('');
    const batchImportance = Vue.ref<RatedAssessmentImportance | null>(null);
    const batchDocument = Vue.ref<ArticleDocument | null>(null);
    const batchFinished = Vue.ref(false);
    const batchPendingSaves = Vue.ref(session.pendingSaveCount());
    let active = true;
    let generation = 0;
    let loadedArticle = false;
    let unsubscribe: (() => void) | undefined;

    function release(): void {
        if (!active) return;
        active = false;
        generation += 1;
        unsubscribe?.();
        unsubscribe = undefined;
        session.dispose();
        batchDocument.value = null;
    }
    Vue.onUnmounted(release);

    function displayArticle(article: CategoryAssessmentPage | null): void {
        batchArticle.value = article;
        batchImportance.value = null;
        if (article == null) {
            batchFinished.value = loadedArticle;
            batchDocument.value = null;
            return;
        }
        loadedArticle = true;
        batchFinished.value = false;
        const { state, review, importance } = article;
        if (review != null) {
            batchPreview.value = review.previewText;
            batchSummary.value = review.summary;
            batchImportance.value = review.importance ?? null;
        } else if (isImportanceBatch) {
            batchPreview.value = getTalkPageTopSection(state.page.text);
            batchSummary.value = '';
            if (importance?.suggestion != null) {
                applyBatchImportance(
                    article,
                    importance.suggestion.importance,
                );
            }
        } else {
            batchPreview.value = previewTalkPageTopSection(
                state.page.text,
                state.assessment,
                projectConfig,
            );
            batchSummary.value = buildEditSummary(
                state.assessment,
                undefined,
                state.page.text,
            );
        }
        batchError.value =
            article.saveError == null
                ? ''
                : msg('batch.saveFailed', { error: article.saveError });
        batchDocument.value = createArticleDocument(
            article.articleHtml,
            state.subjectTitle,
            runtime.getArticlePreviewStyles?.() ?? { styles: '', origin: '' },
        );
    }

    function resumeFailedArticles(): void {
        if (
            active &&
            !batchBusy.value &&
            batchArticle.value == null &&
            session.hasFailedPages()
        ) {
            void navigate(() => session.current());
        }
    }

    function onSessionChange(): void {
        if (!active) return;
        batchPendingSaves.value = session.pendingSaveCount();
        resumeFailedArticles();
    }

    async function navigate(
        load: () => Promise<CategoryAssessmentPage | null>,
    ): Promise<void> {
        if (!active || batchBusy.value) return;
        const request = ++generation;
        batchBusy.value = true;
        batchError.value = '';
        // A failed or pending next page must not leave the previous actions active.
        batchArticle.value = null;
        batchDocument.value = null;
        try {
            const article = await load();
            if (!active || request !== generation) return;
            displayArticle(article);
        } catch (error) {
            if (!active || request !== generation) return;
            runtime.logger.error('category.article.failed', { error });
            batchError.value =
                error instanceof Error ? error.message : String(error);
        } finally {
            if (active && request === generation) {
                batchBusy.value = false;
                // A save may have failed while the next article was loading.
                if (!batchError.value) resumeFailedArticles();
            }
        }
    }

    function setBatchClass(value: string): void {
        const article = batchArticle.value;
        if (article == null) return;
        const state = article.state;
        state.assessment.className = value;
        batchPreview.value = previewTalkPageTopSection(
            batchPreview.value,
            state.assessment,
            projectConfig,
        );
        state.previewDirty = true;
        if (!state.summaryDirty) {
            batchSummary.value = buildEditSummary(
                state.assessment,
                undefined,
                state.page.text,
            );
        }
    }

    function setBatchSummary(value: string): void {
        if (!active || batchBusy.value || batchArticle.value == null) return;
        batchSummary.value = value;
        batchArticle.value.state.summaryDirty = true;
    }

    function applyBatchImportance(
        article: CategoryAssessmentPage,
        value: RatedAssessmentImportance,
    ): void {
        const { state } = article;
        const text = updateVideoGamesImportance(
            state.page.text,
            value,
            projectConfig,
        );
        if (text == null) return;
        batchImportance.value = value;
        batchPreview.value = getTalkPageTopSection(text);
        if (!state.summaryDirty) {
            batchSummary.value = buildEditSummary(
                { ...state.assessment, importance: value },
                undefined,
                state.page.text,
            );
        }
    }

    function onBatchImportanceChange(value: unknown): void {
        const article = batchArticle.value;
        if (!active || batchBusy.value || !article?.importance?.editable)
            return;
        const rating = RATED_IMPORTANCE_VALUES.find(
            (option) => option === value,
        );
        if (rating != null) applyBatchImportance(article, rating);
    }

    async function onBatchImportanceSave(): Promise<void> {
        const article = batchArticle.value;
        const rating = batchImportance.value;
        if (
            !active ||
            batchBusy.value ||
            !article?.importance?.editable ||
            rating == null
        )
            return;
        await saveBatchReview(article, rating);
    }

    async function onBatchAction(value: unknown): Promise<void> {
        const article = batchArticle.value;
        if (!active || batchBusy.value || article == null) return;
        if (value === 'Skip') {
            await navigate(() => session.next());
            return;
        }
        if (
            isImportanceBatch ||
            typeof value !== 'string' ||
            !CLASS_GROUPS.some((group) =>
                (group as readonly string[]).includes(value),
            )
        )
            return;
        setBatchClass(value);
        await saveBatchReview(article);
    }

    async function saveBatchReview(
        article: CategoryAssessmentPage,
        importance?: RatedAssessmentImportance,
    ): Promise<void> {
        const review: AssessmentSaveReview = {
            previewText: batchPreview.value,
            summary: batchSummary.value.trim(),
            ...(importance == null ? {} : { importance }),
        };
        try {
            session.save(article, review);
        } catch (error) {
            runtime.logger.error('category.save.capture.failed', { error });
            batchError.value =
                error instanceof Error ? error.message : String(error);
            return;
        }
        await navigate(() => session.next());
    }

    function onBatchCancel(): void {
        if (!active) return;
        batchOpen.value = false;
        release();
        queueMicrotask(options.onClose);
    }

    Vue.onMounted(() => {
        unsubscribe = session.subscribe(onSessionChange);
        onSessionChange();
        void navigate(() => session.current());
    });

    return {
        interfaceLocale,
        msg,
        isImportanceBatch,
        batchOpen,
        batchBusy,
        batchError,
        batchArticle,
        batchPreview,
        batchSummary,
        batchImportance,
        batchImportanceButtons: IMPORTANCE_OPTIONS.flatMap(
            ({ label, value }) => (value === '' ? [] : [{ label, value }]),
        ),
        batchEnglishSource: Vue.computed(() => {
            const suggestion = batchArticle.value?.importance?.suggestion;
            if (suggestion == null) return null;
            const importance =
                IMPORTANCE_OPTIONS.find(
                    ({ value }) => value === suggestion.importance,
                )?.label ?? suggestion.importance;
            return {
                url: `https://en.wikipedia.org/wiki/${encodeURIComponent(suggestion.title.replace(/ /gu, '_'))}`,
                label: msg('batch.englishSuggestion', { importance }),
            };
        }),
        batchDocument,
        articleFrameWidth: ARTICLE_FRAME_WIDTH,
        batchFinished,
        batchPendingSaves,
        batchButtonGroups: CLASS_GROUPS.map((group, index) => [
            ...group.map((value) => ({ value, label: value })),
            ...(index === 2
                ? [{ value: 'Skip', label: msg('batch.skip') }]
                : []),
        ]),
        batchArticleLabel: Vue.computed(() =>
            batchArticle.value == null
                ? ''
                : msg('batch.articlePosition', {
                      position: batchArticle.value.position,
                      title: batchArticle.value.state.subjectTitle,
                  }),
        ),
        setBatchSummary,
        onBatchAction,
        onBatchImportanceChange,
        onBatchImportanceSave,
        onBatchCancel,
        onBatchRetry: () => navigate(() => session.current()),
        onBatchOpenChange(value: boolean) {
            if (!value) onBatchCancel();
        },
    };
}

/** Parsed article markup is contained in an opaque, script-free reading frame. */
function createArticleDocument(
    html: string,
    title: string,
    articleStyles: CategoryArticleStyles,
): ArticleDocument {
    const links: string[] = [];
    let hasArticleRoot = false;
    if (typeof document !== 'undefined') {
        const parsed = document.createElement('template');
        parsed.innerHTML = html;
        hasArticleRoot = Array.from(parsed.content.children).some((element) =>
            element.classList.contains('mw-parser-output'),
        );
        for (const heading of parsed.content.querySelectorAll(
            'h2, h3, h4, h5, h6',
        )) {
            const headline = heading.querySelector('.mw-headline') ?? heading;
            const id = headline.id || heading.id;
            const label = headline.textContent?.trim();
            if (!id || !label) continue;
            const indent = (Number(heading.tagName.slice(1)) - 2) * 0.75;
            links.push(
                `<li style="margin-inline-start:${indent}rem"><a href="about:srcdoc#${encodeURIComponent(id)}">${escapePreviewHtml(label)}</a></li>`,
            );
        }
    }
    const hasContents = links.length > 0;
    const contentsLabel = escapePreviewHtml(msg('batch.contents'));
    // Same-document links stay inside the opaque, script-free frame.
    const contents = hasContents
        ? `<nav class="kanade-wpvg-assessor-category-contents" aria-label="${contentsLabel}">` +
          `<strong>${contentsLabel}</strong>` +
          `<ul><li><a href="about:srcdoc#content">${escapePreviewHtml(msg('batch.articleTop'))}</a></li>${links.join('')}</ul>` +
          '</nav>'
        : '';
    const articleMarkup = hasArticleRoot
        ? html
        : `<div class="mw-parser-output">${html}</div>`;

    const policy =
        "default-src 'none'; img-src https://upload.wikimedia.org https://thumb.wikimedia.org data:; " +
        `style-src 'unsafe-inline' ${escapePreviewHtml(articleStyles.origin)}; base-uri 'none'; form-action 'none'`;

    return {
        hasContents,
        html:
            `<!doctype html><html lang="${escapePreviewHtml(interfaceLocale)}"><head>` +
            '<meta charset="utf-8">' +
            `<meta http-equiv="Content-Security-Policy" content="${policy}">` +
            `<title>${escapePreviewHtml(title)}</title>${articleStyles.styles}` +
            `<style>${ARTICLE_PREVIEW_STYLES}</style></head><body class="mediawiki">` +
            `<div class="kanade-wpvg-assessor-category-reader" style="--kanade-wpvg-assessor-category-preview-width:${ARTICLE_FRAME_WIDTH}">${contents}` +
            `<div class="kanade-wpvg-assessor-category-article-frame" tabindex="0" role="region" aria-label="${escapePreviewHtml(msg('batch.articlePreview'))}">` +
            '<main id="content" class="mw-body"><div id="bodyContent" class="mw-body-content">' +
            `<div id="mw-content-text" class="mw-body-content">${articleMarkup}</div>` +
            '</div></main></div></div></body></html>',
    };
}
