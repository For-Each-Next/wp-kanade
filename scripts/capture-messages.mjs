/** Read the interface labels from the checked-out source selected for an artifact. */

import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { releaseName } from './distribution.mjs';
import { readJson } from './release-inputs.mjs';

export async function readCaptureMessages(root, id, locale) {
    const release = await readJson(join(root, 'dist', releaseName));
    const selection = release.scripts.find((script) => script.script === id);
    if (
        !/^[a-z][a-z0-9-]+$/u.test(id) ||
        !/^[a-zA-Z-]+$/u.test(locale) ||
        selection?.repository !== `For-Each-Next/wp-kanade-${id}` ||
        !/^[a-f0-9]{40}$/u.test(selection.revision)
    ) {
        throw new Error(
            `Kanade release metadata does not identify capture source for ${id}`,
        );
    }
    const checkout = join(dirname(root), `wp-kanade-${id}`);
    return JSON.parse(
        execFileSync(
            'git',
            [
                '-C',
                checkout,
                'show',
                `${selection.revision}:src/${id}/i18n/${locale}.json`,
            ],
            { encoding: 'utf8' },
        ),
    );
}
