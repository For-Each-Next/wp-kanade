import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { expect, test as base } from '@playwright/test';
import type { Page } from '@playwright/test';

type Basename =
    | 'kanade'
    | 'kanade-standalone'
    | 'kanade-wpvg-assessor'
    | 'kanade-source-editor'
    | 'kanade-rev-copy'
    | 'draft-copy'
    | 'meta-contributions'
    | 'wpvg-assessor'
    | 'wpvg-source-labels';
export type Artifact = `${Basename}.${'min.js' | 'user.js'}`;

const dist = new URL('../../../dist/', import.meta.url);
const documents = new WeakMap<Page, { url: string; html: string }>();

export const test = base.extend<{ offlinePage: void }>({
    offlinePage: [
        async ({ page }, use) => {
            const requests: string[] = [];
            const errors: string[] = [];
            page.on('pageerror', (error) => errors.push(error.message));
            await page.route('**/*', (route) => {
                const fixture = documents.get(page);
                const request = route.request();
                if (
                    fixture &&
                    request.url() === fixture.url &&
                    request.isNavigationRequest()
                ) {
                    return route.fulfill({
                        contentType: 'text/html',
                        body: fixture.html,
                    });
                }
                requests.push(request.url());
                return route.abort('blockedbyclient');
            });
            await use();
            expect(errors, 'Uncaught browser errors').toEqual([]);
            expect(
                requests,
                'Unexpected requests outside the fixture',
            ).toEqual([]);
        },
        { auto: true },
    ],
});

export async function mountPage(page: Page, url: string, html: string) {
    const href = new URL(url).href;
    documents.set(page, { url: href, html: `<!doctype html>${html}` });
    await page.goto(href);
}

export function readArtifact(artifact: Artifact) {
    return readFile(new URL(artifact, dist), 'utf8');
}

export async function install(page: Page, artifact: Artifact) {
    await page.addScriptTag({
        path: fileURLToPath(new URL(artifact, dist)),
    });
}

export async function watchWikiAccess(page: Page) {
    const access = await page.evaluateHandle(() => {
        const calls: string[] = [];
        for (const name of ['mw', 'RLQ']) {
            let value: unknown = Reflect.get(window, name);
            Object.defineProperty(window, name, {
                configurable: true,
                get() {
                    calls.push(`read ${name}`);
                    return value;
                },
                set(next: unknown) {
                    calls.push(`write ${name}`);
                    value = next;
                },
            });
        }
        return calls;
    });
    return () => access.jsonValue();
}

export async function expectNoGlobalExports(page: Page, before: string[]) {
    const added = await page.evaluate(
        (before) =>
            Object.getOwnPropertyNames(window).filter(
                (name) =>
                    !before.includes(name) &&
                    name !== '__managers' &&
                    !/^\d+$/u.test(name) &&
                    !document.getElementById(name),
            ),
        before,
    );
    expect(added).toEqual([]);
}
