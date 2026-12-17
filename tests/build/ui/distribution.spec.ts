/** Exercise the generated scripts with offline host and userscript manager fixtures. */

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
import { managerReports, runUserscript } from './userscript-fixture';
import { mountWiki, snapshot } from './wiki-fixture';

const draftAction = '#ca-draft-copy';
const metaAction = '#ca-meta-contributions a';
const assessorActionId = 'wp-kanade-wpvg-assessor-launcher';
const assessorAction = `#${assessorActionId}`;
const assessmentSource = 'https://zh.wikipedia.org/wiki/Example_game';
const articleUrl = `${assessmentSource}?uselang=en`;
const articleHref = `${articleUrl}#History`;
const articleLink = `<a id="result" href="${articleHref}">Example game</a>`;
const decoratedLink = `${assessmentSource}?uselang=en&wpvg-assessor=1#History`;
const profileOwner = 'For Each ... Next';
const profilePath = '/wiki/User:For_Each_..._Next';
const metaProfile = `https://meta.wikimedia.org${profilePath}`;
const profileView = {
    wgNamespaceNumber: 2,
    wgTitle: profileOwner,
    wgUserName: profileOwner,
    wgPageName: 'User:For Each ... Next',
};

for (const artifact of [
    'draft-copy.user.js',
    'draft-copy.min.js',
    'kanade.user.js',
    'kanade.min.js',
] as const) {
    test(`${artifact} honors both URL selectors for Draft Copy on mobile Chinese Wikipedia`, async ({
        page,
    }) => {
        for (const [query, enabled] of [
            ['', true],
            ['kanade-allow=draft-copy&sumire-disallow=unknown', true],
            [
                'kanade-allow=wpvg-assessor,unknown&kanade-allow=%20draft-copy%20&sumire-allow=all',
                true,
            ],
            [
                'kanade-allow=all&sumire-allow=wpvg-assessor,unknown&sumire-allow=%20draft-copy%20',
                true,
            ],
            [
                'kanade-allow=draft-copy&sumire-allow=wpvg-assessor,unknown',
                false,
            ],
            ['kanade-allow=draft-copy&sumire-allow=', false],
            ['sumire-allow=draft-copy&kanade-allow=', false],
            [
                'kanade-allow=draft-copy&kanade-disallow=draft-copy,unknown&sumire-allow=draft-copy',
                false,
            ],
            [
                'kanade-allow=draft-copy&sumire-allow=all&sumire-disallow=unknown&sumire-disallow=all',
                false,
            ],
        ] as const) {
            await test.step(query || 'without a selection', async () => {
                await mountWiki(page, {
                    host: 'zh.m.wikipedia.org',
                    wikiId: 'zhwiki',
                    query,
                    includeInterface: false,
                });
                await install(page, artifact);
                await expect(page.locator(draftAction)).toHaveCount(
                    enabled ? 1 : 0,
                );
                expect((await snapshot(page)).writes).toEqual([]);
                if (!enabled) expect((await snapshot(page)).loads).toEqual([]);
            });
        }
    });
}

