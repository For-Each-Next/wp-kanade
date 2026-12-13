/**
 * @file scripts/architecture-rule.mjs
 * Purpose: Enforce tool ownership and dependency direction for every source module.
 * Contents: Resolved import checks for tools, library capabilities, and source layers.
 */

import path from 'node:path';
const pureLibraries = new Set([
    'notifications',
    'i18n',
    'logging',
    'wiki-titles',
    'wikitext',
    'citation-metadata',
]);
const pureLibraryContracts = new Set(['notifications/contracts.ts']);
const hostPatterns = 'browser-startup/hosts.ts';
const additionalCompositionModules = {
    'source-editor': [
        'app/editor-integration.ts',
        'app/reference-management.ts',
        'app/formatter.ts',
    ],
    'wpvg-assessor': ['app/interface.ts'],
};
function isComposition(owner, filename) {
    return [
        'app/browser.ts',
        'app/main.ts',
        'app/startup.ts',
        ...(additionalCompositionModules[owner] ?? []),
    ].includes(filename);
}
const libraryDependencies = new Map([
    ['browser-startup', new Set(['browser-startup'])],
    ['i18n', new Set(['i18n'])],
    ['logging', new Set(['logging'])],
    ['wiki-titles', new Set(['wiki-titles'])],
    ['citation-metadata', new Set(['citation-metadata'])],
    ['wikitext', new Set(['wikitext'])],
    ['mediawiki-edit-box', new Set(['mediawiki-edit-box'])],
    ['citoid', new Set(['citoid'])],
    ['notifications', new Set(['notifications'])],
    ['mediawiki-runtime', new Set(['mediawiki-runtime', 'notifications'])],
    ['quick-access', new Set(['quick-access', 'mediawiki-runtime'])],
]);

function sourceLocation(filename) {
    const segments = filename.replaceAll('\\', '/').split('/');
    const index = segments.lastIndexOf('src');
    if (index < 0 || segments.length < index + 3) return null;
    return segments.slice(index + 1);
}

function isTypeOnly(node) {
    if (
        node.type === 'TSImportType' ||
        node.importKind === 'type' ||
        node.exportKind === 'type'
    )
        return true;
    if (
        node.type === 'ExportNamedDeclaration' &&
        node.specifiers.length > 0 &&
        node.specifiers.every((specifier) => specifier.exportKind === 'type')
    )
        return true;
    return (
        node.type === 'ImportDeclaration' &&
        node.specifiers.length > 0 &&
        node.specifiers.every((specifier) => specifier.importKind === 'type')
    );
}

export const architectureRule = {
    meta: {
        type: 'problem',
        docs: {
            description: 'Enforce source ownership and dependency direction.',
        },
        schema: [],
        messages: { boundary: '{{reason}}' },
    },
    create(context) {
        const filename = context.physicalFilename ?? context.filename;
        const source = sourceLocation(filename);
        if (!source) return {};
        const [owner, layer] = source;
        function check(node, literal) {
            if (!literal || typeof literal.value !== 'string') return;
            const specifier = literal.value;
            const sharedReaders = specifier === '@for-each-next/wp/mediawiki';
            const target = specifier.startsWith('#kanade-library/')
                ? [
                      'library',
                      ...specifier.slice('#kanade-library/'.length).split('/'),
                  ]
                : specifier.startsWith('.')
                  ? sourceLocation(
                        path.resolve(path.dirname(filename), specifier),
                    )
                  : null;
            const [targetOwner, targetLayer] = target ?? [];
            const targetIsComposition =
                targetLayer === 'app' &&
                isComposition(targetOwner, target.slice(1).join('/'));
            const targetIsPureContract =
                targetOwner === 'library' &&
                isTypeOnly(node) &&
                pureLibraryContracts.has(target.slice(1).join('/'));
            const targetIsPureLibrary =
                targetOwner === 'library' &&
                ((targetLayer !== 'notifications' &&
                    pureLibraries.has(targetLayer)) ||
                    target.slice(1).join('/') === hostPatterns);
            const isHostPatterns =
                owner === 'library' &&
                source.slice(1).join('/') === hostPatterns;
            let reason;
            if (
                owner === 'library' &&
                targetOwner &&
                targetOwner !== 'library'
            ) {
                reason =
                    'Shared library capabilities must never import a tool implementation.';
            } else if (isHostPatterns && !targetIsPureLibrary) {
                reason =
                    'Shared host patterns may only depend on pure capabilities.';
            } else if (
                owner === 'library' &&
                pureLibraries.has(layer) &&
                !target &&
                !sharedReaders
            ) {
                reason =
                    'Pure shared capabilities do not load external runtimes.';
            } else if (
                owner === 'library' &&
                targetOwner === 'library' &&
                !libraryDependencies.get(layer)?.has(targetLayer)
            ) {
                reason =
                    'Shared capabilities declare their permitted library dependencies explicitly.';
            } else if (
                owner !== 'library' &&
                targetOwner &&
                targetOwner !== 'library' &&
                targetOwner !== owner
            ) {
                reason =
                    'Tools depend on named library capabilities, never another tool implementation.';
            } else if (owner !== 'library') {
                const pure = layer === 'domain' || layer === 'index.ts';
                if (pure) {
                    const forbidden = new Set([
                        'app',
                        'features',
                        'platform',
                        'i18n',
                    ]);
                    if (
                        target &&
                        ((targetOwner === owner &&
                            forbidden.has(targetLayer)) ||
                            (targetOwner === 'library' &&
                                !targetIsPureContract &&
                                !targetIsPureLibrary))
                    ) {
                        reason =
                            'Pure rules and public APIs depend only on host-independent rules and contracts.';
                    } else if (
                        !target &&
                        !sharedReaders &&
                        specifier !== 'entities' &&
                        !(
                            specifier === 'diff' &&
                            source.join('/') === 'draft-copy/domain/merge.ts'
                        )
                    ) {
                        reason =
                            'Pure rules and public APIs do not load external runtimes.';
                    }
                } else if (layer === 'platform') {
                    if (
                        ['features', 'i18n'].includes(targetLayer) ||
                        (targetLayer === 'app' &&
                            (!isTypeOnly(node) || targetIsComposition))
                    ) {
                        reason =
                            'Platform adapters consume pure rules and application contracts as types.';
                    }
                } else if (layer === 'features') {
                    if (
                        targetLayer === 'platform' ||
                        (targetLayer === 'app' &&
                            (!isTypeOnly(node) || targetIsComposition))
                    ) {
                        reason =
                            'Features receive host adapters and application workflows through injected contracts.';
                    }
                } else if (
                    layer === 'app' &&
                    !isComposition(owner, source.slice(1).join('/'))
                ) {
                    if (
                        ['platform', 'features', 'i18n'].includes(
                            targetLayer,
                        ) ||
                        targetIsComposition ||
                        (targetOwner === 'library' &&
                            !isTypeOnly(node) &&
                            !targetIsPureLibrary)
                    ) {
                        reason =
                            'Application workflows and contracts receive external operations through injected consumer contracts.';
                    }
                }
            }
            if (reason)
                context.report({
                    node: literal,
                    messageId: 'boundary',
                    data: { reason },
                });
        }
        return {
            ImportDeclaration(node) {
                check(node, node.source);
            },
            ExportNamedDeclaration(node) {
                check(node, node.source);
            },
            ExportAllDeclaration(node) {
                check(node, node.source);
            },
            ImportExpression(node) {
                check(node, node.source);
            },
            TSImportType(node) {
                check(node, node.source);
            },
        };
    },
};
