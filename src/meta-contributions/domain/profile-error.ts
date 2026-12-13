export type MetaContributionsErrorKey =
    | 'signIn'
    | 'sourceFailed'
    | 'unknownLayout'
    | 'invalidFields'
    | 'conflict'
    | 'previewFailed'
    | 'saveFailed';

export class MetaContributionsError extends Error {
    readonly key: MetaContributionsErrorKey;

    constructor(key: MetaContributionsErrorKey, cause?: unknown) {
        super(key, { cause });
        this.key = key;
    }
}
