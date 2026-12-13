import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { buildCodexRuntime } from '#kanade-test/codex-runtime.mjs';

const origin = 'https://meta.wikimedia.org';
const owner = 'For Each ... Next';
const title = `User:${owner}`;
const baseRevision = 125;
const previewTarget = '/wiki/Fixture_preview_target';
const revisedEntry = 'Harbor Lights revised';
const savedSummary = 'Updated the Harbor Lights work in progress.';
const profile = `Profile introduction.

== Contributions ==

=== In progress ===

{{/|working|site=zh|data=

<!-- In progress 01 -->
; title : Harbor Lights
; type : draft

}}

== Other ==
Unrelated profile text.
`;

test.use({ viewport: { width: 375, height: 667 } });

async function openEditor(
    page,
    { source = profile, lookup, language = 'en' } = {},
) {
    const [bundle, codexRuntime, codexStyles] = await Promise.all([
        readFile(
            new URL(
                '../../../dist/meta-contributions.min.js',
                import.meta.url,
            ),
            'utf8',
        ),
        buildCodexRuntime(),
        readFile(
            new URL(
                import.meta.resolve('@wikimedia/codex/dist/codex.style.css'),
            ),
            'utf8',
        ),
    ]);
    const requests = [];
    const lookups = [];
    await page.route('**/*', async (route) => {
        const request = route.request();
        const url = new URL(request.url());
        if (url.origin !== origin) {
            if (!lookup || url.pathname !== '/w/api.php') return route.abort();
            const parameters = Object.fromEntries(url.searchParams);
            lookups.push({ site: url.hostname, ...parameters });
            const json = await lookup(parameters);
            return json
                ? route.fulfill({
                      json,
                      headers: { 'access-control-allow-origin': '*' },
                  })
                : route.abort();
        }
        if (url.pathname === '/wiki/User:For_Each_..._Next') {
            return route.fulfill({
                contentType: 'text/html',
                body: `<!doctype html><html lang="en"><body class="mediawiki">
                    <nav id="p-views" class="mw-portlet"><ul>
                        <li id="ca-edit"><a href="?action=edit">Edit</a></li>
                    </ul></nav>
                    <h1 id="firstHeading">${title}</h1>
                    <p id="notice"></p></body></html>`,
            });
        }
        if (url.pathname !== '/w/api.php') return route.abort();
        const parameters = Object.fromEntries(
            request.method() === 'GET'
                ? url.searchParams
                : new URLSearchParams(request.postData()),
        );
        requests.push(parameters);
        switch (parameters.action) {
            case 'query':
                return route.fulfill({
                    json: {
                        query: {
                            pages: [
                                {
                                    title,
                                    ns: 2,
                                    revisions: [
                                        {
                                            revid: baseRevision,
                                            slots: {
                                                main: {
                                                    contentmodel: 'wikitext',
                                                    content: source,
                                                },
                                            },
                                        },
                                    ],
                                },
                            ],
                        },
                    },
                });
            case 'parse': {
                const name = parameters.text.includes(revisedEntry)
                    ? revisedEntry
                    : 'Harbor Lights';
                const item = parameters.text.includes(
                    'profile_header|lang=en',
                );
                const link = `<a href="./Fixture_preview_target">${name}</a>`;
                return route.fulfill({
                    json: {
                        parse: {
                            text: item
                                ? `<div class="mw-parser-output">${link}</div>`
                                : `<div class="mw-parser-output">
                                <h2 id="Contributions">Contributions</h2><p>${link}</p>
                                <h2 id="Other">Other</h2><p>Unrelated profile text.</p>
                            </div>`,
                        },
                    },
                });
            }
            case 'edit':
                return route.fulfill({
                    json: { edit: { result: 'Success', newrevid: 126 } },
                });
            default:
                return route.abort();
        }
    });
    await page.goto(`${origin}/wiki/User:For_Each_..._Next`);
    await page.addStyleTag({ content: codexStyles });
    await page.addScriptTag({ content: codexRuntime });
    await page.evaluate(
        ({ owner, language }) => {
            const config = {
                wgAction: 'view',
                wgNamespaceNumber: 2,
                wgTitle: owner,
                wgUserName: owner,
                wgUserLanguage: language,
            };
            window.mw = {
                config: { get: (name) => config[name] },
                loader: {
                    async using() {
                        return (name) => window.kanadeTestModules[name];
                    },
                },
                Api: class {
                    async get(parameters) {
                        const query = new URLSearchParams(parameters);
                        return (await fetch(`/w/api.php?${query}`)).json();
                    }

                    async post(parameters) {
                        return (
                            await fetch('/w/api.php', {
                                method: 'POST',
                                body: new URLSearchParams(parameters),
                            })
                        ).json();
                    }

                    postWithEditToken(parameters) {
                        return this.post({
                            ...parameters,
                            token: 'fixture-edit-token',
                        });
                    }
                },
                util: {
                    addPortletLink(portlet, href, label, id) {
                        const item = document.createElement('li');
                        item.id = id;
                        const link = document.createElement('a');
                        link.href = href;
                        link.textContent = label;
                        item.append(link);
                        document.querySelector(`#${portlet} ul`).append(item);
                        return item;
                    },
                },
                notify(message) {
                    document.getElementById('notice').textContent = message;
                },
            };
        },
        { owner, language },
    );
    await page.addScriptTag({ content: bundle });

    const editLink = page.locator('#ca-meta-contributions a');
    await editLink.click();
    const editor = page.getByRole('dialog');
    await expect(editor).toBeVisible();
    return { editor, editLink, requests, lookups };
}

