/**
 * @file src/wpvg-assessor/platform/mediawiki/english-importance.ts
 * Purpose: Reads the linked English article's Video games project importance.
 */

import {
    type ApiRecord,
    readActionQuery,
    readQueryPages,
    readRecord,
} from '@for-each-next/wp/mediawiki';
import type { Logger } from '#kanade-library/logging/logger.ts';
import type { EnglishImportanceSuggestion } from '../../app/contracts/category.ts';
import { RATED_IMPORTANCE_VALUES } from '../../domain/types.ts';
import { createLoggedApiRequests } from './api-requests.ts';

const ENGLISH_API_URL = 'https://en.wikipedia.org/w/api.php';
const REQUEST_TIMEOUT_MS = 8_000;

export function createEnglishImportanceReader(
    logger: Logger,
    fetcher: typeof globalThis.fetch = globalThis.fetch,
): (
    api: mw.Api,
    title: string,
) => Promise<EnglishImportanceSuggestion | null> {
    const requests = createLoggedApiRequests(logger.child('request'));

    return async function readEnglishImportance(api, title) {
        const response = await requests.get(api, 'english-link.fetch', {
            action: 'query',
            prop: 'langlinks',
            lllang: 'en',
            converttitles: true,
            formatversion: '2',
            titles: title,
        });
        const langlinks = readArticle(response)?.langlinks;
        const link = Array.isArray(langlinks)
            ? langlinks.map(readRecord).find((item) => item?.lang === 'en')
            : undefined;
        const englishTitle = link?.title;
        if (!isArticleTitle(englishTitle)) return null;

        return await fetchEnglishImportance(englishTitle, fetcher);
    };
}

async function fetchEnglishImportance(
    title: string,
    fetcher: typeof globalThis.fetch,
): Promise<EnglishImportanceSuggestion | null> {
    const url = new URL(ENGLISH_API_URL);
    url.search = new URLSearchParams({
        action: 'query',
        prop: 'pageassessments',
        titles: title,
        palimit: 'max',
        format: 'json',
        formatversion: '2',
        origin: '*',
    }).toString();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
        const response = await fetcher(url, {
            credentials: 'omit',
            redirect: 'error',
            signal: controller.signal,
        });
        if (!response.ok) {
            throw new Error(
                'The English Wikipedia assessment request failed.',
            );
        }
        const page = readArticle(await response.json());
        if (page == null) return null;

        const assessments = readRecord(page.pageassessments);
        const value = readRecord(assessments?.['Video games'])?.importance;
        if (typeof value !== 'string') return null;

        const normalized = value.trim().toLowerCase();
        const importance = RATED_IMPORTANCE_VALUES.find(
            (grade) => grade.toLowerCase() === normalized,
        );
        return importance === undefined
            ? null
            : { title: page.title, importance };
    } finally {
        clearTimeout(timer);
    }
}

function readArticle(
    response: unknown,
): (ApiRecord & { title: string }) | null {
    const pages = readQueryPages(readActionQuery(response));
    if (pages?.length !== 1) {
        throw new Error('MediaWiki response omitted the requested article.');
    }
    const [page] = pages;
    const { title } = page;
    return page.ns === 0 &&
        !page.missing &&
        !page.invalid &&
        !page.redirect &&
        isArticleTitle(title)
        ? { ...page, title }
        : null;
}

function isArticleTitle(value: unknown): value is string {
    return (
        typeof value === 'string' &&
        value.trim() !== '' &&
        !/[#|]/u.test(value)
    );
}
