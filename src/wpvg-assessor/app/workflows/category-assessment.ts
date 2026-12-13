/**
 * @file src/wpvg-assessor/app/workflows/category-assessment.ts
 * Purpose: Coordinates category preloads, background saves, and failed draft recovery.
 *
 * Contents: Category navigation, preload sessions, background saves, and recovery.
 */

import type {
    CategoryAssessmentMode,
    CategoryAssessmentPage,
    CategoryAssessmentSession,
    CategoryAssessmentWorkflow,
    CategoryMemberBatch,
    EnglishImportanceSuggestion,
} from '../contracts/category.ts';
import type {
    AssessmentSaveReview,
    AssessmentState,
    SaveReviewedAssessment,
} from '../contracts/assessment.ts';
import type { Logger } from '#kanade-library/logging/logger.ts';
import { isVideoGamesImportanceUnrated } from '../../domain/assessment.ts';
import { copyAssessmentSnapshot } from '../../domain/assessment-snapshot.ts';
import projectConfig from '../../domain/project-config.ts';

const PRELOAD_PAGE_COUNT = 3;
const MAX_BACKGROUND_SAVES = 3;

export interface CategoryAssessmentOperations {
    fetchCategoryMembers(
        api: mw.Api,
        mode: CategoryAssessmentMode,
        continuation?: string,
    ): Promise<CategoryMemberBatch>;
    fetchArticleHtml(api: mw.Api, title: string): Promise<string>;
    readEnglishImportance(
        api: mw.Api,
        title: string,
    ): Promise<EnglishImportanceSuggestion | null>;
    loadAssessmentState(
        api: mw.Api,
        title: mw.Title,
    ): Promise<AssessmentState>;
    saveReviewedAssessment: SaveReviewedAssessment;
    onSaveFailed?(error: unknown): void;
    resolveTitle(title: string): mw.Title | null;
    logger: Logger;
}

/** Creates a fresh navigation session for each mounted category workspace. */
export function createCategoryAssessmentWorkflow(
    operations: CategoryAssessmentOperations,
): CategoryAssessmentWorkflow {
    const recovery = createRecoveryCoordinator(operations);
    return {
        async open(api, mode) {
            const session = createSession(operations, recovery, api, mode);
            try {
                await session.initialize();
            } catch (error) {
                session.dispose();
                throw error;
            }
            return session;
        },
    };
}

interface FailedAssessment {
    revision: number;
    page: CategoryAssessmentPage;
}

