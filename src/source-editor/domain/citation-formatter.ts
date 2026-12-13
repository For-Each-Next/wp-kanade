/**
 * @file src/source-editor/domain/citation-formatter.ts
 * Purpose: End-to-end citation formatting and list-defined-reference conversion.
 * Contents: Citation formatting, reference definitions, and inline and block layouts.
 */

import { resolveWikiPolicy, type WikiPolicy } from './wiki-policy.ts';
import {
    wikitext,
    type ParsedTemplateCall,
    type RefTag,
} from '#kanade-library/wikitext/index.ts';

import {
    appendCitationLocator,
    cleanValue,
    formatCitationTemplate,
    getCitationIdentity,
    type CitationIdentity,
    type CitationParameterCollision,
} from './citation.ts';
import { formatGenericCitationTemplate } from './generic-citation.ts';
import {
    captureContainerPrefixes,
    createEmptyReferenceContainer,
    findReferenceContainers,
    getContainingGroup,
    getTrailingContainerText,
    isTagInContainers,
    type ReferenceContainer,
} from './reference-containers.ts';
import {
    alphabeticSuffix,
    buildNativeReference,
    buildReferenceNameKey,
    decodeReferenceAttribute,
    formatGeneratedReferenceName,
    formatReferenceGroupAttribute,
} from './reference-markup.ts';
import {
    canConvertRTemplateCall,
    convertRTemplateCall,
    getRTemplateReferenceKeys,
} from './r-template.ts';
import { convertShortFootnotes } from './short-footnotes.ts';
import {
    DEFAULT_TEMPLATE_NAME_CONTEXT,
    getCanonicalTemplateName,
    isCitationTemplate,
    isEditableCitationTemplate,
    isMetadataFreeCitationTemplate,
    normalizeTemplateName,
    type TemplateNameContext,
} from './templates.ts';
import type {
    CitationLayout,
    CitationTemplate,
    CitationTemplateDataMap,
    TextReplacement,
} from './types.ts';
import { applyReplacements } from './wikitext.ts';
import {
    findCitationFormattingProtectedRanges,
    findReferenceAttributeRanges,
    isInWikitextRanges,
} from './protected-wikitext.ts';

const REFERENCE_SECTION_COMMENT = new RegExp(
    String.raw`<!--\s*(?:` +
        String.raw`§\s+(?:[\d.]+(?:\s+.*?)?|A\s+Unused references)|` +
        String.raw`Section\s+[\d.]+(?::.*?)?|Unused refs)\s*-->`,
    'gu',
);
const REFERENCE_SECTION_BANNER_COMMENT = new RegExp(
    String.raw`<!-- -* (?:` +
        String.raw`§\s+(?:[\d.]+(?:\s+.*?)?|A\s+Unused references)|` +
        String.raw`Section\s+[\d.]+(?::.*?)?|Unused refs) -* -->`,
    'gu',
);
const LEGACY_REFERENCE_SECTION_BANNER_COMMENT = new RegExp(
    String.raw`<!-- -*\r?\n---- +` +
        String.raw`(?:Section\s+[\d.]+(?::.*?)?|Unused refs) +----` +
        String.raw`\r?\n-* -->`,
    'gu',
);
const OLDER_REFERENCE_SECTION_BANNER_COMMENT =
    /<!-- -*\r?\n-* (?:Section\s+[\d.]+(?::.*?)?|Unused refs) -*\r?\n-* -->/gu;
const LEGACY_REFERENCE_SECTION_COMMENT =
    /<!--\s*==\s*(?:lead|Unused refs|.*?)\s*==\s*-->/gu;
const HTML_COMMENT = /<!--[\s\S]*?-->/gu;
const SECTION_COMMENT_WIDTH = 79;
const SECTION_TITLE_SEPARATOR = '    ';
const CITATION_MAINTENANCE_TEMPLATES = new Set(['cbignore', 'dead link']);

interface DecodedRefTag extends RefTag {
    referenceGroup: string;
    referenceName: string;
}

interface ReferenceDefinition {
    finalName: string;
    formattedContent: string;
    formattingStatus: ReferenceFormattingStatus;
    group: string;
    identity?: CitationIdentity;
    oldName: string;
    preserveInPlace?: boolean;
    listDefinedDetails?: string;
    order: number;
    parameterCollisions: number;
    section: string;
    sectionOrder: number;
    tag: RefTag;
    trailingText: string;
}

type ReferenceFormattingStatus = 'formatted' | 'unsupported';

interface PlainDefinitionOptions {
    content: string;
    group: string;
    oldName: string;
    order: number;
    tag: RefTag;
    trailingText: string;
}

interface ReferenceDefinitionOptions {
    wikiPolicy: WikiPolicy;
    group: string;
    layout: CitationLayout;
    order: number;
    shortCitationSources: Map<string, CitationIdentity>;
    tag: DecodedRefTag;
    templateData: CitationTemplateDataMap;
    templateNameContext: TemplateNameContext;
    trailingText: string;
}

interface FormattedCitation {
    citation: CitationTemplate;
    identity?: CitationIdentity;
    parameterCollisions?: CitationParameterCollision[];
    text: string;
}

interface ReferenceCitationCalls {
    calls: ParsedTemplateCall[];
    wholeBody: boolean;
}

/**
 * Summary returned with transformed wikitext.
 */
export interface CitationFormatResult {
    citationsFormatted: number;
    individualReferencesFound: number;
    parameterCollisions: number;
    referenceCallsFound: number;
    referenceTagsRenamed: number;
    referencesNotFormatted: number;
    referencesMoved: number;
    rTemplatesFound: number;
    text: string;
}

/**
 * Returns citation template names present in ref tags.
 *
 * @param text - Source wikitext.
 * @returns Used normalized template names.
 */
export function findUsedCitationTemplates(
    text: string,
    context: TemplateNameContext = DEFAULT_TEMPLATE_NAME_CONTEXT,
): string[] {
    return findUsedTemplateNames(
        text,
        (name) => isCitationTemplate(name, context),
        (name) => normalizeTemplateName(name, context),
    );
}

/**
 * Returns unknown Cite-prefixed template names needing live metadata.
 *
 * @param text - Text to process.
 * @returns Unknown Cite-prefixed template names needing live metadata.
 */
export function findUsedMetadataFreeCitationTemplates(
    text: string,
    context: TemplateNameContext = DEFAULT_TEMPLATE_NAME_CONTEXT,
): string[] {
    return findUsedTemplateNames(
        text,
        (name) => isMetadataFreeCitationTemplate(name, context),
        (name) => getCanonicalTemplateName(name, context),
    );
}

function findUsedTemplateNames(
    text: string,
    matches: (name: string) => boolean,
    normalizeName: (name: string) => string,
): string[] {
    const protectedRanges = [
        ...findCitationFormattingProtectedRanges(text),
        ...findReferenceAttributeRanges(text),
    ];
    const calls = wikitext(text).template.getAll();
    const isUsedCitation = function isUsedCitation(call: ParsedTemplateCall) {
        const result =
            matches(call.name) &&
            !isInWikitextRanges(call.start, protectedRanges);
        return result;
    };
    const usedCalls = calls.filter(isUsedCitation);
    const normalizeUsedTemplateName = (call: ParsedTemplateCall) =>
        normalizeName(call.name);
    const names = usedCalls.map(normalizeUsedTemplateName);
    const uniqueNames = new Set(names);
    const result = Array.from(uniqueNames);
    return result;
}

/** Decodes identity attributes while keeping each tag's original source. */
function decodeRefTag(tag: RefTag): DecodedRefTag {
    return {
        ...tag,
        referenceGroup: decodeReferenceAttribute(tag.attributes.group ?? ''),
        referenceName: decodeReferenceAttribute(tag.attributes.name ?? ''),
    };
}

