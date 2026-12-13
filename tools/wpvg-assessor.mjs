/** Build and installation contract for Article Assessor. */

import {
    assessorHosts,
    assessorPetScanHosts,
} from '#kanade-library/browser-startup/hosts.ts';
import { matchHosts, homepage } from '#kanade-tooling/tools.mjs';

export default {
    basename: 'wpvg-assessor',
    id: 'wpvg-assessor',
    name: 'Article Assessor',
    startupEntrypoint: 'app/startup.ts',
    wikiStart: 'startWiki',
    domStart: 'startAssessorSourceLinks',
    description:
        'Review and save WikiProject Video games assessments on Chinese Wikipedia.',
    translations: [
        [
            'zh-CN',
            '条目评级',
            '在中文维基百科审阅和保存电子游戏专题的条目评级。',
        ],
        [
            'zh-TW',
            '條目評級',
            '在中文維基百科檢閱和儲存電子遊戲專題的條目評級。',
        ],
    ],
    homepage,
    license: 'CC0-1.0 AND MIT AND CC-BY-4.0',
    matches: matchHosts(assessorHosts),
    externalMatches: matchHosts(assessorPetScanHosts),
    sandbox: 'raw',
    noFrames: true,
    packages: ['@wikimedia/codex-icons'],
    noticeSections: [
        'Codex icons',
        'Wikimedia data',
        'MediaWiki site configuration',
        'MIT: Codex icon software',
    ],
    assets: {
        __WPVG_ASSESSOR_ARCHIVE_DIALOG_TEMPLATE__:
            'features/archive/dialogs/archive-dialog.vue',
        __WPVG_ASSESSOR_ARCHIVE_DIALOG_STYLES__:
            'features/archive/dialogs/archive-dialog.css',
        __WPVG_ASSESSOR_DIALOG_TEMPLATE__:
            'features/assessment/dialogs/assessment-dialog.vue',
        __WPVG_ASSESSOR_DIALOG_STYLES__:
            'features/assessment/dialogs/assessment-dialog.css',
        __WPVG_ASSESSOR_LOADING_DIALOG_TEMPLATE__:
            'features/assessment/dialogs/loading-dialog.vue',
        __WPVG_ASSESSOR_LOADING_DIALOG_STYLES__:
            'features/assessment/dialogs/loading-dialog.css',
        __WPVG_ASSESSOR_WIKITEXT_COMPARISON_TEMPLATE__:
            'features/assessment/components/wikitext-comparison.vue',
        __WPVG_ASSESSOR_WIKITEXT_COMPARISON_STYLES__:
            'features/assessment/components/wikitext-comparison.css',
        __WPVG_ASSESSOR_CATEGORY_DIALOG_TEMPLATE__:
            'features/assessment/dialogs/category-dialog.vue',
        __WPVG_ASSESSOR_CATEGORY_DIALOG_STYLES__:
            'features/assessment/dialogs/category-dialog.css',
        __WPVG_ASSESSOR_ARTICLE_PREVIEW_STYLES__:
            'features/assessment/dialogs/article-preview.css',
    },
};
