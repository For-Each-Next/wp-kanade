/**
 * @file src/source-editor/platform/mediawiki/wiki-link.ts
 * Purpose: Resolves organization-like citation values to local article links.
 *
 * Contents: Local article query, input parsing, and wikitext output.
 */

import { readActionQuery, readQueryPages } from '@for-each-next/wp/mediawiki';
import { normalizeWikitextTitleKey } from '#kanade-library/wiki-titles/canonical.ts';

interface WikiLinkApi {
    get(parameters: Record<string, unknown>): PromiseLike<unknown>;
}

interface ParsedWikiLink {
    label: string;
    title: string;
}

/**
 * Resolves plain text or one simple wikilink to an existing local article.
 * Rejects unreadable or non-article results and preserves the entered label.
 */
export async function resolveCitationWikiLink(
    value: string,
    api: WikiLinkApi,
): Promise<string> {
    const parsed = parseWikiLink(value);
    const response = await api.get({
        action: 'query',
        formatversion: 2,
        redirects: true,
        titles: parsed.title,
    });
    const pages = readQueryPages(readActionQuery(response));
    const page = pages?.[0];
    if (
        pages?.length !== 1 ||
        page == null ||
        page.invalid === true ||
        page.missing === true ||
        page.ns !== 0 ||
        typeof page.title !== 'string' ||
        !page.title.trim()
    ) {
        throw new Error('The value does not resolve to an article.');
    }
    return buildWikiLink(page.title, parsed.label);
}

/**
 * Extracts a label and target from plain text or a simple wikilink.
 *
 * @param value - Value to process.
 * @returns Value.
 */
function parseWikiLink(value: string): ParsedWikiLink {
    const entered = value.trim();
    const link = entered.match(/^\[\[([^|[\]]+)(?:\|([^|[\]]+))?\]\]$/u);
    if (link != null) {
        return {
            label: (link[2] ?? link[1]).trim(),
            title: link[1].trim(),
        };
    }
    if (
        entered === '' ||
        /(?:\[\[|\]\]|\{\{|\}\}|\[https?:|https?:\/\/)/iu.test(entered)
    ) {
        throw new Error('Enter plain article text or one simple wikilink.');
    }
    return { label: entered, title: entered };
}

/**
 * Uses compact form when the target is also the display label.
 *
 * @param title - Wiki title.
 * @param label - Label value.
 * @returns Resulting text.
 */
function buildWikiLink(title: string, label: string): string {
    const normalizedTitle = normalizeWikitextTitleKey(title);
    const normalizedLabel = normalizeWikitextTitleKey(label);
    return normalizedTitle === normalizedLabel
        ? `[[${normalizedTitle}]]`
        : `[[${normalizedTitle}|${normalizedLabel}]]`;
}
