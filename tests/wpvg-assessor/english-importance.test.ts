/**
 * @file tests/wpvg-assessor/english-importance.test.ts
 * Purpose: Verifies read-only English WikiProject Video games suggestions.
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import { createLogger } from '#kanade-library/logging/logger.ts';
import type { ApiParameters } from '../../src/wpvg-assessor/platform/mediawiki/api-requests.ts';
import { createEnglishImportanceReader } from '../../src/wpvg-assessor/platform/mediawiki/english-importance.ts';

const logger = createLogger('english-importance-test', { level: 'silent' });
const subject = '电子游戏示例';
const englishTitle = 'Game & Adventure (video game)';
const articleLink = { lang: 'en', title: englishTitle };

test('reads the corresponding English article and canonicalizes its project importance', async () => {
    const requests: ApiParameters[] = [];
    const api = createApi([articleLink], requests);
    let remoteReads = 0;
    const read = createEnglishImportanceReader(logger, async (url, init) => {
        remoteReads += 1;
        assert.ok(url instanceof URL);
        assert.equal(url.origin, 'https://en.wikipedia.org');
        assert.equal(url.pathname, '/w/api.php');
        assert.deepEqual(Object.fromEntries(url.searchParams), {
            action: 'query',
            prop: 'pageassessments',
            titles: englishTitle,
            palimit: 'max',
            format: 'json',
            formatversion: '2',
            origin: '*',
        });
        assert.equal(init?.credentials, 'omit');
        assert.equal(init?.redirect, 'error');
        assert.ok(init?.signal instanceof AbortSignal);
        return assessmentResponse({
            'Video games': { class: 'C', importance: ' mID ' },
            'Video games/Nintendo': { importance: 'Low' },
            Film: { importance: 'Top' },
        });
    });

    assert.deepEqual(await read(api, subject), {
        title: englishTitle,
        importance: 'Mid',
    });
    assert.equal(remoteReads, 1);
    assert.deepEqual(requests, [
        {
            action: 'query',
            prop: 'langlinks',
            lllang: 'en',
            converttitles: true,
            formatversion: '2',
            titles: subject,
        },
    ]);
});

test('skips the remote request for an absent, malformed, or section-only language link', async () => {
    const read = createEnglishImportanceReader(logger, async () => {
        assert.fail('No English article should be requested');
    });

    for (const links of [
        undefined,
        [],
        [{ lang: 'ja', title: 'ゲーム' }],
        [{ lang: 'en', title: 3 }],
        [{ lang: 'en', title: `${englishTitle}#Development` }],
        [{ lang: 'en', title: `${englishTitle}|Other` }],
    ]) {
        assert.equal(await read(createApi(links), subject), null);
    }
    assert.equal(
        await read(createApi([articleLink], [], { redirect: true }), subject),
        null,
    );
});

test('leaves the selection open without a supported main Video games project rating', async () => {
    const api = createApi([articleLink]);
    const otherProjects = {
        'Video games/Nintendo': { importance: 'Low' },
        Film: { importance: 'Top' },
    };
    for (const projects of [
        otherProjects,
        ...['Unknown', 'NA', 'NotVG', '', 1].map((importance) => ({
            ...otherProjects,
            'Video games': { importance },
        })),
    ]) {
        const read = createEnglishImportanceReader(logger, async () =>
            assessmentResponse(projects),
        );
        assert.equal(await read(api, subject), null);
    }

    const rated = { 'Video games': { importance: 'High' } };
    for (const flags of [{ ns: 1 }, { missing: true }, { redirect: true }]) {
        const read = createEnglishImportanceReader(logger, async () =>
            assessmentResponse(rated, flags),
        );
        assert.equal(await read(api, subject), null);
    }
});

test('rejects failed English reads for the optional-lookup error path', async () => {
    const api = createApi([articleLink]);
    const failedHttpRead = createEnglishImportanceReader(
        logger,
        async () => new Response(null, { status: 503 }),
    );
    await assert.rejects(failedHttpRead(api, subject), /request failed/u);

    const failedApiRead = createEnglishImportanceReader(logger, async () =>
        Response.json({ error: { code: 'maxlag' } }),
    );
    await assert.rejects(
        failedApiRead(api, subject),
        /omitted the requested article/u,
    );
});

function createApi(
    langlinks: unknown,
    requests: ApiParameters[] = [],
    pageOverrides: Record<string, unknown> = {},
): mw.Api {
    return {
        async get(params: ApiParameters) {
            requests.push(params);
            return {
                query: {
                    pages: [
                        { ns: 0, title: subject, langlinks, ...pageOverrides },
                    ],
                },
            };
        },
    } as unknown as mw.Api;
}

function assessmentResponse(
    pageassessments: unknown,
    pageOverrides: Record<string, unknown> = {},
): Response {
    return Response.json({
        query: {
            pages: [
                {
                    ns: 0,
                    title: englishTitle,
                    pageassessments,
                    ...pageOverrides,
                },
            ],
        },
    });
}
