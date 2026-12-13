/**
 * @file src/source-editor/features/source-manager/styles.ts
 * Purpose: Installs Source Editor styles bundled with the gadget.
 *
 * Contents: Installation of shared and dialog-specific styles.
 */

import { SOURCE_MANAGER_DIALOG_STYLES } from './dialogs.ts';

let installed = false;

/** Adds the gadget stylesheet to the page once. */
export function installSourceManagerStyles(): void {
    if (installed) {
        return;
    }
    const css = getBundledStyles();
    if (css !== '') {
        mw.util.addCSS(css);
    }
    installed = true;
}

/**
 * Returns the stylesheet injected by the gadget build.
 *
 * @returns The stylesheet injected by the gadget build.
 */
function getBundledStyles(): string {
    const sharedStyles =
        typeof __SOURCE_EDITOR_SOURCE_MANAGER_STYLES__ === 'undefined'
            ? ''
            : __SOURCE_EDITOR_SOURCE_MANAGER_STYLES__;
    return [sharedStyles, SOURCE_MANAGER_DIALOG_STYLES]
        .filter(Boolean)
        .join('\n');
}
