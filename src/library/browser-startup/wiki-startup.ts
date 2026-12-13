/**
 * @file src/library/browser-startup/wiki-startup.ts
 * Purpose: Start wiki tools in the page's own MediaWiki runtime.
 * Contents: Realm checks, ResourceLoader readiness, and page-local ownership.
 */

type WikiRuntime = {
    config: { get(name: 'wgAction'): unknown };
    loader: { using(modules: string[]): PromiseLike<unknown> };
    log?: { warn(...details: unknown[]): void };
};

export type WikiPage<Wiki> = Window & {
    Array?: ArrayConstructor;
    mw?: Wiki;
    RLQ?: { push(entry: [string[], () => void]): unknown };
};

declare const unsafeWindow: Window | undefined;

const readinessCheckInterval = 50;
const maximumReadinessChecks = 200;

function hasPageRealm(page: WikiPage<unknown>): boolean {
    try {
        return page.Array === Array;
    } catch {
        return false;
    }
}

/** Return the page window used for DOM ownership across userscript sandboxes. */
export function getBrowserPage(browser: Window): Window | undefined {
    try {
        return typeof unsafeWindow === 'undefined' ? browser : unsafeWindow;
    } catch {
        return undefined;
    }
}

/** Return the host window when ResourceLoader can consume this script's values. */
export function getWikiPage<Wiki = typeof mw>(
    browser: Window,
): WikiPage<Wiki> | undefined {
    const page: WikiPage<Wiki> | undefined = getBrowserPage(browser);
    return page && hasPageRealm(page) ? page : undefined;
}

export function documentReady(document: Document): Promise<void> {
    if (document.readyState !== 'loading') return Promise.resolve();
    return new Promise((resolve) => {
        document.addEventListener('DOMContentLoaded', () => resolve(), {
            once: true,
        });
    });
}

/** Start once after host readiness. Return false from initialize after handling a failure. */
export function startOnWiki<Wiki extends WikiRuntime>(
    browser: Window,
    page: WikiPage<Wiki>,
    tool: string,
    initialize: (wiki: Wiki, document: Document) => Promise<unknown>,
): Promise<void> {
    if (!hasPageRealm(page)) return Promise.resolve();

    const { document } = browser;
    if (
        !page.mw?.loader &&
        !document.body?.classList.contains('mediawiki') &&
        !document.querySelector('meta[name="generator"][content^="MediaWiki"]')
    ) {
        return Promise.resolve();
    }

    const owner = page as unknown as Record<symbol, unknown>;
    const ownerKey = Symbol.for(`kanade.${tool}.startup`);
    const existing = owner[ownerKey];
    if (existing instanceof Promise) return existing as Promise<void>;
    if (existing) return Promise.resolve();
    let resolveStartup!: () => void;
    let rejectStartup!: (error: unknown) => void;
    const startup = new Promise<void>((resolve, reject) => {
        resolveStartup = resolve;
        rejectStartup = reject;
    });
    owner[ownerKey] = startup;
    // Script entrypoints may launch without awaiting their tool's startup.
    void startup.catch(() => undefined);

    let attempts = 1;
    let waiting = true;
    let timer: number | undefined;

    function releaseOwner() {
        if (owner[ownerKey] === startup) delete owner[ownerKey];
    }

    function stopWaiting() {
        waiting = false;
        if (timer !== undefined) {
            page.clearTimeout(timer);
            timer = undefined;
            page.removeEventListener('pagehide', cancel);
        }
    }

    function cancel() {
        stopWaiting();
        releaseOwner();
        resolveStartup();
    }

    function fail(error: unknown, wiki?: Wiki) {
        stopWaiting();
        releaseOwner();
        rejectStartup(error);
        if (wiki?.log?.warn) wiki.log.warn(`[${tool}]`, error);
        else console.error(`[${tool}] Initialization failed`, error);
    }

    async function initializeOnce(wiki: Wiki) {
        try {
            if ((await initialize(wiki, document)) === false) releaseOwner();
            resolveStartup();
        } catch (error) {
            fail(error, wiki);
        }
    }

    function checkReadiness(): boolean {
        if (!waiting) return true;
        try {
            const wiki = page.mw;
            if (
                typeof wiki?.loader?.using !== 'function' ||
                typeof wiki.config?.get !== 'function' ||
                typeof wiki.config.get('wgAction') !== 'string'
            ) {
                return false;
            }
            stopWaiting();
            void initializeOnce(wiki);
        } catch (error) {
            fail(error);
        }
        return true;
    }

    function poll() {
        if (checkReadiness()) return;
        if (++attempts >= maximumReadinessChecks) cancel();
        else timer = page.setTimeout(poll, readinessCheckInterval);
    }

    if (!checkReadiness()) {
        page.addEventListener('pagehide', cancel, { once: true });
        timer = page.setTimeout(poll, readinessCheckInterval);
        try {
            if (typeof page.mw?.loader?.using !== 'function') {
                // mediawiki.base runs module callbacks as soon as using is ready.
                page.RLQ?.push([[], checkReadiness]);
            }
        } catch {
            // The bounded poll also handles an unavailable host queue.
        }
    }
    return startup;
}