/**
 * Formats citations and converts all full refs to list definitions.
 *
 * @param source - Article source wikitext.
 * @param templateData - Metadata for used citation templates.
 * @param layout - Citation-template output layout.
 * @param leadSectionLabel - Localized article-lead label.
 * @param separateReferenceDefinitions - Whether full definitions are separated by a blank line.
 * @param preserveReferenceNames - Whether existing names can have uses outside the input.
 * @returns Formatted source and operation counts.
 */
export function formatCitationWikitext(
    source: string,
    templateData: CitationTemplateDataMap,
    layout: CitationLayout = 'block',
    leadSectionLabel: string = 'Lead',
    templateNameContext: TemplateNameContext = DEFAULT_TEMPLATE_NAME_CONTEXT,
    separateReferenceDefinitions: boolean = false,
    wikiPolicy: WikiPolicy = resolveWikiPolicy(''),
    preserveReferenceNames: boolean = false,
): CitationFormatResult {
    const rTemplatesFound = countRUseTemplates(source, templateNameContext);
    const rConverted = convertRTemplates(source, templateNameContext);
    const preservedNames = findPreservedReferenceNames(
        rConverted,
        templateNameContext,
        preserveReferenceNames,
    );
    const nativeReferences = convertShortFootnotes(
        rConverted,
        templateNameContext,
        preservedNames,
    );
    const protectedRanges =
        findCitationFormattingProtectedRanges(nativeReferences);
    const isUnprotectedContainer = function isUnprotectedContainer(
        container: ReferenceContainer,
    ) {
        return !isInWikitextRanges(container.start, protectedRanges);
    };
    const containers = findReferenceContainers(
        nativeReferences,
        templateNameContext,
    ).filter(isUnprotectedContainer);
    const isUnprotectedRefTag = (tag: RefTag) =>
        !isInWikitextRanges(tag.start, protectedRanges);
    const tags = wikitext(nativeReferences)
        .reference.getAll()
        .filter(isUnprotectedRefTag)
        .map(decodeRefTag);
    captureContainerPrefixes(containers, tags, nativeReferences);
    const definitions = buildReferenceDefinitions(
        tags,
        containers,
        templateData,
        nativeReferences,
        layout,
        templateNameContext,
        wikiPolicy,
    );
    assignReferenceSections(
        definitions,
        tags,
        containers,
        nativeReferences,
        leadSectionLabel,
    );
    preserveConflictingNamedDefinitions(definitions, tags, containers);
    assignCitationNames(definitions);
    assignLinkedCitationNames(
        definitions,
        nativeReferences,
        templateData,
        templateNameContext,
    );
    assignFallbackNames(definitions);
    retainReferenceNames(definitions, preservedNames);
    ensureUniqueReferenceNames(definitions);
    const replacements = buildAllReplacements(
        tags,
        containers,
        definitions,
        nativeReferences,
        separateReferenceDefinitions,
    );
    let text = applyReplacements(nativeReferences, replacements);
    text = appendMissingReferenceContainers(
        text,
        containers,
        definitions,
        separateReferenceDefinitions,
    );

    const result = summarizeFormatting(
        definitions,
        tags,
        containers,
        text,
        rTemplatesFound,
    );
    return result;
}

/**
 * Summarizes a completed citation-formatting pass.
 *
 * @param definitions - Reference definitions after naming.
 * @param tags - Parsed reference tags.
 * @param containers - Existing reference-list containers.
 * @param text - Transformed source wikitext.
 * @param rTemplatesFound - Number of converted R templates.
 * @returns Transformed source and operation counts.
 */
function summarizeFormatting(
    definitions: ReferenceDefinition[],
    tags: DecodedRefTag[],
    containers: ReferenceContainer[],
    text: string,
    rTemplatesFound: number,
): CitationFormatResult {
    const individual = [
        ...Map.groupBy(
            uniqueDefinitions(definitions),
            getFinalReferenceNameKey,
        ).values(),
    ].map((grouped) => grouped[0]);
    const isTagOutsideContainers = (tag: RefTag) =>
        !isTagInContainers(tag, containers);
    const isDefinitionOutsideContainers =
        function isDefinitionOutsideContainers(
            definition: ReferenceDefinition,
        ) {
            return !isTagInContainers(definition.tag, containers);
        };
    return {
        citationsFormatted: individual.filter(
            (definition) => definition.formattingStatus === 'formatted',
        ).length,
        individualReferencesFound: individual.length,
        parameterCollisions: individual.reduce(
            (total, definition) => total + definition.parameterCollisions,
            0,
        ),
        referenceCallsFound: tags.filter(isTagOutsideContainers).length,
        referenceTagsRenamed: countRenamedReferenceTags(
            tags,
            definitions,
            containers,
        ),
        referencesNotFormatted: individual.filter(
            (definition) => definition.formattingStatus === 'unsupported',
        ).length,
        referencesMoved: definitions
            .filter(isDefinitionOutsideContainers)
            .filter((definition) => !definition.preserveInPlace).length,
        rTemplatesFound,
        text,
    };
}

/**
 * Counts source ref tags whose names change in the formatted output.
 *
 * Full definitions remain represented after moving to a reference list.
 * Reuse tags inside a rebuilt list do not, so they are excluded.
 *
 * @param tags - Tags value.
 * @param definitions - Definitions value.
 * @param containers - Containers value.
 * @returns Computed number.
 */
function countRenamedReferenceTags(
    tags: DecodedRefTag[],
    definitions: ReferenceDefinition[],
    containers: ReferenceContainer[],
): number {
    const definitionsByStart = new Map(
        definitions.map((definition) => [definition.tag.start, definition]),
    );
    const oldNameMap = buildOldNameMap(definitions);
    return tags.filter(function isRenamed(tag) {
        const oldName = tag.referenceName;
        const definition = definitionsByStart.get(tag.start);
        if (definition != null) {
            return definition.finalName !== oldName;
        }
        if (isTagInContainers(tag, containers)) {
            return false;
        }
        const key = buildReferenceNameKey(tag.referenceGroup, oldName);
        return (oldNameMap.get(key) ?? oldName) !== oldName;
    }).length;
}

/**
 * Builds reference records for every full ref tag.
 *
 * @param tags - Parsed ref tags.
 * @param containers - Reference-list containers.
 * @param templateData - Citation metadata.
 * @param source - Source wikitext.
 * @param layout - Citation-template output layout.
 * @returns Full reference definitions.
 */
function buildReferenceDefinitions(
    tags: DecodedRefTag[],
    containers: ReferenceContainer[],
    templateData: CitationTemplateDataMap,
    source: string,
    layout: CitationLayout,
    templateNameContext: TemplateNameContext,
    wikiPolicy: WikiPolicy,
): ReferenceDefinition[] {
    const hasContent = function hasContent(tag: RefTag) {
        return !tag.selfClosing && tag.content.trim() !== '';
    };
    const fullTags = tags.filter(hasContent);
    const shortCitationSources = buildShortCitationSourceMap(
        source,
        templateData,
        templateNameContext,
    );
    const buildDefinition = function buildDefinition(
        tag: DecodedRefTag,
        order: number,
    ) {
        // Cite uses the list group for definitions inside that list.
        const containingGroup = getContainingGroup(tag, containers);
        const trailingText = getTrailingContainerText(
            tag,
            containers,
            fullTags,
            source,
        );
        const result = createReferenceDefinition({
            wikiPolicy,
            group: containingGroup ?? tag.referenceGroup,
            layout,
            order,
            shortCitationSources,
            tag,
            templateData,
            templateNameContext,
            trailingText,
        });
        if (containingGroup !== undefined) {
            result.listDefinedDetails = tag.attributes.details;
        }
        return result;
    };
    const result = fullTags.map(buildDefinition);
    return result;
}

/**
 * Builds tag and list-container replacements.
 *
 * @param tags - Parsed ref tags.
 * @param containers - Reference-list containers.
 * @param definitions - Full reference definitions.
 * @returns Non-overlapping replacements.
 */
