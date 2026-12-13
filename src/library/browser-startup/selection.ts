/**
 * @file src/library/browser-startup/selection.ts
 * Purpose: Resolve the tool selection for the current page load.
 * Contents: Query allow and disallow matching.
 */

const sumireToolIds = new Set([
    'draft-copy',
    'meta-contributions',
    'wpvg-assessor',
    'wpvg-source-labels',
]);

function toolNames(query: URLSearchParams, parameter: string): string[] {
    return query
        .getAll(parameter)
        .flatMap((value) => value.split(','))
        .map((name) => name.trim());
}

function isAllowed(
    query: URLSearchParams,
    prefix: 'kanade' | 'sumire',
    tool: string,
): boolean {
    const disallowed = toolNames(query, `${prefix}-disallow`);
    if (disallowed.includes('all') || disallowed.includes(tool)) return false;
    const allow = `${prefix}-allow`;
    if (!query.has(allow)) return true;
    const allowed = toolNames(query, allow);
    return allowed.includes('all') || allowed.includes(tool);
}

/** Every applicable URL selection must allow a tool to start. */
export function isToolEnabled(tool: string, search: string): boolean {
    const query = new URLSearchParams(search);
    return (
        isAllowed(query, 'kanade', tool) &&
        (!sumireToolIds.has(tool) || isAllowed(query, 'sumire', tool))
    );
}
