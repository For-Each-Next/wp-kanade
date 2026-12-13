/**
 * @file src/library/mediawiki-runtime/notifications.ts
 * Purpose: Deliver action notifications through the MediaWiki host.
 * Contents: Native delivery and tool-scoped notifier setup.
 */

import { createActionNotifier } from '../notifications/action-notifier.ts';
import type { ActionNotifier } from '../notifications/contracts.ts';

export function createMediaWikiActionNotifier(toolId: string): ActionNotifier {
    return createActionNotifier(toolId, (message, options) =>
        mw.notify(message, options),
    );
}
