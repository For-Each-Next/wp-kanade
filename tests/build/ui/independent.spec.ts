/**
 * @file tests/build/ui/independent.spec.ts
 * Purpose: Exercise independent tool installations with real interfaces on offline wiki hosts.
 *
 * Contents: Host workflows, source/copy behavior, and duplicate-startup protection.
 */

import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { install, readArtifact, test } from './offline-page';
import { runUserscript } from './userscript-fixture';
import { initialSource, mountWiki, snapshot } from './wiki-fixture';

type ResourceLoaderEntry = (() => void) | [string[], () => void];

test('independent userscripts copy the displayed revision on English Wikipedia', async ({
    page,
}) => {
    await mountWiki(page, { host: 'en.wikipedia.org', wikiId: 'enwiki' });
    await installTools(page, 'user.js');
    await expect(page.locator('.kanade-rev-copy-row')).toHaveCount(1);
    await expect(
        page.locator(
            '#kanade-quick-access [data-kanade-quick-access-action="rev-copy"]',
        ),
    ).toHaveCount(0);
    await expect(page.locator('#kanade-source-editor-panel')).toHaveCount(0);
    await expect(page.locator('.kanade-rev-copy-row')).toContainText('2026');
    await page
        .locator('.kanade-rev-copy-row')
        .getByRole('button', { name: 'copy', exact: true })
        .click();
    await expect
        .poll(() =>
            page.evaluate(() => (globalThis as any).__independent.copied),
        )
        .toEqual([expect.stringContaining('Special:PermaLink/123')]);
    expect((await snapshot(page)).writes).toEqual([]);
});

test('Revision Copy starts when inline page scripts are blocked', async ({
    page,
}) => {
    await mountWiki(page, {
        host: 'en.wikipedia.org',
        wikiId: 'enwiki',
        delayedMediaWiki: true,
        holdResources: true,
    });
    await page.evaluate(() => {
        (globalThis as any).RLQ = [];
        const policy = document.createElement('meta');
        policy.httpEquiv = 'Content-Security-Policy';
        policy.content = "script-src 'self'";
        document.head.append(policy);
    });
    const userscript = await readArtifact('kanade-rev-copy.user.js');
    await page.evaluate(userscript);
    const row = page.locator('.kanade-rev-copy-row');
    await expect(row).toHaveCount(0);

    await page.evaluate(() => {
        const globals = globalThis as any;
        globals.mw = { ...globals.__independent.mediaWiki, loader: {} };
        const initial: ResourceLoaderEntry[] = globals.RLQ;
        const pending: ResourceLoaderEntry[] = [];
        const queue = {
            pending,
            push(entry: ResourceLoaderEntry) {
                if (typeof entry === 'function') entry();
                else pending.push(entry);
            },
        };
        globals.RLQ = queue;
        for (const entry of initial) queue.push(entry);
    });
    expect((await snapshot(page)).starts.revCopy).toBe(true);
    await expect(row).toHaveCount(0);

    await page.evaluate(() => {
        const globals = globalThis as any;
        globals.mw = globals.__independent.mediaWiki;
        const queued: ResourceLoaderEntry[] = globals.RLQ.pending;
        const queue = {
            push(entry: ResourceLoaderEntry) {
                if (typeof entry === 'function') entry();
                else if (entry[0].length === 0) entry[1]();
                else void globals.mw.loader.using(entry[0]).then(entry[1]);
            },
        };
        globals.RLQ = queue;
        for (const entry of queued) queue.push(entry);
    });
    await expect
        .poll(async () => (await snapshot(page)).loads)
        .toEqual([['mediawiki.util', 'mediawiki.api']]);
    await expect(row).toHaveCount(0);
    await page.evaluate(() =>
        (globalThis as any).__independent.releaseResources(),
    );
    await expect(row).toBeVisible();
    await page.evaluate(userscript);
    await expect(row).toHaveCount(1);
    expect((await snapshot(page)).loads).toEqual([
        ['mediawiki.util', 'mediawiki.api'],
    ]);
});

