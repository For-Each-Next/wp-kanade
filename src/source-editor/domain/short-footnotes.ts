/**
 * @file src/source-editor/domain/short-footnotes.ts
 * Purpose: Resolves {{sfn}} calls to matching bibliography citations.
 * Contents: Footnote uses, bibliography candidates, and matching rules.
 */

import {
    getTagMarkupRanges,
    wikitext,
    type ParsedTemplateCall,
    type SourceRange,
} from '#kanade-library/wikitext/index.ts';
import {
    buildNativeReference,
    buildReferenceNameKey,
    decodeReferenceAttribute,
    escapeReferenceDetails,
} from './reference-markup.ts';
import {
    isCitationTemplate,
    normalizeTemplateName,
    type TemplateNameContext,
} from './templates.ts';
import type { TextReplacement } from './types.ts';
import { applyReplacements } from './wikitext.ts';

export interface ShortFootnoteCitation {
    end: number;
    raw: string;
    reuseText: string;
    start: number;
    usePositions: number[];
}

/** Normalizes a transcluded template title for matching. */
export type TemplateNameNormalizer = (value: string) => string;

const DEFAULT_NORMALIZER: TemplateNameNormalizer = (value) =>
    wikitext.template.normalizeName(value);

interface TemplateCall extends ParsedTemplateCall {
    descriptor: TemplateDescriptor;
}

interface TemplateDescriptor {
    name: string;
    named: Map<string, string>;
    positional: string[];
}

interface CitationCandidate {
    authors: string[];
    end: number;
    raw: string;
    ref: string;
    start: number;
    year: string;
}

interface ShortFootnoteUse {
    authors: string[];
    position: number;
    ref: string;
    reuseText: string;
    year: string;
}

const FOOTNOTE_LOCATORS = new Map([
    ['p', 'page'],
    ['page', 'page'],
    ['pp', 'pages'],
    ['pages', 'pages'],
    ['loc', 'location'],
    ['at', 'location'],
]);

/** Stages unambiguous short footnotes as native refs for list organization. */
export function convertShortFootnotes(
    source: string,
    context: TemplateNameContext,
    preservedReferenceKeys: ReadonlySet<string>,
): string {
    const normalize = (name: string) => normalizeTemplateName(name, context);
    const calls = findTemplateCalls(source, normalize);
    const footnotes = calls.filter(
        (call) => call.descriptor.name === 'sfn' && call.depth === 0,
    );
    if (footnotes.length === 0) return source;

    const code = wikitext(source);
    const tags = code.tag.getAll();
    const excluded = [...getTagMarkupRanges(tags), ...code.link.getAll()];
    const referenceTags = tags.filter((tag) => tag.name === 'ref');
    const excludedFootnotes = [
        ...excluded,
        ...referenceTags,
        ...tags.filter((tag) => tag.name === 'references'),
    ];
    const isOutsideReferenceMarkup = (call: ParsedTemplateCall) =>
        !excludedFootnotes.some((range) => containsCall(range, call));
    const citationsByAnchor = Map.groupBy(
        calls.filter(
            (call) =>
                isCitationTemplate(call.name, context) &&
                !excluded.some((range) => containsCall(range, call)),
        ),
        (call) => getBibliographyAnchor(call.descriptor, normalize),
    );
    const reservedNames = new Set(
        referenceTags.map((tag) =>
            decodeReferenceAttribute(tag.attributes.name ?? ''),
        ),
    );
    const namesByCitation = new Map<TemplateCall, string>();
    const replacements: TextReplacement[] = [];
    let nextName = 0;

    for (const footnote of footnotes) {
        if (!isOutsideReferenceMarkup(footnote)) continue;
        const anchor = getShortFootnoteAnchor(footnote);
        const matches = citationsByAnchor.get(anchor);
        if (anchor === '' || matches?.length !== 1) continue;

        const details = getShortFootnoteDetails(footnote);
        if (details === undefined) continue;

        const [citation] = matches;
        let name = namesByCitation.get(citation);
        const firstUse = name === undefined;
        if (name === undefined) {
            if (!isOutsideReferenceMarkup(citation)) continue;
            const entry = getBibliographyEntryRange(source, citation);
            if (entry == null) continue;
            do {
                name = `sfn-source-${++nextName}`;
            } while (
                reservedNames.has(name) ||
                preservedReferenceKeys.has(buildReferenceNameKey('', name))
            );
            namesByCitation.set(citation, name);
            replacements.push({ ...entry, text: '' });
        }
        replacements.push({
            start: footnote.start,
            end: footnote.end,
            text: buildNativeReference(
                {
                    name,
                    encodedDetails:
                        details === ''
                            ? undefined
                            : escapeReferenceDetails(details),
                },
                firstUse ? citation.raw : undefined,
            ),
        });
    }
    return applyReplacements(source, replacements);
}

