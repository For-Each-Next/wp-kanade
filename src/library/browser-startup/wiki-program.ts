/**
 * @file src/library/browser-startup/wiki-program.ts
 * Purpose: Run the aggregate wiki program in the page's JavaScript world.
 * Contents: Native load detection and the Tampermonkey page handoff.
 */

import { getWikiPage } from './wiki-startup.ts';

declare const unsafeWindow: Window | undefined;
declare const GM_addElement:
    | ((
          tag: 'script',
          attributes: { textContent: string },
      ) => HTMLScriptElement | null)
    | undefined;

/** Identify native loads that can use Meta's verified-profile fallback. */
export function isNativeWikiLoad(): boolean {
    try {
        return window === globalThis && typeof unsafeWindow === 'undefined';
    } catch {
        return false;
    }
}

/** The build supplies a closed function so only its code and tool selection cross worlds. */
export function runWikiProgram(
    start: (selectedTools: readonly boolean[]) => void,
    selectedTools: readonly boolean[],
): void {
    if (window === globalThis && getWikiPage(window) === window) {
        start(selectedTools);
        return;
    }

    const message = '[Kanade] Wiki tools could not start in the page context';
    try {
        if (typeof GM_addElement !== 'function') {
            console.warn(
                message,
                'Tampermonkey GM_addElement is unavailable.',
            );
            return;
        }
        const confirmation = 'data-kanade-wiki-started';
        const script = GM_addElement('script', {
            textContent:
                `(${start.toString()})(${JSON.stringify(selectedTools)});` +
                `document.currentScript?.setAttribute('${confirmation}', '');`,
        });
        const started = script?.hasAttribute(confirmation);
        script?.remove();
        if (!started) {
            console.warn(
                message,
                'Tampermonkey did not execute the wiki program.',
            );
        }
    } catch (error) {
        console.warn(message, error);
    }
}