for (const format of ['user.js', 'min.js'] as const) {
    const otherFormat = format === 'user.js' ? 'min.js' : 'user.js';
    const aggregate = `kanade.${format}` as const;
    const profile = `meta-contributions.${format}` as const;

    test(`${profile} mounts one profile action on Meta-Wiki alongside the aggregate`, async ({
        page,
    }) => {
        await mountWiki(page, {
            host: 'meta.wikimedia.org',
            wikiId: 'metawiki',
            path: profilePath,
            config: profileView,
            includeInterface: false,
        });
        await install(page, profile);
        await expect(page.locator(metaAction)).toBeVisible();
        const before = await snapshot(page);
        await runUserscript(
            page,
            await readArtifact(`kanade.${otherFormat}`),
            {
                isolated: true,
            },
        );
        await expect(page.locator(metaAction)).toHaveCount(1);
        await expect(page.locator(metaAction)).toHaveAttribute(
            'href',
            metaProfile,
        );
        expect((await snapshot(page)).portletMounts).toEqual(
            before.portletMounts,
        );
        expect((await managerReports(page))[0]).toMatchObject({
            addElementCalls: 1,
            reads: [],
        });
    });

    test(`${aggregate} starts the owner's profile action and ignores a different account`, async ({
        page,
    }) => {
        for (const account of [profileOwner, 'Another editor']) {
            await mountWiki(page, {
                host: 'meta.wikimedia.org',
                wikiId: 'metawiki',
                path: profilePath,
                query: 'kanade-allow=meta-contributions',
                config: { ...profileView, wgUserName: account },
                includeInterface: false,
            });
            await runUserscript(page, await readArtifact(aggregate));
            await expect(page.locator(metaAction)).toHaveCount(
                account === profileOwner ? 1 : 0,
            );
            expect((await snapshot(page)).writes).toEqual([]);
        }
    });

    test(`${aggregate} and standalone wiki scripts use same-realm ResourceLoader callbacks`, async ({
        page,
    }) => {
        await mountWiki(page, {
            host: 'zh.wikipedia.org',
            wikiId: 'zhwiki',
            query: 'kanade-allow=draft-copy,wpvg-assessor,rev-copy',
            includeInterface: false,
            delayedMediaWiki: true,
        });
        await beginWikiStartup(page);
        const globals = await page.evaluate(() =>
            Object.getOwnPropertyNames(window),
        );
        await runUserscript(page, await readArtifact(aggregate));
        const early = await queueState(page);
        expect(early.hostEntryPreserved).toBe(true);
        expect(early.moduleCallbacks).toBeGreaterThan(0);
        expect(early.allSameRealm).toBe(true);
        await expect(
            page.locator(`${draftAction}, ${assessorAction}`),
        ).toHaveCount(0);

        await install(page, `draft-copy.${otherFormat}`);
        await install(page, `wpvg-assessor.${otherFormat}`);
        await install(page, `kanade-rev-copy.${otherFormat}`);
        expect(await queueState(page)).toEqual(early);
        await finishWikiStartup(page);

        await expect(page.locator(draftAction)).toHaveCount(1);
        await expect(
            page.locator(`#p-cactions ${assessorAction}`),
        ).toHaveCount(1);
        await expect(page.locator(`#p-tb ${assessorAction}`)).toHaveCount(0);
        await expect(page.locator('.kanade-rev-copy-permalink')).toContainText(
            'Special:PermaLink/123',
        );
        const state = await snapshot(page);
        expect(state.portletMounts.slice().sort()).toEqual([
            'ca-draft-copy',
            assessorActionId,
        ]);
        expect(state.writes).toEqual([]);
        expect(
            await page.evaluate(() => (window as any).__independent.hostReady),
        ).toBe(1);
        expect((await managerReports(page))[0]).toMatchObject({
            addElementCalls: 0,
            reads: [],
            writes: [],
            commands: [],
            requests: [],
            styles: 0,
        });
        await expectNoGlobalExports(page, globals);
    });

    test(`${aggregate} copies the displayed revision from an isolated userscript manager`, async ({
        page,
    }) => {
        await mountWiki(page, {
            host: 'zh.wikipedia.org',
            wikiId: 'zhwiki',
            delayedMediaWiki: true,
        });
        await beginWikiStartup(page);
        const globals = await page.evaluate(() =>
            Object.getOwnPropertyNames(window),
        );
        await runUserscript(page, await readArtifact(aggregate), {
            isolated: true,
        });
        expect((await managerReports(page))[0]).toMatchObject({
            addElementCalls: 1,
            reads: [],
            writes: [],
            commands: [],
            requests: [],
            styles: 0,
        });
        const early = await queueState(page);
        expect(early.hostEntryPreserved).toBe(true);
        expect(early.moduleCallbacks).toBeGreaterThan(0);
        expect(early.allSameRealm).toBe(true);
        const row = page.locator('.kanade-rev-copy-row');
        await expect(row).toHaveCount(0);

        await install(page, `kanade-rev-copy.${otherFormat}`);
        expect(await queueState(page)).toEqual(early);
        await finishWikiStartup(page);

        await expect(row).toHaveCount(1);
        const revision = '[[:Special:PermaLink/123|July 1, 2026 at 12:00:00]]';
        await expect(row.locator('.kanade-rev-copy-permalink')).toHaveText(
            revision,
        );
        await expect(page.locator(draftAction)).toHaveCount(1);
        await expect(page.locator(assessorAction)).toHaveCount(1);
        expect((await snapshot(page)).reads).toEqual([
            expect.objectContaining({ revids: 123 }),
        ]);
        expect(
            await page.evaluate(() => (window as any).__independent.hostReady),
        ).toBe(1);
        await expectNoGlobalExports(page, globals);

        await row.getByRole('button', { name: 'copy', exact: true }).click();
        await expect
            .poll(async () => (await snapshot(page)).copied)
            .toEqual([`[[:Example game]] (${revision})`]);
        await row.getByRole('button', { name: 'tools', exact: true }).click();
        const advanced = page.getByRole('dialog', {
            name: 'Advanced copy',
            exact: true,
        });
        await expect(advanced).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(advanced).toBeHidden();
        expect((await snapshot(page)).writes).toEqual([]);
    });

    test(`wpvg-assessor.${format} keeps native navigation on the new-page list`, async ({
        page,
    }) => {
        await mountWiki(page, {
            host: 'zh.wikipedia.org',
            wikiId: 'zhwiki',
            path: '/wiki/WikiProject:电子游戏/新进条目',
            query: 'kanade-allow=wpvg-assessor&sumire-allow=wpvg-assessor',
            config: {
                wgPageName: 'WikiProject:电子游戏/新进条目',
                wgNamespaceNumber: 102,
            },
            articleHtml: articleLink,
            includeInterface: false,
            delayedMediaWiki: true,
        });
        await beginWikiStartup(page);
        await install(page, `wpvg-assessor.${format}`);
        const result = page.locator('#result');
        await expect(result).toHaveAttribute('href', articleHref);
        await expect(page.locator(assessorAction)).toHaveCount(0);
        await install(page, `kanade.${otherFormat}`);
        expect((await queueState(page)).moduleCallbacks).toBe(1);
        await finishWikiStartup(page);
        await expect(
            page.locator(`#p-cactions ${assessorAction}`),
        ).toHaveCount(1);
        await expect(page.locator(`#p-tb ${assessorAction}`)).toHaveCount(0);
        expect((await snapshot(page)).portletMounts).toEqual([
            assessorActionId,
        ]);
        await expect(result).toHaveAttribute('href', articleHref);
        await page.route(articleUrl, (route) =>
            route.fulfill({
                contentType: 'text/html',
                body: '<h1>Example game</h1>',
            }),
        );
        await result.click();
        await expect(page).toHaveURL(articleHref);
    });

    test(`${aggregate} leaves new-page list links intact when the manager refuses page insertion`, async ({
        page,
    }) => {
        for (const [query, enabled] of [
            ['kanade-allow=wpvg-assessor&sumire-allow=wpvg-assessor', true],
            [
                'kanade-allow=wpvg-assessor&sumire-disallow=wpvg-assessor',
                false,
            ],
            [
                'kanade-allow=wpvg-assessor&sumire-allow=wpvg-assessor&kanade-disallow=wpvg-assessor',
                false,
            ],
        ] as const) {
            await mountPage(
                page,
                `https://zh.wikipedia.org/wiki/WikiProject:电子游戏/新进条目?${query}`,
                `<meta name="generator" content="MediaWiki 1.48"><div id="mw-content-text">${articleLink}</div>`,
            );
            const wikiAccess = await watchWikiAccess(page);
            await runUserscript(page, await readArtifact(aggregate), {
                isolated: true,
                addElement: 'refused',
            });
            await expect(page.locator('#result')).toHaveAttribute(
                'href',
                articleHref,
            );
            expect(await wikiAccess()).toEqual([]);
            expect((await managerReports(page))[0].addElementCalls).toBe(
                enabled ? 1 : 0,
            );
        }
    });
}

