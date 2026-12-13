export const sourceStatuses = [
    'reliable',
    'situational',
    'unreliable',
    'inconclusive',
] as const;
export type SourceStatus = (typeof sourceStatuses)[number];

export interface UrlRule {
    host: string;
    path: string;
}

export interface SourceRecord {
    name: string;
    aliases: string[];
    scopedAliases?: string[];
    urlRules: UrlRule[];
    sourceKey: string;
    anchor: string;
    status: SourceStatus;
    section: string;
    subsection: string;
    dates: string;
    notes: string;
    contextNotes: string;
    discussions: string[];
    primary: boolean;
    temporal: boolean;
}

export interface SourceTable {
    records: SourceRecord[];
    sectionCounts: Record<SourceStatus, number>;
}

export interface SourceCache extends SourceTable {
    schema: 2;
    sourceUrl: string;
    revision: number;
    fetchedAt: number;
}
