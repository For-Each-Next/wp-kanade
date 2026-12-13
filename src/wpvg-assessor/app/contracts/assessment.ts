/**
 * @file src/wpvg-assessor/app/contracts/assessment.ts
 * Purpose: Talk-page assessment data shared by the assessment-only workflow and UI.
 *
 * Contents: Assessment state and reviewed-save contracts.
 */

import type { AssessmentSnapshot } from '../../domain/assessment-snapshot.ts';
import type { RatedAssessmentImportance } from '../../domain/types.ts';
import type { DialogSaveOutcome } from './dialog.ts';

export interface AssessmentState extends AssessmentSnapshot {
    api: mw.Api;
}

export interface AssessmentSaveReview {
    importance?: RatedAssessmentImportance;
    previewText: string;
    summary: string;
}

export type SaveReviewedAssessment = (
    state: Pick<AssessmentState, 'api' | 'page' | 'talkTitle'>,
    review: AssessmentSaveReview,
) => Promise<DialogSaveOutcome>;
