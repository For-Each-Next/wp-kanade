/**
 * @file src/wpvg-assessor/app/startup.ts
 * Purpose: Browser entry point for the Article Assessor gadget.
 *
 * Contents: MediaWiki readiness and startup dispatch.
 */

import { assessorWikiOrigin } from '#kanade-library/browser-startup/hosts.ts';
import { isToolEnabled } from '#kanade-library/browser-startup/selection.ts';
import {
    documentReady,
    getBrowserPage,
    getWikiPage,
    startOnWiki,
} from '#kanade-library/browser-startup/wiki-startup.ts';
import { isAssessorExternalSource } from '../domain/source-links.ts';
import { installAssessorSourceLinks } from '../platform/browser/source-links.ts';
import { start as startAssessor } from './main.ts';

function isSelected(browser: Window): boolean {
    return (
        browser.top === browser &&
        isToolEnabled('wpvg-assessor', browser.location.search)
    );
}

/** Decorate PetScan results using only the page document. */
export function startPetScan(browser: Window = window): void {
    if (
        !isSelected(browser) ||
        !isAssessorExternalSource(browser.location.href)
    ) {
        return;
    }
    installAssessorSourceLinks(
        getBrowserPage(browser) ?? browser,
        browser.document,
    );
}

/** Start the assessor interface in the Chinese Wikipedia page realm. */
export function startWiki(browser: Window = window): void {
    if (browser.location.origin !== assessorWikiOrigin || !isSelected(browser))
        return;
    const page = getWikiPage(browser);
    if (!page) return;
    void startOnWiki(
        browser,
        page,
        'wpvg-assessor',
        async (wiki, document) => {
            await documentReady(document);
            return startAssessor(wiki, page);
        },
    );
}