function buildAllReplacements(
    tags: DecodedRefTag[],
    containers: ReferenceContainer[],
    definitions: ReferenceDefinition[],
    source: string,
    separateReferenceDefinitions: boolean,
): TextReplacement[] {
    const oldNameMap = buildOldNameMap(definitions);
    const tagReplacements = buildTagReplacements(
        tags,
        definitions,
        containers,
        oldNameMap,
    );
    const containerReplacements = buildContainerReplacements(
        containers,
        definitions,
        tags,
        source,
        separateReferenceDefinitions,
    );
    const result = removeNestedReplacements([
        ...tagReplacements,
        ...containerReplacements,
    ]);
    return result;
}

/**
 * Builds one reference record and formats a whole citation body.
 *
 * @param options - Tag, formatting context, and container context.
 * @returns Reference definition.
 */
function createReferenceDefinition({
    wikiPolicy,
    group,
    layout,
    order,
    shortCitationSources,
    tag,
    templateData,
    templateNameContext,
    trailingText,
}: ReferenceDefinitionOptions): ReferenceDefinition {
    const trimmed = tag.content.trim();
    const plainOptions = {
        content: trimmed,
        group,
        oldName: tag.referenceName,
        order,
        tag,
        trailingText,
    };
    const citationCalls = findReferenceCitationCalls(
        trimmed,
        templateNameContext,
    );
    const citations = formatCitationCalls(
        citationCalls.calls,
        templateData,
        layout,
        templateNameContext,
        wikiPolicy,
    );
    if (citations == null || citations.length === 0) {
        const identity = getShortCitationIdentity(
            trimmed,
            shortCitationSources,
        );
        if (identity != null) {
            return buildFormattedDefinition(plainOptions, trimmed, identity);
        }
        return buildIdentityFreeDefinition(
            plainOptions,
            trimmed,
            'unsupported',
        );
    }
    const content = replaceCitationCalls(
        trimmed,
        citationCalls.calls,
        citations,
    );
    const parameterCollisions = countCitationParameterCollisions(citations);
    if (!citationCalls.wholeBody) {
        return buildIdentityFreeDefinition(
            plainOptions,
            content,
            'formatted',
            parameterCollisions,
        );
    }
    const allHaveIdentity = citations.every(
        (citation) => citation.identity != null,
    );
    if (citations.length > 1 && allHaveIdentity) {
        return buildBundledDefinition(
            plainOptions,
            citations,
            parameterCollisions,
        );
    }
    const identity = citations[0].identity;
    if (citations.length > 1 || identity == null) {
        return buildIdentityFreeDefinition(
            plainOptions,
            content,
            'formatted',
            parameterCollisions,
        );
    }
    return buildFormattedDefinition(
        plainOptions,
        content,
        identity,
        parameterCollisions,
    );
}

function countCitationParameterCollisions(
    citations: FormattedCitation[],
): number {
    return citations.reduce(
        (total, citation) =>
            total + (citation.parameterCollisions?.length ?? 0),
        0,
    );
}

/**
 * Formats citation calls while retaining surrounding reference text.
 *
 * @param content - Complete trimmed reference body.
 * @param calls - Citation calls within the body.
 * @param formatted - Formatted citation calls.
 * @returns Formatted body retaining surrounding maintenance templates.
 */
function replaceCitationCalls(
    content: string,
    calls: ParsedTemplateCall[],
    formatted: FormattedCitation[],
): string {
    const replacements = calls.map((call, index) => ({
        end: call.end,
        start: call.start,
        text: formatted[index].text,
    }));
    const result = applyReplacements(content, replacements);
    return result;
}

/**
 * Formats supported citation calls or rejects the whole set.
 *
 * @param calls - Whole-body citation calls.
 * @param templateData - Citation metadata.
 * @param layout - Citation-template output layout.
 * @returns Formatted citations, or undefined when one is unsupported.
 */
function formatCitationCalls(
    calls: ParsedTemplateCall[],
    templateData: CitationTemplateDataMap,
    layout: CitationLayout,
    templateNameContext: TemplateNameContext,
    wikiPolicy: WikiPolicy,
): FormattedCitation[] | undefined {
    const result: FormattedCitation[] = [];
    for (const call of calls) {
        if (isCitationTemplate(call.name, templateNameContext)) {
            const metadata =
                templateData[
                    normalizeTemplateName(call.name, templateNameContext)
                ];
            if (metadata == null) {
                return undefined;
            }
            const formatted = formatCitationTemplate(
                call.raw,
                metadata,
                layout,
                templateNameContext,
                wikiPolicy,
            );
            result.push({
                ...formatted,
                identity: getCitationIdentity(formatted.citation),
            });
            continue;
        }
        if (!isMetadataFreeCitationTemplate(call.name, templateNameContext)) {
            return undefined;
        }
        const metadata =
            templateData[
                getCanonicalTemplateName(call.name, templateNameContext)
            ];
        const formatted = formatGenericCitationTemplate(
            call.raw,
            layout,
            metadata,
            templateNameContext,
        );
        result.push(formatted);
    }
    return result;
}

/**
 * Indexes citation templates that define an explicit CITEREF anchor.
 *
 * @param source - Complete article wikitext.
 * @param templateData - Citation metadata.
 * @returns Citation identities keyed by normalized anchor.
 */
function buildShortCitationSourceMap(
    source: string,
    templateData: CitationTemplateDataMap,
    templateNameContext: TemplateNameContext,
): Map<string, CitationIdentity> {
    const result = new Map<string, CitationIdentity>();
    const protectedRanges = [
        ...findCitationFormattingProtectedRanges(source),
        ...findReferenceAttributeRanges(source),
    ];
    for (const call of wikitext(source).template.getAll()) {
        if (
            !isCitationTemplate(call.name, templateNameContext) ||
            isInWikitextRanges(call.start, protectedRanges)
        ) {
            continue;
        }
        const metadata =
            templateData[
                normalizeTemplateName(call.name, templateNameContext)
            ];
        if (metadata == null) {
            continue;
        }
        const refParam = call.params.find(function isRefParam(param) {
            const name = param.name.toLowerCase();
            return !param.positional && name === 'ref';
        });
        if (refParam == null) {
            continue;
        }
        const anchor = normalizeShortCitationAnchor(refParam.value);
        if (!anchor.startsWith('citeref ')) {
            continue;
        }
        const formatted = formatCitationTemplate(
            call.raw,
            metadata,
            'block',
            templateNameContext,
        );
        const identity = getCitationIdentity(formatted.citation);
        result.set(anchor, identity);
    }
    return result;
}

/**
 * Resolves a whole short-citation link to its source identity.
 *
 * @param content - Complete reference body.
 * @param sourceMap - Citation identities keyed by normalized anchor.
 * @returns Source identity with the short citation's locator.
 */
function getShortCitationIdentity(
    content: string,
    sourceMap: Map<string, CitationIdentity>,
): CitationIdentity | null {
    const linked = parseLinkedCitation(content);
    if (linked == null) {
        return null;
    }
    const anchor = normalizeShortCitationAnchor(linked.target);
    const sourceIdentity = sourceMap.get(anchor);
    if (sourceIdentity == null) {
        return null;
    }
    return {
        ...sourceIdentity,
        forceLocator: true,
        locator: linked.locator,
    };
}

/**
 * Normalizes a CITEREF link target for source lookup.
 *
 * @param value - Entered anchor or ref value.
 * @returns Case-insensitive, space-normalized anchor.
 */
function normalizeShortCitationAnchor(value: string): string {
    return value
        .replace(/_/gu, ' ')
        .replace(/\s+/gu, ' ')
        .trim()
        .toLowerCase();
}

/**
 * Builds a multiline cite-bundle definition and combined APA key.
 *
 * @param options - Shared reference definition fields.
 * @param citations - Formatted bundled citations.
 * @returns Bundled reference definition.
 */