function createRecoveryCoordinator(operations: CategoryAssessmentOperations) {
    const failed = {
        class: new Map<string, FailedAssessment>(),
        importance: new Map<string, FailedAssessment>(),
    };
    const pending = new Map<
        string,
        { mode: CategoryAssessmentMode; page: CategoryAssessmentPage }
    >();
    const listeners = new Set<() => void>();
    const queuedSaves: Array<() => Promise<void>> = [];
    let revision = 0;
    let activeSaves = 0;

    function startQueuedSaves(): void {
        while (activeSaves < MAX_BACKGROUND_SAVES && queuedSaves.length > 0) {
            const next = queuedSaves.shift()!;
            activeSaves += 1;
            function complete(): void {
                activeSaves -= 1;
                startQueuedSaves();
            }
            void next().then(complete, (error: unknown) => {
                operations.logger.error('category.background-save.failed', {
                    error,
                });
                complete();
            });
        }
    }

    function notify(): void {
        for (const listener of listeners) {
            try {
                listener();
            } catch (error) {
                operations.logger.warn('category.listener.failed', { error });
            }
        }
    }

    function save(
        mode: CategoryAssessmentMode,
        page: CategoryAssessmentPage,
        review: AssessmentSaveReview,
    ): void {
        const talkTitle = page.state.talkTitle;
        if (pending.has(talkTitle)) {
            return;
        }
        const captured = capturePage(page, review);
        pending.set(talkTitle, { mode, page: captured });
        notify();
        const job = () =>
            Promise.resolve()
                .then(() =>
                    operations.saveReviewedAssessment(captured.state, {
                        ...captured.review!,
                    }),
                )
                .then(() => {
                    failed[mode].delete(talkTitle);
                })
                .catch((error: unknown) => {
                    failed[mode].set(talkTitle, {
                        revision: ++revision,
                        page: {
                            ...captured,
                            saveError:
                                error instanceof Error
                                    ? error.message
                                    : String(error),
                        },
                    });
                    operations.logger.error('category.save.failed', { error });
                    try {
                        operations.onSaveFailed?.(error);
                    } catch (notificationError) {
                        operations.logger.warn(
                            'category.save-notification.failed',
                            {
                                error: notificationError,
                            },
                        );
                    }
                })
                .finally(() => {
                    pending.delete(talkTitle);
                    notify();
                });
        queuedSaves.push(job);
        queueMicrotask(startQueuedSaves);
    }

    return {
        save,
        pendingSaveCount: (mode: CategoryAssessmentMode) =>
            [...pending.values()].filter((entry) => entry.mode === mode)
                .length,
        findAvailable(
            mode: CategoryAssessmentMode,
            presented: Set<number>,
        ): FailedAssessment | null {
            return (
                [...failed[mode].values()].find(
                    (entry) =>
                        !presented.has(entry.revision) &&
                        !pending.has(entry.page.state.talkTitle),
                ) ?? null
            );
        },
        isAvailable(
            mode: CategoryAssessmentMode,
            entry: FailedAssessment,
        ): boolean {
            const title = entry.page.state.talkTitle;
            return (
                failed[mode].get(title)?.revision === entry.revision &&
                !pending.has(title)
            );
        },
        hasSubject(mode: CategoryAssessmentMode, subject: string): boolean {
            const key = normalizeSubject(subject);
            return (
                [...failed[mode].values()].some(
                    (entry) =>
                        normalizeSubject(entry.page.state.subjectTitle) ===
                        key,
                ) ||
                [...pending.values()].some(
                    ({ page }) =>
                        normalizeSubject(page.state.subjectTitle) === key,
                )
            );
        },
        subscribe(listener: () => void): () => void {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
    };
}

function createSession(
    operations: CategoryAssessmentOperations,
    recovery: ReturnType<typeof createRecoveryCoordinator>,
    api: mw.Api,
    mode: CategoryAssessmentMode,
) {
    const titles: mw.Title[] = [];
    const seenSubjects = new Set<string>();
    const requestedContinuations = new Set<string | undefined>();
    const pages = new Map<number, Promise<CategoryAssessmentPage | null>>();
    const presentedFailures = new Set<number>();
    const subscriptions = new Set<() => void>();
    let continuation: string | null | undefined;
    let pendingMembers: Promise<void> | null = null;
    let position = 0;
    let generation = 0;
    let disposed = false;
    let recovering = false;
    let currentFailure: FailedAssessment | null = null;
    let currentRecoveryPage: CategoryAssessmentPage | null = null;

    function showFailure(): CategoryAssessmentPage | null {
        if (disposed) {
            return null;
        }
        if (
            currentFailure != null &&
            recovery.isAvailable(mode, currentFailure)
        ) {
            return currentRecoveryPage;
        }
        currentFailure = recovery.findAvailable(mode, presentedFailures);
        currentRecoveryPage = null;
        if (currentFailure == null) {
            return null;
        }
        presentedFailures.add(currentFailure.revision);
        const page = currentFailure.page;
        currentRecoveryPage = {
            ...capturePage(page, page.review!),
            saveError: page.saveError,
            position: titles.length + presentedFailures.size,
        };
        currentRecoveryPage.state.api = api;
        return currentRecoveryPage;
    }

    async function fetchMoreMembers(): Promise<void> {
        if (disposed || continuation === null) {
            return;
        }
        if (pendingMembers != null) {
            return pendingMembers;
        }
        const requested = continuation;
        const pending = operations
            .fetchCategoryMembers(api, mode, requested)
            .then((batch) => {
                if (disposed) {
                    return;
                }
                if (
                    batch.continuation != null &&
                    (batch.continuation === requested ||
                        requestedContinuations.has(batch.continuation))
                ) {
                    throw new Error(
                        'MediaWiki repeated a category continuation token.',
                    );
                }
                const resolved = batch.titles.map((name) => {
                    const title = operations.resolveTitle(name);
                    if (
                        title == null ||
                        (title.getNamespaceId() !== 0 &&
                            title.getNamespaceId() !== 1)
                    ) {
                        throw new Error(
                            'Unable to resolve a category member as an article or talk page.',
                        );
                    }
                    return title;
                });
                for (const title of resolved) {
                    const subject = normalizeSubject(title.getMainText());
                    if (
                        !seenSubjects.has(subject) &&
                        !recovery.hasSubject(mode, subject)
                    ) {
                        titles.push(title);
                        seenSubjects.add(subject);
                    }
                }
                requestedContinuations.add(requested);
                continuation = batch.continuation;
            });
        pendingMembers = pending;
        try {
            await pending;
        } finally {
            if (pendingMembers === pending) {
                pendingMembers = null;
            }
        }
    }

    async function ensureMember(index: number): Promise<void> {
        while (!disposed && titles.length <= index && continuation !== null) {
            await fetchMoreMembers();
        }
    }

    async function loadImportance(state: AssessmentState) {
        const editable = isVideoGamesImportanceUnrated(
            state.page.text,
            projectConfig,
        );
        const suggestion = editable
            ? await operations
                  .readEnglishImportance(api, state.subjectTitle)
                  .catch((error: unknown) => {
                      operations.logger.warn(
                          'category.english-importance.failed',
                          { error },
                      );
                      return null;
                  })
            : null;
        return { editable, suggestion };
    }

    function loadPage(index: number): Promise<CategoryAssessmentPage | null> {
        if (disposed || index < 0 || index >= titles.length) {
            return Promise.resolve(null);
        }
        const cached = pages.get(index);
        if (cached != null) {
            return cached;
        }
        const pending = operations
            .loadAssessmentState(api, titles[index])
            .then(async (state) => {
                if (disposed) {
                    return null;
                }
                const [articleHtml, importance] = await Promise.all([
                    operations.fetchArticleHtml(api, state.subjectTitle),
                    mode === 'importance' ? loadImportance(state) : undefined,
                ]);
                return disposed
                    ? null
                    : { state, articleHtml, importance, position: index + 1 };
            })
            .catch((error: unknown) => {
                if (pages.get(index) === pending) {
                    pages.delete(index);
                }
                throw error;
            });
        pages.set(index, pending);
        // A later disposal or navigation may leave nobody awaiting this preload.
        void pending.catch(() => undefined);
        return pending;
    }

    async function preload(startedGeneration: number): Promise<void> {
        await ensureMember(position + PRELOAD_PAGE_COUNT);
        if (disposed || startedGeneration !== generation) {
            return;
        }
        const last = Math.min(
            position + PRELOAD_PAGE_COUNT,
            titles.length - 1,
        );
        const loading: Promise<CategoryAssessmentPage | null>[] = [];
        for (let index = position + 1; index <= last; index += 1) {
            loading.push(loadPage(index));
        }
        await Promise.all(loading);
    }

    async function move(
        index: number,
    ): Promise<CategoryAssessmentPage | null> {
        const startedGeneration = ++generation;
        await ensureMember(index);
        if (disposed || startedGeneration !== generation) {
            return null;
        }
        if (index >= titles.length) {
            position = titles.length;
            recovering = true;
            return showFailure();
        }
        if (index < 0) {
            return null;
        }
        recovering = false;
        position = index;
        // Older read-only previews can be loaded again when navigating back.
        // Background jobs and recovery drafts own separate captured snapshots.
        for (const cachedIndex of pages.keys()) {
            if (cachedIndex < position - 1) {
                pages.delete(cachedIndex);
            }
        }
        const current = loadPage(position);
        void preload(startedGeneration).catch((error: unknown) => {
            if (!disposed && startedGeneration === generation) {
                operations.logger.warn('category.preload.failed', { error });
            }
        });
        const page = await current;
        return disposed || startedGeneration !== generation ? null : page;
    }

    const session: CategoryAssessmentSession & {
        initialize(): Promise<void>;
    } = {
        initialize: () => ensureMember(0),
        current: () =>
            recovering ? Promise.resolve(showFailure()) : move(position),
        next: () => {
            if (recovering) {
                currentFailure = null;
                currentRecoveryPage = null;
                return Promise.resolve(showFailure());
            }
            return move(position + 1);
        },
        previous: () => {
            currentFailure = null;
            currentRecoveryPage = null;
            return move(Math.max(0, position - 1));
        },
        hasPrevious: () => !disposed && position > 0,
        hasNext: () =>
            !disposed &&
            (position + 1 < titles.length ||
                continuation !== null ||
                recovery.findAvailable(mode, presentedFailures) != null ||
                recovery.pendingSaveCount(mode) > 0),
        hasFailedPages: () =>
            !disposed &&
            recovery.findAvailable(mode, presentedFailures) != null,
        pendingSaveCount: () => recovery.pendingSaveCount(mode),
        save(page, review) {
            if (!disposed) {
                recovery.save(mode, page, review);
            }
        },
        subscribe(listener) {
            if (disposed) {
                return () => undefined;
            }
            const unsubscribe = recovery.subscribe(listener);
            subscriptions.add(unsubscribe);
            return () => {
                unsubscribe();
                subscriptions.delete(unsubscribe);
            };
        },
        dispose() {
            disposed = true;
            generation += 1;
            pages.clear();
            titles.length = 0;
            seenSubjects.clear();
            currentFailure = null;
            currentRecoveryPage = null;
            for (const unsubscribe of subscriptions) {
                unsubscribe();
            }
            subscriptions.clear();
        },
    };
    return session;
}

/** Captures plain reviewed values before Vue state changes or the UI unmounts. */
function capturePage(
    page: CategoryAssessmentPage,
    review: AssessmentSaveReview,
): CategoryAssessmentPage {
    const { importance, state } = page;
    return {
        state: { ...copyAssessmentSnapshot(state), api: state.api },
        articleHtml: page.articleHtml,
        position: page.position,
        importance: importance && {
            editable: importance.editable,
            suggestion: importance.suggestion && { ...importance.suggestion },
        },
        review: { ...review },
    };
}

function normalizeSubject(subject: string): string {
    return subject.replace(/_/gu, ' ');
}
