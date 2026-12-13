/**
 * @file src/rev-copy/domain/page-reference.ts
 * Purpose: Parse attribution inputs into validated Wikimedia page identities.
 *
 * Contents: Reference types, safe API endpoints, prefixes, and URL parsing.
 */

import { isPositiveSafeInteger } from '@for-each-next/wp/mediawiki';
import { normalizeWikitextTitleKey } from '#kanade-library/wiki-titles/catalog.ts';
import type { WikiSite } from './wiki-site';
import {
    identifyWikiSite,
    normalizeWikiAlias,
    projectHosts,
    sharedHosts,
} from './wiki-site';

export interface ReferenceContext {
    site: WikiSite;
    pageTitle: string;
    revisionId: number;
}

export interface PageReference {
    site: WikiSite;
    pageTitle?: string;
    revisionId?: number;
    sectionId?: string;
}

export interface AttributionPage extends PageReference {
    pageTitle: string;
    namespaceNumber?: number;
    timestamp?: string;
}

export function normalizeSectionHeading(heading: string): string {
    return heading.trim().replaceAll(' ', '_');
}

const languagePattern = /^(?:[a-z]{2,3}|simple)(?:-[a-z0-9]{2,12})*$/u;
const localAliases = new Set(['wp', 'wt', 'h']);
const urlPattern = /^(?:[a-z][a-z0-9+.-]*:\/\/|\/\/)/iu;
const invalidUrlPattern =
    /^(?:(?:https?|javascript):|file:\/|data:(?:[^,]*\/[^,]*|;[^,]*)?,)/iu;

/** Reconstruct the endpoint; user URLs never become request destinations. */
export function getWikiApiUrl(site: WikiSite): string {
    const shared = sharedHosts.get(normalizeWikiAlias(site.interwiki));
    if (shared) return `https://${shared}/w/api.php`;
    const [project, language, extra] = site.interwiki.split(':');
    const host = projectHosts.get(project);
    if (
        !host ||
        !languagePattern.test(language ?? '') ||
        extra !== undefined
    ) {
        throw new Error('Unsupported Wikimedia site.');
    }
    return `https://${language}.${host}.org/w/api.php`;
}

function revisionId(value: string): number {
    const id = Number(value);
    if (!/^[1-9]\d*$/u.test(value) || !isPositiveSafeInteger(id)) {
        throw new Error('Enter a positive numeric revision ID.');
    }
    return id;
}

function decode(value: string): string {
    try {
        return decodeURIComponent(value);
    } catch {
        throw new Error('The page link contains invalid percent encoding.');
    }
}

function titleReference(
    title: string,
    site: WikiSite,
    sectionId?: string,
    suppliedRevision?: number,
): PageReference {
    const pageTitle = normalizeWikitextTitleKey(title);
    if (/[\u0000-\u001f\u007f|\[\]{}<>]/u.test(pageTitle)) {
        throw new Error('Enter a valid page title.');
    }
    const permalink = /^Special:PermaLink\/(.*)$/iu.exec(pageTitle);
    const permanentRevision = permalink ? revisionId(permalink[1]) : undefined;
    if (
        permanentRevision !== undefined &&
        suppliedRevision !== undefined &&
        permanentRevision !== suppliedRevision
    ) {
        throw new Error('The page link contains conflicting revision IDs.');
    }
    return {
        site,
        ...(pageTitle && !permalink ? { pageTitle } : {}),
        ...(permanentRevision !== undefined || suppliedRevision !== undefined
            ? { revisionId: permanentRevision ?? suppliedRevision }
            : {}),
        ...(sectionId ? { sectionId } : {}),
    };
}

