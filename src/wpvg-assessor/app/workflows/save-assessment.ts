/**
 * @file src/wpvg-assessor/app/workflows/save-assessment.ts
 * Purpose: Saves an exact reviewed assessment through the conflict-safe talk workflow.
 *
 * Contents: Exact reviewed assessment validation and talk-save dispatch.
 */

import {
    getTalkPageTopSection,
    isEmptyImportanceOnlyChange,
    updateVideoGamesImportance,
} from '../../domain/assessment.ts';
import type { PreparedTalkEdit } from '../../domain/types.ts';
import projectConfig from '../../domain/project-config.ts';
import type { Logger } from '#kanade-library/logging/logger.ts';
import { SUMMARY_SOURCE_LINK } from '../../config/edit-attribution.ts';
import type { SaveReviewedAssessment } from '../contracts/assessment.ts';

const DEFAULT_EDIT_SUMMARY = `Tag project banners ${SUMMARY_SOURCE_LINK}`;

export interface ReviewedAssessmentSaveOperations {
    logger: Logger;
    saveTalkAssessment(api: mw.Api, edit: PreparedTalkEdit): Promise<string>;
}

/** The reviewed source and summary are the only proposed write values. */
export function createReviewedAssessmentSaveWorkflow(
    operations: ReviewedAssessmentSaveOperations,
): SaveReviewedAssessment {
    return async (state, review) => {
        operations.logger.info('save.started');
        if (review.importance != null) {
            const text = updateVideoGamesImportance(
                state.page.text,
                review.importance,
                projectConfig,
            );
            if (
                text == null ||
                getTalkPageTopSection(text) !== review.previewText
            ) {
                throw new Error(
                    'The selected importance does not match the reviewed source.',
                );
            }
        }
        const currentLead = getTalkPageTopSection(state.page.text);
        if (
            currentLead === review.previewText ||
            isEmptyImportanceOnlyChange(currentLead, review.previewText)
        ) {
            operations.logger.info('save.skipped');
            return 'unchanged';
        }
        await operations.saveTalkAssessment(state.api, {
            summary: review.summary || DEFAULT_EDIT_SUMMARY,
            title: state.talkTitle,
            topSection: review.previewText,
            ...(review.importance == null
                ? {}
                : { importance: review.importance }),
        });
        operations.logger.info('save.completed');
        return 'saved';
    };
}
