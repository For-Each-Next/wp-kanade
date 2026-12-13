/**
 * @file src/rev-copy/platform/mediawiki/attribution/response.ts
 * Purpose: Decode MediaWiki attribution responses into reusable metadata.
 *
 * Contents: Page and revision metadata, linked titles, and plain-text headings.
 */

import type { SourceSection } from '../../../app/contracts/advanced-copy';
import {
    isPositiveSafeInteger,
    isRecord,
    readRecord,
    type ApiRecord,
    readActionQuery,
    readFirstRevision,
    readQueryPages,
} from '@for-each-next/wp/mediawiki';
import { isRevisionTimestamp } from '../response';

interface PageMetadata {
    pageTitle: string;
    language: string;
    namespaceNumber?: number;
    revision?: { revisionId: number; timestamp: string };
}

function readQueryPage(response: unknown): {
    query: ApiRecord;
    page: ApiRecord;
} {
    const query = readActionQuery(response);
    const pages = readQueryPages(query);
    const page = pages?.[0];
    if (
        query == null ||
        pages?.length !== 1 ||
        page == null ||
        page.invalid !== undefined
    ) {
        throw new Error('The wiki did not return a valid page.');
    }
    return { query, page };
}

function readPageMetadata(
    response: unknown,
    { revids }: Readonly<Record<string, string | number>>,
): PageMetadata {
    const { query, page } = readQueryPage(response);
    const general = readRecord(query.general);
    if (
        typeof general?.lang !== 'string' ||
        !/^[a-z][a-z0-9-]{0,30}$/iu.test(general.lang) ||
        typeof page.title !== 'string' ||
        !page.title.trim()
    ) {
        throw new Error(
            'The wiki did not return a valid title and content language.',
        );
    }
    const metadata: PageMetadata = {
        pageTitle: page.title,
        language: general.lang,
        ...(typeof page.ns === 'number' && Number.isSafeInteger(page.ns)
            ? { namespaceNumber: page.ns }
            : {}),
    };
    if (page.missing !== undefined) return metadata;
    const revision = readFirstRevision(page);
    if (
        !isPositiveSafeInteger(revision?.revid) ||
        (revids !== undefined && revision.revid !== revids) ||
        !isRevisionTimestamp(revision.timestamp)
    ) {
        throw new Error(
            'The selected revision and its timestamp are unavailable.',
        );
    }
    metadata.revision = {
        revisionId: revision.revid,
        timestamp: revision.timestamp,
    };
    return metadata;
}

function readLanguageLink(
    response: unknown,
    { lllang }: Readonly<Record<string, string | number>>,
): string {
    const { page } = readQueryPage(response);
    const links: unknown[] = Array.isArray(page.langlinks)
        ? page.langlinks
        : [];
    for (const link of links) {
        if (
            isRecord(link) &&
            link.lang === lllang &&
            typeof link.title === 'string' &&
            link.title.trim()
        ) {
            return link.title;
        }
    }
    throw new Error('No interlanguage link was found; enter the page title.');
}

function sectionNumber(
    item: ApiRecord,
    counters: number[],
): Pick<SourceSection, 'level' | 'number'> {
    const number =
        typeof item.number === 'string' &&
        /^\p{Nd}+(?:\.\p{Nd}+){0,5}$/u.test(item.number)
            ? item.number
            : undefined;
    const level =
        isPositiveSafeInteger(item.tocLevel) && item.tocLevel <= 6
            ? item.tocLevel
            : (number?.split('.').length ?? 1);
    counters.splice(level);
    while (counters.length < level) counters.push(0);
    counters[level - 1] += 1;
    return {
        level,
        number:
            number ?? counters.map((count) => Math.max(1, count)).join('.'),
    };
}

function readSections(
    response: unknown,
    { oldid }: Readonly<Record<string, string | number>>,
): readonly SourceSection[] {
    if (
        !isRecord(response) ||
        response.error ||
        !isRecord(response.parse) ||
        response.parse.revid !== oldid ||
        !isRecord(response.parse.tocdata) ||
        !Array.isArray(response.parse.tocdata.sections)
    ) {
        throw new Error(
            'The wiki did not return headings for the source revision.',
        );
    }
    const headings = new Map<string, SourceSection>();
    const template = document.createElement('template');
    const counters: number[] = [];
    const sections: unknown[] = response.parse.tocdata.sections;
    for (const item of sections) {
        if (
            !isRecord(item) ||
            typeof item.anchor !== 'string' ||
            !item.anchor.trim() ||
            item.anchor === 'top' ||
            /\p{Cc}/u.test(item.anchor) ||
            headings.has(item.anchor)
        )
            continue;
        template.innerHTML = typeof item.line === 'string' ? item.line : '';
        const label =
            template.content.textContent?.replace(/\s+/gu, ' ').trim() ||
            item.anchor.replaceAll('_', ' ');
        headings.set(item.anchor, {
            anchor: item.anchor,
            label,
            ...sectionNumber(item, counters),
        });
    }
    return [...headings.values()];
}

export const attributionDecoders = {
    revisions: readPageMetadata,
    langlinks: readLanguageLink,
    tocdata: readSections,
};
