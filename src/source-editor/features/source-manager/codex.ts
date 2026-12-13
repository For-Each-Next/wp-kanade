/**
 * @file src/source-editor/features/source-manager/codex.ts
 * Purpose: Define the reference manager's host Vue and Codex requirements.
 * Contents: Vue contracts and the reference manager's component registrations.
 */

import { registerCodexComponents } from '#kanade-library/mediawiki-runtime/codex.ts';
import type {
    VueApp,
    VueCore,
} from '#kanade-library/mediawiki-runtime/contracts.ts';

export type { VueApp } from '#kanade-library/mediawiki-runtime/contracts.ts';

export interface VueModule extends VueCore {
    computed<T>(getter: () => T): { readonly value: T };
    watch?<T>(getter: () => T, callback: (value: T) => void): void;
}

const COMPONENT_NAMES = [
    'CdxButton',
    'CdxCheckbox',
    'CdxCombobox',
    'CdxDialog',
    'CdxField',
    'CdxIcon',
    'CdxMessage',
    'CdxMenuButton',
    'CdxProgressBar',
    'CdxRadio',
    'CdxSelect',
    'CdxTab',
    'CdxTable',
    'CdxTabs',
    'CdxTextArea',
    'CdxTextInput',
] as const;

export type CodexComponents = Record<
    (typeof COMPONENT_NAMES)[number],
    unknown
>;

export interface ResourceLoaderRequire {
    (module: 'vue'): VueModule;
    (module: '@wikimedia/codex'): CodexComponents;
}

export function registerSourceManagerComponents(
    app: VueApp,
    Codex: CodexComponents,
): void {
    registerCodexComponents(app, Codex, COMPONENT_NAMES);
}
