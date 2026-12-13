/**
 * @file src/rev-copy/types/host.d.ts
 * Purpose: Declare the gadget's browser configuration.
 *
 * Contents: Link defaults and row display settings.
 */

interface Window {
    revCopyConfig?: {
        homeWiki?: string;
        displayWikitext?: boolean;
    };
}
