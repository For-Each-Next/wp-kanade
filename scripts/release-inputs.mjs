/** Resolve the immutable Kanade source selection and verify its script build receipts. */

import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { isDeepStrictEqual } from 'node:util';
import {
    parseCalVer,
    readPackageReleaseVersion,
} from '@for-each-next/wp/release';
import { sha256 } from '@for-each-next/wp/userscripts';
import { readVerifiedToolDistribution } from '#kanade-tooling/handoff.mjs';
import {
    distributionArtifactNames,
    repository,
} from '#kanade-tooling/tools.mjs';

const revisionPattern = /^[a-f0-9]{40}$/u;
const identifier = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const reservedBasenames = new Set([
    'kanade',
    'kanade-standalone',
    'kanade-wpvg-assessor',
]);

export const projectRoot = fileURLToPath(new URL('../', import.meta.url));

export async function readJson(filename) {
    return JSON.parse(await readFile(filename, 'utf8'));
}

function validRevision(revision) {
    return typeof revision === 'string' && revisionPattern.test(revision);
}

export function selectReleaseInputs(plan, version) {
    if (
        parseCalVer(plan?.version) !== version ||
        plan.tag !== `v${version}` ||
        !Array.isArray(plan.members)
    ) {
        throw new Error(`Kanade release plan must select v${version}`);
    }
    const mode = plan.mode === undefined ? 'release' : plan.mode;
    if (mode !== 'release' && mode !== 'development') {
        throw new Error('Kanade release plan has an unsupported mode');
    }
    const members = new Map();
    for (const member of plan.members) {
        if (
            !member ||
            typeof member.id !== 'string' ||
            !identifier.test(member.id) ||
            members.has(member.id) ||
            member.repository !== `For-Each-Next/${member.id}` ||
            !validRevision(member.revision) ||
            !validRevision(member.tree)
        ) {
            throw new Error(
                `Invalid or duplicate release member: ${member?.id}`,
            );
        }
        members.set(member.id, member);
    }
    const integration = members.get('wp-kanade');
    if (
        integration?.kind !== 'integration' ||
        !Array.isArray(integration.dependsOn) ||
        new Set(integration.dependsOn).size !== integration.dependsOn.length
    ) {
        throw new Error(
            'Release plan must declare Kanade and its script dependencies',
        );
    }

    for (const dependency of integration.dependsOn) {
        if (
            !members.has(dependency) &&
            !(
                mode === 'development' &&
                ['wp', 'wp-kanade-library'].includes(dependency)
            )
        ) {
            throw new Error(
                `Kanade release plan lacks its dependency: ${dependency}`,
            );
        }
    }
    if (
        mode === 'release' &&
        (members.get('wp')?.kind !== 'umbrella' ||
            members.get('wp-kanade-library')?.kind !== 'source')
    ) {
        throw new Error(
            'Kanade release plan requires the selected WP and Kanade library sources',
        );
    }
    const scripts = integration.dependsOn
        .map((id) => members.get(id))
        .filter((member) => member?.kind === 'script');
    const registered = [...members.values()].filter(
        ({ kind }) => kind === 'script',
    );
    if (!scripts.length || scripts.length !== registered.length) {
        throw new Error(
            'Kanade dependencies must include every release script',
        );
    }
    const basenames = new Set(reservedBasenames);
    for (const { id, artifact } of scripts) {
        if (
            !artifact ||
            typeof artifact.id !== 'string' ||
            typeof artifact.basename !== 'string' ||
            !identifier.test(artifact.id) ||
            !identifier.test(artifact.basename) ||
            id !== `wp-kanade-${artifact.id}` ||
            basenames.has(artifact.basename)
        ) {
            throw new Error(
                `Invalid or conflicting script artifact contract: ${id}`,
            );
        }
        basenames.add(artifact.basename);
    }
    return { integration, members, scripts, mode };
}

export function describeFile(name, content) {
    return { name, bytes: content.byteLength, sha256: sha256(content) };
}

function byName(left, right) {
    return left.name < right.name ? -1 : Number(left.name > right.name);
}

