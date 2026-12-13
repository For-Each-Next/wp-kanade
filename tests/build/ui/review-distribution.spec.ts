/** Verify the generated review scripts with manager-scoped permissions and storage. */

import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import {
    expectNoGlobalExports,
    install,
    mountPage,
    readArtifact,
    test,
    watchWikiAccess,
} from './offline-page';
import {
    managerReports,
    runMenuCommand,
    runUserscript,
} from './userscript-fixture';

const cache = 'wpvg-source-cache-v2';
const settings = 'wpvg-source-settings-v1';
const toggleUnknown = 'WPVG · 顯示／隱藏未匹配標籤';
const sourceTitle = 'Wikipedia:WikiProject Video games/Sources';
const started = 'html[data-sumire-wpvg-started]';
const badge = '.wpvg-source-badge';
const sourceTable = [
    'Reliable sources',
    'Situational sources',
    'Unreliable sources',
    'Inconclusive discussions',
]
    .map((section, index) => {
        const names = Array.from({ length: 8 }, (_, row) =>
            index === 0 && row === 0
                ? 'Fixture Gazette'
                : `Fixture outlet ${index}-${row}`,
        );
        return `<h2>${section}</h2><table><tr><th>Name</th><th>Media</th></tr>${names.map((name) => `<tr><td>${name}</td><td></td></tr>`).join('')}</table>`;
    })
    .join('');

const reviewRoutes = {
    metacritic: {
        url: 'https://www.metacritic.com/game/example/critic-reviews/',
        outlets: [
            '/publication/fixture-gazette',
            '/publication/unknown-outlet',
        ],
    },
    opencritic: {
        url: 'https://opencritic.com/game/42/example/reviews/',
        outlets: ['/outlet/1/fixture-gazette', '/outlet/2/unknown-outlet'],
    },
};

for (const [first, second, site, isolated] of [
    ['kanade.user.js', 'wpvg-source-labels.min.js', 'metacritic', true],
    ['kanade.min.js', 'wpvg-source-labels.user.js', 'opencritic', false],
    ['wpvg-source-labels.user.js', 'kanade.min.js', 'opencritic', true],
    ['wpvg-source-labels.min.js', 'kanade.user.js', 'metacritic', true],
] as const) {
    test(`${first} labels ${site} reviews with its own manager permissions and deduplicates ${second}`, async ({
        page,
    }) => {
        await mountReviews(page, site);
        const wikiAccess = await watchWikiAccess(page);
        const globals = await page.evaluate(() =>
            Object.getOwnPropertyNames(window),
        );
        const known = page.locator(`#known ${badge}`);
        const unknown = page.locator(`#unknown ${badge}`);
        await runUserscript(page, await readArtifact(first), {
            isolated,
            showUnknown: false,
            sourceTable,
        });
        await expect(known).toHaveAttribute('data-status', 'reliable');
        await expect(known).toBeVisible();
        await expect(unknown).toHaveAttribute('data-status', 'unknown');
        await expect(unknown).toBeHidden();
        await expect(page.locator(started)).toHaveCount(1);

        const [primary] = await managerReports(page);
        expect(primary.reads).toEqual([cache, settings]);
        expect(primary.commands).toHaveLength(3);
        expect(primary.styles).toBe(1);
        expect(primary.unsafeWindowReads).toBe(0);
        expect(primary.addElementCalls).toBe(0);
        expect(primary.writes).toEqual([
            {
                key: cache,
                value: expect.objectContaining({ schema: 2, revision: 628 }),
            },
        ]);
        expect(primary.requests).toHaveLength(1);
        const { method, url, anonymous } = primary.requests[0];
        expect({ method, anonymous }).toEqual({
            method: 'GET',
            anonymous: true,
        });
        const request = new URL(url);
        expect(`${request.origin}${request.pathname}`).toBe(
            'https://en.wikipedia.org/w/api.php',
        );
        expect(request.searchParams.get('page')).toBe(sourceTitle);
        expect(request.searchParams.get('action')).toBe('parse');

        await runUserscript(page, await readArtifact(second), {
            isolated: true,
            showUnknown: true,
            sourceTable,
        });
        await expect(page.locator(badge)).toHaveCount(2);
        await expect(unknown).toBeHidden();
        expect(await managerReports(page)).toEqual([
            primary,
            {
                unsafeWindowReads: 0,
                addElementCalls: 0,
                reads: [],
                writes: [],
                styles: 0,
                commands: [],
                requests: [],
            },
        ]);
        await runMenuCommand(page, 0, toggleUnknown);
        await expect(unknown).toBeVisible();
        expect((await managerReports(page))[0].writes.at(-1)).toEqual({
            key: settings,
            value: { showUnknown: true },
        });
        expect(await wikiAccess()).toEqual([]);
        await expectNoGlobalExports(page, globals);
    });
}

test('review artifacts require the manager APIs before claiming the document', async ({
    page,
}) => {
    await mountReviews(page, 'opencritic');
    const wikiAccess = await watchWikiAccess(page);
    for (const artifact of [
        'kanade.min.js',
        'wpvg-source-labels.min.js',
    ] as const) {
        await install(page, artifact);
        await runUserscript(page, await readArtifact(artifact), {
            isolated: true,
            omitRequest: true,
        });
    }
    await expect(page.locator(started)).toHaveCount(0);
    await expect(page.locator(badge)).toHaveCount(0);
    for (const report of await managerReports(page)) {
        expect(report).toEqual({
            unsafeWindowReads: 0,
            addElementCalls: 0,
            reads: [],
            writes: [],
            styles: 0,
            commands: [],
            requests: [],
        });
    }
    expect(await wikiAccess()).toEqual([]);
});

test('either selector can prevent a review script from reading manager storage', async ({
    page,
}) => {
    for (const query of [
        'kanade-allow=wpvg-source-labels&sumire-allow=wpvg-assessor',
        'sumire-allow=wpvg-source-labels&kanade-disallow=wpvg-source-labels',
    ]) {
        await mountReviews(page, 'metacritic', query);
        const wikiAccess = await watchWikiAccess(page);
        for (const artifact of [
            'kanade.user.js',
            'wpvg-source-labels.user.js',
        ] as const) {
            await runUserscript(page, await readArtifact(artifact), {
                isolated: true,
                sourceTable,
            });
        }
        await expect(page.locator(started)).toHaveCount(0);
        await expect(page.locator(badge)).toHaveCount(0);
        for (const report of await managerReports(page)) {
            expect(report).toEqual({
                unsafeWindowReads: 0,
                addElementCalls: 0,
                reads: [],
                writes: [],
                styles: 0,
                commands: [],
                requests: [],
            });
        }
        expect(await wikiAccess()).toEqual([]);
    }
});

async function mountReviews(
    page: Page,
    site: keyof typeof reviewRoutes,
    query = '',
) {
    const { url, outlets } = reviewRoutes[site];
    await mountPage(
        page,
        `${url}?${query}`,
        `
        <main>
            <article id="known" class="review-row" data-testid="review-card">
                <a href="${outlets[0]}">Fixture Gazette</a>
            </article>
            <article id="unknown" class="review-row" data-testid="review-card">
                <a href="${outlets[1]}">Unknown outlet</a>
            </article>
        </main>
    `,
    );
}
