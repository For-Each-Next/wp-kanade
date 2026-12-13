/**
 * @file src/rev-copy/domain/revision-links.ts
 * Purpose: Format site-language UTC revision labels and copyable wikitext.
 *
 * Contents: UTC revision labels, safe link targets, and comparison/section formatting.
 */

import {
    isNonNegativeSafeInteger,
    isPositiveSafeInteger,
} from '@for-each-next/wp/mediawiki';
import type { WikiSite } from './wiki-site';
import { getInterwikiPrefix } from './wiki-site';
import { formatWikitextLink } from './wikitext-link';

export interface RevisionLinks {
    page: string;
    permalink: string;
    all: string;
    revisionLabel: string;
}

export interface RevisionLinkInput {
    pageTitle: string;
    revisionId: number;
    timestamp: string;
    site: WikiSite;
    homeWiki?: string;
    /** Present on comparison pages; zero means the newer revision's predecessor. */
    diffOldId?: number;
    sectionId?: string;
}

export function formatRevisionTimestamp(
    timestamp: string,
    language: string,
): string {
    const date = new Date(timestamp);
    if (!Number.isFinite(date.getTime()))
        throw new Error('Invalid revision timestamp.');
    const options: Intl.DateTimeFormatOptions = {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
        timeZone: 'UTC',
    };
    // MediaWiki language codes normally use BCP 47. Fall back for private codes.
    try {
        return new Intl.DateTimeFormat(language, options).format(date);
    } catch (error) {
        if (!(error instanceof RangeError)) throw error;
        return new Intl.DateTimeFormat('en', options).format(date);
    }
}

export function buildPageLink(
    pageTitle: string,
    site: WikiSite,
    homeWiki = 'w:zh',
    sectionId?: string,
): string {
    const prefix = getInterwikiPrefix(site, homeWiki);
    return formatWikitextLink(
        `${prefix}${pageTitle.replaceAll('_', ' ')}`,
        sectionId,
    );
}

export function getRevisionTarget(
    revisionId: number,
    diffOldId?: number,
): string {
    if (diffOldId === undefined) return `Special:PermaLink/${revisionId}`;
    return diffOldId > 0
        ? `Special:Diff/${diffOldId}/${revisionId}`
        : `Special:Diff/${revisionId}`;
}

export function buildRevisionLinks(input: RevisionLinkInput): RevisionLinks {
    if (!isPositiveSafeInteger(input.revisionId)) {
        throw new Error('A positive displayed revision ID is required.');
    }
    const prefix = getInterwikiPrefix(input.site, input.homeWiki);
    const page = buildPageLink(
        input.pageTitle,
        input.site,
        input.homeWiki,
        input.sectionId,
    );
    const revisionLabel = formatRevisionTimestamp(
        input.timestamp,
        input.site.language,
    );
    if (
        input.diffOldId !== undefined &&
        !isNonNegativeSafeInteger(input.diffOldId)
    ) {
        throw new Error(
            'A non-negative old revision ID is required for comparisons.',
        );
    }
    const target = getRevisionTarget(input.revisionId, input.diffOldId);
    const permalink = formatWikitextLink(
        `${prefix}${target}`,
        input.sectionId,
        revisionLabel,
    );
    return { page, permalink, all: `${page} (${permalink})`, revisionLabel };
}
