/**
 * @file src/rev-copy/domain/wikitext-link.ts
 * Purpose: Format wikilinks while preserving literal title and label text.
 * Contents: Link target and display text formatting.
 */

const characterReference = /&(?:#(?:\d+|x[\da-f]+)|[a-z][a-z\d]*);/giu;

function literalCharacterReference(entity: string): string {
    return `&amp;${entity.slice(1)}`;
}

export function formatSummarySectionName(heading: string): string {
    return (
        heading
            .replace(characterReference, literalCharacterReference)
            // Edit summaries recognize wikilinks and automatic section comments.
            .replace(
                /\[(?=\[)|\/(?=\*)/gu,
                (character) => `${character}\u200b`,
            )
    );
}

function linkTarget(text: string): string {
    return (
        text
            .replace(/\r\n?|\n/gu, ' ')
            .replace(/[<>[\]|{}]|~{3,}|%(?=[\da-f]{2})/giu, (syntax) =>
                encodeURIComponent(syntax).replaceAll('~', '%7E'),
            )
            // Keep an entity-looking fragment literal in both MediaWiki parsers.
            .replace(characterReference, literalCharacterReference)
    );
}

function linkLabel(text: string): string {
    return text
        .replace(/\r\n?|\n/gu, ' ')
        .replace(
            /[<>[\]|{}]+|'{2,}|~{3,}/gu,
            (syntax) => `<nowiki>${syntax}</nowiki>`,
        )
        .replace(characterReference, literalCharacterReference);
}

export function formatWikitextLink(
    target: string,
    sectionId?: string,
    label?: string,
): string {
    const fragment = sectionId ? `#${linkTarget(sectionId)}` : '';
    const display = label === undefined ? '' : `|${linkLabel(label)}`;
    return `[[:${linkTarget(target)}${fragment}${display}]]`;
}