for (const [addElement, warning] of [
    ['missing', 'Tampermonkey GM_addElement is unavailable.'],
    ['refused', '[Kanade] Wiki tools could not start in the page context'],
    ['blocked', 'Tampermonkey did not execute the wiki program.'],
] as const) {
    test(`an isolated aggregate preserves the wiki loader when manager page startup is ${addElement}`, async ({
        page,
    }) => {
        await mountWiki(page, {
            host: 'en.wikipedia.org',
            wikiId: 'enwiki',
            includeInterface: false,
            delayedMediaWiki: true,
        });
        await beginWikiStartup(page);
        const early = await queueState(page);
        const wikiAccess = await watchWikiAccess(page);
        const warnings: string[] = [];
        page.on('console', (message) => {
            if (message.type() === 'warning') warnings.push(message.text());
        });
        await runUserscript(page, await readArtifact('kanade.user.js'), {
            isolated: true,
            addElement,
        });
        expect(warnings).toEqual([expect.stringContaining(warning)]);
        expect(await wikiAccess()).toEqual([]);
        expect(await queueState(page)).toEqual(early);
        await expect(page.locator('script')).toHaveCount(0);
        await finishWikiStartup(page);
        const row = page.locator('.kanade-rev-copy-row');
        await expect(row).toHaveCount(0);
        expect((await snapshot(page)).loads).toEqual([]);

        await install(page, 'kanade-rev-copy.user.js');
        await expect(row.locator('.kanade-rev-copy-permalink')).toContainText(
            'Special:PermaLink/123',
        );
        expect(
            await page.evaluate(() => (window as any).__independent.hostReady),
        ).toBe(1);
    });
}

