/**
 * @file src/rev-copy/domain/attribution.ts
 * Purpose: Generate safe, revision-specific translation and copying attribution.
 * Contents: Options, wikitext links, validation, and localized summaries/notices.
 */

import { isPositiveSafeInteger } from '@for-each-next/wp/mediawiki';
import type { AttributionMode } from './attribution-messages';
import {
    attributionCatalogs,
    getAttributionLocale,
    getWikimediaProjectLabel,
    getWikipediaLabel,
} from './attribution-messages';
import type { AttributionPage } from './page-reference';
import { normalizeSectionHeading } from './page-reference';
import { formatRevisionTimestamp } from './revision-links';
import type { WikiSite } from './wiki-site';
import { normalizeHomeWiki } from './wiki-site';
import { formatSummarySectionName, formatWikitextLink } from './wikitext-link';

export interface AttributionOptions {
    mode: AttributionMode;
    notice: boolean;
    /** Copy mode only: summarize content removed from the source page. */
    sourceSummary?: boolean;
    partial: boolean;
    modified: boolean;
    /** Additional source headings from the same revision. */
    sourceSections?: readonly string[];
    interfaceLanguage: string;
}

const summaryByteLimit = 255;

export class EditSummaryTooLongError extends Error {
    constructor() {
        super(`The edit summary exceeds ${summaryByteLimit} UTF-8 bytes.`);
    }
}

function escapeNoticeHeading(value: string): string {
    const entities: Readonly<Record<string, string>> = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '[': '&#91;',
        ']': '&#93;',
        '|': '&#124;',
        '{': '&#123;',
        '}': '&#125;',
        "'": '&#39;',
        '~': '&#126;',
        '\r': ' ',
        '\n': ' ',
    };
    return value.replace(
        /[&<>\[\]|{}'~\r\n]/gu,
        (character) => entities[character],
    );
}

function attributionLink(
    page: AttributionPage,
    home: WikiSite,
    revision = false,
    label?: string,
): string {
    const site = normalizeHomeWiki(page.site.interwiki);
    const prefix =
        site === normalizeHomeWiki(home.interwiki) ? '' : `${site}:`;
    const title = revision
        ? `Special:PermaLink/${page.revisionId}`
        : page.pageTitle.replace(/_/gu, ' ');
    return formatWikitextLink(`${prefix}${title}`, page.sectionId, label);
}

function requireRevision(
    page: AttributionPage,
    role: string,
): asserts page is AttributionPage & {
    revisionId: number;
    timestamp: string;
} {
    if (!isPositiveSafeInteger(page.revisionId)) {
        throw new Error(`An available ${role} revision ID is required.`);
    }
    if (
        !page.timestamp ||
        !Number.isFinite(new Date(page.timestamp).getTime())
    ) {
        throw new Error(
            `An available ${role} revision timestamp is required.`,
        );
    }
}

function interpolate(
    template: string,
    values: Readonly<Record<string, string>>,
): string {
    return template.replace(
        /\{([a-z]+)\}/gu,
        (_match, key: string) => values[key],
    );
}

function getSourceSections(
    sourceSection: string | undefined,
    additional: readonly string[] = [],
): string[] {
    const sections = new Map<string, string>();
    if (sourceSection && sourceSection !== 'top') {
        sections.set(sourceSection.replaceAll(' ', '_'), sourceSection);
    }
    for (const heading of additional) {
        const normalized = normalizeSectionHeading(heading);
        if (!normalized || normalized === 'top') continue;
        const id = normalized === '#top' ? 'top' : normalized;
        if (!sections.has(id)) sections.set(id, id);
    }
    return [...sections.values()];
}

function formatSectionList(names: readonly string[], locale: string): string {
    return locale.startsWith('zh-')
        ? names.join('、')
        : new Intl.ListFormat(locale).format(names);
}

function sectionLabel(id: string, locale: string): string {
    return id === 'top'
        ? attributionCatalogs[locale].leadSection
        : id.replaceAll('_', ' ');
}

function formatSummarySections(
    sections: readonly string[],
    locale: string,
): string {
    if (!sections.length) return '';
    const names = sections.map((id) =>
        formatSummarySectionName(sectionLabel(id, locale)),
    );
    return ` ${sections.length > 1 ? '§§' : '§'} ${formatSectionList(names, locale)}`;
}

