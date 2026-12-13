/**
 * @file src/source-editor/platform/mediawiki/redirects.ts
 * Purpose: Look up confirmed redirect targets for the source formatter.
 * Contents: Batched requests, title mapping decoding, and redirect resolution.
 */

import { readRecord, readActionQuery } from '@for-each-next/wp/mediawiki';
import { normalizeWikitextTitleKey } from '#kanade-library/wiki-titles/canonical.ts';
import {
    getTitleFragment,
    stripTitleFragment,
} from '../../domain/wiki-links.ts';

interface WikiLinkApi {
    get(parameters: Record<string, unknown>): PromiseLike<unknown>;
}

const MAX_TITLES_PER_QUERY = 50;

/**
 * Returns redirect targets by normalized input title for local titles or
 * transclusions. Rejects the lookup if a batch response cannot be decoded.
 */
export async function lookupRedirects(
    api: WikiLinkApi,
    titles: readonly string[],
): Promise<ReadonlyMap<string, string>> {
    const result = new Map<string, string>();
    for (let start = 0; start < titles.length; start += MAX_TITLES_PER_QUERY) {
        const batch = titles.slice(start, start + MAX_TITLES_PER_QUERY);
        const response = await api.get({
            action: 'query',
            converttitles: 1,
            formatversion: 2,
            redirects: 1,
            titles: batch.join('|'),
        });
        const query = readActionQuery(response);
        if (query == null) {
            throw new Error('MediaWiki response omitted the redirect query.');
        }
        const aliases = new Map<string, string>();
        readTitleMappings(query.normalized, aliases);
        readTitleMappings(query.converted, aliases);
        const redirects = new Map<string, string>();
        readTitleMappings(query.redirects, redirects);

        for (const title of batch) {
            const alias = resolveTitleAlias(title, aliases);
            const target = resolveTitleAlias(alias, redirects);
            if (
                normalizeWikitextTitleKey(alias) !==
                normalizeWikitextTitleKey(target)
            ) {
                result.set(normalizeWikitextTitleKey(title), target);
            }
        }
    }
    return result;
}

function readTitleMappings(
    entries: unknown,
    mappings: Map<string, string>,
): void {
    if (entries === undefined) return;
    if (!Array.isArray(entries)) {
        throw new Error('MediaWiki returned invalid title mappings.');
    }
    for (const entry of entries) {
        const mapping = readRecord(entry);
        const from = mapping?.from;
        const to = mapping?.to;
        const fragment = mapping?.tofragment;
        if (
            typeof from !== 'string' ||
            from.trim() === '' ||
            typeof to !== 'string' ||
            stripTitleFragment(to).trim() === '' ||
            (fragment !== undefined && typeof fragment !== 'string')
        ) {
            throw new Error('MediaWiki returned invalid title mappings.');
        }
        mappings.set(
            normalizeWikitextTitleKey(from),
            fragment ? `${stripTitleFragment(to)}#${fragment}` : to,
        );
    }
}

function resolveTitleAlias(
    title: string,
    mappings: ReadonlyMap<string, string>,
): string {
    let current = stripTitleFragment(title);
    let fragment = getTitleFragment(title);
    const visited = new Set<string>();
    let key = normalizeWikitextTitleKey(current);
    while (!visited.has(key)) {
        const target = mappings.get(key);
        if (target === undefined) break;
        visited.add(key);
        current = stripTitleFragment(target);
        fragment ||= getTitleFragment(target);
        key = normalizeWikitextTitleKey(current);
    }
    return `${current}${fragment}`;
}
