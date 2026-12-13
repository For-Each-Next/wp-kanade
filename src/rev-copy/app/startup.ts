/**
 * @file src/rev-copy/app/startup.ts
 * Purpose: Coordinate Revision Copy startup across installations.
 * Contents: Startup selection, singleton ownership, and host readiness.
 */

import { isRevisionCopyUrl } from '#kanade-library/browser-startup/hosts.ts';
import { isToolEnabled } from '#kanade-library/browser-startup/selection.ts';
import {
    documentReady,
    getWikiPage,
    startOnWiki,
} from '#kanade-library/browser-startup/wiki-startup.ts';
import { init } from './main';

/** Starts one Revision Copy instance after its host is ready. */
export function start(): void {
    if (
        window.top !== window ||
        !isRevisionCopyUrl(window.location) ||
        !isToolEnabled('rev-copy', window.location.search)
    ) {
        return;
    }
    const page = getWikiPage(window);
    if (!page) return;
    void startOnWiki(window, page, 'rev-copy', async (wiki, document) => {
        await wiki.loader.using(['mediawiki.util', 'mediawiki.api']);
        await documentReady(document);
        init();
    });
}
