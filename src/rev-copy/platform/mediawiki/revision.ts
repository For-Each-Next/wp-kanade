/**
 * @file src/rev-copy/platform/mediawiki/revision.ts
 * Purpose: Fetch, validate, and reuse timestamps for exactly the displayed revision.
 *
 * Contents: Exact-revision timestamp validation and bounded tab caching.
 */

import {
    isPositiveSafeInteger,
    readRecord,
    readActionQuery,
    readQueryPages,
} from '@for-each-next/wp/mediawiki';
import { isRevisionTimestamp } from './response';

const maxCachedTimestamps = 200;
const revisionLookupTimeout = 5000;
const tabCaches = new WeakMap<object, Map<string, Promise<string>>>();

async function fetchRevisionTimestamp(revisionId: number): Promise<string> {
    const response: unknown = await new mw.Api().get(
        {
            action: 'query',
            prop: 'revisions',
            revids: revisionId,
            rvprop: 'ids|timestamp',
            formatversion: 2,
        },
        { timeout: revisionLookupTimeout },
    );
    const pages = readQueryPages(readActionQuery(response)) ?? [];
    for (const page of pages) {
        if (!Array.isArray(page.revisions)) continue;
        for (const entry of page.revisions) {
            const revision = readRecord(entry);
            if (
                revision?.revid === revisionId &&
                isRevisionTimestamp(revision.timestamp)
            ) {
                return revision.timestamp;
            }
        }
    }
    throw new Error('The displayed revision timestamp is unavailable.');
}

export async function getRevisionTimestamp(
    revisionId: number,
): Promise<string> {
    if (!isPositiveSafeInteger(revisionId))
        throw new Error('The displayed revision ID is unavailable.');
    let cache = tabCaches.get(mw);
    if (!cache) {
        cache = new Map();
        tabCaches.set(mw, cache);
    }
    const key = JSON.stringify([
        mw.config.get('wgServerName') || location.hostname,
        mw.config.get('wgScriptPath') || '/w',
        revisionId,
    ]);
    const existing = cache.get(key);
    if (existing) {
        cache.delete(key);
        cache.set(key, existing);
        return existing;
    }
    const request = fetchRevisionTimestamp(revisionId);
    cache.set(key, request);
    if (cache.size > maxCachedTimestamps)
        cache.delete(cache.keys().next().value!);
    void request.catch(() => {
        if (cache.get(key) === request) cache.delete(key);
    });
    return request;
}
