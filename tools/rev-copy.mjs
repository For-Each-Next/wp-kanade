/** Build and installation contract for Revision Copy. */

import { revisionCopyHosts } from '#kanade-library/browser-startup/hosts.ts';
import { matchHosts } from '#kanade-tooling/tools.mjs';

export default {
    id: 'rev-copy',
    basename: 'kanade-rev-copy',
    name: 'Revision Copy',
    startupEntrypoint: 'app/startup.ts',
    description:
        'Copy page and permanent revision links as wikitext on Wikimedia sites.',
    license: 'CC0-1.0',
    matches: matchHosts(revisionCopyHosts),
    packages: [],
    noticeSections: [],
    sandbox: 'raw',
    noFrames: true,
    assets: {},
};
