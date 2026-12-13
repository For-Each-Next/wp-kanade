/**
 * @file tests/library/wiki-startup.test.ts
 * Purpose: Verify shared MediaWiki startup and ownership across installations.
 * Contents: Realm isolation, ResourceLoader ordering, cancellation, and retry.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import {
    getWikiPage,
    startOnWiki,
    type WikiPage,
} from '../../src/library/browser-startup/wiki-startup.ts';

type QueueEntry = [string[], () => void];

const tool = 'draft-copy';
const startupKey = Symbol.for(`kanade.${tool}.startup`);

function pageFixture(mediaWikiPage = true) {
    const listeners = new Map<string, () => void>();
    const timers = new Map<number, () => void>();
    const warnings: unknown[][] = [];
    let timerId = 0;
    const wiki = {
        config: { get: (_name: 'wgAction'): unknown => 'view' },
        loader: { using: async () => undefined },
        log: { warn: (...details: unknown[]) => warnings.push(details) },
    };
    const page = {
        Array,
        document: {
            body: { classList: { contains: () => mediaWikiPage } },
            querySelector: () => null,
        },
        addEventListener(type: string, listener: () => void) {
            listeners.set(type, listener);
        },
        removeEventListener(type: string, listener: () => void) {
            assert.equal(listeners.get(type), listener);
            listeners.delete(type);
        },
        setTimeout(callback: () => void, delay: number) {
            assert.equal(delay, 50);
            timers.set(++timerId, callback);
            return timerId;
        },
        clearTimeout(id: number) {
            timers.delete(id);
        },
    } as unknown as WikiPage<typeof wiki>;
    return {
        listeners,
        page,
        timers,
        warnings,
        wiki,
        tick() {
            const next = timers.entries().next();
            assert.ok(!next.done);
            const [id, callback] = next.value;
            timers.delete(id);
            callback();
        },
    };
}

test('an isolated script leaves the page runtime and queue untouched', () => {
    const { page, timers, listeners } = pageFixture();
    page.Array = runInNewContext('Array') as ArrayConstructor;
    for (const name of ['mw', 'RLQ']) {
        Object.defineProperty(page, name, {
            get() {
                assert.fail(`read page ${name} across realms`);
            },
        });
    }
    assert.equal(getWikiPage(page), undefined);
    startOnWiki(page, page, tool, async () => assert.fail('initialized'));
    assert.equal(timers.size, 0);
    assert.equal(listeners.size, 0);
    assert.equal(Reflect.get(page, startupKey), undefined);
});

test('wiki startup skips a page binding denied by the script manager', (t) => {
    const { page } = pageFixture();
    Object.defineProperty(globalThis, 'unsafeWindow', {
        configurable: true,
        get() {
            throw new Error('Access denied');
        },
    });
    t.after(() => Reflect.deleteProperty(globalThis, 'unsafeWindow'));
    assert.equal(getWikiPage(page), undefined);
});

test('a non-wiki document has no pending startup', () => {
    const { page, timers, listeners } = pageFixture(false);
    const queue: QueueEntry[] = [];
    page.RLQ = queue;
    assert.equal(getWikiPage(page), page);
    startOnWiki(page, page, tool, async () => assert.fail('initialized'));
    assert.deepEqual(queue, []);
    assert.equal(timers.size, 0);
    assert.equal(listeners.size, 0);
    assert.equal(Reflect.get(page, startupKey), undefined);
});

test('pending and complete wiki startups share one page owner', () => {
    const { page, wiki, listeners, timers } = pageFixture();
    const queue: QueueEntry[] = [];
    page.RLQ = queue;
    const sandbox = { document: page.document } as Window;
    let initialized = 0;
    const start = () =>
        startOnWiki(sandbox, page, tool, async (runtime, document) => {
            assert.equal(runtime, wiki);
            assert.equal(document, page.document);
            initialized += 1;
        });
    const pending = start();
    const owner = Reflect.get(page, startupKey);
    assert.equal(pending, owner);
    assert.equal(start(), pending);
    assert.equal(Reflect.get(sandbox, startupKey), undefined);
    assert.equal(queue.length, 1);
    assert.equal(initialized, 0);
    assert.equal(timers.size, 1);

    const [modules, ready] = queue[0];
    assert.deepEqual(modules, []);
    page.mw = wiki;
    ready();
    ready();
    assert.equal(start(), pending);
    assert.equal(initialized, 1);
    assert.equal(Reflect.get(page, startupKey), owner);
    assert.equal(listeners.size, 0);
    assert.equal(timers.size, 0);
});

test('readiness polling waits for the MediaWiki page configuration', () => {
    const { page, wiki, tick, timers, listeners } = pageFixture();
    const config: { action?: string } = {};
    page.mw = { ...wiki, config: { get: () => config.action } };
    let initialized = 0;
    startOnWiki(page, page, tool, async () => (initialized += 1));
    assert.equal(timers.size, 1);
    tick();
    assert.equal(initialized, 0);
    assert.equal(timers.size, 1);

    config.action = 'view';
    tick();
    assert.equal(initialized, 1);
    assert.equal(timers.size, 0);
    assert.equal(listeners.size, 0);
});

test('readiness polling works even when the host does not run queued callbacks', async () => {
    const { page, wiki, tick, timers, listeners } = pageFixture();
    const queue: QueueEntry[] = [];
    page.RLQ = queue;
    let initialized = 0;
    const startup = startOnWiki(page, page, tool, async () => {
        initialized += 1;
    });
    assert.equal(queue.length, 1);

    page.mw = wiki;
    tick();
    await startup;
    queue[0][1]();
    assert.equal(initialized, 1);
    assert.equal(listeners.size, 0);
    assert.equal(timers.size, 0);
});

test('page navigation cancels pending queue callbacks and timers', () => {
    for (const hasQueue of [true, false]) {
        const { page, wiki, listeners, timers } = pageFixture();
        const queue: QueueEntry[] = [];
        if (hasQueue) page.RLQ = queue;
        let initialized = 0;
        const start = () => {
            startOnWiki(page, page, tool, async () => (initialized += 1));
        };
        start();
        assert.equal(timers.size, 1);
        const departure = listeners.get('pagehide');
        assert.ok(departure);
        departure();

        page.mw = wiki;
        for (const [, ready] of queue) ready();
        assert.equal(initialized, 0);
        assert.equal(timers.size, 0);
        assert.equal(listeners.size, 0);
        assert.equal(Reflect.get(page, startupKey), undefined);
        start();
        assert.equal(initialized, 1);
    }
});

test('the fallback stops polling after the readiness window', async () => {
    for (const hasQueue of [true, false]) {
        const { page, tick, timers, listeners } = pageFixture();
        if (hasQueue) page.RLQ = [];
        const startup = startOnWiki(page, page, tool, async () =>
            assert.fail('initialized'),
        );
        for (let attempt = 1; attempt < 200; attempt += 1) tick();
        await startup;
        assert.equal(timers.size, 0);
        assert.equal(listeners.size, 0);
        assert.equal(Reflect.get(page, startupKey), undefined);
    }
});

test('an initialization failure releases the owner and can be retried', async () => {
    const { page, wiki, warnings } = pageFixture();
    const error = new Error('Fixture initialization failure');
    page.mw = wiki;
    await assert.rejects(
        startOnWiki(page, page, tool, async () => {
            throw error;
        }),
        error,
    );
    assert.deepEqual(warnings, [[`[${tool}]`, error]]);
    assert.equal(Reflect.get(page, startupKey), undefined);

    let initialized = false;
    startOnWiki(page, page, tool, async () => {
        initialized = true;
    });
    assert.equal(initialized, true);
    assert.ok(Reflect.get(page, startupKey));
});
