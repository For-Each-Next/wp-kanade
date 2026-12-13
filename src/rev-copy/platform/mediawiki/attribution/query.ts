/**
 * @file src/rev-copy/platform/mediawiki/attribution/query.ts
 * Purpose: Read and reuse decoded attribution data within the current tab.
 *
 * Contents: Local and anonymous remote requests, pending reads, and bounded cache.
 */

import { getWikiApiUrl } from '../../../domain/page-reference';
import type { WikiSite } from '../../../domain/wiki-site';
import { attributionDecoders } from './response';

type Operation = keyof typeof attributionDecoders;
type Result<Kind extends Operation> = ReturnType<
    (typeof attributionDecoders)[Kind]
>;
type Parameters = Readonly<Record<string, string | number>>;

/** A decoded read. A failed requirement evicts this response for a retry. */
export type AttributionQuery = <Kind extends Operation>(
    kind: Kind,
    site: WikiSite,
    parameters: Parameters,
    require?: (result: Result<Kind>) => void,
) => Promise<Result<Kind>>;

interface CacheEntry {
    result: Promise<Result<Operation>>;
    discarded: boolean;
}

interface QueryCache {
    completed: Map<string, CacheEntry>;
    pending: Map<string, CacheEntry>;
}

const maxCachedResponses = 200;
const tabCaches = new WeakMap<object, QueryCache>();

async function fetchResponse(
    endpoint: string,
    parameters: Parameters,
    local: boolean,
): Promise<unknown> {
    if (local) return new mw.Api().get(parameters);
    const url = new URL(endpoint);
    for (const [name, value] of Object.entries(parameters)) {
        url.searchParams.set(name, String(value));
    }
    url.searchParams.set('format', 'json');
    url.searchParams.set('origin', '*');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
        const response = await fetch(url.href, {
            credentials: 'omit',
            redirect: 'error',
            signal: controller.signal,
        });
        if (!response.ok) throw new Error('The remote wiki request failed.');
        return await response.json();
    } finally {
        clearTimeout(timeout);
    }
}

export function createAttributionQuery(
    currentSite: WikiSite,
): AttributionQuery {
    let cache = tabCaches.get(mw);
    if (!cache) {
        cache = { completed: new Map(), pending: new Map() };
        tabCaches.set(mw, cache);
    }
    const { completed, pending } = cache;
    return async (kind, site, parameters, require) => {
        const endpoint = getWikiApiUrl(site);
        const params = { action: 'query', formatversion: 2, ...parameters };
        const key = JSON.stringify([
            kind,
            endpoint,
            Object.entries(params).sort(([a], [b]) => a.localeCompare(b)),
        ]);
        let entry = completed.get(key) ?? pending.get(key);
        if (!entry) {
            const local = site.interwiki === currentSite.interwiki;
            entry = {
                result: fetchResponse(endpoint, params, local).then(
                    (response) => attributionDecoders[kind](response, params),
                ),
                discarded: false,
            };
            pending.set(key, entry);
        }
        try {
            // The operation in the key fixes the decoder and result type.
            const result = (await entry.result) as Result<typeof kind>;
            require?.(result);
            if (
                !entry.discarded &&
                (pending.get(key) === entry || completed.get(key) === entry)
            ) {
                completed.delete(key);
                completed.set(key, entry);
                if (completed.size > maxCachedResponses) {
                    completed.delete(completed.keys().next().value!);
                }
            }
            return result;
        } catch (error) {
            entry.discarded = true;
            if (completed.get(key) === entry) completed.delete(key);
            throw error;
        } finally {
            if (pending.get(key) === entry) pending.delete(key);
        }
    };
}
