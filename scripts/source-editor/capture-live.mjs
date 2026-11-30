/**
 * @file scripts/source-editor/capture-live.mjs
 * Purpose: Capture Source Editor on actual Wikimedia source views without simulated host data or wiki saves.
 * Contents: Browser setup, verified article source, formatting preferences, and provenance.
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';
import { format } from 'prettier';
import {
    configuredCaptureProxy,
    prepareCaptureNotices,
} from '../capture-browser.mjs';
import { readCaptureMessages } from '../capture-messages.mjs';
import { blockWikiWrites } from '../capture-request.mjs';
import { documentationScreenshotFilename } from '../documentation-images.mjs';

const root = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const args = process.argv.slice(2);
assert.ok(
    args.every((argument) => argument.startsWith('--locales=')),
    'Supported option: --locales=en,zh-Hans,zh-Hant',
);
const supportedLocales = ['en', 'zh-Hans', 'zh-Hant'];
const locales =
    args
        .find((argument) => argument.startsWith('--locales='))
        ?.slice(10)
        .split(',') ?? supportedLocales;
assert.ok(locales.every((locale) => supportedLocales.includes(locale)));
const bundleArtifact = 'dist/kanade-source-editor.min.js';
const bundle = await readFile(join(root, bundleArtifact), 'utf8');
const bundleSha256 = createHash('sha256').update(bundle).digest('hex');
const imageDirectory = join(root, 'docs/source-editor/images');
const ledgerPath = join(imageDirectory, 'live-captures.json');
let previous = {};
try {
    previous = JSON.parse(await readFile(ledgerPath, 'utf8'));
} catch (error) {
    if (error.code !== 'ENOENT') throw error;
}
const ledger = {
    ...previous,
    capturedAt: new Date().toISOString(),
    method: 'Actual Wikimedia source pages, native MediaWiki/Vue/Codex/API/assets, current bundle injection, and Chromium screenshots. No simulated article text or API responses. No wiki saves.',
    bundleArtifact,
    bundleSha256,
    captures: { ...previous.captures },
    failures: [...(previous.failures ?? [])],
};
const chineseArticle = {
    language: 'zh',
    title: '信賴鈴音 ～蕭邦之夢～',
    revisionId: 94743103,
};
const captureProfiles = {
    'zh-Hans': { ...chineseArticle, feature: 'edit citation' },
    'zh-Hant': { ...chineseArticle, feature: 'sources' },
    en: {
        language: 'en',
        title: 'Nintendo',
        revisionId: 1379167316,
        feature: 'formatting',
    },
};

async function saveLedger() {
    await writeFile(
        ledgerPath,
        await format(JSON.stringify(ledger), { parser: 'json', tabWidth: 4 }),
    );
}

async function openSource(browser, article, locale) {
    const context = await browser.newContext({
        viewport: { width: 1366, height: 768 },
        deviceScaleFactor: 1,
        colorScheme: 'light',
        locale,
        serviceWorkers: 'block',
    });
    const writes = await blockWikiWrites(context);
    const apiResponses = [];
    const assets = [];
    const pageErrors = [];
    const pendingResponses = [];
    const nativeDismissals = [];
    const page = await context.newPage();
    await page.addLocatorHandler(
        page.locator('.ve-init-mw-welcomeDialog'),
        async (dialog) => {
            const action = dialog
                .locator('.oo-ui-buttonElement-button')
                .last();
            nativeDismissals.push({
                dialog: 'MediaWiki first-edit welcome',
                action: await action.innerText(),
            });
            await action.click();
        },
    );
    page.on('pageerror', (error) => pageErrors.push(error.message));
    page.on('response', (response) => {
        const url = response.url();
        if (url.includes('/load.php') || /\.(?:css|woff2?)(?:\?|$)/u.test(url))
            assets.push({ url, status: response.status() });
        if (url.includes('/api/rest_v1/page/summary/'))
            pendingResponses.push(
                (async () => {
                    let data;
                    try {
                        data = await response.json();
                    } catch {
                        return;
                    }
                    apiResponses.push({
                        url,
                        status: response.status(),
                        data,
                    });
                })(),
            );
    });
    const url = new URL(
        `https://${article.language}.wikipedia.org/w/index.php`,
    );
    url.search = new URLSearchParams({
        title: article.title,
        oldid: String(article.revisionId),
        action: 'edit',
        veswitched: '1',
        uselang: { 'zh-Hans': 'zh-cn', 'zh-Hant': 'zh-tw' }[locale] ?? locale,
        useskin: 'vector-2022',
    }).toString();
    try {
        const response = await page.goto(url.href, {
            waitUntil: 'domcontentloaded',
            timeout: 60000,
        });
        assert.ok(
            response?.ok(),
            `Wikimedia returned HTTP ${response?.status()}`,
        );
        await page.waitForFunction(
            () => window.mw?.loader?.using && window.mw?.config?.get,
            undefined,
            { timeout: 45000 },
        );
        await page.evaluate(() =>
            window.mw.loader.using(['mediawiki.api', 'mediawiki.util']),
        );
        const source = await page.locator('#wpTextbox1').inputValue();
        const revision = await page.evaluate(async (revisionId) => {
            const response = await new window.mw.Api().get({
                action: 'query',
                prop: 'revisions',
                revids: revisionId,
                rvprop: 'ids|timestamp|content',
                rvslots: 'main',
                formatversion: 2,
            });
            return response.query.pages[0].revisions[0];
        }, article.revisionId);
        assert.equal(revision.revid, article.revisionId);
        const revisionContent = revision.slots.main.content;
        assert.ok(
            source === revisionContent || source === `${revisionContent}\n`,
            'The native textarea must contain the full exact revision, allowing only MediaWiki’s terminal newline.',
        );
        const config = await page.evaluate(() =>
            Object.fromEntries(
                [
                    'wgPageName',
                    'wgRevisionId',
                    'wgCurRevisionId',
                    'wgUserLanguage',
                    'wgContentLanguage',
                    'wgWikiID',
                    'skin',
                ].map((key) => [key, window.mw.config.get(key)]),
            ),
        );
        assert.equal(config.wgWikiID, `${article.language}wiki`);
        const notices =
            article.language === 'zh' ? await prepareCaptureNotices(page) : {};
        const originalReadOnly = await page
            .locator('#wpTextbox1')
            .evaluate((element) => element.readOnly);
        await page.addScriptTag({ content: bundle });
        await expect(page.locator('#kanade-source-editor-panel')).toBeAttached(
            {
                timeout: 45000,
            },
        );
        await page.emulateMedia({ reducedMotion: 'reduce' });
        return {
            context,
            page,
            source,
            writes,
            apiResponses,
            assets,
            pageErrors,
            pendingResponses,
            info: {
                article: article.title,
                revisionId: revision.revid,
                timestamp: revision.timestamp,
                sourceSha256: createHash('sha256')
                    .update(source)
                    .digest('hex'),
                sourceBytes: Buffer.byteLength(source),
                revisionContentSha256: createHash('sha256')
                    .update(revisionContent)
                    .digest('hex'),
                revisionContentBytes: Buffer.byteLength(revisionContent),
                nativeTerminalNewline: source !== revisionContent,
                originalReadOnly,
                nativeDismissals,
                locale,
                url: page.url(),
                config,
                ...notices,
            },
        };
    } catch (error) {
        await context.close();
        throw error;
    }
}

async function openPanel(page, messages) {
    await page
        .locator('#kanade-source-editor-panel a')
        .evaluate((element) => element.click());
    const panel = page.locator('.kanade-source-editor-dialog');
    await expect(panel).toBeVisible({ timeout: 45000 });
    await expect(panel).toHaveAttribute('lang', messages.locale);
    return panel;
}

async function capture(session, feature, details) {
    const {
        page,
        source,
        writes,
        info,
        pendingResponses,
        apiResponses,
        assets,
        pageErrors,
    } = session;
    assert.deepEqual(writes, [], 'Captures must never submit wiki writes.');
    await expect(page.locator('#wpTextbox1')).toHaveValue(source);
    await expect(page.locator('#wpTextbox1')).toHaveJSProperty(
        'readOnly',
        info.originalReadOnly,
    );
    await Promise.all(pendingResponses);
    await page.evaluate(() => document.fonts.ready);
    await page.mouse.move(0, 0);
    const image = documentationScreenshotFilename(feature, info.locale);
    await page.screenshot({
        path: join(imageDirectory, image),
        animations: 'disabled',
    });
    const imageBytes = await readFile(join(imageDirectory, image));
    const imageSha256 = createHash('sha256').update(imageBytes).digest('hex');
    ledger.captures[image] = {
        ...info,
        ...details,
        image,
        imageSha256,
        viewport: page.viewportSize(),
        deviceScaleFactor: 1,
        capturedAt: new Date().toISOString(),
        bundleArtifact,
        bundleSha256,
        apiResponses: [...apiResponses],
        assets: [...assets],
        pageErrors: [...pageErrors],
        writes: [...writes],
        dialogs: await page
            .locator('.cdx-dialog:visible')
            .evaluateAll((dialogs) =>
                dialogs.map((dialog) => ({
                    className: dialog.className,
                    bodyScrollTop:
                        dialog.querySelector('.cdx-dialog__body')?.scrollTop ??
                        null,
                })),
            ),
    };
    await saveLedger();
    console.log(
        `Live captured ${image}: ${info.article}, revision ${info.revisionId}`,
    );
}

async function captureFormatting(page, messages) {
    const editBox = page
        .locator('.cm-editor:visible, #wpTextbox1:visible')
        .first();
    await expect(editBox).toBeVisible({ timeout: 30000 });
    await editBox.evaluate((element) =>
        element.scrollIntoView({ block: 'start' }),
    );

    const dragBar = page.locator('#ext-WikiEditor-bottom-dragbar');
    const bounds = await dragBar.boundingBox();
    assert.ok(bounds, 'The native WikiEditor resize handle is available.');
    const dragX = bounds.x + bounds.width / 2;
    await page.mouse.move(dragX, bounds.y + bounds.height / 2);
    await page.mouse.down();
    await page.mouse.move(dragX, page.viewportSize().height - 24, {
        steps: 12,
    });
    await page.mouse.up();

    const shortcut = page.locator(
        '[data-kanade-quick-access-action="source-editor-codemirror"]',
    );
    await expect(shortcut).toBeVisible();
    if ((await shortcut.textContent()) === messages['dialog.enableCodeMirror'])
        await shortcut.click();
    await expect(shortcut).toHaveText(messages['dialog.disableCodeMirror']);
    const panel = await openPanel(page, messages);
    const preference = panel.getByRole('checkbox', {
        name: messages['dialog.enableCodeMirrorByDefault'],
    });
    await expect(preference).toBeVisible();

    const codeMirror = page.locator('.cm-editor:visible').first();
    const geometry = await codeMirror.evaluate((element) => {
        const { bottom, height } = element.getBoundingClientRect();
        return {
            editBoxHeight: height,
            editorBottom: bottom,
            templateListTop: document
                .querySelector('.templatesUsed')
                .getBoundingClientRect().top,
        };
    });
    assert.ok(geometry.editBoxHeight >= page.viewportSize().height * 0.9);
    assert.ok(geometry.templateListTop >= geometry.editorBottom);
    await panel.locator('.cdx-dialog__body').evaluate((element) => {
        element.scrollTop = 0;
    });
    return {
        state: 'Formatting preferences over the enabled native CodeMirror editor',
        codeMirrorEnabled: await codeMirror.isVisible(),
        codeMirrorDefaultEnabled: await preference.isChecked(),
        ...geometry,
        editorScrollY: await page.evaluate(() => window.scrollY),
        panelText: await panel.innerText(),
    };
}

async function captureReferences(page, messages, feature) {
    await page
        .getByRole('button', {
            name: messages['dialog.referencesTab'],
            exact: true,
        })
        .click();
    const manager = page.getByRole('dialog', {
        name: messages['references.title'],
        exact: true,
    });
    await expect(manager).toBeVisible({ timeout: 45000 });
    await expect(manager).toHaveAttribute('lang', messages.locale);

    const sourceTitle = 'ディレクションチームインタビュー';
    const row = manager
        .getByRole('row')
        .filter({ hasText: sourceTitle })
        .first();
    await expect(row).toBeVisible({ timeout: 45000 });
    if (feature === 'sources') {
        return { state: 'Source list of existing citations' };
    }

    await row
        .getByRole('button', {
            name: messages['lookup.editSource'],
            exact: true,
        })
        .click();
    const draft = page.getByRole('dialog', {
        name: messages['draft.editSourceTitle'],
        exact: true,
    });
    await expect(draft).toBeVisible();
    await expect(draft).toHaveAttribute('lang', messages.locale);
    const preview = draft.getByRole('region', {
        name: messages['draft.sourceCode'],
        exact: true,
    });
    const rows = draft.getByRole('table').getByRole('row');
    await rows
        .nth(-2)
        .evaluate((element) => element.scrollIntoView({ block: 'start' }));
    await expect(preview).toBeInViewport({ ratio: 0.5 });
    return {
        state: 'Editing an existing citation with the preview below its parameters',
        sourceTitle,
    };
}

async function captureView(browser, locale, messages) {
    const article = captureProfiles[locale];
    const session = await openSource(browser, article, locale);
    const { page } = session;
    try {
        const details =
            article.feature === 'formatting'
                ? await captureFormatting(page, messages)
                : await captureReferences(page, messages, article.feature);
        await capture(session, article.feature, details);
    } finally {
        await session.context.close();
    }
}

await mkdir(imageDirectory, { recursive: true });
const proxy = configuredCaptureProxy();
const browser = await chromium.launch({
    headless: true,
    args: ['--disable-http2'],
    ...(proxy ? { proxy } : {}),
});
ledger.browserVersion = browser.version();
try {
    for (const locale of locales) {
        const messages = {
            ...(await readCaptureMessages(root, 'source-editor', locale)),
            locale,
        };
        ledger.failures = ledger.failures.filter(
            (failure) => failure.locale !== locale,
        );
        try {
            console.log(`Live navigation ${locale}: editor`);
            await captureView(browser, locale, messages);
        } catch (error) {
            ledger.failures.push({ locale, error: error.message });
            console.error(`Live capture failed ${locale}: ${error.message}`);
            process.exitCode = 1;
        }
        await saveLedger();
    }
} finally {
    await browser.close();
    await saveLedger();
}
