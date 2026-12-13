import type { CompletedSectionId } from './contributions.ts';

const reviewableAssessmentCodes = [
    'fa',
    'fl',
    'a',
    'al',
    'ga',
    'bplus',
    'b',
    'bl',
] as const;
export const articleAssessmentCodes = [
    ...reviewableAssessmentCodes,
    'c',
    'cl',
    'start',
    'list',
    'stub',
    'sl',
] as const;

const classReviewCodes = reviewableAssessmentCodes.map(
    (code) => `${code}-rev`,
);
const reviewingAssessmentCodes = ['pr', ...classReviewCodes];
const copyEditingAssessmentCodes = ['ce'];

export const completedAssessmentCodes: Record<
    CompletedSectionId,
    readonly string[]
> = {
    articles: [...articleAssessmentCodes, '???'],
    reviews: ['pr', ...copyEditingAssessmentCodes, ...classReviewCodes],
};

export function assessmentCodesFor(
    section: CompletedSectionId,
    activity = '',
): readonly string[] {
    if (section === 'reviews') {
        switch (activity.trim().toLowerCase()) {
            case 'ce':
                return copyEditingAssessmentCodes;
            case 'rev':
                return reviewingAssessmentCodes;
        }
    }
    return completedAssessmentCodes[section];
}

export const englishAssessmentLabels = {
    fa: 'Featured article',
    fl: 'Featured list',
    a: 'A-class article',
    al: 'A-class list',
    ga: 'Good article',
    bplus: 'B-plus article',
    b: 'B-class article',
    bl: 'B-class list',
    c: 'C-class article',
    cl: 'C-class list',
    start: 'Start-class article',
    list: 'List',
    stub: 'Stub',
    sl: 'Stub list',
    pr: 'Peer review',
    ce: 'Copy editing',
    '???': 'Unassessed',
};
export const englishAssessmentReview = '$1 review';

export function assessmentLabels(
    classes: Record<string, string>,
    reviewLabel: string,
): ReadonlyMap<string, string> {
    const assessments = Object.entries(classes);
    const labels = new Map(assessments);
    for (const [code, label] of assessments) {
        labels.set(`${code}-rev`, reviewLabel.replace('$1', label));
    }
    return labels;
}

export function reviewCodeForAssessment(assessment: string): string {
    const code = `${assessment}-rev`;
    return completedAssessmentCodes.reviews.includes(code) ? code : '';
}