async function expectContentHeight(iframe) {
    await expect
        .poll(() =>
            iframe.evaluate((element) => {
                const body = element.contentDocument?.body;
                return (
                    element.clientHeight > 0 &&
                    element.clientHeight ===
                        Math.ceil(body?.getBoundingClientRect().height ?? 0)
                );
            }),
        )
        .toBe(true);
}

test('both profile review actions keep edits local until Save on Meta-Wiki', async ({
    page,
}) => {
    const { editor, editLink, requests } = await openEditor(page);
    const list = editor.getByRole('navigation', { name: 'Contributions' });
    const entry = list.getByRole('button', { name: /01 Harbor Lights/ });
    const pageTitle = editor.getByRole('textbox', {
        name: 'Page title',
        exact: true,
    });
    await expect(pageTitle).toBeHidden();
    await entry.click();
    await expect(pageTitle).toBeFocused();
    await expect(list).toBeHidden();
    await editor.getByRole('button', { name: 'Back to list' }).click();
    await expect(entry).toBeFocused();
    await entry.click();
    await pageTitle.fill(revisedEntry);
    expect(requests.filter(({ action }) => action === 'edit')).toEqual([]);

    await editor.getByRole('button', { name: 'Save', exact: true }).click();
    const review = page.getByRole('dialog', {
        name: 'Preview profile changes',
    });
    await expect(review).toBeVisible();
    const iframe = review.locator('iframe[title="Preview profile changes"]');
    await expectContentHeight(iframe);
    const preview = iframe.contentFrame();
    const link = preview.getByRole('link', { name: revisedEntry });
    await expect(link).toHaveAttribute('href', `${origin}${previewTarget}`);
    await expect(link).toHaveAttribute('target', '_blank');
    await page
        .context()
        .route(`${origin}${previewTarget}`, (route) =>
            route.fulfill({ body: 'Fixture destination' }),
        );
    const opened = page.waitForEvent('popup');
    await link.click();
    const popup = await opened;
    await expect(popup).toHaveURL(`${origin}${previewTarget}`);
    await popup.close();
    await expect(preview.getByText('Unrelated profile text.')).toHaveCount(0);
    expect(requests.filter(({ action }) => action === 'edit')).toEqual([]);

    await review.getByRole('button', { name: 'Back to editing' }).click();
    await expect(
        editor.getByRole('textbox', { name: 'Page title', exact: true }),
    ).toHaveValue(revisedEntry);
    await expect(
        editor.getByRole('button', { name: 'Save', exact: true }),
    ).toBeFocused();
    await editor.getByRole('button', { name: 'Preview', exact: true }).click();
    const summary = review.getByRole('textbox', { name: 'Edit summary' });
    await expect(summary).toHaveValue(/In progress/);
    await summary.fill(savedSummary);
    expect(requests.filter(({ action }) => action === 'edit')).toEqual([]);
    await review.getByRole('button', { name: 'Save on Meta-Wiki' }).click();

    await expect(
        review.getByText('Changes saved to Meta-Wiki.'),
    ).toBeVisible();
    await expect(
        review.getByRole('link', { name: 'View saved revision' }),
    ).toHaveAttribute(
        'href',
        `${origin}/wiki/Special:PermaLink/126#Contributions`,
    );
    expect(requests.filter(({ action }) => action === 'edit')).toEqual([
        expect.objectContaining({
            title,
            text: profile.replace(
                '; title : Harbor Lights',
                `; title : ${revisedEntry}`,
            ),
            summary: savedSummary,
            baserevid: String(baseRevision),
            assert: 'user',
            assertuser: owner,
        }),
    ]);
    await review.getByRole('button', { name: 'Done' }).click();
    await expect(review).toHaveCount(0);
    await expect(editLink).toHaveAccessibleName('Edit contributions');
    await expect(editLink).toBeFocused();
});