test('the independent compact script formats the backing source on Chinese Wikipedia', async ({
    page,
}) => {
    await mountWiki(page, {
        host: 'zh.wikipedia.org',
        wikiId: 'zhwiki',
        action: 'edit',
    });
    await installTools(page, 'min.js');
    await expect(page.locator('#kanade-source-editor-panel')).toBeVisible();
    await expect(page.locator('.kanade-rev-copy-row')).toHaveCount(0);

    await page.locator('#kanade-source-editor-panel a').click();
    const sourceEditor = page.getByRole('dialog', {
        name: 'Source Editor',
        exact: true,
    });
    await expect(sourceEditor).toBeVisible();
    await sourceEditor
        .getByRole('button', { name: 'Format page', exact: true })
        .click();
    await expect(page.locator('#wpTextbox1')).toHaveValue(
        '== Heading ==\n\nText',
    );
    await expect(sourceEditor).not.toBeVisible();

    expect((await snapshot(page)).writes).toEqual([]);
});

for (const [action, artifact] of [
    ['view', 'min.js'],
    ['edit', 'user.js'],
] as const) {
    test(`independent ${artifact} scripts preserve Commons ${action} host ownership`, async ({
        page,
    }) => {
        await mountWiki(page, {
            host: 'commons.wikimedia.org',
            wikiId: 'commonswiki',
            action,
        });
        await installTools(page, artifact);
        if (action === 'view')
            await expect(page.locator('.kanade-rev-copy-row')).toHaveCount(1);
        else {
            await expect(
                page.locator('#kanade-source-editor-panel'),
            ).toBeVisible();
            await page.locator('#kanade-source-editor-panel a').click();
            await expect(
                page.getByRole('dialog', {
                    name: 'Source Editor',
                    exact: true,
                }),
            ).toBeVisible();
            await expect(page.locator('#wpTextbox1')).toHaveValue(
                initialSource,
            );
        }
        expect((await snapshot(page)).writes).toEqual([]);
    });
}

for (const [aggregate, individual] of [
    ['user.js', 'min.js'],
    ['min.js', 'user.js'],
] as const) {
    test(`the ${aggregate} aggregate shares Source Editor and Revision Copy ownership with individual scripts`, async ({
        page,
    }) => {
        await mountWiki(page, {
            host: 'zh.wikipedia.org',
            wikiId: 'zhwiki',
            action: 'edit',
        });
        if (aggregate === 'user.js') {
            await runUserscript(page, await readArtifact('kanade.user.js'), {
                isolated: true,
            });
        } else {
            await install(page, 'kanade.min.js');
        }
        await expect(
            page.locator('#kanade-source-editor-panel'),
        ).toBeVisible();
        await expect(page.locator('#kanade-quick-access')).toHaveCount(1);
        await expect(
            page.locator(
                '#kanade-quick-access [data-kanade-quick-access-action]',
            ),
        ).toHaveCount(2);
        const before = await snapshot(page);
        expect(before.starts).toEqual({
            sourceEditor: true,
            revCopy: true,
        });
        await page.evaluate(() => {
            (globalThis as any).__independent.owners = [
                (window as any)[Symbol.for('kanade.source-editor.startup')],
                (window as any)[Symbol.for('kanade.rev-copy.startup')],
            ];
        });
        await installTools(page, individual);
        await expect(page.locator('.kanade-source-editor-frame')).toHaveCount(
            0,
        );
        await expect(page.locator('#kanade-source-editor-panel')).toHaveCount(
            1,
        );
        expect(
            await page.evaluate(() => {
                const owners = (globalThis as any).__independent.owners;
                return owners.every(
                    (owner: unknown, index: number) =>
                        owner ===
                        [
                            (window as any)[
                                Symbol.for('kanade.source-editor.startup')
                            ],
                            (window as any)[
                                Symbol.for('kanade.rev-copy.startup')
                            ],
                        ][index],
                );
            }),
        ).toBe(true);
        const after = await snapshot(page);
        expect(after.loads).toEqual(before.loads);
        expect(after.hooks).toEqual(before.hooks);
        expect(after.portletMounts).toEqual(before.portletMounts);
        expect((await snapshot(page)).writes).toEqual([]);
    });
}

