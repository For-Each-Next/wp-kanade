/**
 * @file scripts/documentation-images.mjs
 * Purpose: Keep maintained screenshots aligned with their inventories and live provenance.
 * Contents: Capture filenames, collection discovery, ledger membership, dimensions, and integrity.
 */

import { existsSync, globSync, readFileSync, statSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { sha256 } from '@for-each-next/wp/userscripts';
import { format } from 'prettier';

const screenshotName =
    /^[a-z0-9]+(?: [a-z0-9]+)* \((?:en|zh-Hans|zh-Hant)\)\.png$/u;
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
export const maintainedGalleries = [
    'source-editor',
    'rev-copy',
    'wpvg-assessor',
];

/** Names a maintained screenshot by feature and interface language. */
export function documentationScreenshotFilename(feature, locale) {
    const filename = `${feature} (${locale}).png`;
    if (!screenshotName.test(filename))
        throw new Error('Invalid screenshot feature or language.');
    return filename;
}

export async function readCaptureLedger(filename) {
    try {
        return JSON.parse(await readFile(filename, 'utf8'));
    } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        return {};
    }
}

export async function writeCaptureLedger(filename, ledger) {
    const source = await format(JSON.stringify(ledger), {
        parser: 'json',
        tabWidth: 4,
    });
    await writeFile(filename, source);
}

/** Validates retained captures as well as new ones without contacting Wikipedia. */
export function validateScreenshotCollections(root) {
    const failures = [];
    let imageCount = 0;
    const additional = globSync('docs/*/images/README.md', { cwd: root }).map(
        dirname,
    );
    const collections = new Set([
        ...maintainedGalleries.map((id) => `docs/${id}/images`),
        ...additional,
    ]);
    for (const directory of collections) {
        const images = globSync(`${directory}/**/*.png`, { cwd: root });
        imageCount += images.length;
        const inventoryPath = join(root, directory, 'README.md');
        const ledgerPath = join(root, directory, 'live-captures.json');
        if (!existsSync(inventoryPath) || !existsSync(ledgerPath)) {
            failures.push(
                `${directory}: missing image inventory or capture ledger`,
            );
            continue;
        }
        const inventory = readFileSync(inventoryPath, 'utf8');
        let ledger;
        try {
            ledger = JSON.parse(readFileSync(ledgerPath, 'utf8'));
        } catch {
            failures.push(`${directory}: invalid capture ledger JSON`);
            continue;
        }
        if (
            !ledger ||
            typeof ledger !== 'object' ||
            !(ledger.captures ?? ledger.pages) ||
            typeof (ledger.captures ?? ledger.pages) !== 'object'
        ) {
            failures.push(`${directory}: invalid capture ledger records`);
            continue;
        }
        const entries = ledger.captures
            ? Object.values(ledger.captures)
            : Object.values(ledger.pages ?? {}).flatMap((page) =>
                  page?.captures ? Object.values(page.captures) : [page],
              );
        const captured = new Set();
        for (const entry of entries) {
            const name = entry?.image;
            if (typeof name !== 'string' || !screenshotName.test(name)) {
                failures.push(`${directory}: invalid capture image name`);
                continue;
            }
            const label = `${directory}/${name}`;
            if (captured.has(name))
                failures.push(`${label}: duplicate capture entry`);
            captured.add(name);
            if (
                !existsSync(join(root, label)) ||
                !statSync(join(root, label)).isFile()
            ) {
                failures.push(`${label}: capture image is missing`);
                continue;
            }
            const image = readFileSync(join(root, label));
            if (
                image.length < 24 ||
                !image.subarray(0, 8).equals(pngSignature) ||
                image.toString('ascii', 12, 16) !== 'IHDR'
            ) {
                failures.push(`${label}: invalid PNG header`);
                continue;
            }
            const viewport =
                entry.captureRegion ?? entry.viewport ?? ledger.viewport;
            const scale =
                entry.deviceScaleFactor ??
                ledger.viewport?.deviceScaleFactor ??
                1;
            if (
                !viewport ||
                !Number.isFinite(viewport.width) ||
                viewport.width <= 0 ||
                !Number.isFinite(viewport.height) ||
                viewport.height <= 0 ||
                !Number.isFinite(scale) ||
                scale <= 0 ||
                image.readUInt32BE(16) !== viewport.width * scale ||
                image.readUInt32BE(20) !== viewport.height * scale
            ) {
                failures.push(
                    `${label}: PNG dimensions differ from capture viewport`,
                );
            }
            if (entry.imageSha256 !== sha256(image)) {
                failures.push(
                    `${label}: PNG checksum differs from capture ledger`,
                );
            }
        }
        for (const image of images) {
            const name = basename(image);
            if (image !== join(directory, name)) {
                failures.push(`${image}: move to the tool's image collection`);
                continue;
            }
            if (!screenshotName.test(name)) {
                failures.push(`${image}: use feature (language).png naming`);
            }
            if (!inventory.includes(`](<${name}>)`)) {
                failures.push(`${image}: missing from image inventory`);
            }
            if (!captured.has(name)) {
                failures.push(`${image}: missing from capture ledger`);
            }
        }
    }
    return { imageCount, failures };
}
