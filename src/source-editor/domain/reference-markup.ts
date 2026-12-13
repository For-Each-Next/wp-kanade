/**
 * @file src/source-editor/domain/reference-markup.ts
 * Purpose: Manage native reference markup and citation reference names.
 * Contents: Reference identity, name overrides, attribute quoting, and native ref tags.
 */

import { decodeHTMLStrict } from 'entities';

const REFERENCE_ENTITY = /&(?:[a-z][\da-z]*|#\d+|#x[\da-f]+);/giu;
const LOWERCASE_ALPHABET = 'abcdefghijklmnopqrstuvwxyz';

/** Converts a zero-based reference-name collision index to a, b, …, aa. */
export function alphabeticSuffix(index: number): string {
    let value = index;
    let result = '';
    do {
        const position = value % LOWERCASE_ALPHABET.length;
        result = LOWERCASE_ALPHABET[position] + result;
        value = Math.floor(value / LOWERCASE_ALPHABET.length) - 1;
    } while (value >= 0);
    return result;
}

interface ReferenceAttributes {
    /** Existing details markup or an encoded, newly entered details value. */
    encodedDetails?: string;
    /** Decoded group. An empty string selects the default group. */
    group?: string;
    /** Decoded name. Omit for an anonymous reference. */
    name?: string;
}

/** Builds a full native ref, or a reuse when the content is omitted. */
export function buildNativeReference(
    attributes: ReferenceAttributes,
    content?: string,
): string {
    const markup = formatReferenceAttributes(attributes);
    return content === undefined
        ? `<ref${markup} />`
        : `<ref${markup}>${content}</ref>`;
}

/** Formats attributes for a native ref opening tag or source preview. */
export function formatReferenceAttributes({
    encodedDetails,
    group = '',
    name,
}: ReferenceAttributes): string {
    const nameAttribute =
        name === undefined ? '' : ` name="${escapeReferenceName(name)}"`;
    return (
        nameAttribute +
        formatReferenceGroupAttribute(group) +
        formatReferenceDetailsAttribute(encodedDetails)
    );
}

/** Decodes one layer of entities in an entered attribute. */
export function decodeReferenceAttribute(value: string): string {
    return value.replace(REFERENCE_ENTITY, decodeReferenceEntity);
}

function decodeReferenceEntity(entity: string): string {
    const name = entity.slice(1, -1).toLowerCase();
    if (!name.startsWith('#')) return decodeHTMLStrict(entity);
    const hexadecimal = name.startsWith('#x');
    const code = Number.parseInt(
        name.slice(hexadecimal ? 2 : 1),
        hexadecimal ? 16 : 10,
    );
    return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
        ? String.fromCodePoint(code)
        : entity;
}

/** Uses single spaces between words in a generated citation name. */
export function formatGeneratedReferenceName(value: string): string {
    return normalizeReferenceNameSpacing(decodeReferenceAttribute(value));
}

/** Collapses spaces and underscores in a decoded reference name. */
export function normalizeReferenceNameSpacing(name: string): string {
    return name.replace(/[\s_]+/gu, ' ').trim();
}

/** Builds a lookup key from a decoded group and reference name. */
export function buildReferenceNameKey(group: string, name: string): string {
    return `${group}\u0000${name}`;
}

/** Reads the name override in the first closed citation comment containing '#'. */
export function readReferenceNameOverride(value: string): string {
    const comments = value.matchAll(/<!--([\s\S]*?)-->/gu);
    for (const comment of comments) {
        const hashIndex = comment[1].indexOf('#');
        if (hashIndex >= 0) {
            return comment[1].slice(hashIndex + 1).trim();
        }
    }
    return '';
}

/** Escapes new details text for storage in a native reference attribute. */
export function escapeReferenceDetails(value: string): string {
    return escapeAttributeDelimiters(value.replace(/&/gu, '&amp;'));
}

/** Quotes a decoded reference name without rewriting literal ampersands. */
function escapeReferenceName(value: string): string {
    const escapedEntities = value.replace(REFERENCE_ENTITY, (entity) =>
        decodeReferenceEntity(entity) === entity
            ? entity
            : `&amp;${entity.slice(1)}`,
    );
    return escapeAttributeDelimiters(escapedEntities);
}

/** Preserves existing details entities while quoting the entered attribute. */
export function formatReferenceDetailsAttribute(
    value: string | undefined,
): string {
    if (value === undefined) return '';
    return ` details="${escapeAttributeDelimiters(value)}"`;
}

/** Quotes the decoded group for a native ref or references tag. */
export function formatReferenceGroupAttribute(value: string): string {
    return value === '' ? '' : ` group="${escapeReferenceDetails(value)}"`;
}

function escapeAttributeDelimiters(value: string): string {
    return value
        .replace(/"/gu, '&quot;')
        .replace(/</gu, '&lt;')
        .replace(/>/gu, '&gt;');
}

/**
 * Removes optional matching quote marks around an R-template name.
 *
 * @param value - Entered reference name.
 * @returns Unquoted reference name.
 */
export function stripOptionalReferenceNameQuotes(value: string): string {
    return value.trim().replace(/^(?:"([\s\S]*)"|'([\s\S]*)')$/u, '$1$2');
}
