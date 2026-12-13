/**
 * @file tests/wpvg-assessor/ui/page-tools.spec.ts
 * Purpose: Verify assessor page tools open each eligible workflow without a floating action.
 * Contents: Context-specific labels, keyboard activation, close focus, and read-only opening.
 */

import {
    expect,
    getFixtureMessages,
    getPosts,
    openAssessor,
    test,
} from './fixtures.ts';

const WIKI_FIXTURE = 'https://zh.wikipedia.org/tests/ui/index.html';

test('assessment data can be ready before the Vue module finishes loading', async ({
    page,
}) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
    });
    await page.addInitScript(() => {
        (globalThis as any).__fixtureOptions = { deferVue: true };
    });
    await page.goto(WIKI_FIXTURE);
    const launcher = page.getByRole('link', { name: 'Article Assessor' });
    await expect(launcher).toBeVisible();
    const moduleRequests: string[][] = await page.evaluate(
        () => (globalThis as any).__fixture.moduleRequests,
    );
    expect(moduleRequests.flat()).not.toContain('@wikimedia/codex');
    await launcher.click();
    const compact = page.getByRole('region', {
        name: 'Article Assessor compact mode',
    });
    await expect(compact).toBeVisible();
    await compact.getByRole('button', { name: "Don't stage" }).click();
    await expect(launcher).toBeFocused();
    expect(await getPosts(page)).toEqual([]);
    expect(errors).toEqual([]);
});

test('the installed bundle opens an assessment without Array.prototype.toSorted', async ({
    page,
}) => {
    await page.addInitScript(() => {
        Reflect.deleteProperty(Array.prototype, 'toSorted');
    });
    const dialog = await openAssessor(page);
    await expect(
        dialog.getByRole('textbox', {
            name: 'Ready-to-save lead-section source',
        }),
    ).toHaveValue(/\{\{WikiProject banner shell\|class=Start/u);
    expect(await getPosts(page)).toEqual([]);
});

for (const context of [
    {
        pageTitle: 'Example game',
        action: 'tool.name',
        dialog: 'Article Assessor (Example game)',
        compact: true,
    },
    {
        pageTitle: 'Category:未评级电子游戏条目',
        action: 'tool.batchName',
        dialog: 'Batch assess articles',
        compact: false,
    },
    {
        pageTitle: 'WikiProject:电子游戏/新进条目',
        action: 'tool.archiveName',
        dialog: 'Archive tool',
        compact: false,
    },
] as const) {
    test(`page-tools ${context.action} opens the current workflow and restores keyboard focus`, async ({
        page,
    }) => {
        await page.addInitScript((options) => {
            (globalThis as any).__fixtureOptions = options;
        }, context);
        await page.goto(WIKI_FIXTURE);
        const { msg } = getFixtureMessages();
        const launcher = page.locator(
            '#p-cactions #wp-kanade-wpvg-assessor-launcher a',
        );
        await expect(launcher).toHaveText(msg(context.action));
        await expect(
            page.locator('#p-tb #wp-kanade-wpvg-assessor-launcher'),
        ).toHaveCount(0);
        await expect(launcher).toHaveJSProperty('tagName', 'A');
        await launcher.focus();
        await page.keyboard.press('Enter');
        const dialog = page.getByRole(context.compact ? 'region' : 'dialog', {
            name: context.compact ? msg('dialog.miniMode') : context.dialog,
            exact: true,
        });
        await expect(dialog).toBeVisible();
        if (context.compact) {
            await expect(
                dialog.getByRole('heading', {
                    name: context.dialog,
                    exact: true,
                }),
            ).toBeFocused();
            await expect(dialog.getByRole('switch')).toHaveCount(0);
            await dialog
                .getByRole('button', { name: "Don't stage", exact: true })
                .click();
        } else await page.keyboard.press('Escape');
        await expect(dialog).toHaveCount(0);
        await expect(launcher).toBeFocused();
        expect(await getPosts(page)).toEqual([]);
    });
}

for (const context of [
    {
        pageTitle: 'Example game',
        dialog: 'Article Assessor (Example game)',
        compact: true,
    },
    {
        pageTitle: 'Category:未评级电子游戏条目',
        dialog: 'Batch assess articles',
        compact: false,
    },
    {
        pageTitle: 'WikiProject:电子游戏/新进条目',
        dialog: 'Archive tool',
        compact: false,
    },
] as const) {
    test(`query opens the ${context.dialog} workflow without saving`, async ({
        page,
    }) => {
        await page.addInitScript((options) => {
            (globalThis as any).__fixtureOptions = options;
        }, context);
        await page.goto(`${WIKI_FIXTURE}?host=a%20b&wpvg-assessor=1#review`);
        const dialog = page.getByRole(context.compact ? 'region' : 'dialog', {
            name: context.compact
                ? 'Article Assessor compact mode'
                : context.dialog,
            exact: true,
        });
        await expect(dialog).toBeVisible();
        await expect(page).toHaveURL(`${WIKI_FIXTURE}?host=a%20b#review`);
        expect(await getPosts(page)).toEqual([]);
        if (context.compact)
            await dialog
                .getByRole('button', { name: "Don't stage", exact: true })
                .click();
        else await page.keyboard.press('Escape');
        await expect(dialog).toHaveCount(0);
        await expect(
            page.locator('#wp-kanade-wpvg-assessor-launcher a'),
        ).toBeFocused();
        await page.reload();
        await expect(
            page.locator('#wp-kanade-wpvg-assessor-launcher a'),
        ).toBeVisible();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect(
            page.getByRole('region', {
                name: 'Article Assessor compact mode',
                exact: true,
            }),
        ).toHaveCount(0);
    });
}

for (const query of [
    'wpvg-assessor=0',
    'wpvg-assessor',
    'wpvg-assessor=1&wpvg-assessor=1',
    'other=1',
]) {
    test(`query ${query} does not open a dialog`, async ({ page }) => {
        await page.goto(`${WIKI_FIXTURE}?${query}`);
        await expect(
            page.locator('#wp-kanade-wpvg-assessor-launcher a'),
        ).toBeVisible();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect(
            page.getByRole('region', {
                name: 'Article Assessor compact mode',
                exact: true,
            }),
        ).toHaveCount(0);
        expect(await getPosts(page)).toEqual([]);
    });
}

test('query does not start the assessor on an unsupported wiki', async ({
    page,
}) => {
    await page.addInitScript(() => {
        (globalThis as any).__fixtureOptions = { wikiId: 'enwiki' };
    });
    await page.goto(`${WIKI_FIXTURE}?wpvg-assessor=1`);
    await expect(
        page.locator('#wp-kanade-wpvg-assessor-launcher'),
    ).toHaveCount(0);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page).toHaveURL(`${WIKI_FIXTURE}?wpvg-assessor=1`);
    expect(await getPosts(page)).toEqual([]);
});
