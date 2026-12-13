/**
 * @file src/wpvg-assessor/app/contracts/category.ts
 * Purpose: Article navigation and background reviewed saves for category assessment.
 *
 * Contents: Category pages, session lifecycle, and reviewed-save contracts.
 */

import type { AssessmentSaveReview, AssessmentState } from './assessment.ts';
import type { ASSESSMENT_CATEGORY_NAMES } from '../../domain/project-config.ts';
import type { RatedAssessmentImportance } from '../../domain/types.ts';

export type CategoryAssessmentMode = keyof typeof ASSESSMENT_CATEGORY_NAMES;

export interface EnglishImportanceSuggestion {
    title: string;
    importance: RatedAssessmentImportance;
}

export interface CategoryArticleStyles {
    /** Serialized stylesheet links and inline style elements. */
    styles: string;
    /** HTTP(S) origin allowed for stylesheets, or empty when unavailable. */
    origin: string;
}

export interface CategoryMemberBatch {
    titles: string[];
    continuation: string | null;
}

export interface CategoryAssessmentPage {
    state: AssessmentState;
    articleHtml: string;
    position: number;
    importance?: {
        editable: boolean;
        suggestion: EnglishImportanceSuggestion | null;
    };
    review?: AssessmentSaveReview;
    saveError?: string;
}

export interface CategoryAssessmentSession {
    current(): Promise<CategoryAssessmentPage | null>;
    next(): Promise<CategoryAssessmentPage | null>;
    previous(): Promise<CategoryAssessmentPage | null>;
    hasPrevious(): boolean;
    hasNext(): boolean;
    hasFailedPages(): boolean;
    pendingSaveCount(): number;
    save(page: CategoryAssessmentPage, review: AssessmentSaveReview): void;
    subscribe(listener: () => void): () => void;
    dispose(): void;
}

export interface CategoryAssessmentWorkflow {
    open(
        api: mw.Api,
        mode: CategoryAssessmentMode,
    ): Promise<CategoryAssessmentSession>;
}
