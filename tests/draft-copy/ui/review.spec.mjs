import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

const artifact = new URL('../../../dist/draft-copy.min.js', import.meta.url);
const origin = 'https://zh.wikipedia.org';
const article = 'Harbor Lights';
const draft = `Draft:${article}`;
const body = 'Harbor Lights is an example article.';
const sourceTimestamp = '2026-11-25T12:34:56Z';
const targetTimestamp = '2026-11-25T12:38:00Z';
const startTimestamp = '2026-11-25T12:40:00Z';
const editToken = 'fixture-edit-token';
const draftText = [
    `{{Draft|${article}}}`,
    '{{Todo|inner=',
    '}}',
    '{{Section sizes|bytes_heatmap=ignore_appendices}}',
    '',
    body,
].join('\n');

function revision(revid, timestamp, content) {
    return {
        revid,
        timestamp,
        slots: { main: { contentmodel: 'wikitext', content } },
    };
}

async function addWikiRuntime(page, sourceTitle, sourceNamespace) {
    await page.evaluate(
        ({ sourceTitle, sourceNamespace }) => {
            const config = {
                wgAction: 'view',
                wgArticleId: 7,
                wgDBname: 'zhwiki',
                wgNamespaceIds: { draft: 118 },
                wgNamespaceNumber: sourceNamespace,
                wgPageContentModel: 'wikitext',
                wgPageName: sourceTitle,
                wgRevisionId: 41,
                wgUserLanguage: 'en',
            };
            const makeTitle = (namespace, name) => ({
                getFragment: () => null,
                getMainText: () => name,
                getNamespaceId: () => namespace,
                getPrefixedText: () =>
                    namespace === 118 ? `Draft:${name}` : name,
            });
            window.mw = {
                config: { get: (name) => config[name] },
                loader: { async using() {} },
                Title: {
                    makeTitle,
                    newFromText: (title) =>
                        title.startsWith('Draft:')
                            ? makeTitle(118, title.slice('Draft:'.length))
                            : makeTitle(0, title),
                },
                Api: class {
                    async get(parameters) {
                        const query = new URLSearchParams(parameters);
                        return (await fetch(`/w/api.php?${query}`)).json();
                    }

                    async post(parameters) {
                        const query = new URLSearchParams(parameters);
                        return (
                            await fetch(`/w/api.php?${query}`, {
                                method: 'POST',
                            })
                        ).json();
                    }
                },
                user: { options: { get: () => null } },
                util: {
                    addPortletLink(portlet, href, label, id) {
                        const item = document.createElement('li');
                        item.id = id;
                        const link = document.createElement('a');
                        link.href = href;
                        link.textContent = label;
                        item.append(link);
                        document.getElementById(portlet).append(item);
                        return item;
                    },
                    getUrl(title, parameters) {
                        const query = new URLSearchParams({
                            title,
                            ...parameters,
                        });
                        return `/w/index.php?${query}`;
                    },
                },
                notify(message) {
                    document.getElementById('notice').textContent = message;
                },
            };
        },
        { sourceTitle, sourceNamespace },
    );
}

for (const mirroring of [true, false]) {
    test(
        mirroring
            ? 'Copy to draft opens a native preview'
            : 'Publish draft opens a native diff',
        async ({ page }) => {
            const sourceTitle = mirroring ? article : draft;
            const targetTitle = mirroring ? draft : article;
            const sourceNamespace = mirroring ? 0 : 118;
            const targetNamespace = mirroring ? 118 : 0;
            const apiActions = [];
            await page.route('**/*', async (route) => {
                const request = route.request();
                const url = new URL(request.url());
                if (url.origin !== origin) return route.abort();
                if (url.pathname.startsWith('/wiki/')) {
                    return route.fulfill({
                        contentType: 'text/html',
                        body: '<body class="mediawiki"><ul id="p-cactions"></ul><p id="notice"></p></body>',
                    });
                }
                if (
                    url.pathname === '/w/index.php' &&
                    request.method() === 'POST'
                ) {
                    return route.fulfill({
                        contentType: 'text/html',
                        body: '<h1>Native edit review</h1>',
                    });
                }
                if (url.pathname !== '/w/api.php') return route.abort();

                const action = url.searchParams.get('action');
                apiActions.push([request.method(), action]);
                const sourceRevision = revision(
                    41,
                    sourceTimestamp,
                    mirroring ? body : draftText,
                );
                const targetRevision = revision(
                    42,
                    targetTimestamp,
                    'Existing article.',
                );
                const source = {
                    title: sourceTitle,
                    ns: sourceNamespace,
                    pageid: 7,
                    revisions: [sourceRevision],
                };
                const target = mirroring
                    ? {
                          title: targetTitle,
                          ns: targetNamespace,
                          missing: true,
                      }
                    : {
                          title: targetTitle,
                          ns: targetNamespace,
                          pageid: 8,
                          revisions: [targetRevision],
                      };
                const row =
                    url.searchParams.has('revids') ||
                    url.searchParams.get('pageids') === '7'
                        ? source
                        : target;
                return route.fulfill({
                    json: {
                        curtimestamp: startTimestamp,
                        query: {
                            pages: [row],
                            tokens: { csrftoken: editToken },
                        },
                    },
                });
            });
            await page.goto(
                `${origin}/wiki/${encodeURIComponent(sourceTitle)}`,
            );
            await addWikiRuntime(page, sourceTitle, sourceNamespace);
            await page.addScriptTag({
                content: await readFile(artifact, 'utf8'),
            });

            const [review] = await Promise.all([
                page.waitForRequest(
                    (request) =>
                        request.isNavigationRequest() &&
                        request.method() === 'POST',
                ),
                page
                    .getByRole('link', {
                        name: mirroring ? 'Copy to draft' : 'Publish draft',
                    })
                    .click(),
            ]);
            await expect(
                page.getByRole('heading', { name: 'Native edit review' }),
            ).toBeVisible();
            const destination = new URL(review.url());
            expect(destination.searchParams.get('title')).toBe(targetTitle);
            expect(destination.searchParams.get('action')).toBe('submit');
            const data = await new Response(review.postDataBuffer(), {
                headers: { 'content-type': review.headers()['content-type'] },
            }).formData();
            expect(data.get(mirroring ? 'wpPreview' : 'wpDiff')).toBe('1');
            expect(data.get(mirroring ? 'wpDiff' : 'wpPreview')).toBeNull();
            expect(data.get('wpSave')).toBeNull();
            expect(data.get('wpEditToken')).toBe(editToken);
            expect(data.get('editRevId')).toBe(mirroring ? '0' : '42');
            expect(data.get('wpSummary')).toContain(`[[${sourceTitle}]]`);
            expect(data.get('wpSummary')).toContain('[[Special:PermaLink/41|');
            expect(data.get('wpTextbox1')).toContain(body);
            if (mirroring)
                expect(data.get('wpTextbox1')).toContain(
                    `{{Draft|${article}}}`,
                );
            else expect(data.get('wpTextbox1')).toBe(body);
            expect(apiActions).toEqual(
                Array.from({ length: mirroring ? 2 : 4 }, () => [
                    'GET',
                    'query',
                ]),
            );
        },
    );
}
