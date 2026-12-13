/** Renders the selected draft citation through the current wiki's parser. */

import { isRecord } from '@for-each-next/wp/mediawiki';
import type { RenderedReferencePreview } from '../../app/contracts/reference-previews.ts';
import {
    REFERENCE_PREVIEW_KINDS,
    type ReferencePreviewSource,
} from '../../domain/reference-previews.ts';

const CITATION_ID = 'kanade-source-editor-reference-preview-citation';
const DETAILS_ID = 'kanade-source-editor-reference-preview-details';
const CACHE_LIMIT = 32;
const PRESENTATION_TAGS = new Set([
    'a',
    'abbr',
    'b',
    'bdi',
    'bdo',
    'blockquote',
    'br',
    'caption',
    'cite',
    'code',
    'dd',
    'del',
    'div',
    'dl',
    'dt',
    'em',
    'figcaption',
    'figure',
    'i',
    'img',
    'li',
    'ol',
    'p',
    'pre',
    'q',
    's',
    'small',
    'span',
    'strong',
    'sub',
    'sup',
    'table',
    'tbody',
    'td',
    'tfoot',
    'th',
    'thead',
    'tr',
    'u',
    'ul',
    'wbr',
]);
const DISCARDED_TAGS = new Set([
    'iframe',
    'noscript',
    'script',
    'style',
    'template',
]);

export function createReferencePreviewRenderer(pageTitle: string) {
    const pageUrl = new URL(mw.util.getUrl(pageTitle), window.location.href);
    const cache = new Map<string, Promise<RenderedReferencePreview>>();
    return (
        source: ReferencePreviewSource,
    ): Promise<RenderedReferencePreview> => {
        const key = JSON.stringify([source.wikitext, source.details]);
        const existing = cache.get(key);
        if (existing) {
            cache.delete(key);
            cache.set(key, existing);
            return existing;
        }
        const result = renderReferencePreview(
            source,
            pageTitle,
            pageUrl,
        ).catch((error: unknown) => {
            if (cache.get(key) === result) cache.delete(key);
            throw error;
        });
        cache.set(key, result);
        if (cache.size > CACHE_LIMIT) {
            const oldest = cache.keys().next();
            if (!oldest.done) cache.delete(oldest.value);
        }
        return result;
    };
}

async function renderReferencePreview(
    source: ReferencePreviewSource,
    pageTitle: string,
    pageUrl: URL,
): Promise<RenderedReferencePreview> {
    const citationText = `<div id="${CITATION_ID}">\n${source.wikitext}\n</div>`;
    const detailsText = source.details
        ? `\n<div id="${DETAILS_ID}">\n${source.details}\n</div>`
        : '';
    const response: unknown = await new mw.Api().post({
        action: 'parse',
        contentmodel: 'wikitext',
        disableeditsection: true,
        disablelimitreport: true,
        disabletoc: true,
        formatversion: 2,
        preview: true,
        prop: 'text',
        text: citationText + detailsText,
        title: pageTitle,
    });
    if (
        !isRecord(response) ||
        !isRecord(response.parse) ||
        typeof response.parse.text !== 'string'
    ) {
        throw new TypeError('Reference parse text is unavailable.');
    }
    // Template content stays inert while links and presentation markup are copied.
    const template = document.createElement('template');
    template.innerHTML = response.parse.text;
    const citation = template.content.getElementById(CITATION_ID);
    if (!citation) throw new TypeError('The parsed citation is missing.');
    const cite = citation.querySelector('cite');
    const kind =
        REFERENCE_PREVIEW_KINDS.find((type) =>
            cite?.classList.contains(type),
        ) ?? 'reference';
    const content = readPreviewContent(citation, pageUrl);
    const details = template.content.getElementById(DETAILS_ID);
    if (!content.textContent?.trim() && !content.querySelector('img')) {
        throw new TypeError('The parsed citation is empty.');
    }
    return {
        kind,
        content,
        details: details ? readPreviewContent(details, pageUrl) : undefined,
    };
}

function readPreviewContent(source: Element, pageUrl: URL): DocumentFragment {
    const content = source.ownerDocument.createDocumentFragment();
    copyPreviewChildren(source, content, pageUrl);
    return content;
}

function copyPreviewChildren(
    source: Element,
    destination: Element | DocumentFragment,
    pageUrl: URL,
): void {
    for (const node of source.childNodes) {
        if (node.nodeType === Node.TEXT_NODE) {
            destination.append(node.textContent ?? '');
            continue;
        }
        if (!(node instanceof Element) || DISCARDED_TAGS.has(node.localName))
            continue;
        if (!PRESENTATION_TAGS.has(node.localName)) {
            copyPreviewChildren(node, destination, pageUrl);
            continue;
        }
        const copy = destination.ownerDocument.createElement(node.localName);
        for (const attribute of [
            'lang',
            'dir',
            'title',
            'colspan',
            'rowspan',
        ]) {
            const value = node.getAttribute(attribute);
            if (value !== null) copy.setAttribute(attribute, value);
        }
        if (copy instanceof HTMLAnchorElement) {
            const url = readPreviewUrl(node.getAttribute('href'), pageUrl);
            if (url) {
                copy.href = url.href;
                copy.target = '_blank';
                copy.rel = 'noopener noreferrer';
            }
        } else if (copy instanceof HTMLImageElement) {
            const url = readPreviewUrl(node.getAttribute('src'), pageUrl);
            if (
                !url ||
                (url.origin !== pageUrl.origin &&
                    url.hostname !== 'upload.wikimedia.org')
            ) {
                destination.append(node.getAttribute('alt') ?? '');
                continue;
            }
            copy.alt = node.getAttribute('alt') ?? '';
            copy.referrerPolicy = 'no-referrer';
            copy.src = url.href;
        }
        copyPreviewChildren(node, copy, pageUrl);
        destination.append(copy);
    }
}

function readPreviewUrl(value: string | null, pageUrl: URL): URL | undefined {
    if (!value?.trim()) return undefined;
    try {
        const url = new URL(value, pageUrl);
        if (
            ['http:', 'https:'].includes(url.protocol) &&
            !url.username &&
            !url.password
        )
            return url;
    } catch {
        return undefined;
    }
    return undefined;
}
