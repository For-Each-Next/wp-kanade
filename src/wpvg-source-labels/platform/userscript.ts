import type { SourceRequest } from './source-data.ts';

export interface ManagerApis {
    getValue: (key: string) => unknown;
    setValue: (key: string, value: unknown) => void;
    addStyle: (css: string) => void;
    registerMenuCommand: (title: string, callback: () => void) => void;
    request: SourceRequest;
}

declare const GM_getValue: ManagerApis['getValue'];
declare const GM_setValue: ManagerApis['setValue'];
declare const GM_addStyle: ManagerApis['addStyle'];
declare const GM_registerMenuCommand: ManagerApis['registerMenuCommand'];
declare const GM_xmlhttpRequest: ManagerApis['request'];

export function readManagerApis(): ManagerApis | null {
    if (
        typeof GM_getValue !== 'function' ||
        typeof GM_setValue !== 'function' ||
        typeof GM_addStyle !== 'function' ||
        typeof GM_registerMenuCommand !== 'function' ||
        typeof GM_xmlhttpRequest !== 'function'
    )
        return null;

    return {
        getValue: GM_getValue,
        setValue: GM_setValue,
        addStyle: GM_addStyle,
        registerMenuCommand: GM_registerMenuCommand,
        request: GM_xmlhttpRequest,
    };
}