test('a failed Revision Copy load leaves Draft Copy available and allows a standalone retry', async ({
    page,
}) => {
    await mountWiki(page, {
        host: 'zh.wikipedia.org',
        wikiId: 'zhwiki',
        query: 'kanade-allow=rev-copy,draft-copy',
        includeInterface: false,
    });
    await page.evaluate(() => {
        const { loader } = (window as any).__independent.mediaWiki;
        const using = loader.using;
        loader.using = (modules: string[]) => {
            if (modules.join(',') === 'mediawiki.util,mediawiki.api') {
                loader.using = using;
                return Promise.reject(new Error('Offline module failure'));
            }
            return using(modules);
        };
    });
    const errors: string[] = [];
    page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
    });
    const aggregate = await readArtifact('kanade.user.js');
    await runUserscript(page, aggregate, { isolated: true });
    await expect(page.locator(draftAction)).toBeVisible();
    expect(errors).toEqual([
        expect.stringContaining('Offline module failure'),
    ]);
    const row = page.locator('.kanade-rev-copy-row');
    await expect(row).toHaveCount(0);
    expect((await snapshot(page)).starts.revCopy).toBe(false);

    await install(page, 'kanade-rev-copy.user.js');
    await expect(row.locator('.kanade-rev-copy-permalink')).toContainText(
        'Special:PermaLink/123',
    );
    const before = await snapshot(page);
    await runUserscript(page, aggregate, { isolated: true });
    await expect(row).toHaveCount(1);
    await expect(page.locator(draftAction)).toHaveCount(1);
    expect(await snapshot(page)).toEqual(before);
});

