/**
 * @file src/wpvg-assessor/app/workflows/staged-assessments.ts
 * Purpose: Keeps reviewed drafts in the background and submits one registration edit.
 *
 * Contents: Shared staging, batch preparation/submission, and per-tab read caching.
 */

import type {
    LoadDialogState,
    DialogSaveReview,
    DialogState,
    RegistrationSave,
    ReportDialogSavePhase,
} from '../contracts/dialog.ts';
import type { SaveReviewedAssessment } from '../contracts/assessment.ts';
import type {
    AssessmentSessionStore,
    AssessmentStagingWorkflow,
    PreparedAssessmentBatch,
    StagedAssessment,
    ReportBatchSaveProgress,
    BatchSaveProgress,
} from '../contracts/staging.ts';
import {
    getTitlesForDate,
    NEW_PAGE_LIST_TITLE,
    prepareNewPageListRegistration,
} from '../../domain/new-page-list.ts';
import {
    createDefaultAssessment,
    hasDykInviteAtTop,
    parseAssessment,
} from '../../domain/assessment.ts';
import {
    NOT_VIDEO_GAME_IMPORTANCE,
    type NewPageListSnapshot,
} from '../../domain/types.ts';
import type { ProjectConfig } from '../../domain/project-types.ts';
import { copyDialogSnapshot } from '../../domain/assessment-snapshot.ts';
import { hasBatchTalkChange } from '../../domain/batch-assessment.ts';
import type { Logger } from '#kanade-library/logging/logger.ts';
import {
    buildNewPageListBatchSummary,
    type RegistrationSummaryEntry,
} from '../../domain/new-page-summary.ts';
import {
    type PaceAssessmentApi,
    withPacedAssessmentEdits,
} from './edit-pacing.ts';

interface StagingOperations {
    session: AssessmentSessionStore;
    changedBatchMessage?: () => string;
    fetchNewPageList(api: mw.Api): Promise<NewPageListSnapshot>;
    fetchPageCreationTimes(
        api: mw.Api,
        titles: string[],
    ): Promise<Map<string, Date>>;
    savePreparedNewPageList(
        api: mw.Api,
        snapshot: NewPageListSnapshot,
        proposedText: string,
        summary: string,
    ): Promise<void>;
    saveReviewedAssessment: SaveReviewedAssessment;
    logger: Logger;
}

