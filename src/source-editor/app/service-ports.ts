/**
 * @file src/source-editor/app/service-ports.ts
 * Purpose: Dependencies supplied by the host to editor use cases.
 *
 * Table of contents:
 * 1. Imports
 * 2. FormatterSettingsStore
 * 3. NamespaceProvider
 * 4. EditorServiceDependencies
 */

import type { EditorServices } from './editor-contracts.ts';
import type { FormatterSettings } from '../domain/formatter-settings.ts';
import type { WikiNamespaceState } from '../domain/wiki-site.ts';
import type { Logger } from '#kanade-library/logging/logger.ts';

export interface FormatterSettingsStore {
    clear(): void;
    load(): FormatterSettings;
    save(settings: FormatterSettings): void;
}

interface NamespaceProvider {
    load(): Promise<WikiNamespaceState>;
}

export interface EditorServiceDependencies {
    databaseName: string;
    namespaces: NamespaceProvider;
    settings: FormatterSettingsStore;
    logger: Logger;
    uiLogger: Logger;
    notify: EditorServices['notify'];
    isSectionEditing: EditorServices['isSectionEditing'];
    lookupRedirects(
        titles: readonly string[],
    ): Promise<ReadonlyMap<string, string>>;
}
