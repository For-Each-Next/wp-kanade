/** Compose Kanade's installable scripts and validate their product contracts. */

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseCalVer } from '@for-each-next/wp/release';
import {
    formatUserscriptMetadata,
    renderUserscript,
} from '@for-each-next/wp/userscripts';
import { transform } from 'esbuild';
import { format } from 'prettier';
import { homepage } from './tools.mjs';

export const scriptTarget = 'es2024';

/** Select the third-party notices for the material in this script. */
export async function readToolNotices(tool, root) {
    if (!Array.isArray(tool.noticeSections))
        throw new Error(
            `${tool.id}: Bundled notice sections must be declared.`,
        );
    if (!tool.noticeSections.length) return '';
    const source = await readFile(
        join(root, 'THIRD-PARTY-NOTICES.md'),
        'utf8',
    );
    const sections = new Map();
    for (const section of source.split(/(?=^## )/mu)) {
        const heading = section.match(/^## ([^\r\n]+)\r?\n/u)?.[1];
        if (!heading) continue;
        if (sections.has(heading))
            throw new Error(`Duplicate third-party notice: ${heading}`);
        sections.set(heading, section.trim());
    }
    for (const heading of tool.noticeSections) {
        if (!sections.has(heading))
            throw new Error(
                `${tool.id}: Missing third-party notice: ${heading}`,
            );
    }
    return [
        '# Bundled third-party notices',
        ...[...sections]
            .filter(([heading]) => tool.noticeSections.includes(heading))
            .map(([, section]) => section),
    ].join('\n\n');
}

function createLicenseNotice(license) {
    if (
        typeof license !== 'string' ||
        !license.trim() ||
        license.includes('*/')
    ) {
        throw new Error('The license notice cannot be embedded safely.');
    }
    return [
        '/*!',
        ...license
            .trim()
            .split(/\r?\n/u)
            .map((line) => (line ? ` * ${line}` : ' *')),
        ' */',
    ].join('\n');
}

function createDocumentationHeader(tool, version, notices) {
    return [
        '// <nowiki>',
        '/**',
        ` * ${tool.name === 'Kanade' ? tool.name : `${tool.name} — Kanade`}`,
        ' *',
        ` * Purpose: ${tool.description}`,
        ' *',
        ` * @name ${tool.id}`,
        ` * @version ${version}`,
        ` * @license ${tool.license}`,
        ' * Project license: https://creativecommons.org/publicdomain/zero/1.0/',
        ...(tool.attribution ?? []).map((line) => ` * ${line}`),
        ' */',
        `// Release: ${version}`,
        ...(notices ? [createLicenseNotice(notices)] : []),
    ].join('\n');
}

function isolateProgram(program) {
    return `(() => {
    'use strict';
${program}
})();`;
}

function createUserscriptProgram(application, tool) {
    if (!tool.injectIntoPage) return application;
    return `
function kanadeApplication() {
    'use strict';
${application}
}
const script = document.createElement('script');
script.textContent = '(' + kanadeApplication.toString() + ')();';
document.documentElement.appendChild(script);
script.remove();
`;
}

function userscriptMetadata(tool, version) {
    const installer = `${homepage}/releases/latest/download/${tool.basename}.user.js`;
    const translations = tool.translations ?? [];
    const entries = [
        ['name', tool.name],
        ...translations.map(([locale, name]) => [`name:${locale}`, name]),
        ['namespace', tool.namespace ?? tool.id],
        ['version', version],
        ['description', tool.description],
        ...translations.map(([locale, , description]) => [
            `description:${locale}`,
            description,
        ]),
        ['license', tool.license],
        ...tool.matches.map((match) => ['match', match]),
        ...(tool.exclusions ?? []).map((exclude) => ['exclude', exclude]),
        ['run-at', 'document-end'],
        ...(tool.grants ?? ['none']).map((grant) => ['grant', grant]),
        ...(tool.connect ?? []).map((host) => ['connect', host]),
        ['downloadURL', installer],
        ['updateURL', installer],
    ];
    if (tool.homepage) entries.push(['homepageURL', tool.homepage]);
    if (tool.sandbox) entries.push(['sandbox', tool.sandbox]);
    if (tool.noFrames) entries.push(['noframes']);
    return entries;
}

function hasUserscriptMetadata(tool, name) {
    return name.endsWith('.user.js') || tool.compactUserscript;
}

async function minifyProgram(program) {
    const { code } = await transform(isolateProgram(program), {
        charset: 'utf8',
        target: scriptTarget,
        minify: true,
        // Escape string newlines instead of emitting multiline template literals.
        supported: { 'template-literal': false },
        legalComments: 'none',
    });
    return code.trim();
}

function bindWikiProgram(application, wikiProgram, separator = '\n') {
    if (wikiProgram === undefined) return application;
    return [
        "function startKanadeWiki(selectedWikiTools) {'use strict';",
        wikiProgram,
        '}',
        application,
    ].join(separator);
}

export async function createArtifacts({
    tool,
    compact,
    readable = compact,
    wiki,
    version,
    notices = '',
}) {
    parseCalVer(version);
    const header = createDocumentationHeader(tool, version, notices);
    const [compactCode, wikiCode, readableCode] = await Promise.all([
        minifyProgram(compact),
        // Keep helpers introduced by minification inside the serializable wiki function.
        wiki ? minifyProgram(wiki.compact) : undefined,
        format(
            isolateProgram(
                createUserscriptProgram(
                    bindWikiProgram(readable, wiki?.readable ?? wiki?.compact),
                    tool,
                ),
            ),
            {
                parser: 'babel',
                singleQuote: true,
                printWidth: 100,
                tabWidth: 2,
                embeddedLanguageFormatting: 'off',
            },
        ),
    ]);
    const artifacts = new Map([
        [
            `${tool.basename}.min.js`,
            // Scope helpers introduced while escaping tagged templates.
            `${header}\n(()=>{${bindWikiProgram(compactCode, wikiCode, '')}})();\n// </nowiki>\n`,
        ],
        [
            `${tool.basename}.user.js`,
            `${header}\n${readableCode}// </nowiki>\n`,
        ],
    ]);
    for (const [name, program] of artifacts) {
        const source = hasUserscriptMetadata(tool, name)
            ? renderUserscript(userscriptMetadata(tool, version), program)
            : program;
        validateArtifact(name, source, { tool, version, notices });
        artifacts.set(name, source);
    }
    return artifacts;
}

export function validateArtifact(
    name,
    source,
    { tool, version, notices = '' },
) {
    let body = source;
    if (hasUserscriptMetadata(tool, name)) {
        const metadata = `${formatUserscriptMetadata(userscriptMetadata(tool, version))}\n\n`;
        if (!source.startsWith(metadata)) {
            throw new Error(`${name} has incorrect userscript metadata.`);
        }
        body = source.slice(metadata.length);
    }
    if (notices && !source.includes(createLicenseNotice(notices))) {
        throw new Error(`${name} is missing its complete license notices.`);
    }
    if (!source.includes(` * @license ${tool.license}\n`)) {
        throw new Error(`${name} has incorrect license metadata.`);
    }
    if (
        (source.match(/^\/\/ <nowiki>$/gmu) ?? []).length !== 1 ||
        (source.match(/^\/\/ <\/nowiki>$/gmu) ?? []).length !== 1
    ) {
        throw new Error(`${name} must contain one pair of nowiki guards.`);
    }
    if (!source.includes(`// Release: ${version}\n`)) {
        throw new Error(`${name} has an incorrect release version.`);
    }
    if (name.endsWith('.min.js')) {
        const header = createDocumentationHeader(tool, version, notices);
        const program = body
            .slice(header.length)
            .replace(/\n\/\/ <\/nowiki>\n?$/u, '')
            .trim();
        if (!program || /[\r\n\u2028\u2029]/u.test(program)) {
            throw new Error(
                `${name} must contain one line of executable code.`,
            );
        }
    }
    if (/__\w+(?:_STYLES|_TEMPLATE)__/u.test(source)) {
        throw new Error(`${name} contains an unresolved build asset.`);
    }
}