function formatEditSummary(
    template: string,
    revisionTemplate: string,
    page: AttributionPage,
    home: WikiSite,
    locale: string,
    phrases: Readonly<Record<string, string>>,
    sections: readonly string[] = [],
): string {
    const sectionList =
        sections.length > 1 ? formatSummarySections(sections, locale) : '';
    const render = (link: string, revision = '') =>
        interpolate(template, {
            ...phrases,
            page: link + sectionList,
            revision: revision
                ? interpolate(revisionTemplate, { revision })
                : '',
        });
    const title = attributionLink(page, home);
    const candidates: string[] = [];
    if (page.revisionId !== undefined && page.timestamp !== undefined) {
        const permalink = attributionLink(page, home, true);
        const datedPermalink = attributionLink(
            page,
            home,
            true,
            formatRevisionTimestamp(page.timestamp, locale),
        );
        candidates.push(
            render(title, datedPermalink),
            render(title, permalink),
            render(permalink),
        );
        if (page.sectionId) {
            const unanchored = { ...page, sectionId: undefined };
            candidates.push(render(attributionLink(unanchored, home, true)));
        }
    } else candidates.push(render(title));
    const encoder = new TextEncoder();
    const summary = candidates.find(
        (candidate) => encoder.encode(candidate).length <= summaryByteLimit,
    );
    if (summary === undefined) throw new EditSummaryTooLongError();
    return summary;
}

export function generateAttribution(
    from: AttributionPage,
    to: AttributionPage,
    options: AttributionOptions,
): string {
    if (options.sourceSummary && options.mode !== 'copy') {
        throw new Error(
            'A source edit summary is available only for copying.',
        );
    }
    if (options.sourceSummary && options.notice) {
        throw new Error(
            'Choose either a source edit summary or a talk notice.',
        );
    }
    if (!from.pageTitle.trim() || !to.pageTitle.trim()) {
        throw new Error('Source and destination page titles are required.');
    }
    requireRevision(from, 'source');
    if (options.notice) requireRevision(to, 'destination');

    const home = options.notice || options.sourceSummary ? from.site : to.site;
    const locale = getAttributionLocale(
        home.language,
        options.interfaceLanguage,
    );
    const messages = attributionCatalogs[locale];
    const phrases = {
        action: messages.action[options.mode],
        partial: options.partial ? messages.partial : '',
        modified: options.modified ? messages.modified : '',
    };
    const sections = getSourceSections(from.sectionId, options.sourceSections);
    if (options.sourceSummary) {
        const template = messages.sourceSummary;
        if (to.revisionId !== undefined) requireRevision(to, 'destination');
        const text = options.partial
            ? (template.partialText ?? template.text)
            : template.text;
        return formatEditSummary(
            `${text}{sections}`,
            template.revision,
            to,
            home,
            locale,
            {
                partial: options.partial
                    ? (template.partial ?? messages.partial)
                    : '',
                modified: options.modified
                    ? (template.modified ?? messages.modified)
                    : '',
                sections: formatSummarySections(sections, locale),
            },
        );
    }
    const multipleSections = sections.length > 1;
    const attributionSource = sections.length
        ? { ...from, sectionId: multipleSections ? undefined : sections[0] }
        : from;
    if (!options.notice) {
        const summary =
            sections.length || (to.sectionId && to.sectionId !== 'top')
                ? (messages.sectionSummary ?? messages.summary)
                : messages.summary;
        return formatEditSummary(
            summary,
            messages.summaryRevision ?? messages.sourceSummary.revision,
            attributionSource,
            home,
            locale,
            phrases,
            sections,
        );
    }
    const wikipedia = to.site.interwiki.startsWith('w:')
        ? getWikipediaLabel(
              to.site.language,
              locale,
              to.site.interwiki,
              'destination',
          )
        : getWikimediaProjectLabel(
              normalizeHomeWiki(to.site.interwiki),
              locale,
          );
    const revisionLabel = formatRevisionTimestamp(from.timestamp, locale);
    const sourceKind =
        from.namespaceNumber === 0 && from.site.interwiki.startsWith('w:')
            ? 'article'
            : 'page';
    const values = {
        from: attributionLink(attributionSource, home),
        revision: attributionLink(
            attributionSource,
            home,
            true,
            revisionLabel,
        ),
        wiki: attributionLink(to, home, true, wikipedia),
        sourcekind: messages.sourceKinds?.[sourceKind] ?? '',
        sourcepage: attributionLink({ ...from, sectionId: undefined }, home),
        ...phrases,
    };
    const heading = interpolate(messages.heading[options.mode], {
        wiki: escapeNoticeHeading(wikipedia),
    });
    const notice =
        typeof messages.notice === 'string'
            ? messages.notice
            : messages.notice[options.mode];
    const sectionNotice = multipleSections
        ? typeof messages.sectionNotice === 'string'
            ? messages.sectionNotice
            : messages.sectionNotice[options.mode]
        : sections.length === 1
          ? messages.singleSectionNotice
          : undefined;
    const sectionNames = sectionNotice
        ? formatSectionList(
              sections.map((sectionId) =>
                  interpolate(messages.sectionName ?? '{section}', {
                      section: attributionLink(
                          { ...from, sectionId },
                          home,
                          multipleSections,
                          sectionLabel(sectionId, locale),
                      ),
                  }),
              ),
              locale,
          )
        : '';
    const body = interpolate(sectionNotice ?? notice, {
        ...values,
        action: sectionNotice
            ? (messages.sectionAction?.[options.mode] ?? phrases.action)
            : phrases.action,
        sections: sectionNames,
    });
    return `== ${heading} ==\n\n${body} --~~~~`;
}
