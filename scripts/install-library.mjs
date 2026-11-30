/** Extract a consumer's immutable Kanade library source pin. */

import { execFileSync } from 'node:child_process';
import {
    mkdirSync,
    mkdtempSync,
    readFileSync,
    realpathSync,
    renameSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';

const root = process.cwd();
const pin = JSON.parse(
    readFileSync(join(root, 'kanade-library.json'), 'utf8'),
);
if (
    pin.repository !== 'For-Each-Next/wp-kanade-library' ||
    !/^[a-f0-9]{40}$/u.test(pin.revision)
)
    throw new Error(
        'kanade-library.json must pin the canonical Kanade library to a full Git commit.',
    );

const git = (cwd, ...args) =>
    execFileSync('git', args, {
        cwd,
        stdio: ['ignore', 'pipe', 'pipe'],
        maxBuffer: 32 * 1024 * 1024,
    });
const sibling = join(dirname(root), 'wp-kanade-library');
function hasPinnedSource(directory) {
    try {
        const checkout = git(directory, 'rev-parse', '--show-toplevel')
            .toString()
            .trim();
        const origin = git(directory, 'config', '--get', 'remote.origin.url')
            .toString()
            .trim();
        const remote = origin
            .replace(
                /^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)/u,
                '',
            )
            .replace(/\.git$/u, '');
        const revision = git(
            directory,
            'rev-parse',
            '--verify',
            `${pin.revision}^{commit}`,
        )
            .toString()
            .trim();
        return (
            checkout === realpathSync(directory) &&
            remote === pin.repository &&
            revision === pin.revision
        );
    } catch {
        return false;
    }
}

const cache = join(root, '.kanade');
mkdirSync(cache, { recursive: true });
const temporary = mkdtempSync(join(cache, 'install-'));
try {
    let checkout = sibling;
    if (!hasPinnedSource(checkout)) {
        checkout = join(temporary, 'git');
        mkdirSync(checkout);
        git(checkout, 'init', '--quiet');
        git(
            checkout,
            'fetch',
            '--quiet',
            '--no-tags',
            '--depth=1',
            `https://github.com/${pin.repository}.git`,
            pin.revision,
        );
    }
    const tree = join(temporary, 'source');
    mkdirSync(tree);
    const archive = git(
        checkout,
        'archive',
        pin.revision,
        'src',
        'scripts',
        'tests/library/support',
    );
    execFileSync('tar', ['-x', '-f', '-'], { cwd: tree, input: archive });
    writeFileSync(join(tree, 'revision'), `${pin.revision}\n`);
    const directory = join(cache, 'library');
    rmSync(directory, { recursive: true, force: true });
    renameSync(tree, directory);
} finally {
    rmSync(temporary, { recursive: true, force: true });
}