function containsCall(range: SourceRange, call: ParsedTemplateCall): boolean {
    return call.start >= range.start && call.start < range.end;
}

function getBibliographyEntryRange(
    source: string,
    citation: TemplateCall,
): SourceRange | undefined {
    if (citation.depth !== 0) return undefined;
    const start = source.lastIndexOf('\n', citation.start - 1) + 1;
    const newline = source.indexOf('\n', citation.end);
    const lineEnd = newline === -1 ? source.length : newline;
    const end = newline === -1 ? source.length : newline + 1;
    if (
        !/^\*[ \t]*$/u.test(source.slice(start, citation.start)) ||
        source.slice(citation.end, lineEnd).trim() !== '' ||
        /^\*[*:;#]/u.test(source.slice(end, end + 2))
    ) {
        return undefined;
    }
    return { start, end };
}

function getShortFootnoteDetails(
    call: ParsedTemplateCall,
): string | undefined {
    if (call.raw.includes('<!--')) return undefined;
    const locators = new Map<string, string>();
    for (const { name, value } of call.params) {
        if (/^[1-5]$/u.test(name)) continue;
        if (name === 'ps' && ['', '.', 'none'].includes(value)) continue;
        const locator = FOOTNOTE_LOCATORS.get(name);
        if (locator === undefined || locators.has(locator)) return undefined;
        if (value !== '') locators.set(locator, value);
    }
    if (locators.size > 1) return undefined;
    const page = locators.get('page');
    const pages = locators.get('pages');
    if (page === undefined && pages === undefined) {
        return locators.get('location') ?? '';
    }
    return page === undefined ? `pp. ${pages}` : `p. ${page}`;
}

function getShortFootnoteAnchor(call: ParsedTemplateCall): string {
    const positional = new Map<number, string>();
    for (const { name, value } of call.params) {
        if (/^[1-5]$/u.test(name)) {
            positional.set(Number(name), cleanDisplayValue(value));
        }
    }
    const parts = Array.from(
        { length: positional.size },
        (_, index) => positional.get(index + 1) ?? '',
    );
    return getCitationAnchor(parts);
}

function getBibliographyAnchor(
    descriptor: TemplateDescriptor,
    normalize: TemplateNameNormalizer,
): string {
    const ref = cleanDisplayValue(descriptor.named.get('ref') ?? '');
    if (ref !== '' && ref !== 'harv') {
        if (ref.startsWith('CITEREF')) return ref.replace(/ /gu, '_');
        const anchor = wikitext(ref).template.getFirst();
        return anchor?.raw === ref && normalize(anchor.name) === 'sfnref'
            ? getShortFootnoteAnchor(anchor)
            : '';
    }
    const authorNames = getAnchorNames(
        descriptor,
        /^(?:last|surname|author)([1-4]?)$/u,
    );
    if (authorNames === undefined) return '';
    const names =
        authorNames.length > 0
            ? authorNames
            : getAnchorNames(
                  descriptor,
                  /^editor(?:-last|-surname)?([1-4]?)$/u,
              );
    const year = getCitationYear(descriptor);
    return names?.length && year !== ''
        ? getCitationAnchor([...names, year])
        : '';
}

function getAnchorNames(
    descriptor: TemplateDescriptor,
    pattern: RegExp,
): string[] | undefined {
    const names = new Map<number, string>();
    for (const [parameter, raw] of descriptor.named) {
        const match = pattern.exec(parameter);
        const value = cleanDisplayValue(raw);
        if (match == null || value === '') continue;
        const index = Number(match[1] || '1');
        const previous = names.get(index);
        if (previous !== undefined && previous !== value) return undefined;
        names.set(index, value);
    }
    return [1, 2, 3, 4].flatMap((index) => names.get(index) ?? []);
}

function getCitationAnchor(parts: string[]): string {
    if (
        parts.length === 0 ||
        parts.some((part) => part === '' || /[<>{}[\]|]/u.test(part))
    ) {
        return '';
    }
    return `CITEREF${parts.join('').replace(/ /gu, '_')}`;
}

/**
 * Finds bibliography citations actively referenced by {{sfn}}.
 *
 * @param source - Source text.
 * @returns Bibliography citations actively referenced by {{sfn}}.
 */
export function findShortFootnoteCitations(
    source: string,
    normalizeTemplateName: TemplateNameNormalizer = DEFAULT_NORMALIZER,
): ShortFootnoteCitation[] {
    const calls = findTemplateCalls(source, normalizeTemplateName);
    const uses = calls.flatMap(function parseUse(call) {
        const use = buildShortFootnoteUse(call);
        return use == null ? [] : [use];
    });
    const candidates = calls.flatMap(function parseCitation(call) {
        const candidate = buildCitationCandidate(call);
        return candidate == null ? [] : [candidate];
    });
    return candidates.flatMap(function resolveCandidate(candidate) {
        const matches = uses.filter((use) => matchesCitation(use, candidate));
        if (matches.length === 0) {
            return [];
        }
        return [
            {
                end: candidate.end,
                raw: candidate.raw,
                reuseText: matches[0].reuseText,
                start: candidate.start,
                usePositions: matches.map((match) => match.position),
            },
        ];
    });
}

function buildShortFootnoteUse(call: TemplateCall): ShortFootnoteUse | null {
    if (call.descriptor.name !== 'sfn') {
        return null;
    }
    const values = call.descriptor.positional;
    const yearIndex = values.findLastIndex((value) => getYear(value) !== '');
    if (yearIndex < 0) {
        return null;
    }
    const displayed = values.slice(0, yearIndex + 1).map(cleanDisplayValue);
    return {
        authors: values
            .slice(0, yearIndex)
            .map(normalizeValue)
            .filter(Boolean),
        position: call.start,
        ref: normalizeValue(call.descriptor.named.get('ref') ?? ''),
        reuseText: `{{sfn|${displayed.join('|')}}}`,
        year: getYear(values[yearIndex]),
    };
}

function buildCitationCandidate(call: TemplateCall): CitationCandidate | null {
    if (!/^(?:cite(?:\s|$)|citation$)/u.test(call.descriptor.name)) {
        return null;
    }
    const authors = getCitationAuthors(call.descriptor);
    const year = getCitationYear(call.descriptor);
    if (authors.length === 0 || year === '') {
        return null;
    }
    return {
        authors,
        end: call.end,
        raw: call.raw,
        ref: normalizeValue(call.descriptor.named.get('ref') ?? ''),
        start: call.start,
        year,
    };
}

function getCitationAuthors(descriptor: TemplateDescriptor): string[] {
    const entries = [...descriptor.named];
    const authors = entries
        .filter(([name]) => isCitationAuthorParameter(name))
        .map(([_name, value]) => normalizeValue(value))
        .filter(Boolean);
    if (authors.length > 0) {
        return [...new Set(authors)];
    }
    return entries
        .filter(([name]) => /^(?:agency|organization|publisher)$/u.test(name))
        .map(([_name, value]) => normalizeValue(value))
        .filter(Boolean);
}

function isCitationAuthorParameter(name: string): boolean {
    return /^(?:last|surname|author|editor-last|editor-surname)\d*$/u.test(
        name,
    );
}

function getCitationYear(descriptor: TemplateDescriptor): string {
    const values = ['year', 'date', 'publication-date', 'orig-year'];
    for (const name of values) {
        const year = getYear(descriptor.named.get(name) ?? '');
        if (year !== '') {
            return year;
        }
    }
    return '';
}

function matchesCitation(
    use: ShortFootnoteUse,
    candidate: CitationCandidate,
): boolean {
    if (use.ref !== '' && use.ref === candidate.ref) {
        return true;
    }
    return (
        use.year === candidate.year &&
        use.authors.length > 0 &&
        use.authors.every((author) => candidate.authors.includes(author))
    );
}

function getYear(value: string): string {
    return (
        value.match(/(?:^|\D)(\d{4}[a-z]?)(?:\D|$)/iu)?.[1].toLowerCase() ?? ''
    );
}

function cleanDisplayValue(value: string): string {
    return value.replace(/<!--[\s\S]*?-->/gu, '').trim();
}

function normalizeValue(value: string): string {
    return cleanDisplayValue(value)
        .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/gu, '$2')
        .replace(/\[\[([^\]]+)\]\]/gu, '$1')
        .replace(/<[^>]*>/gu, ' ')
        .replace(/'{2,5}/gu, '')
        .replace(/&nbsp;/giu, ' ')
        .replace(/_/gu, ' ')
        .replace(/\s+/gu, ' ')
        .trim()
        .toLowerCase();
}

function findTemplateCalls(
    source: string,
    normalizeTemplateName: TemplateNameNormalizer,
): TemplateCall[] {
    return wikitext(source)
        .template.getAll()
        .flatMap(function describe(call) {
            const descriptor = createTemplateDescriptor(
                call,
                normalizeTemplateName,
            );
            return descriptor == null ? [] : [{ ...call, descriptor }];
        });
}

function createTemplateDescriptor(
    call: ParsedTemplateCall,
    normalizeTemplateName: TemplateNameNormalizer,
): TemplateDescriptor | null {
    const name = normalizeTemplateName(call.name);
    if (name === '') {
        return null;
    }
    const named = new Map<string, string>();
    const positional: string[] = [];
    for (const param of call.params) {
        if (param.positional) {
            positional.push(param.value);
        } else {
            named.set(normalizeName(param.name), param.value);
        }
    }
    return { name, named, positional };
}

function normalizeName(value: string): string {
    return value
        .trim()
        .replace(/[_\s]+/gu, ' ')
        .toLowerCase();
}