export function createAssessmentStagingWorkflow(
    operations: StagingOperations,
    config: ProjectConfig,
): AssessmentStagingWorkflow {
    const { session, logger } = operations;
    let submitting = false;
    async function stage(
        state: DialogState,
        review: DialogSaveReview,
    ): Promise<void> {
        if (submitting) {
            throw new Error('A staged submission is already running.');
        }
        const draft = captureDraft(state, review);
        await session.runExclusive(async () => {
            const data = session.read();
            data.drafts = mergeCurrentDraft(data.drafts, draft);
            delete data.pages[draft.state.talkTitle];
            session.write(data);
            logger.info('draft.staged', { itemCount: data.drafts.length });
        });
    }
    async function unstage(talkTitle: string): Promise<void> {
        if (submitting) {
            throw new Error('A staged submission is already running.');
        }
        await session.runExclusive(async () => {
            removeDraft(talkTitle);
        });
    }
    function removeDraft(talkTitle: string): void {
        const data = session.read();
        const draft = data.drafts.find(
            (entry) => entry.state.talkTitle === talkTitle,
        );
        if (draft == null) {
            return;
        }
        if (data.newPageList != null) {
            data.pages[talkTitle] = {
                ...copyDialogSnapshot(draft.state),
                assessment: createDefaultAssessment(
                    config,
                    draft.state.page.text,
                ),
                previewDirty: false,
                summaryDirty: false,
            };
        } else {
            delete data.pages[talkTitle];
        }
        data.drafts = data.drafts.filter(
            (entry) => entry.state.talkTitle !== talkTitle,
        );
        session.write(data);
        logger.info('draft.unstaged', { itemCount: data.drafts.length });
    }
    function assertBatchCurrent(draftSnapshot: string): void {
        if (
            typeof draftSnapshot !== 'string' ||
            fingerprint(session.read().drafts) !== draftSnapshot
        ) {
            throw new Error(
                operations.changedBatchMessage?.() ??
                    'The staged pages changed. Review the batch before saving.',
            );
        }
    }
    function cloneBatchEntries(
        entries: StagedAssessment[],
    ): StagedAssessment[] {
        const titles = new Set();
        return entries.map((entry) => {
            const title = entry.state.talkTitle;
            if (titles.has(title)) {
                throw new Error(
                    'The reviewed batch contains duplicate pages.',
                );
            }
            titles.add(title);
            return {
                state: copyDialogSnapshot(entry.state),
                review: { ...entry.review },
            };
        });
    }
    function mergeBatchEntries(
        drafts: StagedAssessment[],
        entries: StagedAssessment[],
    ): StagedAssessment[] {
        const remaining = new Map(
            entries.map((entry) => [entry.state.talkTitle, entry]),
        );
        const merged = drafts.map((draft) => {
            const title = draft.state.talkTitle;
            const replacement = remaining.get(title);
            remaining.delete(title);
            return replacement ?? draft;
        });
        return [...merged, ...remaining.values()];
    }
    async function prepare(
        state: DialogState,
        review: DialogSaveReview,
    ): Promise<PreparedAssessmentBatch> {
        const drafts = session.read().drafts;
        const entries = mergeCurrentDraft(drafts, captureDraft(state, review));
        return prepareSelection(state.api, entries, fingerprint(drafts));
    }
    async function prepareSelection(
        api: mw.Api,
        selected: StagedAssessment[],
        draftSnapshot: string,
    ): Promise<PreparedAssessmentBatch> {
        assertBatchCurrent(draftSnapshot);
        const entries = cloneBatchEntries(selected);
        const candidates = entries.filter((entry) =>
            canRegister(entry, config),
        );
        let registration: RegistrationSave | null = null;
        let registrationSummary = '';
        if (candidates.length > 0) {
            const snapshot = await operations.fetchNewPageList(api);
            const creationTimes = new Map();
            const neededTitles = new Set<string>();
            for (const entry of candidates) {
                for (const [title, date2] of entry.state.creationTimes) {
                    creationTimes.set(title, date2);
                }
                const { subjectInfo, subjectTitle } = entry.state;
                creationTimes.set(
                    subjectInfo.listedTitle || subjectTitle,
                    subjectInfo.creationDate,
                );
                for (const title of getTitlesForDate(
                    snapshot.text,
                    subjectInfo.creationDate,
                )) {
                    neededTitles.add(title);
                }
            }
            const missingTitles = [...neededTitles].filter(
                (title) => !creationTimes.has(title),
            );
            if (missingTitles.length > 0) {
                const fetched = await operations.fetchPageCreationTimes(
                    api,
                    missingTitles,
                );
                for (const [title, date2] of fetched) {
                    creationTimes.set(title, date2);
                }
            }
            let proposedText = snapshot.text;
            const summaries: RegistrationSummaryEntry[] = [];
            for (const entry of candidates) {
                const { subjectInfo, subjectTitle } = entry.state;
                const result = prepareNewPageListRegistration({
                    creationDate: subjectInfo.creationDate,
                    creationTimes,
                    includeDykIcon: hasDykInviteAtTop(
                        entry.review.previewText,
                    ),
                    namespaceNumber: subjectInfo.namespaceNumber,
                    text: proposedText,
                    title: subjectInfo.listedTitle || subjectTitle,
                });
                if (result.changed) {
                    proposedText = result.proposedText;
                    summaries.push({
                        title: subjectInfo.listedTitle || subjectTitle,
                        creationDate: subjectInfo.creationDate,
                        summary: entry.review.listSummary,
                    });
                }
            }
            if (proposedText !== snapshot.text) {
                registration = { snapshot, proposedText };
                registrationSummary = buildNewPageListBatchSummary(summaries);
            }
        }
        assertBatchCurrent(draftSnapshot);
        return { entries, registration, registrationSummary, draftSnapshot };
    }
    async function removeFromBatch(
        batch: PreparedAssessmentBatch,
        talkTitle: string,
    ): Promise<PreparedAssessmentBatch> {
        if (submitting) {
            throw new Error('A staged submission is already running.');
        }
        return session.runExclusive(async () => {
            assertBatchCurrent(batch.draftSnapshot);
            if (
                !batch.entries.some(
                    (entry) => entry.state.talkTitle === talkTitle,
                )
            ) {
                throw new Error('The page is not in the reviewed batch.');
            }
            const entries = cloneBatchEntries(
                batch.entries.filter(
                    (entry) => entry.state.talkTitle !== talkTitle,
                ),
            );
            removeDraft(talkTitle);
            return {
                entries,
                registration: null,
                registrationSummary: '',
                draftSnapshot: fingerprint(session.read().drafts),
            };
        });
    }
    async function updateInBatch(
        batch: PreparedAssessmentBatch,
        talkTitle: string,
        state: DialogState,
        review: DialogSaveReview,
    ): Promise<PreparedAssessmentBatch> {
        if (submitting) {
            throw new Error('A staged submission is already running.');
        }
        const draft = captureDraft(state, review);
        return session.runExclusive(async () => {
            assertBatchCurrent(batch.draftSnapshot);
            const previous = batch.entries.find(
                (entry) => entry.state.talkTitle === talkTitle,
            );
            if (previous == null) {
                throw new Error('The page is not in the reviewed batch.');
            }
            if (
                draft.state.talkTitle !== talkTitle ||
                draft.state.subjectTitle !== previous.state.subjectTitle
            ) {
                throw new Error('The edited draft belongs to another page.');
            }
            const entries = cloneBatchEntries(
                batch.entries.map((entry) =>
                    entry === previous ? draft : entry,
                ),
            );
            const data = session.read();
            const staged = data.drafts.some(
                (entry) => entry.state.talkTitle === talkTitle,
            );
            if (staged) {
                data.drafts = data.drafts.map((entry) =>
                    entry.state.talkTitle === talkTitle ? draft : entry,
                );
                delete data.pages[talkTitle];
                session.write(data);
                logger.info('draft.updated', { title: talkTitle });
            }
            return {
                entries,
                registration: null,
                registrationSummary: '',
                draftSnapshot: fingerprint(session.read().drafts),
            };
        });
    }
    async function save(
        api: mw.Api,
        batch: PreparedAssessmentBatch,
        reportPhase: ReportDialogSavePhase,
        reportProgress: ReportBatchSaveProgress = () => {},
    ) {
        if (submitting) {
            throw new Error('A staged submission is already running.');
        }
        submitting = true;
        try {
            return await withPacedAssessmentEdits(session, logger, (paceApi) =>
                saveBatch(api, batch, reportPhase, reportProgress, paceApi),
            );
        } finally {
            submitting = false;
        }
    }
    async function saveBatch(
        api: mw.Api,
        batch: PreparedAssessmentBatch,
        reportPhase: ReportDialogSavePhase,
        reportProgress: ReportBatchSaveProgress,
        paceApi: PaceAssessmentApi,
    ) {
        assertBatchCurrent(batch.draftSnapshot);
        let saved = false;
        const entries = cloneBatchEntries(batch.entries);
        if (entries.length === 0) {
            reportProgress({
                completed: 0,
                total: 0,
                title: '',
                phase: 'complete',
                waitSeconds: 0,
            });
            return 'unchanged';
        }
        const total =
            entries.filter(hasBatchTalkChange).length +
            (batch.registration == null ? 0 : 1);
        let completed = 0;
        let currentTitle = '';
        function reportProgressState(
            phase: BatchSaveProgress['phase'],
            waitSeconds = 0,
        ) {
            reportProgress({
                completed,
                total,
                title: currentTitle,
                phase,
                waitSeconds,
            });
        }
        const batchApi = paceApi(api, (title, waitSeconds) => {
            currentTitle = title;
            reportProgressState(
                waitSeconds > 0 ? 'waiting' : 'saving',
                waitSeconds,
            );
        });
        reportProgressState('saving');
        const data = session.read();
        data.drafts = mergeBatchEntries(data.drafts, structuredClone(entries));
        session.write(data);
        if (batch.registration != null) {
            currentTitle = NEW_PAGE_LIST_TITLE;
            reportPhase('registration');
            reportProgressState('saving');
            await operations.savePreparedNewPageList(
                batchApi,
                batch.registration.snapshot,
                batch.registration.proposedText,
                batch.registrationSummary,
            );
            saved = true;
            completed += 1;
            reportProgressState('saving');
        }
        for (const entry of entries) {
            entry.review.shouldRegister = false;
        }
        const registeredData = session.read();
        registeredData.drafts = mergeBatchEntries(
            registeredData.drafts,
            structuredClone(entries),
        );
        registeredData.newPageList = null;
        registeredData.pages = {};
        session.write(registeredData);
        for (const entry of entries) {
            const changed = hasBatchTalkChange(entry);
            let outcome: 'saved' | 'unchanged' = 'unchanged';
            if (changed) {
                const { page, talkTitle } = entry.state;
                const { previewText, summary } = entry.review;
                currentTitle = talkTitle;
                reportProgressState('saving');
                reportPhase('talk-page');
                outcome = await operations.saveReviewedAssessment(
                    { api: batchApi, page, talkTitle },
                    { previewText, summary },
                );
            }
            saved ||= outcome === 'saved';
            const completedData = session.read();
            completedData.drafts = completedData.drafts.filter(
                (draft) => draft.state.talkTitle !== entry.state.talkTitle,
            );
            session.write(completedData);
            if (changed) {
                completed += 1;
                reportProgressState('saving');
            }
        }
        reportProgressState('complete');
        return saved ? 'saved' : 'unchanged';
    }
    return {
        count: () => session.read().drafts.length,
        getReview: (talkTitle) => {
            const draft = session
                .read()
                .drafts.find((entry) => entry.state.talkTitle === talkTitle);
            return draft == null ? null : structuredClone(draft.review);
        },
        stage,
        unstage,
        subscribe: (listener) => session.subscribe(listener),
        prepare,
        prepareSelection,
        removeFromBatch,
        updateInBatch,
        save,
    };
}