test('moves reviews to the discussion title with assessment choices for the activity', async ({
    page,
}) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    const finishLookup = Promise.withResolvers();
    const source = profile
        .replace(
            '; title : Harbor Lights\n; type : draft',
            `; title : Harbor Lights#Development
; type : rev
; site : en
; talk : Wikipedia:Good article review#Source_notes
; label : Harbor Lights
; date : 2026-05
; note : Checking the sources
; note : Second note

<!-- In progress 01 -->
; title : Mountain Pass
; type : rev
; talk : 討論:Mountain Pass#潤色意見_2`,
        )
        .replace('<!-- In progress 01 -->', '<!-- In progress 02 -->')
        .replace(
            '== Other ==',
            `=== Reviews ===

{{/|contributions|site=zh|data=

}}

== Other ==`,
        );
    const { editor, requests, lookups } = await openEditor(page, {
        source,
        language: 'zh-hant',
        async lookup({ prop, titles, page }) {
            if (
                prop === 'info' &&
                titles === 'Wikipedia:Good article review'
            ) {
                await finishLookup.promise;
                return {
                    query: {
                        pages: [
                            {
                                ns: 4,
                                title: titles,
                            },
                        ],
                    },
                };
            }
            if (prop === 'tocdata' && page === 'Talk:Harbor Lights') {
                return {
                    parse: {
                        title: 'Talk:Harbour Lights',
                        tocdata: { sections: [{ anchor: 'Source_notes' }] },
                    },
                };
            }
        },
    });
    const titleField = editor.getByRole('textbox', {
        name: '頁面標題',
        exact: true,
    });
    const rating = editor.getByRole('combobox', { name: '評級' });
    const move = editor.getByRole('button', { name: '移至評審' });
    await move.click();
    try {
        await expect(
            editor.getByRole('button', { name: '正在查詢頁面…' }),
        ).toBeDisabled();
        await expect(titleField).toBeDisabled();
    } finally {
        finishLookup.resolve();
    }
    await expect(titleField).toHaveValue('Talk:Harbour Lights#Source_notes');
    await expect(titleField).toBeFocused();
    await expect(
        editor.getByRole('button', { name: '評審', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(
        editor.getByRole('textbox', { name: /顯示文字/ }),
    ).toHaveValue('Harbor Lights');
    await expect(
        editor.getByRole('textbox', { name: /語言代碼/ }),
    ).toHaveValue('en');
    await expect(editor.getByRole('textbox', { name: /日期/ })).toHaveValue(
        '2026-05',
    );
    await expect(
        editor
            .getByRole('group', { name: '備註 1', exact: true })
            .getByRole('textbox', { name: '自訂文字' }),
    ).toHaveValue('Checking the sources');
    await expect(
        editor.locator('.contrib-editor > fieldset > legend'),
    ).toHaveText(['基本資料', '備註 1', '備註 2']);
    const entryActions = editor.locator('.contrib-editor > :last-child');
    await expect(
        entryActions.getByRole('button', { name: '刪除', exact: true }),
    ).toBeVisible();
    await expect(
        entryActions.getByRole('button', { name: '儲存', exact: true }),
    ).toBeVisible();
    await expect(rating).toHaveValue('優良條目評審 (ga-rev)');
    await rating.press('ArrowDown');
    await expect(
        editor.getByRole('option', { name: '同儕評審 (pr)' }),
    ).toBeVisible();
    await expect(
        editor.getByRole('option', { name: '潤飾 (ce)' }),
    ).toHaveCount(0);

    const itemFrame = editor.locator('iframe[title="紀錄預覽"]');
    await expect(itemFrame).toHaveCount(0);
    await editor.getByText('紀錄預覽', { exact: true }).click();
    await expectContentHeight(itemFrame);
    await expect(
        itemFrame.contentFrame().getByRole('link', { name: 'Harbor Lights' }),
    ).toHaveAttribute('href', `${origin}${previewTarget}`);
    const sourcePreview = editor.locator('pre[aria-label="維基原始碼"]');
    await expect(sourcePreview).toBeVisible();
    await expect(sourcePreview).toContainText(
        '; title : Talk:Harbour Lights#Source_notes',
    );
    await expect(
        sourcePreview.locator('[data-syntax="template"]').first(),
    ).toBeVisible();
    await expect(
        sourcePreview.locator('[data-syntax="field"]').first(),
    ).toHaveCSS('font-weight', '700');

    await editor.getByRole('button', { name: '進行中', exact: true }).click();
    await editor.getByRole('radio', { name: '潤飾' }).check();
    await move.click();
    await expect(titleField).toHaveValue('討論:Mountain Pass#潤色意見_2');
    await expect(rating).toHaveValue('潤飾 (ce)');
    await rating.press('ArrowDown');
    await expect(editor.getByRole('option', { name: '未指定' })).toBeVisible();
    await expect(
        editor.getByRole('option', { name: '同儕評審 (pr)' }),
    ).toHaveCount(0);
    await editor.getByRole('option', { name: '未指定' }).click();
    await expect(rating).toHaveValue('');

    await editor.getByRole('button', { name: '預覽', exact: true }).click();
    await expect(
        page.getByRole('dialog', { name: '預覽資料變更' }),
    ).toBeVisible();
    expect(requests.filter(({ action }) => action === 'edit')).toEqual([]);
    expect(
        requests.findLast(({ action }) => action === 'parse').text,
    ).toContain('; status : ga-rev');
    expect(lookups).toEqual([
        expect.objectContaining({
            site: 'en.wikipedia.org',
            prop: 'info',
            titles: 'Wikipedia:Good article review',
        }),
        expect.objectContaining({
            site: 'en.wikipedia.org',
            prop: 'tocdata',
            page: 'Talk:Harbor Lights',
        }),
        expect.objectContaining({
            site: 'zh.wikipedia.org',
            prop: 'info',
            titles: '討論:Mountain Pass',
        }),
    ]);
});
