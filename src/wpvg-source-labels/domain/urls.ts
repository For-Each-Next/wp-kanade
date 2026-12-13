import { SOURCE_TITLE, SOURCE_URL } from '../config/source.ts';

export function httpUrl(value: string | null, base?: string): URL | null {
    if (!value?.trim()) return null;
    try {
        const url = new URL(value, base);
        return (url.protocol === 'http:' || url.protocol === 'https:') &&
            !url.username &&
            !url.password
            ? url
            : null;
    } catch {
        return null;
    }
}

export function normalizeHost(host: string): string {
    return host
        .toLowerCase()
        .replace(/^www\./u, '')
        .replace(/\.$/u, '');
}

export function revisionUrl(revision: number, anchor = ''): string {
    const url = new URL('/w/index.php', SOURCE_URL);
    url.searchParams.set('title', SOURCE_TITLE);
    url.searchParams.set('oldid', String(revision));
    if (anchor) url.hash = encodeURIComponent(anchor);
    return url.href;
}
