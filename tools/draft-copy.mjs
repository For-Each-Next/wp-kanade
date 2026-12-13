/** Build and installation contract for Draft Copy. */

import { draftHosts } from '#kanade-library/browser-startup/hosts.ts';
import { matchHosts, homepage } from '#kanade-tooling/tools.mjs';

export default {
    basename: 'draft-copy',
    id: 'draft-copy',
    name: 'Draft Copy',
    namespace: 'sumire',
    description:
        'Copy wikitext between articles and drafts on Chinese Wikipedia.',
    translations: [
        ['zh-CN', '草稿复制', '在中文维基百科的条目和草稿之间复制维基文本。'],
        ['zh-TW', '草稿複製', '在中文維基百科的條目和草稿之間複製維基文字。'],
    ],
    homepage,
    license: 'CC0-1.0 AND BSD-3-Clause',
    matches: matchHosts(draftHosts),
    sandbox: 'raw',
    noFrames: true,
    packages: ['diff'],
    noticeSections: ['BSD-3-Clause: diff'],
    assets: {},
};