interface CachedLoaderOperations {
    session: AssessmentSessionStore;
    getTalkPageTitle(title: mw.Title): string;
    loadDialogState: LoadDialogState;
    logger: Logger;
}

/** Successful snapshots and in-flight loads are reused until a save invalidates them. */
export function createCachedDialogLoader(operations: CachedLoaderOperations) {
    const pending = new Map<string, Promise<DialogState>>();
    let generation = 0;
    async function load(api: mw.Api, title: mw.Title): Promise<DialogState> {
        const talkTitle = operations.getTalkPageTitle(title);
        const data = operations.session.read();
        const cached =
            data.drafts.find((draft) => draft.state.talkTitle === talkTitle)
                ?.state ?? data.pages[talkTitle];
        if (cached != null) {
            return { ...structuredClone(cached), api };
        }
        let promise = pending.get(talkTitle);
        if (promise == null) {
            const startedGeneration = generation;
            promise = operations.loadDialogState(api, title).then((state) => {
                if (startedGeneration === generation) {
                    const loaded = operations.session.read();
                    loaded.pages[talkTitle] = copyDialogSnapshot(state);
                    loaded.newPageList = structuredClone(state.newPageList);
                    try {
                        operations.session.write(loaded);
                    } catch (error) {
                        operations.logger.warn('dialog-cache.write.failed', {
                            error,
                        });
                    }
                }
                return state;
            });
            pending.set(talkTitle, promise);
            void promise
                .finally(() => {
                    if (pending.get(talkTitle) === promise)
                        pending.delete(talkTitle);
                })
                .catch(() => undefined);
        }
        return { ...copyDialogSnapshot(await promise), api };
    }
    function invalidate(): void {
        generation += 1;
        pending.clear();
        try {
            const data = operations.session.read();
            data.pages = {};
            data.newPageList = null;
            operations.session.write(data);
        } catch (error) {
            operations.logger.warn('dialog-cache.invalidate.failed', {
                error,
            });
        }
    }
    return { load, invalidate };
}

function captureDraft(
    state: DialogState,
    review: DialogSaveReview,
): StagedAssessment {
    return {
        state: copyDialogSnapshot(state),
        review: structuredClone(review),
    };
}

function mergeCurrentDraft(
    drafts: StagedAssessment[],
    current: StagedAssessment,
): StagedAssessment[] {
    return [
        ...drafts.filter(
            (draft) => draft.state.talkTitle !== current.state.talkTitle,
        ),
        current,
    ];
}

function canRegister(entry: StagedAssessment, config: ProjectConfig): boolean {
    if (
        !entry.review.shouldRegister ||
        entry.state.assessment.importance === NOT_VIDEO_GAME_IMPORTANCE
    )
        return false;
    const assessment = parseAssessment(config, entry.review.previewText);
    return (
        assessment != null &&
        assessment.importance !== NOT_VIDEO_GAME_IMPORTANCE
    );
}

function fingerprint(drafts: StagedAssessment[]): string {
    return JSON.stringify(drafts, (_key, value: unknown) =>
        value instanceof Map ? [...value] : value,
    );
}
