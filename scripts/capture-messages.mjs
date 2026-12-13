/** Select capture languages and read their labels from the tool source. */

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export function captureLocales(supported, args = process.argv.slice(2)) {
    const prefix = '--locales=';
    assert.ok(
        args.every((argument) => argument.startsWith(prefix)),
        `Supported option: ${prefix}${supported.join(',')}`,
    );
    const locales =
        args
            .find((argument) => argument.startsWith(prefix))
            ?.slice(prefix.length)
            .split(',') ?? supported;
    assert.ok(
        locales.every((locale) => supported.includes(locale)),
        `Supported languages: ${supported.join(', ')}`,
    );
    return locales;
}

export function wikiCaptureLanguage(locale) {
    return { 'zh-Hans': 'zh-cn', 'zh-Hant': 'zh-tw' }[locale] ?? locale;
}

export async function readCaptureMessages(root, id, locale) {
    if (!/^[a-z][a-z0-9-]+$/u.test(id) || !/^[a-zA-Z-]+$/u.test(locale)) {
        throw new Error(
            `Invalid tool or language for capture messages (${id}, ${locale})`,
        );
    }
    return JSON.parse(
        await readFile(
            join(root, 'src', id, 'i18n', `${locale}.json`),
            'utf8',
        ),
    );
}