/** Return the exact installed files and compiled program covered by the receipt. */
async function readScriptBuild(member, version, artifactRoot) {
    const directory = join(artifactRoot, member.id);
    const dist = join(directory, 'dist');
    const receipt = await readJson(join(directory, 'build-receipt.json'));
    const { id, repository, revision, tree, artifact } = member;
    const identity = {
        id,
        repository,
        revision,
        tree,
        version,
        tag: `v${version}`,
    };
    for (const [key, value] of Object.entries(identity)) {
        if (receipt?.[key] !== value) {
            throw new Error(`${id} build receipt has an unexpected ${key}`);
        }
    }
    const { handoff, manifest } = await readVerifiedToolDistribution(dist, {
        identity: artifact,
        version,
        repository,
    });
    const [manifestFile, sums] = await Promise.all(
        ['manifest.json', 'SHA256SUMS'].map((name) =>
            readFile(join(dist, name)),
        ),
    );
    if (
        !isDeepStrictEqual(JSON.parse(manifestFile), manifest) ||
        sums.toString('utf8') !==
            manifest.files
                .map(({ name, sha256 }) => `${sha256}  ${name}\n`)
                .join('')
    ) {
        throw new Error(
            `${id} integrity metadata changed during verification`,
        );
    }
    const assets = [
        ...manifest.files,
        describeFile('manifest.json', manifestFile),
        describeFile('SHA256SUMS', sums),
    ].sort(byName);
    if (
        !Array.isArray(receipt.assets) ||
        receipt.assets.some((asset) => typeof asset?.name !== 'string') ||
        !isDeepStrictEqual([...receipt.assets].sort(byName), assets)
    ) {
        throw new Error(
            `${id} build receipt hashes differ from verified artifacts`,
        );
    }

    const files = new Map(
        await Promise.all(
            distributionArtifactNames(artifact).map(async (name) => {
                const bytes = await readFile(join(dist, name));
                if (
                    !isDeepStrictEqual(
                        describeFile(name, bytes),
                        assets.find((file) => file.name === name),
                    )
                ) {
                    throw new Error(
                        `${id} artifact changed during verification: ${name}`,
                    );
                }
                return [name, bytes];
            }),
        ),
    );
    return { handoff, files, source: { ...identity, artifacts: assets } };
}

async function readBuildDependencies(root, packageInfo, members) {
    const pin = await readJson(join(root, 'kanade-library.json'));
    const libraryRepository = 'For-Each-Next/wp-kanade-library';
    const installedLibrary = (
        await readFile(join(root, '.kanade/library/revision'), 'utf8')
    ).trim();
    const wpPin =
        /^git\+https:\/\/github\.com\/For-Each-Next\/wp\.git#([a-f0-9]{40})$/u.exec(
            packageInfo.devDependencies['@for-each-next/wp'],
        )?.[1];
    const wp = members.get('wp');
    const library = members.get('wp-kanade-library');
    if (
        !wpPin ||
        (wp && wp.revision !== wpPin) ||
        pin?.repository !== libraryRepository ||
        !validRevision(pin.revision) ||
        installedLibrary !== pin.revision ||
        (library && library.revision !== pin.revision)
    ) {
        throw new Error(
            'Kanade dependencies differ from the installed pins or release plan',
        );
    }
    const lockfile = await readFile(join(root, 'package-lock.json'));
    const { packages } = JSON.parse(lockfile);
    if (
        packages['node_modules/@for-each-next/wp']?.version !==
        packageInfo.version
    ) {
        throw new Error(
            'Kanade must use the WP dependency from the same release',
        );
    }
    return {
        wp: { repository: 'For-Each-Next/wp', revision: wpPin },
        library: { repository: libraryRepository, revision: pin.revision },
        lockfileSha256: sha256(lockfile),
        bundlers: Object.fromEntries(
            ['rolldown', 'esbuild'].map((name) => [
                name,
                packages[`node_modules/${name}`].version,
            ]),
        ),
    };
}

function checkIntegrationCheckout(root, integration) {
    const git = (args) =>
        execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
    if (
        git(['rev-parse', '--show-toplevel']) !== realpathSync(root) ||
        git(['rev-parse', 'HEAD']) !== integration.revision ||
        git(['rev-parse', 'HEAD^{tree}']) !== integration.tree ||
        git(['status', '--porcelain', '--untracked-files=normal'])
    ) {
        throw new Error(
            'Kanade release build requires the exact clean checkout selected in the plan',
        );
    }
}

export async function readReleaseInputs({
    root = projectRoot,
    planPath = process.env.KANADE_RELEASE_PLAN,
    artifactRoot = process.env.KANADE_ARTIFACTS,
} = {}) {
    if (!planPath || !artifactRoot) {
        throw new Error(
            'Set KANADE_RELEASE_PLAN and KANADE_ARTIFACTS or use WP workspace build',
        );
    }
    const info = await readJson(join(root, 'package.json'));
    const version = readPackageReleaseVersion(info);
    const selected = selectReleaseInputs(await readJson(planPath), version);
    const { revision, tree } = selected.integration;
    if (selected.mode === 'release')
        checkIntegrationCheckout(root, selected.integration);
    const [dependencies, scripts] = await Promise.all([
        readBuildDependencies(root, info, selected.members),
        Promise.all(
            selected.scripts.map((member) =>
                readScriptBuild(member, version, artifactRoot),
            ),
        ),
    ]);
    return {
        version,
        tag: `v${version}`,
        mode: selected.mode,
        integration: { repository, revision, tree },
        dependencies,
        scripts,
    };
}
