/**
 * @file src/source-editor/domain/reference-insertion.ts
 * Purpose: Insert a named citation and its list definition in one source edit.
 * Contents: Collision detection and reference list placement.
 */

import { wikitext } from '#kanade-library/wikitext/index.ts';
import {
    findReferenceContainers,
    getContainingGroup,
} from './reference-containers.ts';
import {
    alphabeticSuffix,
    buildNativeReference,
    decodeReferenceAttribute,
} from './reference-markup.ts';
import {
    findSourceDiscoveryProtectedRanges,
    maskWikitextRanges,
} from './protected-wikitext.ts';
import { getRTemplateReferenceKeys } from './r-template.ts';
import { buildExistingSourceReference } from './source-manager.ts';
import {
    normalizeTemplateName,
    type TemplateNameContext,
} from './templates.ts';
import type { TextReplacement } from './types.ts';
import { applyReplacements } from './wikitext.ts';

interface SourceInsertionOptions {
    templateNameContext: TemplateNameContext;
    compact: boolean;
    sectionEditing?: boolean;
}

export function planReferenceInsertion(
    text: string,
    selection: { start: number; end: number },
    baseName: string,
    citation: string,
    { templateNameContext, compact, sectionEditing }: SourceInsertionOptions,
): { text: string; caret: number } {
    const masked = maskWikitextRanges(
        text,
        findSourceDiscoveryProtectedRanges(text),
    );
    const code = wikitext(masked);
    const containers = findReferenceContainers(masked, templateNameContext);
    const list = containers.find(
        (container) =>
            container.group === '' && container.start >= selection.end,
    );
    if (!list && sectionEditing) {
        const inline = buildNativeReference({}, citation);
        return {
            text: applyReplacements(text, [{ ...selection, text: inline }]),
            caret: selection.start + inline.length,
        };
    }

    const used = new Set<string>();
    for (const tag of code.reference.getAll()) {
        const group =
            getContainingGroup(tag, containers) ??
            decodeReferenceAttribute(tag.attributes.group ?? '');
        if (group === '')
            used.add(decodeReferenceAttribute(tag.attributes.name ?? ''));
    }
    const calls = code.templates.getAll();
    for (const call of calls) {
        if (normalizeTemplateName(call.name, templateNameContext) !== 'r')
            continue;
        for (const [group, name] of getRTemplateReferenceKeys(
            call,
            templateNameContext,
        )) {
            if (group === '') used.add(name);
        }
    }
    const base = baseName || 'Citation';
    let name = base;
    for (let index = 0; used.has(name); index++) {
        const separator = base.endsWith('n.d.') ? '-' : '';
        name = `${base}${separator}${alphabeticSuffix(index)}`;
    }
    const definition = buildNativeReference({ name }, citation);
    const reuse = buildExistingSourceReference(
        {
            group: '',
            rawReference: definition,
            referenceName: name,
        },
        compact,
    );

    let listEdit: TextReplacement = {
        start: text.length,
        end: text.length,
        text: `\n\n<references>\n${definition}\n</references>\n`,
    };
    if (list) {
        const tag = code.tags
            .getAll('references')
            .find((tag) => tag.start === list.start);
        const call = calls.find((call) => call.start === list.start);
        if (tag?.selfClosing) {
            listEdit = {
                start: tag.start,
                end: tag.end,
                text: text
                    .slice(tag.start, tag.end)
                    .replace(/\s*\/\s*>$/u, `>\n${definition}\n</references>`),
            };
        } else if (tag) {
            listEdit = appendDefinition(text, tag.contentEnd, definition);
        } else if (call) {
            const listArgument = call.params.find(
                (parameter) =>
                    parameter.name.toLowerCase() === 'list' &&
                    !parameter.positional,
            );
            const refsArgument = call.params.find(
                (parameter) =>
                    parameter.name.toLowerCase() === 'refs' &&
                    !parameter.positional,
            );
            const argument = listArgument?.value
                ? listArgument
                : (refsArgument ?? listArgument);
            if (argument) {
                listEdit = appendDefinition(
                    text,
                    argument.valueStart + argument.rawValue.length,
                    definition,
                );
            } else {
                const end = call.end - 2;
                listEdit = {
                    start: end,
                    end,
                    text: `|refs=\n${definition}\n`,
                };
            }
        }
    }
    return {
        text: applyReplacements(text, [
            listEdit,
            { ...selection, text: reuse },
        ]),
        caret: selection.start + reuse.length,
    };
}

function appendDefinition(
    text: string,
    offset: number,
    definition: string,
): TextReplacement {
    return {
        start: offset,
        end: offset,
        text: `${text[offset - 1] === '\n' ? '' : '\n'}${definition}\n`,
    };
}
