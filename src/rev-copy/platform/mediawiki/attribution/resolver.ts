/**
 * @file src/rev-copy/platform/mediawiki/attribution/resolver.ts
 * Purpose: Resolve attribution references and the selected source revision's headings.
 *
 * Contents: Exact or latest page resolution, language links, and revision requirements.
 */

import type {
    AttributionPage,
    PageReference,
    ReferenceContext,
} from '../../../domain/page-reference';
import { parsePageReference } from '../../../domain/page-reference';
import type { SourceSection } from '../../../app/contracts/advanced-copy';
import type { AttributionQuery } from './query';
import { createAttributionQuery } from './query';

type AttributionBasis = Pick<
    AttributionPage,
    'site' | 'pageTitle' | 'revisionId'
>;
type PageTarget = PageReference &
    ({ revisionId: number } | { revisionId?: undefined; pageTitle: string });
type ExistingPage = AttributionPage & {
    revisionId: number;
    timestamp: string;
};

function hasPageTarget(reference: PageReference): reference is PageTarget {
    return (
        reference.pageTitle !== undefined || reference.revisionId !== undefined
    );
}

function resolvePage(
    reference: PageTarget,
    requireRevision: true,
    query: AttributionQuery,
): Promise<ExistingPage>;
function resolvePage(
    reference: PageTarget,
    requireRevision: boolean,
    query: AttributionQuery,
): Promise<AttributionPage>;
async function resolvePage(
    reference: PageTarget,
    requireRevision: boolean,
    query: AttributionQuery,
): Promise<AttributionPage> {
    const { site, pageTitle, revisionId, sectionId } = reference;
    const metadata = await query(
        'revisions',
        site,
        {
            prop: 'revisions',
            rvprop: 'ids|timestamp',
            meta: 'siteinfo',
            siprop: 'general',
            ...(revisionId !== undefined
                ? { revids: revisionId }
                : { titles: pageTitle, redirects: 1, rvlimit: 1 }),
        },
        (result) => {
            if (
                (requireRevision || revisionId !== undefined) &&
                !result.revision
            ) {
                throw new Error(
                    'The selected page or revision does not exist.',
                );
            }
        },
    );
    return {
        site: { ...site, language: metadata.language },
        pageTitle: metadata.pageTitle,
        ...(metadata.namespaceNumber !== undefined
            ? { namespaceNumber: metadata.namespaceNumber }
            : {}),
        ...(sectionId ? { sectionId } : {}),
        ...metadata.revision,
    };
}

async function linkedReference(
    { site, sectionId }: PageReference,
    basis: AttributionBasis,
    query: AttributionQuery,
): Promise<PageTarget> {
    if (site.interwiki === basis.site.interwiki) {
        return { site, sectionId, pageTitle: basis.pageTitle };
    }
    const [project, language] = site.interwiki.split(':');
    if (!language || basis.site.interwiki.split(':')[0] !== project) {
        throw new Error(
            'Enter a page title when copying between wiki projects.',
        );
    }
    const pageTitle = await query('langlinks', basis.site, {
        prop: 'langlinks',
        ...(basis.revisionId
            ? { revids: basis.revisionId }
            : { titles: basis.pageTitle, redirects: 1 }),
        lllang: language,
        lllimit: 1,
    });
    return { site, sectionId, pageTitle };
}

/** Rejects when the source or its exact revision headings are unavailable. */
export async function loadAttributionSourceSections(
    fromInput: string,
    toInput: string,
    current: ReferenceContext,
): Promise<readonly SourceSection[]> {
    const from = parsePageReference(fromInput, current);
    const query = createAttributionQuery(current.site);
    let source: PageTarget;
    if (hasPageTarget(from)) {
        source = from;
    } else {
        const to = parsePageReference(toInput, current);
        const basis = hasPageTarget(to)
            ? await resolvePage(to, false, query)
            : current;
        source = await linkedReference(from, basis, query);
    }
    const { site, revisionId } = await resolvePage(source, true, query);
    return query('tocdata', site, {
        action: 'parse',
        oldid: revisionId,
        prop: 'tocdata|revid',
    });
}

/**
 * Resolves the source revision and destination of an attribution request.
 * A missing destination can serve an edit summary. A notice needs both revisions.
 */
export async function resolveAttributionPages(
    fromInput: string,
    toInput: string,
    current: ReferenceContext,
    notice: boolean,
): Promise<{ from: ExistingPage; to: AttributionPage }> {
    const fromReference = parsePageReference(fromInput, current);
    const toReference = parsePageReference(toInput, current);
    const query = createAttributionQuery(current.site);
    const [initialFrom, initialTo] = await Promise.all([
        hasPageTarget(fromReference)
            ? resolvePage(fromReference, true, query)
            : undefined,
        hasPageTarget(toReference)
            ? resolvePage(toReference, notice, query)
            : undefined,
    ]);
    const from =
        initialFrom ??
        (await resolvePage(
            await linkedReference(fromReference, initialTo ?? current, query),
            true,
            query,
        ));
    const to =
        initialTo ??
        (await resolvePage(
            await linkedReference(toReference, initialFrom ?? current, query),
            notice,
            query,
        ));
    return { from, to };
}