function parseUrl(input: string): PageReference {
    let url: URL;
    try {
        url = new URL(input.startsWith('//') ? `https:${input}` : input);
    } catch {
        throw new Error('Enter a valid Wikimedia page URL.');
    }
    const hostLanguage = url.hostname.replace(/\.m\./u, '.').split('.')[0];
    const site = identifyWikiSite(url.hostname, hostLanguage);
    if (
        !site ||
        !['https:', 'http:'].includes(url.protocol) ||
        url.username ||
        url.password ||
        url.port
    ) {
        throw new Error('Use a page URL from a supported Wikimedia wiki.');
    }
    getWikiApiUrl(site);
    if (
        url.searchParams.has('diff') ||
        url.searchParams.getAll('oldid').length > 1 ||
        url.searchParams.getAll('title').length > 1
    ) {
        throw new Error(
            'Use a page or permanent revision URL, not a diff URL.',
        );
    }
    const oldid = url.searchParams.get('oldid');
    const suppliedRevision = oldid === null ? undefined : revisionId(oldid);
    let title: string;
    if (url.pathname.startsWith('/wiki/')) {
        title = decode(url.pathname.slice('/wiki/'.length));
    } else if (url.pathname === '/w/index.php') {
        title = url.searchParams.get('title') ?? '';
    } else {
        throw new Error('Use a Wikimedia article or permanent revision URL.');
    }
    const result = titleReference(
        title,
        site,
        decode(url.hash.slice(1)),
        suppliedRevision,
    );
    if (!result.pageTitle && !result.revisionId) {
        throw new Error('The page URL has no title or revision ID.');
    }
    return result;
}

function parsePrefixedTitle(
    title: string,
): { site: WikiSite; title: string } | undefined {
    const explicitTitle = title.startsWith(':');
    title = title.replace(/^:/u, '');
    const segments = title.split(':');
    const prefix = segments[0].toLowerCase();
    // Bare lowercase codes are shortcuts; a leading colon keeps literal titles.
    if (
        !explicitTitle &&
        languagePattern.test(title) &&
        !localAliases.has(title)
    ) {
        return {
            site: { interwiki: `w:${title}`, language: title },
            title: '',
        };
    }
    if (sharedHosts.has(normalizeWikiAlias(prefix)) && segments.length > 1) {
        return {
            site: { interwiki: normalizeWikiAlias(prefix), language: 'en' },
            title: segments.slice(1).join(':'),
        };
    }
    if (
        projectHosts.has(prefix) &&
        segments.length > 2 &&
        languagePattern.test(segments[1].toLowerCase())
    ) {
        const language = segments[1].toLowerCase();
        return {
            site: { interwiki: `${prefix}:${language}`, language },
            title: segments.slice(2).join(':'),
        };
    }
    if (
        segments.length > 1 &&
        languagePattern.test(prefix) &&
        !localAliases.has(prefix)
    ) {
        return {
            site: { interwiki: `w:${prefix}`, language: prefix },
            title: segments.slice(1).join(':'),
        };
    }
    return undefined;
}

/** Use the field's default wiki for an unqualified title or fragment. */
export function applyDefaultPagePrefix(
    input: string,
    defaultPrefix: string,
    currentPrefix: string,
): string {
    const value = input.trim();
    if (
        urlPattern.test(value) ||
        invalidUrlPattern.test(value) ||
        parsePrefixedTitle(value.split('#', 1)[0]) ||
        (defaultPrefix === currentPrefix && (!value || value.startsWith('#')))
    ) {
        return value;
    }
    return `${defaultPrefix}:${value.replace(/^:/u, '')}`;
}

export function parsePageReference(
    input: string,
    current: ReferenceContext,
): PageReference {
    const value = input.trim();
    if (!value || value.startsWith('#')) {
        return {
            site: current.site,
            pageTitle: current.pageTitle,
            ...(isPositiveSafeInteger(current.revisionId)
                ? { revisionId: current.revisionId }
                : {}),
            ...(value.slice(1) ? { sectionId: value.slice(1) } : {}),
        };
    }
    if (urlPattern.test(value)) return parseUrl(value);
    if (invalidUrlPattern.test(value)) {
        throw new Error('Enter a valid Wikimedia page URL or page title.');
    }
    const hash = value.indexOf('#');
    const title = hash === -1 ? value : value.slice(0, hash);
    const sectionId = hash === -1 ? undefined : value.slice(hash + 1);
    const prefixed = parsePrefixedTitle(title);
    const site = prefixed?.site ?? current.site;
    getWikiApiUrl(site);
    return titleReference(
        prefixed?.title ?? title.replace(/^:/u, ''),
        site,
        sectionId,
    );
}