for (const [host, protocol, opensMeta] of [
    ['wiki.example.test', 'https', true],
    ['wiki.example.test', 'http', true],
    ['strategy.wikimedia.org', 'https', false],
] as const) {
    test(`native scripts preserve the verified global-profile action on ${protocol}://${host}`, async ({
        page,
    }) => {
        const wiki = {
            host,
            protocol,
            wikiId: 'localwiki',
            path: profilePath,
            query: 'kanade-allow=meta-contributions',
            config: profileView,
            articleId: 0,
            canonical: metaProfile,
            includeInterface: false,
        };
        for (const [first, second] of [
            ['kanade.min.js', 'meta-contributions.min.js'],
            ['meta-contributions.min.js', 'kanade.min.js'],
        ] as const) {
            await mountWiki(page, wiki);
            const action = page.locator(metaAction);
            await runUserscript(page, await readArtifact('kanade.user.js'), {
                isolated: true,
            });
            await expect(action).toHaveCount(0);
            expect((await managerReports(page))[0].addElementCalls).toBe(0);
            await install(page, first);
            await expect(action).toHaveAttribute(
                'href',
                opensMeta
                    ? `${metaProfile}?personal-gadgets-edit-contributions=1`
                    : metaProfile,
            );
            if (opensMeta)
                await expect(action).toHaveAttribute('target', '_blank');
            const before = await snapshot(page);
            await install(page, second);
            await expect(action).toHaveCount(1);
            expect((await snapshot(page)).portletMounts).toEqual(
                before.portletMounts,
            );
        }
    });
}

test('native profile tools require the canonical Meta-Wiki link on a local wiki', async ({
    page,
}) => {
    for (const artifact of [
        'kanade.min.js',
        'meta-contributions.min.js',
    ] as const) {
        await mountWiki(page, {
            host: 'wiki.example.test',
            wikiId: 'localwiki',
            path: profilePath,
            query: 'kanade-allow=meta-contributions',
            config: profileView,
            articleId: 0,
            canonical: 'https://meta.wikimedia.org/wiki/User:Someone_else',
            includeInterface: false,
        });
        await install(page, artifact);
        await expect(page.locator(metaAction)).toHaveCount(0);
    }
});

const petScanLinks = `<table><tr><td>
    ${articleLink}
    <a id="revision" href="${assessmentSource}?oldid=12">Historical revision</a>
    <a id="edit" href="${assessmentSource}?action=edit">Edit</a>
    <a id="foreign" href="https://en.wikipedia.org/wiki/Game">Foreign wiki</a>
</td></tr></table>`;

for (const [first, second] of [
    ['wpvg-assessor.user.js', 'kanade.min.js'],
    ['wpvg-assessor.min.js', 'kanade.user.js'],
    ['kanade.user.js', 'wpvg-assessor.min.js'],
    ['kanade.min.js', 'wpvg-assessor.user.js'],
] as const) {
    test(`${first} decorates PetScan without using MediaWiki and shares ownership with ${second}`, async ({
        page,
    }) => {
        for (const host of ['petscan.toolforge.org', 'petscan.wmcloud.org']) {
            await mountPage(page, `https://${host}/?psid=12`, petScanLinks);
            const wikiAccess = await watchWikiAccess(page);
            const globals = await page.evaluate(() =>
                Object.getOwnPropertyNames(window),
            );
            await runUserscript(page, await readArtifact(first), {
                isolated: true,
            });
            await expect(page.locator('#result')).toHaveAttribute(
                'href',
                decoratedLink,
            );
            for (const id of ['revision', 'edit', 'foreign']) {
                await expect(page.locator(`#${id}`)).not.toHaveAttribute(
                    'href',
                    /wpvg-assessor/u,
                );
            }
            const owner = await page.evaluateHandle(
                () =>
                    (window as any)[
                        Symbol.for('sumire.wpvg-assessor.source-links')
                    ],
            );
            expect(await owner.evaluate((value) => typeof value)).toBe(
                'function',
            );
            await runUserscript(page, await readArtifact(second), {
                isolated: true,
            });
            expect(
                await owner.evaluate(
                    (value) =>
                        value ===
                        (window as any)[
                            Symbol.for('sumire.wpvg-assessor.source-links')
                        ],
                ),
            ).toBe(true);
            await expect(page.locator(assessorAction)).toHaveCount(0);
            for (const report of await managerReports(page)) {
                expect(report).toMatchObject({
                    addElementCalls: 0,
                    reads: [],
                    writes: [],
                    commands: [],
                    requests: [],
                    styles: 0,
                });
            }
            expect(await wikiAccess()).toEqual([]);
            await expectNoGlobalExports(page, globals);
        }
    });
}