test('the standalone Source Editor userscript in an isolated manager waits for MediaWiki and ResourceLoader', async ({
    page,
}) => {
    await mountWiki(page, {
        host: 'zh.wikipedia.org',
        wikiId: 'zhwiki',
        action: 'edit',
        delayedMediaWiki: true,
        holdResources: true,
    });
    await runUserscript(
        page,
        await readArtifact('kanade-source-editor.user.js'),
        {
            isolated: true,
        },
    );
    await expect(page.locator('#kanade-source-editor-panel')).toHaveCount(0);
    await page.evaluate(() => {
        (globalThis as any).mw = (globalThis as any).__independent.mediaWiki;
    });
    await expect
        .poll(() =>
            page.evaluate(
                () => (globalThis as any).__independent.loads.length,
            ),
        )
        .toBeGreaterThan(0);
    await expect(page.locator('#kanade-source-editor-panel')).toHaveCount(0);
    await page.evaluate(() =>
        (globalThis as any).__independent.releaseResources(),
    );
    await expect(page.locator('#kanade-source-editor-panel')).toBeVisible();
    expect((await snapshot(page)).writes).toEqual([]);
});

test('the integrated userscript shares Revision Copy ownership with an individual install', async ({
    page,
}) => {
    await mountWiki(page, { host: 'en.wikipedia.org', wikiId: 'enwiki' });
    await install(page, 'kanade.user.js');
    const row = page.locator('.kanade-rev-copy-row');
    await expect(row.locator('.kanade-rev-copy-permalink')).toContainText(
        'Special:PermaLink/123',
    );
    const before = await snapshot(page);
    expect(before.starts).toEqual({
        sourceEditor: true,
        revCopy: true,
    });
    await install(page, 'kanade-rev-copy.min.js');
    await expect(row).toHaveCount(1);
    const after = await snapshot(page);
    expect(after.loads).toEqual(before.loads);
    expect(after.hooks).toEqual(before.hooks);
    expect(after.reads).toEqual(before.reads);
    await row.getByRole('button', { name: 'copy', exact: true }).click();
    await expect
        .poll(() =>
            page.evaluate(() => (globalThis as any).__independent.copied),
        )
        .toEqual([expect.stringContaining('Special:PermaLink/123')]);
});

for (const [name, query, starts] of [
    [
        'allowlist',
        'kanade-allow=source-editor',
        { sourceEditor: true, revCopy: false },
    ],
    [
        'disallow precedence',
        'kanade-allow=all&kanade-disallow=%20source-editor',
        { sourceEditor: false, revCopy: true },
    ],
    [
        'disallow all',
        'kanade-disallow=all',
        { sourceEditor: false, revCopy: false },
    ],
    [
        'Sumire selectors leave Source Editor and Revision Copy enabled',
        'sumire-allow=&sumire-disallow=all',
        { sourceEditor: true, revCopy: true },
    ],
] as const) {
    test(`integrated and individual builds respect page permissions (${name})`, async ({
        page,
    }) => {
        await mountWiki(page, {
            host: 'zh.wikipedia.org',
            wikiId: 'zhwiki',
            action: 'edit',
            query,
        });
        await install(page, 'kanade.min.js');
        await expect
            .poll(async () => (await snapshot(page)).starts)
            .toEqual(starts);
        await installTools(page, 'user.js');
        expect((await snapshot(page)).starts).toEqual(starts);
        await expect(page.locator('#kanade-source-editor-panel')).toHaveCount(
            starts.sourceEditor ? 1 : 0,
        );
        expect((await snapshot(page)).writes).toEqual([]);
    });
}

