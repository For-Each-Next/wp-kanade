/** Compile one tool's standalone, wiki, and document startup roles. */

import { join } from 'node:path';
import { bundleScript, prepareDefinitions } from './bundle.mjs';

function startupEntry(tool, root, role) {
    if (role === 'standalone') return;
    const path = join(
        root,
        'src',
        tool.id,
        tool.startupEntrypoint ?? 'app/main.ts',
    );
    const startup =
        (role === 'wiki' ? tool.wikiStart : tool.domStart) ?? 'start';
    return {
        id: `virtual:kanade-${tool.id}-${role}`,
        code: `import { ${startup} as start } from ${JSON.stringify(path)};
try {
    void start();
} catch (error) {
    console.error(${JSON.stringify(`[${tool.name}] Initialization failed`)}, error);
}`,
    };
}

export async function compilePrograms(tool, root, compact) {
    const define = await prepareDefinitions(tool, root, compact);
    const roles = ['standalone'];
    if (tool.matches.some((match) => !tool.externalMatches?.includes(match)))
        roles.push('wiki');
    if (tool.domStart || tool.externalMatches?.length) roles.push('dom');
    return Object.fromEntries(
        await Promise.all(
            roles.map(async (role) => [
                role,
                await bundleScript(tool, {
                    root,
                    compact,
                    define,
                    entrypoint: startupEntry(tool, root, role),
                }),
            ]),
        ),
    );
}
