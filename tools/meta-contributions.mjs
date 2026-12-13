/** Build and installation contract for Meta Profile Editor. */

import {
    wikiExclusions,
    wikiHosts,
} from '#kanade-library/browser-startup/hosts.ts';
import { matchHosts, homepage } from '#kanade-tooling/tools.mjs';

export default {
    basename: 'meta-contributions',
    id: 'meta-contributions',
    name: 'Meta Contributions Editor',
    namespace: 'sumire',
    description:
        'Edit contributions, barnstars, quotations, and userboxes on your Meta-Wiki global user page.',
    translations: [
        [
            'zh-CN',
            '元维基贡献编辑器',
            '编辑元维基全域用户页上的贡献、星章、引语和用户框。',
        ],
        [
            'zh-TW',
            '元維基貢獻編輯器',
            '編輯元維基全域使用者頁面上的貢獻、星章、引語和使用者框。',
        ],
    ],
    homepage,
    license: 'CC0-1.0',
    matches: matchHosts(wikiHosts),
    exclusions: matchHosts(wikiExclusions),
    nativeWikiFallback: true,
    sandbox: 'raw',
    noFrames: true,
    packages: [],
    noticeSections: [],
    assets: {},
};
