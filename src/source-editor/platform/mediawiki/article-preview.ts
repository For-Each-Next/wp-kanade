/** Loads published article introductions from the current wiki. */

import { readRecord } from '@for-each-next/wp/mediawiki';
import type { RenderedArticlePreview } from '../../app/contracts/reference-previews.ts';
import type { WikiLinkPreviewTarget } from '../../domain/wiki-links.ts';

type ArticleSummary = Omit<RenderedArticlePreview, 'url'>;

const CACHE_LIMIT = 32;
const THUMBNAIL_ORIGINS = new Set([
    'https://thumb.wikimedia.org',
    'https://upload.wikimedia.org',
]);

export function createArticlePreviewRenderer(): (
    target: WikiLinkPreviewTarget,
) => Promise<RenderedArticlePreview | undefined> {
    const namespaces = readRecord(mw.config.get('wgNamespaceIds'));
    const variant = mw.config.get('wgUserVariant');
    const language = typeof variant === 'string' ? variant : undefined;
    const cache = new Map<string, Promise<ArticleSummary | undefined>>();
    return async ({ title, fragment }) => {
        const colon = title.indexOf(':');
        if (colon >= 0) {
            const prefix = title.slice(0, colon).trim().replaceAll(' ', '_');
            const namespace = namespaces?.[prefix.toLowerCase()];
            if (typeof namespace === 'number' && namespace !== 0) return;
        }
        const key = title.replaceAll(' ', '_');
        let pending = cache.get(key);
        if (!pending) {
            const request = loadSummary(key, language).catch(
                (error: unknown) => {
                    if (cache.get(key) === request) cache.delete(key);
                    throw error;
                },
            );
            cache.set(key, request);
            if (cache.size > CACHE_LIMIT) {
                const oldest = cache.keys().next();
                if (!oldest.done) cache.delete(oldest.value);
            }
            pending = request;
        }
        const summary = await pending;
        return (
            summary && { ...summary, url: mw.util.getUrl(title + fragment) }
        );
    };
}

async function loadSummary(
    title: string,
    variant: string | undefined,
): Promise<ArticleSummary | undefined> {
    const response = await fetch(
        `/api/rest_v1/page/summary/${encodeURIComponent(title)}`,
        {
            mode: 'same-origin',
            headers: variant ? { 'Accept-Language': variant } : undefined,
        },
    );
    if (response.status === 404) return;
    if (!response.ok) throw new Error('The article summary request failed.');
    const summary = readRecord(await response.json());
    const namespaceId = readRecord(summary?.namespace)?.id;
    if (
        typeof namespaceId !== 'number' ||
        typeof summary?.title !== 'string' ||
        !summary.title.trim()
    )
        throw new TypeError('The article summary is invalid.');
    if (
        namespaceId !== 0 ||
        typeof summary.extract !== 'string' ||
        !summary.extract.trim()
    )
        return;
    return {
        title: summary.title,
        extract: summary.extract.trim(),
        language: typeof summary.lang === 'string' ? summary.lang : undefined,
        direction:
            summary.dir === 'ltr' || summary.dir === 'rtl'
                ? summary.dir
                : undefined,
        thumbnail: readThumbnail(readRecord(summary.thumbnail)?.source),
    };
}

function readThumbnail(value: unknown): string | undefined {
    if (typeof value !== 'string') return;
    try {
        const url = new URL(value);
        if (
            THUMBNAIL_ORIGINS.has(url.origin) &&
            !url.username &&
            !url.password
        )
            return url.href;
    } catch {
        return;
    }
}
