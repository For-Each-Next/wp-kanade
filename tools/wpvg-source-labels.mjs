/** Build and installation contract for WPVG Source Labels. */

import { reviewHosts } from '#kanade-library/browser-startup/hosts.ts';
import { matchHosts, homepage } from '#kanade-tooling/tools.mjs';

const reviewGrants = [
    'GM_addStyle',
    'GM_getValue',
    'GM_setValue',
    'GM_registerMenuCommand',
    'GM_xmlhttpRequest',
];
const reviewConnect = ['en.wikipedia.org'];
const reviewMatches = matchHosts(reviewHosts);

export default {
    basename: 'wpvg-source-labels',
    id: 'wpvg-source-labels',
    name: 'WPVG Source Labels',
    namespace: 'personal-gadgets',
    description:
        'Show Wikipedia WikiProject Video games source classifications on critic reviews.',
    translations: [
        [
            'zh-TW',
            'WPVG 遊戲評論來源標註',
            '在 Metacritic 和 OpenCritic 顯示維基百科電玩專題的評論來源分類。',
        ],
    ],
    homepage,
    license: 'CC0-1.0',
    matches: reviewMatches,
    externalMatches: reviewMatches,
    grants: reviewGrants,
    connect: reviewConnect,
    sandbox: 'DOM',
    noFrames: true,
    compactUserscript: true,
    packages: [],
    noticeSections: [],
    assets: {},
};