test('an excluded Article Assessor leaves PetScan links and wiki startup untouched', async ({
    page,
}) => {
    await mountPage(
        page,
        'https://petscan.toolforge.org/?psid=12&kanade-allow=wpvg-assessor&sumire-disallow=wpvg-assessor',
        petScanLinks,
    );
    const wikiAccess = await watchWikiAccess(page);
    await install(page, 'kanade.user.js');
    await install(page, 'wpvg-assessor.min.js');
    await expect(page.locator('#result')).toHaveAttribute('href', articleHref);
    expect(await wikiAccess()).toEqual([]);
});

test('Sumire disallow selectors skip profile and assessor wiki startup', async ({
    page,
}) => {
    for (const fixture of [
        {
            host: 'meta.wikimedia.org',
            wikiId: 'metawiki',
            path: profilePath,
            query: 'kanade-allow=meta-contributions&sumire-disallow=meta-contributions',
            config: profileView,
            standalone: 'meta-contributions.min.js',
        },
        {
            host: 'zh.wikipedia.org',
            wikiId: 'zhwiki',
            path: '/wiki/WikiProject:电子游戏/新进条目',
            query: 'kanade-allow=wpvg-assessor&sumire-disallow=all',
            config: { wgNamespaceNumber: 102 },
            standalone: 'wpvg-assessor.min.js',
        },
    ] as const) {
        await mountWiki(page, {
            ...fixture,
            articleHtml: articleLink,
            delayedMediaWiki: true,
            includeInterface: false,
        });
        await beginWikiStartup(page);
        const before = await queueState(page);
        await runUserscript(page, await readArtifact('kanade.user.js'), {
            isolated: true,
        });
        expect((await managerReports(page))[0].addElementCalls).toBe(0);
        await install(page, fixture.standalone);
        expect(await queueState(page)).toEqual(before);
        await expect(page.locator('#result')).toHaveAttribute(
            'href',
            articleHref,
        );
        await expect(
            page.locator(`${metaAction}, ${assessorAction}`),
        ).toHaveCount(0);
    }
});

async function beginWikiStartup(page: Page) {
    await page.evaluate(() => {
        const globals = window as any;
        const state = globals.__independent;
        state.hostReady = 0;
        state.hostEntry = [[], () => state.hostReady++];
        globals.RLQ = [state.hostEntry];
        globals.mw = { ...state.mediaWiki, loader: {} };
    });
}

function queueState(page: Page) {
    return page.evaluate(() => {
        const globals = window as any;
        const queue: unknown[] = globals.RLQ;
        const entries = queue.slice(1);
        return {
            hostEntryPreserved: queue[0] === globals.__independent.hostEntry,
            moduleCallbacks: entries.length,
            allSameRealm: entries.every(
                (entry) =>
                    entry instanceof Array &&
                    entry[0] instanceof Array &&
                    entry[0].length === 0 &&
                    entry[1] instanceof Function,
            ),
        };
    });
}

async function finishWikiStartup(page: Page) {
    await page.evaluate(() => {
        const globals = window as any;
        const queue: [string[], () => void][] = globals.RLQ;
        globals.mw = globals.__independent.mediaWiki;
        globals.RLQ = { push: ([, ready]: [string[], () => void]) => ready() };
        for (const entry of queue) globals.RLQ.push(entry);
    });
}
