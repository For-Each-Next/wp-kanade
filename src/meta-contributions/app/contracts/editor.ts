import type {
    ContributionEntry,
    ContributionSection,
    ContributionSectionId,
} from '../../domain/contributions.ts';
import type { PrefillLink } from '../../domain/prefill-link.ts';
import type {
    ProfileRecord,
    ProfileRecordSection,
    ProfileSectionId,
} from '../../domain/profile-records.ts';

export interface ProfileEdits {
    contributions?: readonly ContributionSection[];
    barnstars?: readonly ProfileRecord[];
    quotations?: readonly ProfileRecord[];
    userboxes?: readonly ProfileRecord[];
}

interface ProfilePreview {
    html: string;
    sections: ProfileSectionId[];
    suggestedSummary: string;
}

export interface MetaProfile {
    contributions: {
        sections: ContributionSection[];
        needsNumbering: boolean;
        suggestSummary(sections: readonly ContributionSection[]): string;
    } | null;
    barnstars: ProfileRecordSection | null;
    quotations: ProfileRecordSection | null;
    userboxes: ProfileRecordSection | null;
    preview(edits: ProfileEdits): Promise<ProfilePreview>;
    previewItem(source: string): Promise<string>;
    save(edits: ProfileEdits, summary?: string): Promise<string>;
}

export type ContributionPrefill = Pick<
    ContributionEntry,
    'title' | 'site' | 'label' | 'type' | 'draft' | 'talk' | 'status'
> & { archivedReviewTitle?: string };

export interface ContributionPrefillOptions {
    movingToReviews?: boolean;
    reviewArticle?: PrefillLink;
}

export type PrefillContribution = (
    section: ContributionSectionId,
    link: PrefillLink,
    options?: ContributionPrefillOptions,
) => Promise<ContributionPrefill>;