function buildBundledDefinition(
    options: PlainDefinitionOptions,
    citations: FormattedCitation[],
    parameterCollisions: number,
): ReferenceDefinition {
    const identities = getBundledIdentities(citations);
    const formatIdentityName = function formatIdentityName(
        identity: CitationIdentity,
    ) {
        return appendCitationLocator(identity.baseName, identity.locator);
    };
    const names = identities.map(formatIdentityName);
    const signatures = identities.map((item) => item.sourceSignature);
    const identity: CitationIdentity = {
        author: identities.map((item) => item.author).join('; '),
        baseName: names.join('; '),
        locator: '',
        sourceSignature: JSON.stringify(signatures),
        year: identities.map((item) => item.year).join('; '),
    };
    const content = formatCitationBundle(citations);
    const result = buildFormattedDefinition(
        options,
        content,
        identity,
        parameterCollisions,
    );
    return result;
}

/**
 * Adds initials when bundled citations contain equal author keys.
 *
 * @param citations - Formatted bundled citations.
 * @returns Disambiguated citation identities.
 */
function getBundledIdentities(
    citations: FormattedCitation[],
): CitationIdentity[] {
    const getIdentity = function getIdentity(item: FormattedCitation) {
        return getCitationIdentity(item.citation);
    };
    const identities = citations.map(getIdentity);
    const groupByFirstAuthor = function groupByFirstAuthor(
        identity: CitationIdentity,
    ) {
        return getFirstAuthorKey(identity.author);
    };
    const counts = Map.groupBy(identities, groupByFirstAuthor);
    const disambiguateIdentity = function disambiguateIdentity(
        item: FormattedCitation,
        index: number,
    ) {
        const identity = identities[index];
        const key = getFirstAuthorKey(identity.author);
        let disambiguated = identity;
        if ((counts.get(key)?.length || 0) > 1) {
            disambiguated = getCitationIdentity(item.citation, true);
        }
        return disambiguated;
    };
    const result = citations.map(disambiguateIdentity);
    return result;
}

/**
 * Gets the first family name from a formatted author key.
 *
 * @param author - Formatted author component.
 * @returns First family-name key.
 */
function getFirstAuthorKey(author: string): string {
    return author.split(/ & | et al\.$/u, 1)[0];
}

/**
 * Serializes a multiline unbulleted citation bundle.
 *
 * @param citations - Formatted bundled citations.
 * @returns Cite-bundle wikitext.
 */
function formatCitationBundle(citations: FormattedCitation[]): string {
    const formatItem = function formatItem(
        item: FormattedCitation,
        index: number,
    ) {
        const indented = item.text.replace(/\n/gu, '\n    ');
        return `  | ${index + 1} = ${indented}`;
    };
    const items = citations.map(formatItem);
    return ['{{Unbulleted list citebundle', ...items, '}}'].join('\n');
}

/**
 * Builds a formatted citation definition.
 *
 * @param options - Shared reference definition fields.
 * @param content - Formatted citation content.
 * @param identity - Semantic citation identity.
 * @returns Formatted reference definition.
 */
function buildFormattedDefinition(
    options: PlainDefinitionOptions,
    content: string,
    identity: CitationIdentity,
    parameterCollisions = 0,
): ReferenceDefinition {
    const result: ReferenceDefinition = {
        finalName: '',
        formattedContent: content,
        formattingStatus: 'formatted',
        group: options.group,
        identity,
        oldName: options.oldName,
        order: options.order,
        parameterCollisions,
        section: '',
        sectionOrder: Number.MAX_SAFE_INTEGER,
        tag: options.tag,
        trailingText: options.trailingText,
    };
    return result;
}

/**
 * Builds a formatted or unsupported definition without an identity.
 *
 * @param options - Shared definition fields.
 * @param content - Preserved or generically formatted reference text.
 * @param formattingStatus - Summary classification.
 * @returns Identity-free reference definition.
 */
function buildIdentityFreeDefinition(
    options: PlainDefinitionOptions,
    content: string,
    formattingStatus: ReferenceFormattingStatus,
    parameterCollisions = 0,
): ReferenceDefinition {
    const { group, oldName, order, tag, trailingText } = options;
    const result: ReferenceDefinition = {
        finalName: '',
        formattedContent: content,
        formattingStatus,
        group,
        oldName,
        order,
        parameterCollisions,
        section: '',
        sectionOrder: Number.MAX_SAFE_INTEGER,
        tag,
        trailingText,
    };
    return result;
}

/**
 * Assigns definitions to article sections by their earliest prose use.
 *
 * @param definitions - Mutable reference definitions.
 * @param tags - Parsed reference tags.
 * @param containers - Reference-list containers.
 * @param source - Article source wikitext.
 * @param leadSectionLabel - Localized article-lead label.
 */
function assignReferenceSections(
    definitions: ReferenceDefinition[],
    tags: DecodedRefTag[],
    containers: ReferenceContainer[],
    source: string,
    leadSectionLabel: string,
): void {
    const headings = findSectionHeadings(source);
    for (const definition of definitions) {
        const position = getDefinitionUsePosition(
            definition,
            tags,
            containers,
        );
        definition.sectionOrder = position;
        if (position === Number.MAX_SAFE_INTEGER) {
            definition.section = '§ A Unused references';
        } else {
            definition.section = getSectionAtPosition(
                position,
                headings,
                leadSectionLabel,
            );
        }
    }
}

interface SectionHeading {
    label: string;
    start: number;
}

/**
 * Finds active section headings in source order.
 *
 * @param source - Article source wikitext.
 * @returns Section heading positions and names.
 */
function findSectionHeadings(source: string): SectionHeading[] {
    const protectedRanges = findCitationFormattingProtectedRanges(source);
    const headings: SectionHeading[] = [];
    const counters = [0, 0, 0, 0, 0];
    const pattern = /^(={2,6})\s*(.*?)\s*\1\s*$/gmu;
    for (const match of source.matchAll(pattern)) {
        const start = match.index || 0;
        if (isInWikitextRanges(start, protectedRanges)) {
            continue;
        }
        const depth = match[1].length - 2;
        counters[depth] += 1;
        counters.fill(0, depth + 1);
        const number = counters.slice(0, depth + 1).join('.');
        const name = match[2].trim();
        headings.push({
            label: `§ ${number}${SECTION_TITLE_SEPARATOR}${name}`,
            start,
        });
    }
    return headings;
}

/**
 * Finds the earliest prose use of a definition.
 *
 * @param definition - Reference definition.
 * @param tags - Parsed reference tags.
 * @param containers - Reference-list containers.
 * @returns Source position, or max-safe integer when unused.
 */
function getDefinitionUsePosition(
    definition: ReferenceDefinition,
    tags: DecodedRefTag[],
    containers: ReferenceContainer[],
): number {
    const definitionPosition = isTagInContainers(definition.tag, containers)
        ? Number.MAX_SAFE_INTEGER
        : definition.tag.start;
    if (definition.oldName === '') {
        return definitionPosition;
    }
    const reuse = tags.find(
        (tag) =>
            tag.referenceGroup === definition.group &&
            tag.referenceName === definition.oldName &&
            !isTagInContainers(tag, containers),
    );
    return Math.min(
        definitionPosition,
        reuse?.start ?? Number.MAX_SAFE_INTEGER,
    );
}

/**
 * Resolves a source position to its nearest preceding section.
 *
 * @param position - Source offset.
 * @param headings - Article section headings.
 * @param leadSectionLabel - Localized article-lead label.
 * @returns Numbered section label or lead section.
 */
function getSectionAtPosition(
    position: number,
    headings: SectionHeading[],
    leadSectionLabel: string,
): string {
    const heading = headings.findLast(
        (candidate) => candidate.start < position,
    );
    return (
        heading?.label || `§ 0${SECTION_TITLE_SEPARATOR}${leadSectionLabel}`
    );
}

