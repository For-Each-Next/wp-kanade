/**
 * @file tests/wpvg-assessor/browser-startup.test.mjs
 * Purpose: Verify browser startup recovery after a required module fails.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';

test('a failed assessor module load releases both startup guards for a retry', async (t) => {
    const { outputFiles } = await build({
        entryPoints: ['src/wpvg-assessor/app/startup.ts'],
        bundle: true,
        format: 'iife',
        globalName: 'assessorFixture',
        loader: { '.css': 'text' },
        write: false,
    });
    const dom = new JSDOM('<ul id="p-cactions"></ul>', {
        url: 'https://zh.wikipedia.org/wiki/Example_game',
        runScripts: 'outside-only',
    });
    t.after(() => dom.window.close());
    const { window } = dom;
    const { document } = window;
    const config = {
        wgAction: 'view',
        wgDBname: 'zhwiki',
        wgNamespaceNumber: 0,
        wgPageName: 'Example_game',
        wgUserLanguage: 'en',
    };
    const notifications = [];
    let loads = 0;
    window.wpvgAssessorConfig = { logLevel: 'silent' };
    window.mw = {
        config: { get: (name) => config[name] },
        loader: {
            async using() {
                if (++loads === 1)
                    throw new window.Error('Fixture loader down');
                return () => undefined;
            },
        },
        util: {
            addPortletLink(portlet, href, label, id) {
                const item = document.createElement('li');
                const anchor = document.createElement('a');
                item.id = id;
                anchor.href = href;
                anchor.textContent = label;
                item.append(anchor);
                document.getElementById(portlet).append(item);
                return item;
            },
        },
        notify: (message) => notifications.push(message),
    };
    const startWiki = window.eval(
        `${outputFiles[0].text}\nassessorFixture.startWiki;`,
    );
    const guard = Symbol.for('kanade.wpvg-assessor.startup');
    const sumireGuard = Symbol.for('sumire.wpvg-assessor.startup');
    const launcher = '#wp-kanade-wpvg-assessor-launcher';

    startWiki();
    await window[guard];
    assert.equal(window[guard], undefined);
    assert.equal(window[sumireGuard], undefined);
    assert.equal(document.querySelector(launcher), null);
    assert.deepEqual(notifications, [
        'Unable to start Article Assessor: Fixture loader down',
    ]);

    startWiki();
    const retry = window[guard];
    startWiki();
    assert.equal(window[guard], retry);
    await retry;
    assert.ok(window[sumireGuard]);
    assert.equal(document.querySelectorAll(launcher).length, 1);
    assert.equal(loads, 2);
});
