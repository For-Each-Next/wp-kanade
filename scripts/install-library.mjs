/** Extract a consumer's immutable Kanade library source pin. */

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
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
import { gunzipSync } from 'node:zlib';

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

const maxArchiveSize = 32 * 1024 * 1024;
const git = (cwd, ...args) =>
    execFileSync('git', args, {
        cwd,
        stdio: ['ignore', 'pipe', 'pipe'],
        maxBuffer: maxArchiveSize,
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

function bundledArchive() {
    const compressed = readFileSync(
        join(root, 'vendor', 'kanade-library.tar.gz'),
    );
    const checksum = createHash('sha256').update(compressed).digest('hex');
    if (checksum !== pin.archiveSha256)
        throw new Error(
            'Kanade library archive does not match archiveSha256.',
        );

    const archive = gunzipSync(compressed, {
        maxOutputLength: maxArchiveSize,
    });
    // Git records the commit ID in the first two 512-byte tar blocks.
    const revision = execFileSync('git', ['get-tar-commit-id'], {
        input: archive.subarray(0, 1024),
        encoding: 'utf8',
    }).trim();
    if (revision !== pin.revision)
        throw new Error(
            'Kanade library archive does not match the pinned revision.',
        );
    return archive;
}

const cache = join(root, '.kanade');
mkdirSync(cache, { recursive: true });
const temporary = mkdtempSync(join(cache, 'install-'));
try {
    const archive = hasPinnedSource(sibling)
        ? git(
              sibling,
              'archive',
              pin.revision,
              'src',
              'scripts',
              'tests/library/support',
          )
        : bundledArchive();
    const tree = join(temporary, 'source');
    mkdirSync(tree);
    execFileSync('tar', ['-x', '-f', '-'], { cwd: tree, input: archive });
    writeFileSync(join(tree, 'revision'), `${pin.revision}\n`);
    const directory = join(cache, 'library');
    rmSync(directory, { recursive: true, force: true });
    renameSync(tree, directory);
} finally {
    rmSync(temporary, { recursive: true, force: true });
}
