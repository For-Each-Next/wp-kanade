export type ErrorMessageKey =
    | 'invalidTitle'
    | 'sourceUnavailable'
    | 'targetUnavailable'
    | 'mergeUnavailable'
    | 'failed';

export class DraftCopyError extends Error {
    readonly key: ErrorMessageKey;

    constructor(key: ErrorMessageKey) {
        super(key);
        this.key = key;
    }
}
