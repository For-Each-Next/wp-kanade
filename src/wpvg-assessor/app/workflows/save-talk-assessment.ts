/**
 * @file src/wpvg-assessor/app/workflows/save-talk-assessment.ts
 * Purpose: Saves the exact reviewed talk-page top section.
 *
 * Contents: Latest talk-page reads, reviewed lead replacement, and conflict retries.
 */

import {
    getTalkPageTopSection,
    isEmptyImportanceOnlyChange,
    updateTalkPageTopSection,
    updateVideoGamesImportance,
} from '../../domain/assessment.ts';
import type { SaveTalkAssessment } from '../contracts/dialog.ts';
import type { PageSnapshot, PreparedTalkEdit } from '../../domain/types.ts';
import projectConfig from '../../domain/project-config.ts';
import type { Logger } from '#kanade-library/logging/logger.ts';

const MAX_EDIT_ATTEMPTS = 3;

interface TalkPageUpdate {
    newTopSection: string;
    text: string;
}

export interface TalkSaveAdapters {
    fetchPageText(
        api: mw.Api,
        title: string,
        requireRevisionId?: boolean,
    ): Promise<PageSnapshot>;
    importanceConflictMessage?(): string;
    logger: Logger;
    postTalkPageEdit(
        api: mw.Api,
        page: PageSnapshot,
        edit: PreparedTalkEdit,
        text: string,
        attempt: number,
    ): Promise<void>;
}

export function createTalkSaveWorkflow(
    adapters: TalkSaveAdapters,
): SaveTalkAssessment {
    return saveTalkAssessment.bind(null, adapters);
}

async function saveTalkAssessment(
    adapters: TalkSaveAdapters,
    api: mw.Api,
    edit: PreparedTalkEdit,
): Promise<string> {
    for (let attempt = 1; attempt <= MAX_EDIT_ATTEMPTS; attempt += 1) {
        try {
            return await saveTalkAssessmentAttempt(
                adapters,
                api,
                edit,
                attempt,
            );
        } catch (error) {
            adapters.logger.error('save-attempt.failed', {
                attempt,
                error,
                title: edit.title,
            });
            if (!isEditConflict(error) || attempt === MAX_EDIT_ATTEMPTS) {
                throw error;
            }
        }
    }

    throw new Error('Talk-page save attempts were exhausted.');
}

async function saveTalkAssessmentAttempt(
    adapters: TalkSaveAdapters,
    api: mw.Api,
    edit: PreparedTalkEdit,
    attempt: number,
): Promise<string> {
    adapters.logger.info('save-attempt.started', {
        attempt,
        title: edit.title,
    });
    const page = await adapters.fetchPageText(
        api,
        edit.title,
        edit.importance != null,
    );
    const update = buildTalkAssessmentUpdate(
        page,
        edit,
        adapters.importanceConflictMessage,
    );

    if (shouldSkipTalkAssessmentSave(adapters, page, update, edit.title)) {
        return update.text;
    }

    await adapters.postTalkPageEdit(api, page, edit, update.text, attempt);
    return update.text;
}

function buildTalkAssessmentUpdate(
    page: PageSnapshot,
    edit: PreparedTalkEdit,
    importanceConflictMessage?: () => string,
): TalkPageUpdate {
    if (edit.importance != null) {
        const text = updateVideoGamesImportance(
            page.text,
            edit.importance,
            projectConfig,
        );
        if (text == null) {
            throw new Error(
                importanceConflictMessage?.() ??
                    'The Video games banner or its importance changed after review.',
            );
        }
        return { newTopSection: getTalkPageTopSection(text), text };
    }
    return {
        newTopSection: edit.topSection.trimEnd(),
        text: updateTalkPageTopSection(page.text, edit.topSection),
    };
}

function shouldSkipTalkAssessmentSave(
    adapters: TalkSaveAdapters,
    page: PageSnapshot,
    update: TalkPageUpdate,
    title: string,
): boolean {
    const oldTopSection = getTalkPageTopSection(page.text);
    const emptyChange = isEmptyImportanceOnlyChange(
        oldTopSection,
        update.newTopSection,
    );
    const skip = page.exists && (update.text === page.text || emptyChange);

    if (skip) {
        adapters.logger.info('save.skipped', {
            textChanged: update.text !== page.text,
            title,
        });
    }

    return skip;
}

export function isEditConflict(error: unknown): boolean {
    if (error === 'editconflict') {
        return true;
    }
    if (error == null || typeof error !== 'object') {
        return false;
    }

    const directCode = Reflect.get(error, 'code');
    const nestedError = Reflect.get(error, 'error');
    const nestedCode =
        nestedError != null && typeof nestedError === 'object'
            ? Reflect.get(nestedError, 'code')
            : undefined;
    return directCode === 'editconflict' || nestedCode === 'editconflict';
}