for (const [width, height] of [
    [375, 667],
    [683, 768],
    [1366, 768],
]) {
    test(`bottom-right quick access fits ${width}px, opens references with Enter, and restores focus`, async ({
        page,
    }) => {
        await page.setViewportSize({ width, height });
        await mountWiki(page, {
            host: 'zh.wikipedia.org',
            wikiId: 'zhwiki',
            action: 'edit',
        });
        await installTools(page, 'user.js');
        const dock = page.locator('#kanade-quick-access');
        const references = dock.locator(
            '[data-kanade-quick-access-action="source-editor-references"]',
        );
        const actions = dock.locator('[data-kanade-quick-access-action]');
        await expect(references).toBeVisible();
        await expect(
            dock.locator('[data-kanade-quick-access-action]'),
        ).toHaveCount(2);
        expect(
            await dock
                .locator('[data-kanade-quick-access-action]')
                .evaluateAll((items) =>
                    items.map((item) =>
                        item.getAttribute('data-kanade-quick-access-action'),
                    ),
                ),
        ).toEqual(['source-editor', 'source-editor-references']);
        await expect(
            page.locator('[data-kanade-quick-access-action="rev-copy"]'),
        ).toHaveCount(0);
        const box = await dock.boundingBox();
        expect(box).not.toBeNull();
        expect(box!.x).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width).toBeLessThanOrEqual(width - 15);
        expect(box!.y + box!.height).toBeLessThanOrEqual(height - 15);
        const bounds = await actions.evaluateAll((items) =>
            items.map((item) => {
                const bounds = item.getBoundingClientRect();
                return {
                    left: bounds.left,
                    right: bounds.right,
                    top: bounds.top,
                    bottom: bounds.bottom,
                };
            }),
        );
        expect(bounds[1].top, 'Quick actions share a horizontal row').toBe(
            bounds[0].top,
        );
        if (width > 375)
            expect(new Set(bounds.map(({ top }) => top)).size).toBe(1);
        for (let index = 0; index < bounds.length; index += 1) {
            const current = bounds[index];
            expect(current.left).toBeGreaterThanOrEqual(0);
            expect(current.right).toBeLessThanOrEqual(width);
            if (index > 0) {
                const previous = bounds[index - 1];
                expect(
                    current.top >= previous.bottom ||
                        (current.top === previous.top &&
                            current.left >= previous.right),
                    'Wrapped visual order follows DOM reading order without overlap',
                ).toBe(true);
            }
        }
        await actions.first().focus();
        for (let index = 1; index < (await actions.count()); index += 1) {
            await page.keyboard.press('Tab');
            await expect(actions.nth(index)).toBeFocused();
        }
        await references.focus();
        await page.keyboard.press('Enter');
        const dialog = page.getByRole('dialog', {
            name: 'Source Editor references',
            exact: true,
        });
        await expect(dialog).toBeVisible();
        await expect
            .poll(() =>
                dialog.evaluate((element) =>
                    element.contains(document.activeElement)
                        ? 'dialog'
                        : `${document.activeElement?.tagName}:${document.activeElement?.id}:${document.activeElement?.getAttribute('data-kanade-quick-access-action')}`,
                ),
            )
            .toBe('dialog');
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
        await expect(references).toBeFocused();
        expect((await snapshot(page)).writes).toEqual([]);
    });
}

/** Mirror the installation choices for the fixture's Wikimedia host. */
async function installTools(
    page: Page,
    extension: 'min.js' | 'user.js',
): Promise<void> {
    const basenames = ['kanade-source-editor', 'kanade-rev-copy'] as const;
    for (const basename of basenames)
        await install(page, `${basename}.${extension}`);
}