/**
 * Names plain linked citations from citation templates with
 * explicit refs.
 *
 * @param definitions - Mutable reference definitions.
 * @param source - Complete article wikitext.
 * @param templateData - Citation metadata.
 */
function assignLinkedCitationNames(
    definitions: ReferenceDefinition[],
    source: string,
    templateData: CitationTemplateDataMap,
    templateNameContext: TemplateNameContext,
): void {
    const identities = buildExplicitCitationRefMap(
        source,
        templateData,
        templateNameContext,
    );
    for (const definition of definitions) {
        if (definition.identity != null || definition.finalName !== '') {
            continue;
        }
        const linked = parseLinkedCitation(definition.formattedContent);
        if (linked == null) {
            continue;
        }
        const key = normalizeCitationRefKey(linked.target);
        const identity = identities.get(key);
        if (identity == null) {
            continue;
        }
        definition.finalName = formatGeneratedReferenceName(
            appendCitationLocator(identity.baseName, linked.locator),
        );
    }
}

/**
 * Indexes citation identities by their explicit ref parameters.
 *
 * @param source - Complete article wikitext.
 * @param templateData - Citation metadata.
 * @returns Citation identities keyed by normalized ref value.
 */
function buildExplicitCitationRefMap(
    source: string,
    templateData: CitationTemplateDataMap,
    templateNameContext: TemplateNameContext,
): Map<string, CitationIdentity> {
    const result = new Map<string, CitationIdentity>();
    const protectedRanges = [
        ...findCitationFormattingProtectedRanges(source),
        ...findReferenceAttributeRanges(source),
    ];
    for (const call of wikitext(source).template.getAll()) {
        if (isInWikitextRanges(call.start, protectedRanges)) {
            continue;
        }
        if (!isCitationTemplate(call.name, templateNameContext)) {
            continue;
        }
        const name = normalizeTemplateName(call.name, templateNameContext);
        const metadata = templateData[name];
        if (metadata == null) {
            continue;
        }
        const formatted = formatCitationTemplate(
            call.raw,
            metadata,
            'block',
            templateNameContext,
        );
        const entries = formatted.citation.params.map((param) => [
            param.name,
            param.value,
        ]);
        const values = Object.fromEntries(entries) as Record<string, string>;
        const enteredRef = values.ref?.trim() || '';
        if (enteredRef === '') {
            continue;
        }
        const key = normalizeCitationRefKey(enteredRef);
        if (!result.has(key)) {
            result.set(key, getCitationIdentity(formatted.citation));
        }
    }
    return result;
}

/**
 * Parses a reference body containing only an internal citation link.
 *
 * @param content - Complete reference body.
 * @returns Link target and cleaned locator.
 */
