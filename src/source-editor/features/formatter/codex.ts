/**
 * @file src/source-editor/features/formatter/codex.ts
 * Purpose: Define the formatter's host Vue and Codex requirements.
 * Contents: Vue contracts and the formatter's component registrations.
 */

import { registerCodexComponents } from '#kanade-library/mediawiki-runtime/codex.ts';
import type {
    VueApp,
    VueCore,
} from '#kanade-library/mediawiki-runtime/contracts.ts';

export type {
    VueApp,
    VueRef,
} from '#kanade-library/mediawiki-runtime/contracts.ts';

export interface VueModule extends VueCore {
    onMounted?(callback: () => void): void;
    onUnmounted?(cleanup: () => void): void;
}

const COMPONENT_NAMES = [
    'CdxButton',
    'CdxCheckbox',
    'CdxDialog',
    'CdxField',
    'CdxMessage',
    'CdxMenuButton',
    'CdxProgressBar',
    'CdxRadio',
    'CdxTab',
    'CdxTabs',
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

export function registerFormatterComponents(
    app: VueApp,
    Codex: CodexComponents,
): void {
    registerCodexComponents(app, Codex, COMPONENT_NAMES);
}
