/** Compose the aggregate's host selection and closed page startup program. */

import { join } from 'node:path';
import { bundleScript } from '#kanade-tooling/bundle.mjs';
import { getMatchHost } from '#kanade-tooling/tools.mjs';

function hostCondition(matches) {
    const hosts = matches.map((match) => {
        const host = getMatchHost(match);
        const wildcard = host.startsWith('*.');
        const suffix = wildcard ? host.slice(2) : host;
        const pattern = suffix.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
        return wildcard ? `(?:.+\\.)?${pattern}` : pattern;
    });
    return `/^(?:${hosts.join('|')})$/u.test(hostname)`;
}

function toolSelection(tool) {
    const frame = tool.noFrames ? 'window.top === window && ' : '';
    return `${frame}isToolEnabled(${JSON.stringify(tool.id)}, search)`;
}

function launch(when, program) {
    return `if (${when}) { (() => {'use strict';\n${program}\n})(); }`;
}

/** Only self-contained wiki startup functions cross the userscript sandbox. */
export async function composeStartup(root, aggregate, handoffs, compact) {
    const library = join(root, '.kanade/library/src/library/browser-startup');
    const variant = compact ? 'compact' : 'readable';
    const external = [];
    const documentStartup = [];
    const wikiConditions = [];
    const wikiStartup = [];
    for (const handoff of handoffs) {
        const { tool } = handoff;
        const { dom, wiki } = handoff[variant];
        const selection = toolSelection(tool);
        const externalMatches = tool.externalMatches ?? [];
        if (externalMatches.length) {
            external.push(`if (${hostCondition(externalMatches)}) {
                externalSite = true;
                ${launch(`https && ${selection}`, dom)}
            }`);
        }
        if (!wiki) continue;

        const matches = tool.matches.filter(
            (match) => !externalMatches.includes(match),
        );
        const enabled = `selectedWikiTools[${wikiConditions.length}]`;
        wikiConditions.push(
            tool.nativeWikiFallback
                ? `(${selection}) && (isWikimediaUrl(window.location) || isNativeWikiLoad())`
                : `https && ${hostCondition(matches)} && ${selection}`,
        );
        if (tool.domStart) documentStartup.push(launch(enabled, dom));
        wikiStartup.push(launch(enabled, wiki));
    }
    const dispatcher = await bundleScript(aggregate, {
        root,
        compact,
        entrypoint: {
            id: 'virtual:kanade-browser',
            code: `
import { isToolEnabled } from ${JSON.stringify(join(library, 'selection.ts'))};
import { isWikimediaUrl } from ${JSON.stringify(join(library, 'hosts.ts'))};
import { isNativeWikiLoad, runWikiProgram } from ${JSON.stringify(join(library, 'wiki-program.ts'))};

function startKanade() {
    const { protocol, hostname, search } = window.location;
    const https = protocol === 'https:';
    let externalSite = false;
    ${external.join('\n')}
    if (externalSite || (!https && protocol !== 'http:')) return;
    const selectedWikiTools = [
        ${wikiConditions.join(',\n        ')}
    ];
    ${documentStartup.join('\n')}
    if (selectedWikiTools.some(Boolean)) runWikiProgram(startKanadeWiki, selectedWikiTools);
}

startKanade();`,
        },
    });
    return { dispatcher, wiki: wikiStartup.join('\n') };
}