function parseLinkedCitation(
    content: string,
): { locator: string; target: string } | null {
    const match = content.match(
        /^\s*\[\[\s*#([^|\]]+)(?:\|[^\]]*)?\]\]\s*(?:,\s*)?([\s\S]*?)\s*$/u,
    );
    if (match == null) {
        return null;
    }
    const locator = cleanValue(match[2]).replace(/^[,;:]\s*/u, '');
    return { locator, target: match[1] };
}

/**
 * Normalizes a citation ref value for link-target lookup.
 *
 * @param value - Entered ref value or link target.
 * @returns Case-insensitive underscore-normalized key.
 */
function normalizeCitationRefKey(value: string): string {
    return value
        .trim()
        .replace(/^#/u, '')
        .replace(/[\s_]+/gu, '_')
        .toLowerCase();
}

/**
 * Assigns colon-prefixed names to unparseable notes.
 *
 * @param definitions - Mutable reference definitions.
 */
function assignFallbackNames(definitions: ReferenceDefinition[]): void {
    let anonymousIndex = 0;
    const reservedNames = new Set<string>();
    for (const definition of definitions) {
        if (definition.oldName !== '') {
            reservedNames.add(definition.oldName);
        }
        if (definition.finalName !== '') {
            reservedNames.add(definition.finalName);
        }
    }
    definitions
        .filter(function isPlainDefinition(definition) {
            return definition.identity == null;
        })
        .sort(compareReferenceOrder)
        .forEach(function assignFallback(definition) {
            if (definition.finalName !== '') {
                return;
            }
            if (definition.oldName !== '') {
                definition.finalName = definition.oldName;
                return;
            }
            let name: string;
            do {
                anonymousIndex += 1;
                name = `:${anonymousIndex}`;
            } while (reservedNames.has(name));
            definition.finalName = name;
            reservedNames.add(name);
        });
}

/**
 * Finds top-level editable citations and checks ref-body coverage.
 *
 * @param text - Trimmed ref content.
 * @returns Calls plus whole-body coverage.
 */
function findReferenceCitationCalls(
    text: string,
    templateNameContext: TemplateNameContext,
): ReferenceCitationCalls {
    const isCitationCall = function isCitationCall(call: ParsedTemplateCall) {
        return isEditableCitationTemplate(call.name, templateNameContext);
    };
    const candidates = wikitext(text).template.getAll().filter(isCitationCall);
    const isTopLevel = function isTopLevel(candidate: ParsedTemplateCall) {
        const result = !isNestedTemplateCall(candidate, candidates);
        return result;
    };
    const calls = candidates.filter(isTopLevel);
    let cursor = 0;
    const gaps: string[] = [];
    for (const call of calls) {
        const gap = text.slice(cursor, call.start);
        gaps.push(gap);
        cursor = call.end;
    }
    const trailing = text.slice(cursor);
    gaps.push(trailing);
    const isWhitespace = (gap: string) => gap.trim() === '';
    const onlyWhitespace = gaps.every(isWhitespace);
    const onlyMaintenance =
        calls.length === 1 &&
        gaps.every((gap) =>
            isCitationMaintenanceText(gap, templateNameContext),
        );
    return { calls, wholeBody: onlyWhitespace || onlyMaintenance };
}

/**
 * Checks whether text contains only citation maintenance templates.
 *
 * @param text - Text adjacent to a citation call.
 * @returns Whether no prose or unsupported templates are present.
 */
function isCitationMaintenanceText(
    text: string,
    templateNameContext: TemplateNameContext,
): boolean {
    const allCalls = wikitext(text).template.getAll();
    const isTopLevel = function isTopLevel(call: ParsedTemplateCall) {
        const nested = isNestedTemplateCall(call, allCalls);
        return !nested;
    };
    const calls = allCalls.filter(isTopLevel);
    let cursor = 0;
    for (const call of calls) {
        const normalizedName = normalizeTemplateName(
            call.name,
            templateNameContext,
        );
        if (
            text.slice(cursor, call.start).trim() !== '' ||
            !CITATION_MAINTENANCE_TEMPLATES.has(normalizedName)
        ) {
            return false;
        }
        cursor = call.end;
    }
    return text.slice(cursor).trim() === '';
}

/**
 * Checks whether one parsed call is contained by another.
 *
 * @param call - Candidate child call.
 * @param calls - Calls from the same wikitext fragment.
 * @returns Whether the candidate is nested.
 */
function isNestedTemplateCall(
    call: ParsedTemplateCall,
    calls: ParsedTemplateCall[],
): boolean {
    for (const other of calls) {
        if (
            other !== call &&
            call.start >= other.start &&
            call.end <= other.end
        ) {
            return true;
        }
    }
    return false;
}

type CitationDefinition = ReferenceDefinition & { identity: CitationIdentity };

/**
 * Assigns author/date, year-letter, and locator names.
 *
 * @param definitions - Mutable reference definitions.
 */
function assignCitationNames(definitions: ReferenceDefinition[]): void {
    const citationDefinitions = definitions
        .filter(isCitationDefinition)
        .sort(compareReferenceOrder);
    const baseGroups = Map.groupBy(
        citationDefinitions,
        function getBaseGroup(definition) {
            const baseName = formatGeneratedReferenceName(
                definition.identity.baseName,
            );
            return buildReferenceNameKey(definition.group, baseName);
        },
    );

    for (const groupedDefinitions of baseGroups.values()) {
        const signatureGroups = Map.groupBy(
            groupedDefinitions,
            (definition) => definition.identity.sourceSignature,
        );
        const signatureEntries = signatureGroups.entries();
        const signatures = Array.from(signatureEntries).sort(
            (left, right) => left[1][0].order - right[1][0].order,
        );
        const needsYearSuffix = signatures.length > 1;
        for (let index = 0; index < signatures.length; index += 1) {
            const sameSource = signatures[index][1];
            assignSameSourceNames(sameSource, index, needsYearSuffix);
        }
    }
}

/**
 * Assigns suffixes and locators to definitions sharing one source.
 *
 * @param definitions - Definitions with the same source signature.
 * @param index - Zero-based signature index within the base-name group.
 * @param needsYearSuffix - Whether distinct sources share the
 *   base name.
 */
function assignSameSourceNames(
    definitions: CitationDefinition[],
    index: number,
    needsYearSuffix: boolean,
): void {
    const firstIdentity = definitions[0].identity;
    const locators = new Set(
        definitions.map((definition) => definition.identity.locator),
    );
    const forceLocator = definitions.some(
        (definition) => definition.identity.forceLocator === true,
    );
    const needsLocator = locators.size > 1 || forceLocator;
    const separator = firstIdentity.year === 'n.d.' ? '-' : '';
    let suffix = '';
    if (needsYearSuffix) {
        suffix = `${separator}${alphabeticSuffix(index)}`;
    }

    for (const definition of definitions) {
        const { identity } = definition;
        const locator = needsLocator ? identity.locator : '';
        definition.finalName = formatGeneratedReferenceName(
            appendCitationLocator(`${identity.baseName}${suffix}`, locator),
        );
    }
}

/**
 * Checks whether a reference definition has citation identity metadata.
 *
 * @param definition - Reference definition.
 * @returns Whether citation identity metadata is present.
 */
function isCitationDefinition(
    definition: ReferenceDefinition,
): definition is CitationDefinition {
    return definition.identity != null;
}

/** Retains Cite's first-definition identity and diagnostics for named conflicts. */
function preserveConflictingNamedDefinitions(
    definitions: ReferenceDefinition[],
    tags: DecodedRefTag[],
    containers: ReferenceContainer[],
): void {
    const retainedContainers = findUnsafeAdditionalContainers(
        tags,
        containers,
    );
    const protectedKeys = new Set(
        tags
            .filter(
                (tag) =>
                    hasAdditionalReferenceAttributes(tag) ||
                    isTagInContainers(tag, retainedContainers) ||
                    (isTagInContainers(tag, containers) &&
                        tag.attributes.details !== undefined),
            )
            .map((tag) =>
                buildReferenceNameKey(
                    getContainingGroup(tag, containers) ?? tag.referenceGroup,
                    tag.referenceName,
                ),
            ),
    );
    const named = definitions.filter(
        (definition) => definition.oldName !== '',
    );
    const groups = Map.groupBy(named, (definition) =>
        buildReferenceNameKey(definition.group, definition.oldName),
    );
    for (const repeated of groups.values()) {
        const contents = new Set(
            repeated.map((definition) => definition.tag.content.trim()),
        );
        const protectedReference = protectedKeys.has(
            buildReferenceNameKey(repeated[0].group, repeated[0].oldName),
        );
        if (contents.size < 2 && !protectedReference) continue;
        for (const definition of repeated) {
            definition.preserveInPlace = true;
            definition.finalName = definition.oldName;
            definition.formattedContent = definition.tag.content;
            definition.formattingStatus = 'unsupported';
            definition.identity = undefined;
            definition.parameterCollisions = 0;
        }
    }
    for (const definition of definitions) {
        if (
            definition.oldName === '' &&
            hasAdditionalReferenceAttributes(definition.tag)
        ) {
            definition.preserveInPlace = true;
            definition.formattedContent = definition.tag.content;
            definition.formattingStatus = 'unsupported';
            definition.identity = undefined;
        }
    }
}

function hasAdditionalReferenceAttributes(tag: RefTag): boolean {
    return Object.keys(tag.attributes).some(
        (name) => !['name', 'group', 'details'].includes(name),
    );
}

/** Keeps diagnostics in additional same-group lists that cannot be merged safely. */
function findUnsafeAdditionalContainers(
    tags: RefTag[],
    containers: ReferenceContainer[],
): ReferenceContainer[] {
    const seen = new Set<string>();
    return containers.filter((container) => {
        const { group } = container;
        const additional = seen.has(group);
        seen.add(group);
        return (
            additional &&
            tags.some(
                (tag) =>
                    isTagInContainers(tag, [container]) &&
                    (tag.attributes.details !== undefined ||
                        hasAdditionalReferenceAttributes(tag)),
            )
        );
    });
}

/**
 * Gives retained names priority when disambiguating definitions.
 *
 * @param definitions - Mutable reference definitions.
 */
function ensureUniqueReferenceNames(definitions: ReferenceDefinition[]): void {
    const seen = new Map<string, string>();
    const counters = new Map<string, number>();
    const isPreserved = (definition: ReferenceDefinition) =>
        definition.preserveInPlace ||
        definition.finalName === definition.oldName;
    const ordered = definitions.toSorted(
        (left, right) =>
            Number(isPreserved(right)) - Number(isPreserved(left)),
    );
    const occupied = new Set(definitions.map(getFinalReferenceNameKey));
    for (const definition of ordered) {
        const key = getFinalReferenceNameKey(definition);
        if (definition.preserveInPlace) {
            seen.set(key, definition.formattedContent);
            continue;
        }
        const priorContent = seen.get(key);
        if (
            priorContent == null ||
            priorContent === definition.formattedContent
        ) {
            seen.set(key, definition.formattedContent);
            continue;
        }
        const baseName = definition.finalName;
        let next = counters.get(key) ?? 1;
        let uniqueKey: string;
        do {
            next += 1;
            definition.finalName = `${baseName} ${next}`;
            uniqueKey = getFinalReferenceNameKey(definition);
        } while (occupied.has(uniqueKey));
        counters.set(key, next);
        occupied.add(uniqueKey);
        seen.set(uniqueKey, definition.formattedContent);
    }
}

/** Retains names that can be used outside the formatting pass. */
function retainReferenceNames(
    definitions: ReferenceDefinition[],
    preservedNames: ReadonlySet<string>,
): void {
    for (const definition of definitions) {
        const key = buildReferenceNameKey(
            definition.group,
            definition.oldName,
        );
        if (definition.oldName !== '' && preservedNames.has(key)) {
            definition.finalName = definition.oldName;
        }
    }
}

/**
 * Maps old group/name pairs to generated names.
 *
 * @param definitions - Reference definitions.
 * @returns Old-to-new name map.
 */
function buildOldNameMap(
    definitions: ReferenceDefinition[],
): Map<string, string> {
    const result = new Map<string, string>();
    for (const definition of definitions) {
        if (definition.oldName !== '') {
            const key = buildReferenceNameKey(
                definition.group,
                definition.oldName,
            );
            if (!result.has(key)) result.set(key, definition.finalName);
        }
    }
    return result;
}

/**
 * Replaces body definitions and updates reuse names.
 *
 * @param tags - Parsed ref tags.
 * @param definitions - Full reference definitions.
 * @param containers - Reference-list containers.
 * @param oldNameMap - Old-to-new reference names.
 * @returns Ref-tag replacements.
 */
function buildTagReplacements(
    tags: DecodedRefTag[],
    definitions: ReferenceDefinition[],
    containers: ReferenceContainer[],
    oldNameMap: Map<string, string>,
): TextReplacement[] {
    const definitionEntries = definitions.map(
        function indexDefinition(definition) {
            return [definition.tag.start, definition] as const;
        },
    );
    const definitionsByStart = new Map(definitionEntries);
    const preservedNames = new Set(
        definitions
            .filter((definition) => definition.preserveInPlace)
            .map((definition) =>
                buildReferenceNameKey(definition.group, definition.oldName),
            ),
    );
    const isBodyTag = function isBodyTag(tag: RefTag) {
        return !isTagInContainers(tag, containers);
    };
    const buildTagReplacement = function buildTagReplacement(
        tag: DecodedRefTag,
    ) {
        const { referenceGroup: group, referenceName: oldName } = tag;
        const key = buildReferenceNameKey(group, oldName);
        const definition = definitionsByStart.get(tag.start);
        if (preservedNames.has(key) || hasAdditionalReferenceAttributes(tag)) {
            return { end: tag.end, start: tag.start, text: tag.raw };
        }
        const name = definition?.finalName ?? (oldNameMap.get(key) || oldName);
        return {
            end: tag.end,
            start: tag.start,
            text:
                definition == null && name === ''
                    ? tag.raw
                    : buildNativeReference({
                          name,
                          group,
                          encodedDetails: tag.attributes.details,
                      }),
        };
    };
    const result = tags.filter(isBodyTag).map(buildTagReplacement);
    return result;
}

/**
 * Rebuilds the first reference-list container for each group.
 *
 * @param containers - Reference-list containers.
 * @param definitions - Full reference definitions.
 * @returns Container replacements.
 */
function buildContainerReplacements(
    containers: ReferenceContainer[],
    definitions: ReferenceDefinition[],
    tags: RefTag[],
    source: string,
    separateReferenceDefinitions: boolean,
): TextReplacement[] {
    const firstByGroup = new Set<string>();
    const retainedContainers = findUnsafeAdditionalContainers(
        tags,
        containers,
    );
    const buildContainerReplacement = function buildContainerReplacement(
        container: ReferenceContainer,
    ) {
        const { group } = container;
        const isFirst = !firstByGroup.has(group);
        firstByGroup.add(group);
        if (retainedContainers.includes(container)) {
            return {
                end: container.end,
                start: container.start,
                text: source.slice(container.start, container.end),
            };
        }
        let text = '';
        if (isFirst) {
            const grouped = definitions.filter(function hasGroup(definition) {
                return (
                    definition.group === group &&
                    !isTagInContainers(definition.tag, retainedContainers) &&
                    (!definition.preserveInPlace ||
                        isTagInContainers(definition.tag, containers))
                );
            });
            const unique = uniqueDefinitions(grouped);
            text = buildReferenceContainer(
                container,
                unique,
                separateReferenceDefinitions,
            );
        }
        return { end: container.end, start: container.start, text };
    };
    const result = containers.map(buildContainerReplacement);
    return result;
}

/**
 * Removes duplicate name/content definitions in source order.
 *
 * @param definitions - Reference definitions.
 * @returns Unique reference definitions.
 */
function uniqueDefinitions(
    definitions: ReferenceDefinition[],
): ReferenceDefinition[] {
    const seen = new Set<string>();
    const isFirstDefinition = function isFirstDefinition(
        definition: ReferenceDefinition,
    ) {
        const key = [
            definition.group,
            definition.finalName,
            definition.formattedContent,
            definition.listDefinedDetails === undefined
                ? 'absent'
                : `present:${definition.listDefinedDetails}`,
        ].join('\u0000');
        if (seen.has(key)) {
            return false;
        }
        seen.add(key);
        return true;
    };
    const result = definitions.filter(isFirstDefinition);
    return result;
}

/**
 * Builds a native references tag.
 *
 * @param container - Target container.
 * @param definitions - Group definitions.
 * @returns List-defined-reference container.
 */
function buildReferenceContainer(
    container: ReferenceContainer,
    definitions: ReferenceDefinition[],
    separateReferenceDefinitions: boolean,
): string {
    const rows = buildSectionedDefinitionRows(
        container,
        definitions,
        separateReferenceDefinitions,
    );
    const comments = getContainerGeneralComments(container, definitions);
    const group = formatReferenceGroupAttribute(container.group);
    if (rows === '') {
        return [`<references${group} responsive />`, ...comments].join('\n');
    }
    const parts = [
        `<references${group} responsive>\n`,
        rows,
        '',
        '</references>',
        ...comments,
    ];
    return parts.join('\n');
}

/**
 * Collects list-body comments for output after the list.
 *
 * @param container - Source reference container.
 * @param definitions - Definitions rendered in the container.
 * @returns Non-navigation HTML comments in source order.
 */
function getContainerGeneralComments(
    container: ReferenceContainer,
    definitions: ReferenceDefinition[],
): string[] {
    const values = [
        container.prefixText,
        ...definitions.map((definition) => definition.trailingText),
    ];
    const findGeneralComments = function findGeneralComments(value: string) {
        const matches = value.matchAll(HTML_COMMENT);
        const comments = Array.from(matches, ([comment]) => comment);
        const general = comments.filter(isGeneralReferenceComment);
        return general;
    };
    const result = values.flatMap(findGeneralComments);
    return result;
}

/**
 * Checks whether an HTML comment is general reference-list content.
 *
 * @param comment - HTML comment text.
 * @returns Whether the comment is not reference-section navigation.
 */
function isGeneralReferenceComment(comment: string): boolean {
    return !isReferenceSectionComment(comment);
}

/**
 * Builds section-labeled definition rows for one reference list.
 *
 * @param container - Target reference container.
 * @param definitions - Group definitions.
 * @returns Sectioned list body.
 */
function buildSectionedDefinitionRows(
    container: ReferenceContainer,
    definitions: ReferenceDefinition[],
    separateReferenceDefinitions: boolean,
): string {
    const prefix = stripReferenceSectionComments(container.prefixText).trim();
    const sorted = [...definitions].sort(compareReferenceOrder);
    const groups = Map.groupBy(sorted, (definition) => definition.section);
    const buildSection = function buildSection([name, items]: [
        string,
        ReferenceDefinition[],
    ]) {
        const rows = items
            .map(buildDefinitionTag)
            .join(separateReferenceDefinitions ? '\n\n' : '\n');
        return `${formatReferenceSectionBanner(name)}\n\n${rows}`;
    };
    const sections = Array.from(groups, buildSection);
    return [prefix, ...sections].filter(Boolean).join('\n\n');
}

/**
 * Sorts by first use and retains source order for exact ties.
 *
 * @param left - Left definition.
 * @param right - Right definition.
 * @returns Sort comparison.
 */
function compareReferenceOrder(
    left: ReferenceDefinition,
    right: ReferenceDefinition,
): number {
    const byFirstUse = left.sectionOrder - right.sectionOrder;
    return byFirstUse || left.order - right.order;
}

/**
 * Builds a centered reference section marker.
 *
 * @param name - Numbered section label.
 * @returns A 79-column HTML comment containing the section marker.
 */
function formatReferenceSectionBanner(name: string): string {
    const label = ` ${name} `;
    const delimiters = '<!--  -->'.length;
    const available = SECTION_COMMENT_WIDTH - delimiters - label.length;
    const fill = Math.max(0, available);
    const left = Math.floor(fill / 2);
    const right = fill - left;
    return `<!-- ${'-'.repeat(left)}${label}${'-'.repeat(right)} -->`;
}

/**
 * Removes section-navigation comments before regenerating them.
 *
 * @param value - Existing reference-list text.
 * @returns Text without section-navigation comments.
 */
function stripReferenceSectionComments(value: string): string {
    const result = value
        .replace(REFERENCE_SECTION_BANNER_COMMENT, '')
        .replace(LEGACY_REFERENCE_SECTION_BANNER_COMMENT, '')
        .replace(OLDER_REFERENCE_SECTION_BANNER_COMMENT, '')
        .replace(REFERENCE_SECTION_COMMENT, '')
        .replace(LEGACY_REFERENCE_SECTION_COMMENT, '')
        .replace(HTML_COMMENT, '');
    return result;
}

/**
 * Checks whether a comment is generated reference-section navigation.
 *
 * @param comment - Complete HTML comment.
 * @returns Whether the comment is a generated section marker.
 */
function isReferenceSectionComment(comment: string): boolean {
    REFERENCE_SECTION_BANNER_COMMENT.lastIndex = 0;
    LEGACY_REFERENCE_SECTION_BANNER_COMMENT.lastIndex = 0;
    OLDER_REFERENCE_SECTION_BANNER_COMMENT.lastIndex = 0;
    REFERENCE_SECTION_COMMENT.lastIndex = 0;
    LEGACY_REFERENCE_SECTION_COMMENT.lastIndex = 0;
    const patterns = [
        REFERENCE_SECTION_BANNER_COMMENT,
        LEGACY_REFERENCE_SECTION_BANNER_COMMENT,
        OLDER_REFERENCE_SECTION_BANNER_COMMENT,
        REFERENCE_SECTION_COMMENT,
        LEGACY_REFERENCE_SECTION_COMMENT,
    ];
    const matchesPattern = function matchesPattern(pattern: RegExp) {
        return pattern.test(comment);
    };
    const result = patterns.some(matchesPattern);
    return result;
}

/**
 * Builds one full named ref definition.
 *
 * @param definition - Reference definition.
 * @returns Full ref tag.
 */
function buildDefinitionTag(definition: ReferenceDefinition): string {
    const tag = definition.preserveInPlace
        ? definition.tag.raw
        : buildNativeReference(
              {
                  name: definition.finalName,
                  encodedDetails: definition.listDefinedDetails,
              },
              definition.formattedContent,
          );
    const trailing = stripReferenceSectionComments(definition.trailingText);
    return `${tag}${trailing}`.trimEnd();
}

/**
 * Appends lists for groups without an existing target.
 *
 * @param text - Transformed source.
 * @param containers - Existing list containers.
 * @param definitions - Reference definitions.
 * @returns Source with missing lists appended.
 */
function appendMissingReferenceContainers(
    text: string,
    containers: ReferenceContainer[],
    definitions: ReferenceDefinition[],
    separateReferenceDefinitions: boolean,
): string {
    const existingGroups = new Set(
        containers.map((container) => container.group),
    );
    const definitionGroups = new Set(definitions.map((item) => item.group));
    const missingGroups = [...definitionGroups].filter(
        (group) => !existingGroups.has(group),
    );
    if (missingGroups.length === 0) {
        return text;
    }
    const buildMissingList = function buildMissingList(group: string) {
        const grouped = definitions.filter(function hasGroup(definition) {
            return definition.group === group && !definition.preserveInPlace;
        });
        const container = createEmptyReferenceContainer(group);
        const unique = uniqueDefinitions(grouped);
        const result = buildReferenceContainer(
            container,
            unique,
            separateReferenceDefinitions,
        );
        return result;
    };
    const additions = missingGroups.map(buildMissingList);
    return `${text.trimEnd()}\n\n${additions.join('\n\n')}\n`;
}

/**
 * Converts r wrapper templates to native ref tags.
 *
 * @param text - Source wikitext.
 * @returns Source with native ref tags.
 */
function convertRTemplates(
    text: string,
    templateNameContext: TemplateNameContext,
): string {
    const buildRTemplateReplacement = function buildRTemplateReplacement(
        call: ParsedTemplateCall,
    ) {
        const result = {
            end: call.end,
            start: call.start,
            text: convertRTemplateCall(call, templateNameContext),
        };
        return result;
    };
    const replacements = findActiveRTemplates(text, templateNameContext).map(
        buildRTemplateReplacement,
    );
    const outerReplacements = removeNestedReplacements(replacements);
    return applyReplacements(text, outerReplacements);
}

/**
 * Finds active R-template calls.
 *
 * @param text - Source wikitext.
 * @returns R calls outside protected ranges.
 */
function findActiveRTemplates(
    text: string,
    templateNameContext: TemplateNameContext,
): ParsedTemplateCall[] {
    const protectedRanges = [
        ...findCitationFormattingProtectedRanges(text),
        ...findReferenceAttributeRanges(text),
    ];
    const code = wikitext(text);
    const referenceRanges = code.reference
        .getAll()
        .filter((tag) => !tag.selfClosing)
        .map((tag) => [tag.contentStart, tag.contentEnd] as const);
    const isActiveR = function isActiveR(call: ParsedTemplateCall) {
        const active =
            normalizeTemplateName(call.name, templateNameContext) === 'r' &&
            canConvertRTemplateCall(call, templateNameContext) &&
            !isInWikitextRanges(call.start, protectedRanges) &&
            !isInWikitextRanges(call.start, referenceRanges);
        return active;
    };
    const result = code.template.getAll().filter(isActiveR);
    return result;
}

/**
 * Counts active R calls outside reference-list containers.
 *
 * @param source - Original article source.
 * @returns R call count before conversion.
 */
function countRUseTemplates(
    source: string,
    templateNameContext: TemplateNameContext,
): number {
    const containers = findReferenceContainers(source, templateNameContext);
    const isOutsideReferenceContainer = function isOutsideReferenceContainer(
        call: ParsedTemplateCall,
    ) {
        const contained = containers.some(function containsCall(container) {
            return call.start >= container.start && call.end <= container.end;
        });
        return !contained;
    };
    const result = findActiveRTemplates(source, templateNameContext).filter(
        isOutsideReferenceContainer,
    ).length;
    return result;
}

/** Finds names used by unconverted R calls or outside the available wikitext. */
function findPreservedReferenceNames(
    text: string,
    templateNameContext: TemplateNameContext,
    preserveReferenceNames: boolean,
): Set<string> {
    const protectedRanges = [
        ...findCitationFormattingProtectedRanges(text),
        ...findReferenceAttributeRanges(text),
    ];
    const isUnprotectedR = function isUnprotectedR(call: ParsedTemplateCall) {
        return (
            normalizeTemplateName(call.name, templateNameContext) === 'r' &&
            !isInWikitextRanges(call.start, protectedRanges)
        );
    };
    const calls = wikitext(text).template.getAll().filter(isUnprotectedR);
    const keys = calls.flatMap((call) =>
        getRTemplateReferenceKeys(call, templateNameContext),
    );
    const preserved = new Set(
        keys.map(([group, name]) => buildReferenceNameKey(group, name)),
    );
    if (preserveReferenceNames) {
        const containers = findReferenceContainers(text, templateNameContext);
        for (const tag of wikitext(text)
            .reference.getAll()
            .map(decodeRefTag)) {
            if (tag.referenceName !== '') {
                const group =
                    getContainingGroup(tag, containers) ?? tag.referenceGroup;
                preserved.add(buildReferenceNameKey(group, tag.referenceName));
            }
        }
    }
    return preserved;
}

/** Matches decoded generated names without decoding literal entities twice. */
function getFinalReferenceNameKey(definition: ReferenceDefinition): string {
    return buildReferenceNameKey(definition.group, definition.finalName);
}

/**
 * Removes replacements covered by a larger replacement.
 *
 * @param replacements - Candidate source replacements.
 * @returns Outer non-overlapping replacements.
 */
function removeNestedReplacements(
    replacements: TextReplacement[],
): TextReplacement[] {
    const isOuterReplacement = function isOuterReplacement(
        candidate: TextReplacement,
        index: number,
    ) {
        const result = !replacements.some(
            function containsCandidate(other, otherIndex) {
                const differentEntry = index !== otherIndex;
                const startsInside =
                    differentEntry && candidate.start >= other.start;
                const endsInside = startsInside && candidate.end <= other.end;
                const differentRange =
                    candidate.start !== other.start ||
                    candidate.end !== other.end;
                return endsInside && differentRange;
            },
        );
        return result;
    };
    const result = replacements.filter(isOuterReplacement);
    return result;
}
