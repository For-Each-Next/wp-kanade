/** Resolves native named reuses against the current draft. */

import { wikitext } from '#kanade-library/wikitext/index.ts';
import {
    findSourceDiscoveryProtectedRanges,
    maskWikitextRanges,
} from './protected-wikitext.ts';
import {
    findReferenceContainers,
    getContainingGroup,
} from './reference-containers.ts';
import {
    buildReferenceNameKey,
    decodeReferenceAttribute,
} from './reference-markup.ts';

export const REFERENCE_PREVIEW_KINDS = [
    'web',
    'journal',
    'book',
    'news',
    'map',
    'note',
] as const;

export interface ReferencePreviewSource {
    wikitext: string;
    details: string;
}

export interface ReferenceReuse {
    start: number;
    end: number;
    source: ReferencePreviewSource | undefined;
}

export function indexReferenceReuses(draft: string): ReferenceReuse[] {
    if (!/<ref[\s/>]/iu.test(draft)) return [];
    const masked = maskWikitextRanges(
        draft,
        findSourceDiscoveryProtectedRanges(draft),
    );
    const tags = wikitext(masked).reference.getAll();
    if (!tags.some((tag) => tag.selfClosing && tag.attributes.name)) return [];

    const containers = findReferenceContainers(masked);
    const definitions = new Map<string, string>();
    const reuses: Array<{
        start: number;
        end: number;
        key: string;
        details: string;
    }> = [];
    for (const tag of tags) {
        const name = decodeReferenceAttribute(
            tag.attributes.name ?? '',
        ).trim();
        if (!name) continue;
        const group =
            getContainingGroup(tag, containers) ??
            decodeReferenceAttribute(tag.attributes.group ?? '').trim();
        const key = buildReferenceNameKey(group, name);
        if (tag.selfClosing) {
            const details = decodeReferenceAttribute(
                tag.attributes.details ?? '',
            ).trim();
            reuses.push({ start: tag.start, end: tag.end, key, details });
        } else if (!definitions.has(key) && tag.content.trim()) {
            definitions.set(
                key,
                draft.slice(tag.contentStart, tag.contentEnd),
            );
        }
    }
    return reuses.map(({ start, end, key, details }) => {
        const body = definitions.get(key);
        return {
            start,
            end,
            source:
                body === undefined ? undefined : { wikitext: body, details },
        };
    });
}
