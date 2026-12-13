/** Build and installation contract for Source Editor. */

import { languageProjectHosts } from '#kanade-library/browser-startup/hosts.ts';
import { matchHosts } from '#kanade-tooling/tools.mjs';

const languageProjectMatches = matchHosts(languageProjectHosts);

export default {
    id: 'source-editor',
    basename: 'kanade-source-editor',
    name: 'Source Editor',
    description:
        'Edit and format wikitext, manage references, and review citations in one source workspace.',
    license: 'CC0-1.0 AND MIT AND CC-BY-4.0 AND BSD-2-Clause',
    matches: [
        ...languageProjectMatches,
        'https://*.wikimedia.org/*',
        'https://*.wikidata.org/*',
        'https://*.wikifunctions.org/*',
        'https://*.mediawiki.org/*',
    ],
    packages: ['@wikimedia/codex-icons', 'entities'],
    noticeSections: [
        'Codex icons',
        'HTML entity decoder',
        'Wikimedia data',
        'Source Editor citation template data',
        'MediaWiki site configuration',
        'MIT: Codex icon software',
        'BSD-2-Clause: entities',
    ],
    attribution: [
        "Based on Cacycle's wikEd: https://en.wikipedia.org/wiki/User:Cacycle/wikEd",
        'Special thanks: Remember the dot.',
    ],
    injectIntoPage: true,
    assets: {
        __SOURCE_EDITOR_PANEL_DIALOG_STYLES__: 'features/formatter/dialog.css',
        __SOURCE_EDITOR_PANEL_DIALOG_TEMPLATE__:
            'features/formatter/dialog.vue',
        __SOURCE_EDITOR_SOURCE_MANAGER_STYLES__:
            'features/source-manager/styles.css',
        __SOURCE_EDITOR_REFERENCE_MAIN_DIALOG_TEMPLATE__:
            'features/source-manager/dialogs/main-dialog.vue',
        __SOURCE_EDITOR_REFERENCE_MAIN_DIALOG_STYLES__:
            'features/source-manager/dialogs/main-dialog.css',
        __SOURCE_EDITOR_REFERENCE_DRAFT_DIALOG_TEMPLATE__:
            'features/source-manager/dialogs/draft-dialog.vue',
        __SOURCE_EDITOR_REFERENCE_DRAFT_DIALOG_STYLES__:
            'features/source-manager/dialogs/draft-dialog.css',
        __SOURCE_EDITOR_REFERENCE_PARAMETER_ALIAS_DIALOG_TEMPLATE__:
            'features/source-manager/dialogs/parameter-alias-dialog.vue',
        __SOURCE_EDITOR_REFERENCE_TOOL_DIALOG_TEMPLATE__:
            'features/source-manager/dialogs/tool-dialog.vue',
        __SOURCE_EDITOR_REFERENCE_TOOL_DIALOG_STYLES__:
            'features/source-manager/dialogs/tool-dialog.css',
        __SOURCE_EDITOR_REFERENCE_CLOSE_DIALOG_TEMPLATE__:
            'features/source-manager/dialogs/close-confirmation-dialog.vue',
    },
};
