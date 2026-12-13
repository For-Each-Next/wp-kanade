/**
 * @file tests/source-editor/ui/formatter.spec.ts
 * Purpose: tests / ui / formatter.spec module.
 *
 * Table of contents:
 * 1. Imports
 * 2. NativeNotification
 * 3. Constants and state
 * 4. Test scenarios
 * 5. chooseMore
 * 6. capture
 * 7. storedSettings
 * 8. nativeNotifications
 * 9. expectSuccessNotification
 * 10. mountFormatter
 */

import { mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import { build } from 'esbuild';

import { FORMATTER_SETTINGS_STORAGE_KEY } from '../../../src/source-editor/platform/browser/formatter-settings.ts';
import {
    createDefaultFormatterSettings,
    type FormatterSettings,
} from '../../../src/source-editor/domain/formatter-settings.ts';
import type { MediaWikiNotificationOptions } from '#kanade-library/notifications/contracts.ts';
import english from '../../../src/source-editor/i18n/en.json' with { type: 'json' };
import japanese from '../../../src/source-editor/i18n/ja.json' with { type: 'json' };
import russian from '../../../src/source-editor/i18n/ru.json' with { type: 'json' };
import simplifiedChinese from '../../../src/source-editor/i18n/zh-Hans.json' with { type: 'json' };

interface NativeNotification {
    message: string;
    options: MediaWikiNotificationOptions;
}

const projectRoot = fileURLToPath(new URL('../../../', import.meta.url));
const initialSource = '==Heading==\nText   ';
let runtime: string;

test.beforeAll(async () => {
    const result = await build({
        absWorkingDir: projectRoot,
        stdin: {
            contents:
                'import * as Vue from "vue/dist/vue.esm-bundler.js"; import * as Codex from "@wikimedia/codex"; export const vue = {...Vue, createMwApp: Vue.createApp}; export const codex = Codex;',
            resolveDir: projectRoot,
        },
        bundle: true,
        format: 'iife',
        globalName: 'SourceEditorTestUI',
        define: {
            'process.env.NODE_ENV': '"production"',
            __VUE_OPTIONS_API__: 'true',
            __VUE_PROD_DEVTOOLS__: 'false',
            __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false',
        },
        write: false,
    });
    runtime = result.outputFiles[0].text;
});

test('Source Editor gadget and userscript installations share one editor and launcher', async ({
    page,
}) => {
    const source = 'Unchanged <ref>{{Cite web|title=Source}}</ref>';
    await mountFormatter(page, { source, open: false, wikiId: 'enwiki' });
    await page.evaluate(() => {
        (globalThis as any).__firstSourceEditorStartup = (window as any)[
            Symbol.for('kanade.source-editor.startup')
        ];
    });
    for (const artifact of [
        'kanade-source-editor.min.js',
        'kanade-source-editor.user.js',
    ]) {
        await page.addScriptTag({ path: `${projectRoot}dist/${artifact}` });
    }
    await page.evaluate(async () => {
        await (window as any)[Symbol.for('kanade.source-editor.startup')];
    });
    expect(
        await page.evaluate(
            () =>
                (globalThis as any).__firstSourceEditorStartup ===
                (window as any)[Symbol.for('kanade.source-editor.startup')],
        ),
    ).toBe(true);
    await expect(page.locator('.kanade-source-editor-frame')).toHaveCount(0);
    await expect(page.locator('#p-cactions a')).toHaveCount(1);
    await expect(page.locator('#kanade-source-editor-panel')).toHaveCount(1);
    await expect(page.locator('#wpTextbox1')).toHaveValue(source);
    await page.locator('#kanade-source-editor-panel a').click();
    await expect(
        page.getByRole('dialog', { name: 'Source Editor', exact: true }),
    ).toHaveCount(1);
    await page.getByRole('tab', { name: 'References', exact: true }).click();
    await expect(
        page.getByRole('button', { name: 'Manage references', exact: true }),
    ).toHaveCount(1);
});

for (const [wikiId, locale, entered, expected] of [
    ['enwiki', 'zh-Hans', '2026-07', 'July 2026'],
    ['zhwiki', 'en', 'July 2026', '2026-07'],
    ['examplewiki', 'en', 'July 2026', 'July 2026'],
] as const) {
    test(`${wikiId} applies citation date policy independently of the interface language`, async ({
        page,
    }) => {
        const source = `Lead <ref>{{cite web|title=Example|url=https://example.test|date=${entered}}}</ref>\n<references />`;
        await mountFormatter(page, { source, wikiId, locale });
        const dialog = page.getByRole('dialog');
        const messages = locale === 'zh-Hans' ? simplifiedChinese : english;
        await dialog
            .getByRole('tab', {
                name: messages['dialog.referencesTab'],
                exact: true,
            })
            .click();
        await dialog
            .getByRole('checkbox', {
                name: messages['dialog.formatReferences'],
                exact: true,
            })
            .check();
        await dialog.locator('.kanade-source-editor-dialog__primary').click();
        await expect(dialog).toBeHidden();
        await expect(page.locator('#wpTextbox1')).toHaveValue(
            new RegExp(`date = ${expected}`, 'u'),
        );
    });
}

for (const [contentLanguage, locale, foreignExamples, alwaysExamples] of [
    ['zh', 'en', 'en, ja, ru', 'zh, en, ja, ru'],
    ['en', 'zh-Hans', 'de, ja, ru', 'en, de, ja, ru'],
    ['zh', 'ja', 'en, ja, ru', 'zh, en, ja, ru'],
    ['en', 'ru', 'de, ja, ru', 'en, de, ja, ru'],
] as const) {
    test(`shared Source Editor formatting uses ${contentLanguage} content language with ${locale} interface and restores saved citation choices`, async ({
        page,
    }) => {
        const source =
            '<ref>{{Cite web|title=English title|language=en}}</ref>';
        await mountFormatter(page, {
            source,
            wikiId: 'zhwiki',
            contentLanguage,
            locale,
        });
        const messages = {
            en: english,
            ja: japanese,
            ru: russian,
            'zh-Hans': simplifiedChinese,
        }[locale];
        const dialog = page.locator('.kanade-source-editor-dialog');
        await expect(dialog).toHaveAccessibleName(messages['dialog.title']);
        const bounds = await dialog.boundingBox();
        expect(bounds?.width).toBe(512);
        await expect(
            dialog.getByRole('tab', {
                name: messages['dialog.formattingTab'],
                exact: true,
            }),
        ).toHaveAttribute('aria-selected', 'true');
        const referencesTab = dialog.getByRole('tab', {
            name: messages['dialog.referencesTab'],
            exact: true,
        });
        const citations = dialog.getByRole('tabpanel').getByRole('group', {
            name: messages['dialog.referenceFormatting'],
            exact: true,
        });
        await expect(citations).toBeHidden();
        await referencesTab.click();
        const definitionSpacing = citations.getByRole('checkbox', {
            name: messages['tools.separateReferenceDefinitions'],
            exact: true,
        });
        await expect(definitionSpacing).toBeDisabled();
        await citations
            .getByRole('checkbox', {
                name: messages['dialog.formatReferences'],
                exact: true,
            })
            .check();
        await definitionSpacing.check();
        const scriptTitle = citations.getByRole('group', {
            name: messages['tools.scriptTitle'],
            exact: true,
        });
        await expect(scriptTitle.getByRole('checkbox')).toBeEnabled();
        await expect(scriptTitle.getByRole('radio')).toHaveCount(3);
        await expect(scriptTitle).toContainText(foreignExamples);
        await expect(scriptTitle).toContainText(alwaysExamples);
        await scriptTitle
            .getByRole('radio', {
                name: messages['tools.scriptTitleAlways'],
                exact: true,
            })
            .check();
        await dialog.locator('.kanade-source-editor-dialog__save').click();
        await expect
            .poll(
                async () =>
                    (await storedSettings(page))?.citationFormatting
                        .scriptTitleMode,
            )
            .toBe('always');
        await expect(page.locator('#wpTextbox1')).toHaveValue(source);
        expect(
            (await storedSettings(page))?.citationFormatting
                .separateReferenceDefinitions,
        ).toBe(true);
        await dialog.locator('.kanade-source-editor-dialog__cancel').click();
        await page.locator('#kanade-source-editor-panel a').click();
        await referencesTab.click();
        await expect(definitionSpacing).toBeChecked();
        await expect(
            scriptTitle.getByRole('radio', {
                name: messages['tools.scriptTitleAlways'],
                exact: true,
            }),
        ).toBeChecked();
        await dialog
            .getByRole('button', {
                name: messages['dialog.manageReferences'],
                exact: true,
            })
            .click();
        const manager = page.locator('.kanade-source-editor-source-manager');
        await manager
            .getByRole('tab', { name: messages['tabs.tools'], exact: true })
            .click();
        await expect(manager.getByRole('checkbox')).toHaveCount(0);
        await manager
            .getByRole('button', {
                name: messages['tools.openFormattingSettings'],
                exact: true,
            })
            .click();
        await expect(manager).toBeHidden();
        await expect(dialog).toBeVisible();
        await expect(referencesTab).toHaveAttribute('aria-selected', 'true');
        await expect(
            scriptTitle.getByRole('radio', {
                name: messages['tools.scriptTitleAlways'],
                exact: true,
            }),
        ).toBeChecked();
        await expect(page.locator('#wpTextbox1')).toHaveValue(source);
    });
}

for (const [locale, messages] of [
    ['en', english],
    ['ru', russian],
] as const) {
    test(`${locale} citation rows use the available dialog width without overflowing native controls`, async ({
        page,
    }) => {
        const sourceKey = `/${'longoriginalpath'.repeat(40)}`;
        const url = 'https://example.org/page';
        const source =
            '<ref name="web">{{Cite web|title=' +
            'A long citation title '.repeat(12) +
            `|url=${url} <!-- # ${sourceKey} -->` +
            '|website=Example|author=Example Author}}</ref>';
        await page.setViewportSize({ width: 1366, height: 768 });
        await mountFormatter(page, { source, wikiId: 'enwiki', locale });
        // ResourceLoader can append host styles after the tool's own CSS.
        await page.addStyleTag({
            path: fileURLToPath(
                import.meta
                    .resolve('@wikimedia/codex/dist/codex.style-bidi.css'),
            ),
        });
        expect(
            (await page.locator('.kanade-source-editor-dialog').boundingBox())
                ?.width,
        ).toBe(512);
        await page
            .getByRole('tab', {
                name: messages['dialog.referencesTab'],
                exact: true,
            })
            .click();
        await page
            .getByRole('button', {
                name: messages['dialog.manageReferences'],
                exact: true,
            })
            .click();
        const manager = page.locator('.kanade-source-editor-source-manager');
        await expect(manager).toBeVisible();
        expect((await manager.boundingBox())?.width).toBe(1024);
        await manager
            .getByRole('button', {
                name: messages['lookup.editSource'],
                exact: true,
            })
            .first()
            .click();
        const draft = page.locator(
            '.kanade-source-editor-source-manager__draft-dialog',
        );
        await expect(draft).toBeVisible();
        const template = draft.locator(
            'caption .kanade-source-editor-source-manager__template-field',
        );
        const toolbar = draft.locator(
            'thead .kanade-source-editor-source-manager__parameter-table-actions',
        );
        const addParameter = toolbar.getByRole('button', {
            name: messages['draft.addParameter'],
            exact: true,
        });
        const key = draft.locator(
            '.kanade-source-editor-source-manager__parameter-value-display em',
        );
        const urlValue = draft.locator(
            '.kanade-source-editor-source-manager__parameter-value--with-alias textarea',
        );
        await expect(key).toHaveText(sourceKey);
        for (const [width, height] of [
            [1366, 768],
            [880, 768],
            [683, 768],
            [375, 667],
        ]) {
            await page.setViewportSize({ width, height });
            await expectCitationRowLayout(draft, width > 480);
            const templateBounds = (await template.boundingBox())!;
            const addParameterBounds = (await addParameter.boundingBox())!;
            expect(addParameterBounds.y).toBeGreaterThanOrEqual(
                templateBounds.y + templateBounds.height,
            );
            expect(addParameterBounds.x).toBeCloseTo(templateBounds.x, 0);
            for (const name of [
                messages['draft.addParameter'],
                messages['draft.sortParameters'],
                messages['draft.duplicate'],
            ]) {
                const button = toolbar.getByRole('button', {
                    name,
                    exact: true,
                });
                await expect(button.locator('.cdx-icon')).toBeVisible();
                const label = button.getByText(name, { exact: true });
                if (width >= 880) await expect(label).toBeVisible();
                else await expect(label).toBeHidden();
            }
            const keyBounds = (await key.boundingBox())!;
            const urlBounds = (await urlValue.boundingBox())!;
            expect(keyBounds.height).toBeGreaterThan(26);
            expect(keyBounds.y + keyBounds.height).toBeLessThan(
                urlBounds.y + urlBounds.height,
            );
            const footer = draft.locator('.cdx-dialog__footer');
            const footerDimensions = await footer.evaluate((element) => ({
                width: element.clientWidth,
                scroll: element.scrollWidth,
            }));
            expect(
                footerDimensions.scroll,
                'Citation actions remain within the dialog in long translations',
            ).toBeLessThanOrEqual(footerDimensions.width + 1);
            await capture(page, `citation-layout-${locale}-${width}`);
        }
        await page.setViewportSize({ width: 1366, height: 768 });
        await urlValue.focus();
        await expect(key).toBeHidden();
        await expect(urlValue).toHaveValue(url);
        expect((await urlValue.boundingBox())!.height).toBeLessThan(50);
        await urlValue.blur();
        await expect(key).toBeVisible();
        await expect(page.locator('#wpTextbox1')).toHaveValue(source);
    });
}

test('Source Editor source-manager edits preserve the native editor selection and source', async ({
    page,
}) => {
    const source =
        'Lead selected words.\n<ref name="web">{{Cite web|title=Original title|url=https://example.org/source|website=Example}}</ref>\nEnd.';
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await mountFormatter(page, { source, wikiId: 'enwiki', open: false });
    const textarea = page.locator('#wpTextbox1');
    const editor = page.locator('#wpTextbox1');
    await editor.focus();
    await editor.evaluate((element: HTMLTextAreaElement) =>
        element.setSelectionRange(5, 13),
    );
    await expect
        .poll(() =>
            textarea.evaluate((element) => [
                (element as HTMLTextAreaElement).selectionStart,
                (element as HTMLTextAreaElement).selectionEnd,
            ]),
        )
        .toEqual([5, 13]);
    await expect(page.locator('#p-cactions a')).toHaveCount(1);
    await expect(page.locator('#kanade-source-editor-panel')).toHaveCount(1);
    await page.locator('#kanade-source-editor-panel a').click();
    await page.getByRole('tab', { name: 'References', exact: true }).click();
    await capture(page, 'source-editor-references-panel');
    await page
        .getByRole('button', { name: 'Manage references', exact: true })
        .click();
    const manager = page.locator('.kanade-source-editor-source-manager');
    await expect(manager).toBeVisible();
    await capture(page, 'source-editor-references-manager');
    await manager
        .getByRole('button', { name: 'Edit source', exact: true })
        .first()
        .click();
    const draft = page.getByRole('dialog', {
        name: 'Edit citation source',
        exact: true,
    });
    await expect(draft).toBeVisible();
    await expect(
        draft.getByRole('region', { name: 'Preview wiki code', exact: true }),
    ).toContainText('<ref name="web">{{Cite web');
    await expect(
        draft
            .locator('.kanade-source-editor-source-manager__footer-actions')
            .getByRole('button', { name: 'Cancel', exact: true }),
    ).toHaveClass(/cdx-button--weight-quiet/u);
    for (const [width, height] of [
        [1366, 768],
        [683, 768],
        [375, 667],
    ]) {
        await page.setViewportSize({ width, height });
        await expectCitationRowLayout(draft, width > 480);
        const table = (await draft.getByRole('table').boundingBox())!;
        const preview = (await draft
            .getByRole('region', { name: 'Preview wiki code' })
            .boundingBox())!;
        expect(preview.y).toBeGreaterThanOrEqual(table.y + table.height - 1);
        expect(preview.x).toBeCloseTo(table.x, 0);
        expect(preview.width).toBeCloseTo(table.width, 0);
        await capture(page, `source-editor-reference-editor-${width}`);
    }
    await draft
        .getByRole('textbox', { name: /title content/u })
        .fill('Revised citation title');
    await draft.getByRole('button', { name: 'Apply', exact: true }).click();
    await expect(draft).toBeVisible();
    await expect(textarea).toHaveValue(/Revised citation title/u);
    await draft.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(draft).toBeHidden();
    await expect(manager).toBeVisible();
    await manager
        .getByRole('button', { name: 'Edit source', exact: true })
        .first()
        .click();
    await draft
        .getByRole('textbox', { name: /title content/u })
        .fill('Final citation title');
    await draft
        .getByRole('button', { name: 'Save and edit article', exact: true })
        .click();
    await expect(manager).toBeHidden();
    await expect(editor).toBeFocused();
    await expect(textarea).toHaveValue(/Final citation title/u);
    const accepted = await textarea.inputValue();
    expect(accepted).toMatch(/^Lead selected words\.\n/u);
    expect(accepted).toMatch(/\nEnd\.$/u);
    await expect(editor).toHaveValue(accepted);
    await expect
        .poll(() =>
            textarea.evaluate((element: HTMLTextAreaElement) => [
                element.selectionStart,
                element.selectionEnd,
            ]),
        )
        .toEqual([5, 13]);
    expect(errors).toEqual([]);
});

test('the source copy dialog lists all fields and applies their inheritance independently', async ({
    page,
}) => {
    const originalUrl = 'https://example.test/interview';
    const originalCitation = `<ref name="Interview">{{Cite web|title=Interview|author=Original author <!-- # Author key -->|website=Example site|url=${originalUrl}}}</ref>`;
    const source = `Text ${originalCitation}\nMore text.`;
    await page.setViewportSize({ width: 1366, height: 768 });
    await mountFormatter(page, { source, locale: 'zh-Hans', open: false });
    const editor = page.locator('#wpTextbox1');
    await editor.evaluate((element: HTMLTextAreaElement) => {
        element.setSelectionRange(element.value.length, element.value.length);
    });
    await page
        .locator(
            '[data-kanade-quick-access-action="source-editor-references"]',
        )
        .click();
    await page.getByRole('button', { name: '编辑来源', exact: true }).click();
    const editDraft = page.getByRole('dialog', { name: '编辑引文来源' });
    const duplicate = editDraft.getByRole('button', { name: '创建来源副本' });
    const copyDialog = page.getByRole('dialog', { name: '创建来源副本' });
    const inheritance = (parameter: string): Locator =>
        copyDialog.getByRole('combobox', {
            name: `${parameter} 的继承模式`,
            exact: true,
        });
    async function chooseInheritance(parameter: string, option: string) {
        await inheritance(parameter).press('Enter');
        await copyDialog
            .getByRole('option', { name: option, exact: true })
            .click();
    }

    await editDraft
        .getByRole('textbox', { name: /^title内容/u })
        .fill('Interview continued');
    const parameterCount = await editDraft
        .locator('[data-parameter-index]')
        .count();
    await duplicate.press('Enter');
    await expect(copyDialog.getByRole('rowheader')).toHaveCount(
        parameterCount,
    );
    await expect(copyDialog.getByText('已有 key「Author key」')).toBeVisible();
    await expect(copyDialog.getByRole('combobox')).toHaveText(
        Array.from({ length: parameterCount }, () => '保留'),
    );
    await expect(inheritance('title')).toBeFocused();
    await chooseInheritance('author', '作为 key');
    await expect(inheritance('author')).toHaveText('作为 key');
    await expect(inheritance('website')).toHaveText('保留');
    await capture(page, 'source-editor-copy-source-desktop');
    await page.setViewportSize({ width: 683, height: 768 });
    await capture(page, 'source-editor-copy-source-tablet');
    await page.setViewportSize({ width: 375, height: 667 });
    await capture(page, 'source-editor-copy-source-mobile');
    await page.keyboard.press('Escape');
    await expect(copyDialog).toBeHidden();
    await expect(duplicate).toBeFocused();
    await expect(
        editDraft.getByRole('textbox', { name: /^author内容/u }),
    ).toHaveValue('Original author');
    await expect(editor).toHaveValue(source);

    await duplicate.click();
    await expect(inheritance('author')).toHaveText('保留');
    await chooseInheritance('author', '作为 key');
    await chooseInheritance('website', '清除');
    await copyDialog.getByRole('button', { name: '创建来源副本' }).click();
    const copyDraft = page.getByRole('dialog', { name: '创建引文来源' });
    const copyAuthor = copyDraft.getByRole('textbox', {
        name: /^author内容/u,
    });
    await expect(copyDialog).toBeHidden();
    await expect(copyAuthor).toBeFocused();
    await expect(copyAuthor).toHaveValue('');
    await expect(
        copyDraft.getByRole('textbox', { name: /^website内容/u }),
    ).toHaveValue('');
    await expect(
        copyDraft.getByRole('textbox', { name: /^url内容/u }),
    ).toHaveValue(originalUrl);
    await expect(
        copyDraft.getByRole('textbox', { name: /^title内容/u }),
    ).toHaveValue('Interview continued');
    await expect(editor).toHaveValue(source);
    await copyAuthor.fill('Continued author');
    await copyDraft.getByRole('button', { name: '插入', exact: true }).click();
    await expect(copyDraft).toBeHidden();
    const updatedSource = await editor.inputValue();
    expect(updatedSource).toContain(originalCitation);
    expect(updatedSource).toContain(
        'Continued author <!-- # Original author -->',
    );
});

test('citation menus use resolved template hints and offer field-specific operations', async ({
    page,
}) => {
    const source =
        '<ref name="citation">{{Cite web|title=Example|language=en-US|author=高桥真二 <!-- # Takahashi, Shinji -->}}</ref>';
    await mountFormatter(page, { source, wikiId: 'enwiki' });
    await page.evaluate(() => {
        (globalThis as any).mw.Api.prototype.get = (
            parameters: Record<string, unknown>,
        ) =>
            Promise.resolve(
                parameters.action === 'templatedata'
                    ? {
                          pages: [
                              {
                                  title: 'Template:Cite web',
                                  params: {
                                      url: {
                                          description: 'URL of the source',
                                      },
                                  },
                              },
                          ],
                      }
                    : {},
            );
    });
    await page.getByRole('tab', { name: 'References', exact: true }).click();
    await page
        .getByRole('button', { name: 'Manage references', exact: true })
        .click();
    await page
        .getByRole('button', { name: 'Edit source', exact: true })
        .click();
    const draft = page.getByRole('dialog', {
        name: 'Edit citation source',
        exact: true,
    });
    const url = draft.getByRole('textbox', { name: /^url content/u });
    await expect(url).toHaveAttribute('placeholder', 'URL of the source');
    const alias = draft.locator(
        '.kanade-source-editor-source-manager__parameter-value-display em',
    );
    await expect(alias).toBeVisible();
    await expect(alias).toHaveText('Takahashi, Shinji');
    await draft
        .getByRole('textbox', { name: /^(author|last) content/u })
        .focus();
    await expect(alias).toBeHidden();
    await draft
        .getByRole('button', { name: 'Actions for title', exact: true })
        .click();
    const menu = page.getByRole('menu');
    await expect(menu.getByRole('option')).toHaveText([
        'Set Reference name spelling',
        'Convert to script-title',
        'Delete item',
        'Insert item below',
        'Insert item above',
    ]);
    await menu
        .getByRole('option', { name: 'Convert to script-title' })
        .click();
    await expect(
        draft.getByRole('region', { name: 'Preview wiki code' }),
    ).toContainText('script-title = en:Example');
    await expect(page.locator('#wpTextbox1')).toHaveValue(source);
});

test('the source list shows labels, languages, and selectable metadata below safe links', async ({
    page,
}) => {
    const source = [
        '<ref name="Linked_story">{{Cite web|script-title=ja:リンク|author=[[山田花子]]<!-- # Hanako Yamada !no-author -->|website=[[媒体|公報]]|date=2026-03-04|url=https://example.test/path?a=1&amp;b=2}}</ref>',
        '<ref name="Linked_story" details="p. 23" />',
        '<ref name="Archived">{{Cite web|title=Archived|language=en|archive-url=https://web.archive.org/web/20240203040506/https://example.test/path}}</ref>',
        '<ref name="Unsafe">{{Cite web|title=Unsafe|url=javascript:alert(1)}}</ref>',
        '<ref name="Plain">{{Cite web|title=Plain}}</ref>',
        '<ref name="Bare">{{Cite web|url=https://example.test/bare}}</ref>',
    ].join('\n');
    await mountFormatter(page, { source, locale: 'zh-Hans', open: false });
    await page
        .locator(
            '[data-kanade-quick-access-action="source-editor-references"]',
        )
        .click();
    const manager = page.locator('.kanade-source-editor-source-manager');
    await expect(
        manager.getByRole('columnheader', { name: '标签', exact: true }),
    ).toBeVisible();
    const linked = page.getByRole('link', { name: 'リンク', exact: true });
    await expect(linked).toHaveAttribute(
        'href',
        'https://example.test/path?a=1&b=2',
    );
    await expect(linked).toHaveAttribute('target', '_blank');
    await expect(linked).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(linked).toHaveAttribute(
        'title',
        'https://example.test/path?a=1&b=2',
    );
    await expect(linked.locator('..')).toHaveAttribute('lang', 'ja');
    const linkedRow = manager.getByRole('row').filter({ has: linked });
    await expect(linkedRow.getByRole('rowheader')).toContainText(
        'Linked story',
    );
    const sourceCell = linkedRow.getByRole('cell').filter({ has: linked });
    await expect(sourceCell).toContainText('リンク (ja)');
    const metadata = sourceCell.getByRole('button');
    await expect(metadata).toHaveText(['山田花子', '公報', '2026-03-04']);
    await metadata.first().click();
    expect(await page.evaluate(() => getSelection()?.toString())).toBe(
        '山田花子',
    );
    expect(
        await metadata.first().evaluate((element) => {
            const lineFont = parseFloat(getComputedStyle(element).fontSize);
            const cellFont = parseFloat(
                getComputedStyle(element.parentElement!).fontSize,
            );
            return lineFont < cellFont;
        }),
    ).toBe(true);
    const archived = manager.getByRole('link', { name: 'Archived' });
    await expect(archived).toHaveAttribute(
        'href',
        'https://web.archive.org/web/20240203040506/https://example.test/path',
    );
    await expect(archived.locator('xpath=ancestor::td')).toHaveText(
        'Archived (en)',
    );
    await expect(
        manager.getByRole('link', { name: 'https://example.test/bare' }),
    ).toHaveAttribute('href', 'https://example.test/bare');
    for (const text of ['p. 23', 'Unsafe', 'Plain']) {
        const row = manager.getByRole('row').filter({ hasText: text });
        await expect(row).toHaveCount(1);
        await expect(row.getByRole('link')).toHaveCount(0);
    }
});

test('Enter reuses one matching source in the active editor', async ({
    page,
}) => {
    const source = [
        'Lead.',
        '<ref name="First">{{Cite web|title=First source}}</ref>',
        '<ref name="Second">{{Cite web|title=Second source}}</ref>',
    ].join('\n');
    await mountFormatter(page, { source, open: false });
    const textarea = page.locator('#wpTextbox1');
    await textarea.evaluate((editor: HTMLTextAreaElement) =>
        editor.setSelectionRange(4, 4),
    );
    await page
        .locator(
            '[data-kanade-quick-access-action="source-editor-references"]',
        )
        .click();
    const manager = page.getByRole('dialog', {
        name: 'Source Editor references',
    });
    const lookup = manager.getByRole('searchbox', { name: 'Source content' });
    await lookup.fill('First source');
    await expect(
        manager.getByRole('button', { name: 'Use source' }),
    ).toHaveCount(1);
    await lookup.press('Enter');
    await expect(manager).toBeHidden();
    await expect(textarea).toHaveValue(
        source.replace('Lead.', 'Lead<ref name="First" />.'),
    );
});

test('pasting a reference URL removes its utm_source query field', async ({
    context,
    page,
}) => {
    const url =
        'https://example.test/article?id=1&id=2&q=raw%20text~&utm_medium=wiki#section';
    const trackedUrl =
        'https://example.test/article?utm_source=wiki&id=1&utm_source=&id=2&q=raw%20text~&utm_medium=wiki#section';
    const source = [
        `<ref name="Article">{{Cite web|title=Article source|url=${url}}}</ref>`,
        '<ref name="Other">{{Cite web|title=Other source|url=https://example.test/other}}</ref>',
    ].join('\n');
    await mountFormatter(page, { source, open: false });
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], {
        origin: 'https://example.test',
    });
    await page
        .locator(
            '[data-kanade-quick-access-action="source-editor-references"]',
        )
        .click();
    const manager = page.getByRole('dialog', {
        name: 'Source Editor references',
    });
    const lookup = manager.getByRole('searchbox', { name: 'Source content' });
    await lookup.fill(trackedUrl);
    await expect(lookup).toHaveValue(trackedUrl);
    await page.evaluate(
        (text) => navigator.clipboard.writeText(text),
        trackedUrl,
    );
    await lookup.selectText();
    await lookup.press('ControlOrMeta+V');
    await expect(lookup).toHaveValue(url);
    await expect(
        manager.getByRole('link', { name: 'Other source' }),
    ).toBeHidden();

    await manager
        .getByRole('button', { name: 'Edit source', exact: true })
        .click();
    const draft = page.getByRole('dialog', { name: 'Edit citation source' });
    const draftUrl = draft.getByRole('textbox', { name: /^url content/u });
    const pastedDraftUrl =
        'https://example.test/new?utm_source=wiki#utm_source=section';
    const cleanDraftUrl = 'https://example.test/new#utm_source=section';
    await page.evaluate(
        (text) => navigator.clipboard.writeText(text),
        pastedDraftUrl,
    );
    await draftUrl.selectText();
    await draftUrl.press('ControlOrMeta+V');
    await expect(draftUrl).toHaveValue(cleanDraftUrl);
    await expect(
        draft.getByRole('region', { name: 'Preview wiki code' }),
    ).toContainText(cleanDraftUrl);
    await expect(page.locator('#wpTextbox1')).toHaveValue(source);
});

test('the source list stacks its filters and confirms deletion before removing a reference and its uses', async ({
    page,
}) => {
    const definition =
        '<ref name="Nintendo">{{Cite web|title=Ask the Developer}}</ref>';
    const otherGroup =
        '<ref name="Nintendo" group="notes">{{Cite web|title=Another source}}</ref>';
    const before = `Lead${definition}.\n==Game==\nUse<ref name="Nintendo" /> and {{r|Nintendo}}.${otherGroup}`;
    await page.setViewportSize({ width: 1366, height: 768 });
    await mountFormatter(page, {
        source: before,
        locale: 'zh-Hans',
        open: false,
    });
    const textarea = page.locator('#wpTextbox1');
    await page
        .locator(
            '[data-kanade-quick-access-action="source-editor-references"]',
        )
        .click();
    const manager = page.locator('.kanade-source-editor-source-manager');
    const controls = manager.locator(
        '.kanade-source-editor-source-manager__source-filters > *',
    );
    await expect(controls).toHaveCount(2);
    const lookup = (await controls.first().boundingBox())!;
    const sections = (await controls.last().boundingBox())!;
    expect(sections.y - lookup.y - lookup.height).toBeCloseTo(24);
    expect(sections.width).toBe(lookup.width);

    const row = manager
        .getByRole('row')
        .filter({ hasText: 'Ask the Developer' });
    const remove = row.getByRole('button', {
        name: simplifiedChinese['lookup.deleteSource'],
    });
    await expect(remove).toHaveClass(/cdx-button--action-destructive/u);
    const review = page.getByRole('dialog', {
        name: simplifiedChinese['lookup.deleteSource'],
        exact: true,
    });
    await remove.click();
    await expect(review).toContainText('Ask the Developer');
    await expect(textarea).toHaveValue(before);
    await review
        .getByRole('button', {
            name: simplifiedChinese['common.cancel'],
            exact: true,
        })
        .last()
        .click();
    await expect(review).toBeHidden();
    await remove.click();
    const confirm = review.getByRole('button', {
        name: simplifiedChinese['lookup.deleteSource'],
        exact: true,
    });
    await textarea.evaluate((element: HTMLTextAreaElement) => {
        element.value += '\nLater edit.';
    });
    await confirm.click();
    await expect(textarea).toHaveValue(`${before}\nLater edit.`);
    await expect(manager).toContainText(
        simplifiedChinese['errors.sourceChanged'],
    );
    await textarea.evaluate((element: HTMLTextAreaElement, original) => {
        element.value = original;
    }, before);
    await remove.click();
    await confirm.click();
    await expect(textarea).toHaveValue(
        `Lead.\n==Game==\nUse and .${otherGroup}`,
    );
    await expect(row).toHaveCount(0);
    await manager
        .getByRole('button', { name: simplifiedChinese['tool.undoSession'] })
        .click();
    await expect(textarea).toHaveValue(before);
});

test('reference manager forms and review controls use one column', async ({
    page,
}) => {
    const source = [
        '== Game ==',
        '=== Gameplay ===',
        '<ref name="A">{{Cite web | author = Jane Doe | title = First }}</ref>',
        '<ref name="B">{{Cite web | author = [[Jane Doe]] | title = Second }}</ref>',
        '<ref name="Note">A plain source.</ref>',
    ].join('\n');
    await page.setViewportSize({ width: 1366, height: 768 });
    await mountFormatter(page, { source, locale: 'ru', open: false });
    await page
        .locator(
            '[data-kanade-quick-access-action="source-editor-references"]',
        )
        .click();
    const manager = page.locator('.kanade-source-editor-source-manager');
    const section = manager.getByRole('combobox', {
        name: russian['sections.section'],
        exact: true,
    });
    await section.fill('Game');
    await manager.getByRole('option', { name: /Game$/u }).click();
    await expect(
        manager.getByRole('combobox', {
            name: russian['sections.subsection'],
            exact: true,
        }),
    ).toBeVisible();

    async function expectStacked(items: Locator): Promise<void> {
        const bounds = await items.evaluateAll((elements) =>
            elements.map((element) => {
                const { top, bottom } = element.getBoundingClientRect();
                return { top, bottom };
            }),
        );
        expect(bounds.length).toBeGreaterThan(1);
        for (let index = 1; index < bounds.length; index++) {
            expect(bounds[index].top).toBeGreaterThanOrEqual(
                bounds[index - 1].bottom,
            );
        }
    }

    for (const [width, height] of [
        [1366, 768],
        [683, 768],
        [375, 667],
    ]) {
        await page.setViewportSize({ width, height });
        for (const control of [
            'source-lookup-controls',
            'filter-controls',
            'footer',
        ]) {
            await expectStacked(
                manager.locator(
                    `.kanade-source-editor-source-manager__${control} > *`,
                ),
            );
        }
    }
    await expect(manager.getByRole('table')).toBeVisible();

    await page.setViewportSize({ width: 1366, height: 768 });
    await manager.getByRole('tab', { name: russian['tabs.tools'] }).click();
    await expectStacked(
        manager.locator(
            '.kanade-source-editor-source-manager__tool-launchers > *',
        ),
    );
    await manager
        .getByRole('button', { name: russian['tools.analyze'] })
        .click();
    const analysis = page.getByRole('dialog', {
        name: russian['analysis.title'],
    });
    const choices = analysis.locator(
        '.kanade-source-editor-source-analysis__radio-options',
    );
    await expect(choices.getByRole('radio')).toHaveCount(3);
    await expectStacked(choices.locator(':scope > *'));
    const custom = choices.getByRole('textbox', {
        name: russian['analysis.customValue'],
    });
    await expect(custom).toBeDisabled();
    await choices
        .getByRole('radio', { name: russian['analysis.customValue'] })
        .check();
    await expect(custom).toBeEnabled();
    await custom.fill('Jane A. Doe');

    const textarea = page.locator('#wpTextbox1');
    await expect(textarea).toHaveValue(source);
    await analysis
        .getByRole('button', {
            name: russian['analysis.applyCase'],
            exact: true,
        })
        .click();
    const changed = analysis.locator(
        '.kanade-source-editor-source-analysis__changed-row',
    );
    await expect(changed).toContainText('Jane A. Doe');
    await expectStacked(changed.locator(':scope > *'));
    await changed
        .getByRole('button', { name: russian['analysis.revert'] })
        .click();
    await expect(textarea).toHaveValue(source);

    await analysis
        .getByRole('button', { name: russian['common.close'], exact: true })
        .last()
        .click();
    await manager
        .getByRole('button', { name: russian['tools.checkNonCs1'] })
        .click();
    const checker = page.getByRole('dialog', {
        name: russian['checker.nonCs1Title'],
    });
    await expect(checker).toContainText('A plain source.');
    await expectStacked(
        checker.locator(
            '.kanade-source-editor-source-manager__existing-row > *',
        ),
    );
});

test('the new citation combobox finds a template and inserts a named reuse with a list definition', async ({
    page,
}) => {
    const source = 'Some text.\n\n{{Reflist}}';
    await mountFormatter(page, { source, open: false });
    const textarea = page.locator('#wpTextbox1');
    await textarea.evaluate((element: HTMLTextAreaElement) =>
        element.setSelectionRange(9, 9),
    );
    await page
        .locator(
            '[data-kanade-quick-access-action="source-editor-references"]',
        )
        .click();
    const manager = page.locator('.kanade-source-editor-source-manager');
    await manager
        .getByRole('button', { name: 'Generate source', exact: true })
        .click();
    const draft = page.getByRole('dialog', {
        name: 'Create citation source',
        exact: true,
    });
    const template = draft.getByRole('combobox', {
        name: 'Citation template',
        exact: true,
    });
    await template.fill('book');
    await expect(page.getByRole('option')).toHaveText(['Cite book']);
    await page.getByRole('option', { name: 'Cite book', exact: true }).click();
    await expect(template).toHaveValue('Cite book');
    await draft
        .getByRole('textbox', { name: /^title content/u })
        .fill('A new source');
    await draft.getByRole('button', { name: 'Insert', exact: true }).click();
    await expect(draft).toBeHidden();
    const current = await textarea.inputValue();
    const [, name] =
        /^Some text<ref name="([^"]+)" \/>\.\n\n\{\{Reflist\|refs=/u.exec(
            current,
        ) ?? [];
    expect(name).toBeTruthy();
    expect(current).toContain(`<ref name="${name}">{{Cite book`);
    expect(current).toContain('A new source');
    expect(
        await textarea.evaluate(
            (element: HTMLTextAreaElement) => element.selectionStart,
        ),
    ).toBe(`Some text<ref name="${name}" />`.length);
});

test('inserting a new citation keeps its caret in the CodeMirror viewport', async ({
    page,
}) => {
    const before = `${'Article text.\n'.repeat(55)}Text to cite`;
    const source = `${before}.\n${'More text.\n'.repeat(55)}\n{{Reflist}}`;
    await mountFormatter(page, {
        source,
        open: false,
        codeMirror: 'available',
    });
    await page.addStyleTag({
        content: `
            body { min-height: 2000px; }
            #editform { margin-top: 350px; }
            .cm-scroller {
                height: 180px;
                overflow: auto;
                white-space: pre;
                font: 16px/20px monospace;
            }
        `,
    });
    const textarea = page.locator('#wpTextbox1');
    const codeMirror = page.locator('.cm-scroller');
    const syntax = page.getByRole('button', { name: 'Native Syntax' });
    await textarea.evaluate((element: HTMLTextAreaElement, position) => {
        element.setSelectionRange(position, position);
    }, before.length);
    await syntax.click();
    await codeMirror.evaluate(async (element) => {
        await new Promise<void>((resolve) =>
            requestAnimationFrame(() =>
                requestAnimationFrame(() => resolve()),
            ),
        );
        element.scrollTop = 1040;
        window.scrollTo(0, 300);
    });

    await page
        .locator(
            '[data-kanade-quick-access-action="source-editor-references"]',
        )
        .click();
    await page
        .getByRole('button', { name: 'Generate source', exact: true })
        .click();
    const draft = page.getByRole('dialog', {
        name: 'Create citation source',
        exact: true,
    });
    await draft
        .getByRole('textbox', { name: /^title content/u })
        .fill('A new source');
    await draft.getByRole('button', { name: 'Insert', exact: true }).click();
    await expect(codeMirror).toBeFocused();
    const current = await codeMirror.innerText();
    const [reuse = '', name] =
        /^<ref name="([^"]+)" \/>(?=\.)/u.exec(current.slice(before.length)) ??
        [];
    expect(reuse).toBeTruthy();
    expect(current).toContain(`<ref name="${name}">{{Cite web`);
    const caret = before.length + reuse.length;
    const viewport = await codeMirror.evaluate(async (element, caret) => {
        await new Promise<void>((resolve) =>
            requestAnimationFrame(() => resolve()),
        );
        const range = document.createRange();
        range.setStart(element.firstChild!, caret);
        range.collapse(true);
        const { top, bottom } = range.getBoundingClientRect();
        const viewport = element.getBoundingClientRect();
        return {
            caretVisible: top >= viewport.top && bottom <= viewport.bottom,
            pageScroll: window.scrollY,
        };
    }, caret);
    expect(viewport).toEqual({ caretVisible: true, pageScroll: 300 });

    await syntax.click();
    expect(
        await textarea.evaluate((element: HTMLTextAreaElement) => [
            element.selectionStart,
            element.selectionEnd,
        ]),
    ).toEqual([caret, caret]);
});

for (const direction of ['ltr', 'rtl']) {
    test(`dialog actions follow reading and keyboard order in ${direction}`, async ({
        page,
    }) => {
        await mountFormatter(page, { direction });
        const cancel = page
            .getByRole('dialog')
            .locator('.kanade-source-editor-dialog__cancel');
        const save = page
            .getByRole('dialog')
            .locator('.kanade-source-editor-dialog__save');
        const primary = page
            .getByRole('dialog')
            .locator('.kanade-source-editor-dialog__primary');
        const more = page.getByRole('button', {
            name: 'More options',
            exact: true,
        });
        await expect(save).toHaveAccessibleName('Save settings');
        await expect(save).toHaveAttribute('type', 'button');
        await expect(save).toHaveClass(/cdx-button--weight-normal/u);
        await expect(save).toHaveClass(/cdx-button--action-default/u);
        await expect(
            page.getByRole('dialog').locator('.cdx-button--weight-primary'),
        ).toHaveCount(1);
        await more.focus();
        await page.keyboard.press('Tab');
        await expect(cancel).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(save).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(primary).toBeFocused();
        const cancelBox = await cancel.boundingBox();
        const saveBox = await save.boundingBox();
        const primaryBox = await primary.boundingBox();
        expect(
            direction === 'ltr'
                ? cancelBox!.x < saveBox!.x && saveBox!.x < primaryBox!.x
                : cancelBox!.x > saveBox!.x && saveBox!.x > primaryBox!.x,
        ).toBe(true);
        await page.setViewportSize({ width: 390, height: 844 });
        await expect(
            page
                .getByRole('dialog')
                .locator('.kanade-source-editor-dialog__actions button')
                .first(),
        ).toHaveClass(/kanade-source-editor-dialog__primary/u);
        await primary.focus();
        await page.keyboard.press('Tab');
        await expect(save).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(more).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(cancel).toBeFocused();
        const stackedPrimaryBox = (await primary.boundingBox())!;
        const stackedSaveBox = (await save.boundingBox())!;
        const stackedMoreBox = (await more.boundingBox())!;
        const stackedCancelBox = (await cancel.boundingBox())!;
        expect(stackedPrimaryBox.y).toBeLessThan(stackedSaveBox.y);
        expect(stackedSaveBox.y).toBeLessThan(stackedCancelBox.y);
        expect(stackedSaveBox.x).toBeCloseTo(stackedPrimaryBox.x, 0);
        expect(stackedSaveBox.width).toBeCloseTo(stackedPrimaryBox.width, 0);
        expect(stackedMoreBox.y).toBeCloseTo(stackedCancelBox.y, 0);
        expect(
            direction === 'ltr'
                ? stackedMoreBox.x < stackedCancelBox.x
                : stackedMoreBox.x > stackedCancelBox.x,
        ).toBe(true);
    });
}

test('opens the native portlet link with Enter and preserves skin markup', async ({
    page,
}) => {
    await mountFormatter(page, { open: false });
    const item = page.locator('#kanade-source-editor-panel');
    const link = item.getByRole('link');
    await expect(item).toHaveJSProperty('tagName', 'LI');
    await expect(link).toHaveClass('skin-portlet-link');
    await expect(link.locator('span')).toHaveClass('skin-portlet-label');
    await expect(item.getByRole('button')).toHaveCount(0);
    await link.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog')).toHaveAccessibleName(
        'Source Editor',
    );
});

async function configureCodeMirror(
    page: Page,
    mode: 'available' | 'starting',
): Promise<void> {
    await page
        .locator('#wpTextbox1')
        .evaluate((element: HTMLTextAreaElement, mode) => {
            const loader = mw.loader;
            const useHostModules = loader.using;
            const codeMirror = 'ext.CodeMirror';
            const wikitext = 'ext.CodeMirror.mode.mediawiki';
            const scroller = document.createElement('pre');
            scroller.className = 'cm-scroller';
            scroller.tabIndex = -1;
            scroller.hidden = true;
            element.after(scroller);
            let doc = { length: 0, toString: () => '' };
            let range = selectionRange(0, 0);
            let scrollEffect: ScrollToOptions | undefined;
            function setSource(source: string) {
                doc = { length: source.length, toString: () => source };
                scroller.textContent = source;
            }
            function selectionRange(anchor: number, head: number) {
                return {
                    anchor,
                    head,
                    from: Math.min(anchor, head),
                    to: Math.max(anchor, head),
                };
            }
            function measureScroll(caret: number | undefined) {
                if (caret === undefined) {
                    // A full replacement can map the old scroll anchor to the start.
                    scroller.scrollTop = 0;
                    return;
                }
                const content = scroller.firstChild;
                if (!content) return;
                const range = document.createRange();
                range.setStart(content, caret);
                range.collapse(true);
                const { top, bottom } = range.getBoundingClientRect();
                const viewport = scroller.getBoundingClientRect();
                scroller.scrollTop +=
                    Math.min(0, top - viewport.top) +
                    Math.max(0, bottom - viewport.bottom);
            }
            const state = () => ({
                doc,
                selection: { main: range },
            });
            const editor = {
                textarea: element,
                isActive: false,
                view: {
                    contentDOM: scroller,
                    coordsForChar(position: number) {
                        const text = scroller.firstChild;
                        if (!text || position >= doc.length) return null;
                        const range = document.createRange();
                        range.setStart(text, position);
                        range.setEnd(text, position + 1);
                        return range.getBoundingClientRect();
                    },
                    posAtCoords({ x, y }: { x: number; y: number }) {
                        const caret = document.caretRangeFromPoint(x, y);
                        return caret &&
                            caret.startContainer === scroller.firstChild
                            ? caret.startOffset
                            : null;
                    },
                    state: state(),
                    scrollDOM: scroller,
                    focus: () => scroller.focus({ preventScroll: true }),
                    scrollSnapshot: () => ({
                        left: scroller.scrollLeft,
                        top: scroller.scrollTop,
                    }),
                    dispatch(transaction: {
                        changes?: { from: number; to: number; insert: string };
                        effects?: ScrollToOptions;
                        scrollIntoView?: boolean;
                        selection?: { anchor: number; head?: number };
                    }) {
                        const { changes, effects, scrollIntoView, selection } =
                            transaction;
                        const replacesDocument =
                            changes?.from === 0 && changes.to === doc.length;
                        if (changes) {
                            const { from, to, insert } = changes;
                            const source = doc.toString();
                            setSource(
                                source.slice(0, from) +
                                    insert +
                                    source.slice(to),
                            );
                        }
                        if (selection)
                            range = selectionRange(
                                selection.anchor,
                                selection.head ?? selection.anchor,
                            );
                        if (effects) scrollEffect = effects;
                        this.state = state();
                        if (changes)
                            mw.hook('ext.CodeMirror.input').fire({
                                view: this,
                            });
                        if (replacesDocument || scrollIntoView) {
                            const caret = scrollIntoView
                                ? range.head
                                : undefined;
                            requestAnimationFrame(() => {
                                if (editor.isActive) measureScroll(caret);
                            });
                        }
                    },
                },
                toggle(initializing = false) {
                    if (this.isActive) {
                        element.value = doc.toString();
                        element.hidden = false;
                        element.setSelectionRange(range.from, range.to);
                        element.scrollLeft = 0;
                        element.scrollTop = scroller.scrollTop;
                        window.scrollTo(0, 0);
                    } else {
                        setSource(element.value);
                        const { selectionStart, selectionEnd, scrollTop } =
                            element;
                        range = selectionRange(0, 0);
                        this.view.state = state();
                        // MediaWiki handles activation in a frame, then CodeMirror measures layout.
                        requestAnimationFrame(() => {
                            if (!this.isActive) return;
                            this.view.dispatch({
                                selection: {
                                    anchor: selectionStart,
                                    head: selectionEnd,
                                },
                            });
                            scrollEffect = { left: 0, top: scrollTop };
                            window.scrollTo(0, 0);
                            requestAnimationFrame(() => {
                                if (this.isActive && scrollEffect)
                                    scroller.scrollTo(scrollEffect);
                                scrollEffect = undefined;
                            });
                        });
                    }
                    this.isActive = !this.isActive;
                    element.hidden = this.isActive;
                    scroller.hidden = !this.isActive;
                    mw.hook('ext.CodeMirror.toggle').fire(this.isActive, this);
                    if (initializing)
                        mw.hook('ext.CodeMirror.ready').fire(this);
                },
            };
            loader.getState = (name) =>
                [codeMirror, wikitext].includes(name) ? 'registered' : null;
            loader.using = ((modules: string[]) => {
                if (!modules.includes(codeMirror))
                    return useHostModules(modules);
                return Promise.resolve((name: string) =>
                    name === codeMirror
                        ? class {
                              constructor() {
                                  if (element.dataset.codeMirrorLoaded)
                                      throw new Error(
                                          'CodeMirror loaded twice',
                                      );
                                  element.dataset.codeMirrorLoaded = 'true';
                                  return editor;
                              }
                          }
                        : { mediawiki() {} },
                );
            }) as typeof loader.using;
            const syntax = document.createElement('button');
            syntax.id = 'fixture-syntax';
            syntax.type = 'button';
            syntax.textContent = 'Native Syntax';
            let starting = mode === 'starting';
            if (starting) {
                const getConfig = mw.config.get;
                mw.config.get = ((key: string) =>
                    key === 'cmMode'
                        ? 'mediawiki'
                        : getConfig(key)) as typeof getConfig;
                (mw as any).user = { options: { get: () => 1 } };
            }
            syntax.addEventListener('click', () => {
                element.dataset.codeMirrorLoaded = 'true';
                editor.toggle(starting);
                starting = false;
            });
            element.before(syntax);
        }, mode);
}

test('the CodeMirror shortcut switches the native editor and preserves the selection', async ({
    page,
}) => {
    const selection = '[[ Selected ]]';
    const suffix = '\n[[ Untouched ]]';
    await mountFormatter(page, {
        open: false,
        source: selection + suffix,
        codeMirror: 'available',
    });
    const textarea = page.locator('#wpTextbox1');
    await textarea.evaluate(
        (element: HTMLTextAreaElement, length) =>
            element.setSelectionRange(0, length),
        selection.length,
    );
    const shortcut = page.locator(
        '[data-kanade-quick-access-action="source-editor-codemirror"]',
    );
    await expect(page.locator('#kanade-quick-access button')).toHaveText([
        'Format',
        'References',
        'Enable CodeMirror',
    ]);
    await expect(textarea).not.toHaveAttribute(
        'data-code-mirror-loaded',
        'true',
    );
    await shortcut.press('Enter');
    await expect(shortcut).toHaveAccessibleName('Disable CodeMirror');
    await expect(textarea).toBeHidden();
    expect(await storedSettings(page)).toBeNull();

    const open = page.locator('#kanade-source-editor-panel a');
    await open.click();
    const dialog = page.getByRole('dialog');
    const preference = dialog.getByRole('checkbox', {
        name: 'Enable CodeMirror by default',
    });
    await expect(preference).not.toBeChecked();
    await preference.press('Space');
    await expect(preference).toBeChecked();
    await expect(preference).toBeFocused();
    await expect(shortcut).toHaveText('Disable CodeMirror');
    await expect(textarea).toBeHidden();
    await dialog.getByRole('button', { name: 'Format selection' }).click();
    await expect(dialog).toBeHidden();
    expect(await storedSettings(page)).toBeNull();
    await shortcut.press('Enter');
    await expect(shortcut).toHaveAccessibleName('Enable CodeMirror');
    await expect(textarea).toHaveValue('[[Selected]]' + suffix);

    await open.click();
    await expect(preference).not.toBeChecked();
    await page
        .locator('#fixture-syntax')
        .evaluate((button: HTMLElement) => button.click());
    await expect(shortcut).toHaveText('Disable CodeMirror');
    await expect(preference).not.toBeChecked();
});

test('the CodeMirror shortcut keeps the caret, editor scroll, and page scroll when clicked', async ({
    page,
}) => {
    const line = `${'0123456789'.repeat(10)}\n`;
    const source = line.repeat(90);
    await mountFormatter(page, {
        open: false,
        source,
        codeMirror: 'available',
    });
    await page.addStyleTag({
        content: `
            body { min-width: 1600px; min-height: 2000px; }
            #editform { margin-top: 350px; }
            #wpTextbox1, .cm-scroller {
                width: 300px;
                height: 180px;
                overflow: auto;
                white-space: pre;
                font: 16px/20px monospace;
                padding: 0;
                margin: 0;
            }
        `,
    });
    const textarea = page.locator('#wpTextbox1');
    const codeMirror = page.locator('.cm-scroller');
    const shortcut = page.locator(
        '[data-kanade-quick-access-action="source-editor-codemirror"]',
    );
    const start = line.length * 20 + 20;
    const end = start + 8;
    await textarea.evaluate(
        (element: HTMLTextAreaElement, { start, end }) => {
            element.wrap = 'off';
            element.focus({ preventScroll: true });
            element.setSelectionRange(start, end, 'backward');
            element.scrollTo(120, 360);
            window.scrollTo(40, 300);
        },
        { start, end },
    );

    await shortcut.click();
    await expect(codeMirror).toBeFocused();
    expect(
        await codeMirror.evaluate(async (element) => {
            await new Promise<void>((resolve) =>
                requestAnimationFrame(() => resolve()),
            );
            return [
                element.scrollLeft,
                element.scrollTop,
                window.scrollX,
                window.scrollY,
            ];
        }),
    ).toEqual([120, 360, 40, 300]);

    await codeMirror.evaluate((element) => {
        element.scrollTo(135, 395);
        window.scrollTo(60, 325);
    });
    await shortcut.click();
    await expect(textarea).toBeFocused();
    await expect(textarea).toHaveValue(source);
    expect(
        await textarea.evaluate((element: HTMLTextAreaElement) => ({
            selection: [
                element.selectionStart,
                element.selectionEnd,
                element.selectionDirection,
            ],
            scroll: [
                element.scrollLeft,
                element.scrollTop,
                window.scrollX,
                window.scrollY,
            ],
        })),
    ).toEqual({
        selection: [start, end, 'backward'],
        scroll: [135, 395, 60, 325],
    });
});

for (const codeMirror of [false, true]) {
    test(`Format preserves caret and viewport in ${codeMirror ? 'CodeMirror' : 'the textarea'} with and without edits`, async ({
        page,
    }) => {
        const line = `${'0123456789'.repeat(10)}\n`;
        const source = `[[ Link ]]\n${line.repeat(89)}${line.trimEnd()}`;
        const expected = source.replace('[[ Link ]]', '[[Link]]');
        await mountFormatter(page, {
            source,
            open: false,
            codeMirror: codeMirror ? 'available' : undefined,
        });
        await page.addStyleTag({
            content: `
            body { min-height: 2000px; }
            #editform { margin-top: 350px; }
            #wpTextbox1, .cm-scroller { width: 300px; height: 180px; overflow: auto; white-space: pre; }
        `,
        });
        const textarea = page.locator('#wpTextbox1');
        const scroller = codeMirror ? page.locator('.cm-scroller') : textarea;
        const switchEditor = page.locator(
            '[data-kanade-quick-access-action="source-editor-codemirror"]',
        );
        const format = page.locator(
            '[data-kanade-quick-access-action="source-editor"]',
        );
        const caret = source.indexOf('\n') + 1 + line.length * 20 + 20;
        await textarea.evaluate((element: HTMLTextAreaElement, caret) => {
            element.wrap = 'off';
            element.setSelectionRange(caret, caret);
            element.scrollTo(100, 300);
            window.scrollTo(0, 250);
        }, caret);
        if (codeMirror) {
            await switchEditor.click();
            await expect(scroller).toBeFocused();
        }
        for (const type of ['success', 'info']) {
            await format.click();
            await expect
                .poll(
                    async () =>
                        (await nativeNotifications(page)).at(-1)?.options.type,
                )
                .toBe(type);
            await expect(scroller).toBeFocused();
            expect(
                await scroller.evaluate((element) => [
                    element.scrollLeft,
                    element.scrollTop,
                    window.scrollY,
                ]),
            ).toEqual([100, 300, 250]);
        }
        if (codeMirror) await switchEditor.click();
        await expect(textarea).toHaveValue(expected);
        expect(
            await textarea.evaluate((element: HTMLTextAreaElement) => [
                element.selectionStart,
                element.selectionEnd,
            ]),
        ).toEqual([caret - 2, caret - 2]);
    });
}

test('saving the CodeMirror default applies to later edits while the shortcut is temporary', async ({
    page,
}) => {
    await mountFormatter(page, { open: false, codeMirror: 'available' });
    const shortcut = page.locator(
        '[data-kanade-quick-access-action="source-editor-codemirror"]',
    );
    const open = page.locator('#kanade-source-editor-panel a');
    const dialog = page.getByRole('dialog');
    const preference = dialog.getByRole('checkbox', {
        name: 'Enable CodeMirror by default',
    });
    const save = dialog.getByRole('button', { name: 'Save settings' });
    const cancel = dialog.locator('.kanade-source-editor-dialog__cancel');
    await open.click();
    await preference.check();
    await save.click();
    expect((await storedSettings(page))?.codeMirrorEnabled).toBe(true);
    await expect(shortcut).toHaveText('Enable CodeMirror');
    await expect(page.locator('#wpTextbox1')).toBeVisible();
    await cancel.click();
    await shortcut.click();
    await expect(shortcut).toHaveAccessibleName('Disable CodeMirror');
    await shortcut.click();
    await expect(shortcut).toHaveAccessibleName('Enable CodeMirror');
    await open.click();
    await expect(preference).toBeChecked();
    await save.click();
    expect((await storedSettings(page))?.codeMirrorEnabled).toBe(true);

    await mountFormatter(page, { open: false, codeMirror: 'available' });
    await expect(shortcut).toHaveAccessibleName('Disable CodeMirror');
    await open.click();
    await preference.uncheck();
    await save.click();
    expect((await storedSettings(page))?.codeMirrorEnabled).toBe(false);
    await expect(shortcut).toHaveText('Disable CodeMirror');
    await expect(page.locator('#wpTextbox1')).toBeHidden();
});

test('the saved reference preview preference controls both native edit surfaces', async ({
    page,
}) => {
    const reuse = '<ref name="a" group="books" details="p. 7" />';
    const citation = '{{Cite book|title=Example Book}}';
    const source = [
        `See ${reuse}`,
        '<ref name="a">A different group</ref>',
        `<references group="books"><ref name="a">${citation}</ref></references>`,
    ].join('\n');
    await mountFormatter(page, {
        source,
        open: false,
        codeMirror: 'available',
    });
    await configureReferencePreviewFixture(page, 'Example Book');
    const textarea = page.locator('#wpTextbox1');
    const open = page.locator('#kanade-source-editor-panel a');
    const dialog = page.getByRole('dialog');
    const preference = dialog.getByRole('checkbox', {
        name: 'Show reference previews on hover',
    });
    const save = dialog.getByRole('button', { name: 'Save settings' });
    const cancel = dialog.locator('.kanade-source-editor-dialog__cancel');
    const card = page.locator('.kanade-source-editor-reference-preview');
    const shortcut = page.locator(
        '[data-kanade-quick-access-action="source-editor-codemirror"]',
    );
    const position = source.indexOf('name=');

    await open.click();
    await expect(preference).not.toBeChecked();
    await preference.check();
    await cancel.click();
    await hoverSourceCharacter(page, textarea, position);
    await page.waitForTimeout(350);
    await expect(card).toHaveCount(0);
    expect(await storedSettings(page)).toBeNull();

    await open.click();
    await preference.check();
    await save.click();
    expect((await storedSettings(page))?.referencePreviewsEnabled).toBe(true);
    await cancel.click();
    await textarea.evaluate((editor: HTMLTextAreaElement) => {
        editor.focus();
        editor.setSelectionRange(1, 2);
    });
    await hoverSourceCharacter(page, textarea, position);
    await expect(card).toHaveAccessibleName('Book reference');
    const link = card.getByRole('link', { name: 'Example Book' });
    await expect(link).toHaveAttribute('href', 'https://example.org/book');
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(card.getByText('p. 7')).toBeVisible();
    await expect(card.getByText('invalid link')).not.toHaveAttribute('href');
    await expect(
        card.locator('script, [style*="position:absolute"]'),
    ).toHaveCount(0);
    await link.hover();
    await expect(card).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(card).toHaveCount(0);
    expect(
        await textarea.evaluate((editor: HTMLTextAreaElement) => [
            editor.selectionStart,
            editor.selectionEnd,
        ]),
    ).toEqual([1, 2]);

    await shortcut.click();
    const codeMirror = page.locator('.cm-scroller');
    await expect(codeMirror).toBeVisible();
    await hoverSourceCharacter(page, codeMirror, position);
    await expect(
        card.getByRole('link', { name: 'Example Book' }),
    ).toBeVisible();
    expect(
        await page.evaluate(() => (window as any).__referencePreviewRequests),
    ).toEqual([
        expect.objectContaining({
            title: 'Sandbox',
            prop: 'text',
            text: expect.stringContaining(citation),
        }),
    ]);
    await hoverSourceCharacter(page, codeMirror, 0);
    await expect(card).toHaveCount(0);

    await open.click();
    await expect(preference).toBeChecked();
    await preference.uncheck();
    await save.click();
    expect((await storedSettings(page))?.referencePreviewsEnabled).toBe(false);
    await cancel.click();
    await hoverSourceCharacter(page, codeMirror, position);
    await page.waitForTimeout(350);
    await expect(card).toHaveCount(0);
    await shortcut.click();
    await expect(textarea).toHaveValue(source);
});

test('reference previews follow multiline reuses in a scrolled narrow textbox', async ({
    page,
}) => {
    await page.setViewportSize({ width: 375, height: 667 });
    const source =
        'Text\n'.repeat(24) +
        'See <ref\n name=book />\n<ref name=book>Example Book</ref>';
    await mountFormatter(page, {
        source,
        open: false,
        settings: {
            ...createDefaultFormatterSettings(),
            referencePreviewsEnabled: true,
        },
    });
    await configureReferencePreviewFixture(
        page,
        'A long citation. '.repeat(120),
    );
    const textarea = page.locator('#wpTextbox1');
    const scrollToReference = () =>
        textarea.evaluate((editor) => editor.scrollTo(0, 24 * 24));
    await scrollToReference();
    const card = page.locator('.kanade-source-editor-reference-preview');
    await hoverSourceCharacter(page, textarea, source.indexOf('name=book'));
    await expect(card.getByRole('link')).toBeVisible();
    expect(
        await card.evaluate((element) => {
            const rect = element.getBoundingClientRect();
            const body = element.lastElementChild!;
            return (
                rect.left >= 0 &&
                rect.right <= innerWidth &&
                rect.top >= 0 &&
                rect.bottom <= innerHeight &&
                body.scrollHeight > body.clientHeight
            );
        }),
    ).toBe(true);
    await textarea.fill(source.replace('Example Book', 'Edited source'));
    await expect(card).toHaveCount(0);
    await page.mouse.move(0, 0);
    await scrollToReference();
    await hoverSourceCharacter(page, textarea, source.indexOf('name=book'));
    await expect(card.getByRole('link')).toBeVisible();
    expect(
        await page.evaluate(() =>
            (window as any).__referencePreviewRequests.map(
                (request: { text: string }) => request.text,
            ),
        ),
    ).toEqual([
        expect.stringContaining('Example Book'),
        expect.stringContaining('Edited source'),
    ]);
});

test('article previews follow the link without enabling reference previews', async ({
    page,
}) => {
    const source = 'See [[Article#History|the article]].';
    await mountFormatter(page, { source, open: false });
    await configureHoverEditor(page);
    await page.route('**/api/rest_v1/page/summary/Article', (route) =>
        route.fulfill({
            json: {
                namespace: { id: 0 },
                title: 'Article',
                extract: 'An article introduction.',
                lang: 'en',
                dir: 'ltr',
            },
        }),
    );
    const textarea = page.locator('#wpTextbox1');
    await hoverSourceCharacter(page, textarea, source.indexOf('Article'));
    const card = page.locator('.kanade-source-editor-article-preview');
    await expect(card).toHaveAccessibleName('Article');
    await expect(card.getByRole('link', { name: 'Article' })).toHaveAttribute(
        'href',
        '/wiki/Article#History',
    );
    await expect(card.getByText('An article introduction.')).toBeVisible();
    await textarea.fill('Edited source.');
    await expect(card).toHaveCount(0);
    expect(await storedSettings(page)).toBeNull();
});

async function configureHoverEditor(page: Page): Promise<void> {
    await page.addStyleTag({
        content: `
            #wpTextbox1, .cm-scroller {
                box-sizing: border-box; width: min(70ch, 100%); height: 160px;
                padding: 8px; font: 16px/24px monospace;
            }
        `,
    });
}

async function configureReferencePreviewFixture(
    page: Page,
    citation: string,
): Promise<void> {
    await configureHoverEditor(page);
    await page.evaluate((citation) => {
        const requests: Record<string, unknown>[] = [];
        (window as any).__referencePreviewRequests = requests;
        const post = async (parameters: Record<string, unknown>) => {
            requests.push(parameters);
            return {
                parse: {
                    text:
                        '<div id="kanade-source-editor-reference-preview-citation">' +
                        '<cite class="book"><a href="https://example.org/book">' +
                        citation +
                        '</a></cite><script>void 0</script>' +
                        '<a href="javascript:void 0" style="position:absolute">invalid link</a></div>' +
                        '<div id="kanade-source-editor-reference-preview-details">p. 7</div>',
                },
            };
        };
        mw.Api.prototype.post =
            post as unknown as typeof mw.Api.prototype.post;
    }, citation);
}

async function hoverSourceCharacter(
    page: Page,
    editor: Locator,
    offset: number,
): Promise<void> {
    const point = await editor.evaluate(async (element, offset) => {
        // Settle pending layout and scroll events before starting the hover.
        await new Promise<void>((resolve) =>
            requestAnimationFrame(() =>
                requestAnimationFrame(() => resolve()),
            ),
        );
        if (element instanceof HTMLTextAreaElement) {
            const style = getComputedStyle(element);
            const bounds = element.getBoundingClientRect();
            const lines = element.value.slice(0, offset).split('\n');
            const context = document.createElement('canvas').getContext('2d')!;
            context.font = style.font;
            const text = context.measureText(lines.at(-1)! + 'a').width;
            const lineHeight = Number.parseFloat(style.lineHeight);
            return {
                x:
                    bounds.left +
                    element.clientLeft +
                    Number.parseFloat(style.paddingLeft) +
                    text -
                    context.measureText('a').width / 2 -
                    element.scrollLeft,
                y:
                    bounds.top +
                    element.clientTop +
                    Number.parseFloat(style.paddingTop) +
                    (lines.length - 0.5) * lineHeight -
                    element.scrollTop,
            };
        }
        const range = document.createRange();
        range.setStart(element.firstChild!, offset);
        range.setEnd(element.firstChild!, offset + 1);
        const { left, right, top, bottom } = range.getBoundingClientRect();
        return { x: (left + right) / 2, y: (top + bottom) / 2 };
    }, offset);
    await page.mouse.move(point.x, point.y);
}

test('a saved disabled CodeMirror default applies after both native startup hooks', async ({
    page,
}) => {
    await mountFormatter(page, {
        open: false,
        codeMirror: 'starting',
        settings: {
            ...createDefaultFormatterSettings(),
            codeMirrorEnabled: false,
        },
    });
    const shortcut = page.locator(
        '[data-kanade-quick-access-action="source-editor-codemirror"]',
    );
    await page.locator('#fixture-syntax').click();
    await expect(shortcut).toHaveAccessibleName('Enable CodeMirror');
    const textarea = page.locator('#wpTextbox1');
    await expect(textarea).toBeVisible();
    await expect(textarea).toHaveValue(initialSource);
    await shortcut.click();
    await expect(shortcut).toHaveAccessibleName('Disable CodeMirror');
    expect((await storedSettings(page))?.codeMirrorEnabled).toBe(false);
});

test('a native editor change cancels the queued CodeMirror default', async ({
    page,
}) => {
    await mountFormatter(page, {
        open: false,
        codeMirror: 'starting',
        settings: {
            ...createDefaultFormatterSettings(),
            codeMirrorEnabled: true,
        },
    });
    await page.evaluate(() => {
        const ready = mw.hook('ext.CodeMirror.ready');
        function disableCodeMirror(editor: { toggle(): void }): void {
            ready.remove(disableCodeMirror);
            editor.toggle();
        }
        ready.add(disableCodeMirror);
    });
    await page.locator('#fixture-syntax').click();
    const shortcut = page.locator(
        '[data-kanade-quick-access-action="source-editor-codemirror"]',
    );
    await expect(shortcut).toHaveAccessibleName('Enable CodeMirror');
    await expect(page.locator('#wpTextbox1')).toBeVisible();
    expect((await storedSettings(page))?.codeMirrorEnabled).toBe(true);
});

test('resetting the CodeMirror default returns future edits to the native preference', async ({
    page,
}) => {
    await mountFormatter(page, {
        open: false,
        codeMirror: 'starting',
        settings: {
            ...createDefaultFormatterSettings(),
            codeMirrorEnabled: false,
        },
    });
    const shortcut = page.locator(
        '[data-kanade-quick-access-action="source-editor-codemirror"]',
    );
    const open = page.locator('#kanade-source-editor-panel a');
    const dialog = page.getByRole('dialog');
    const preference = dialog.getByRole('checkbox', {
        name: 'Enable CodeMirror by default',
    });
    await page.locator('#fixture-syntax').click();
    await expect(shortcut).toHaveAccessibleName('Enable CodeMirror');
    await open.click();
    await expect(preference).not.toBeChecked();
    await chooseMore(page, 'Reset settings');
    await expect(preference).toBeChecked();
    await expect(page.locator('#wpTextbox1')).toBeVisible();
    expect(await storedSettings(page)).toBeNull();
    await dialog.getByRole('button', { name: 'Save settings' }).click();
    expect(await storedSettings(page)).not.toHaveProperty('codeMirrorEnabled');

    await mountFormatter(page, { open: false, codeMirror: 'starting' });
    await page.locator('#fixture-syntax').click();
    await expect(shortcut).toHaveAccessibleName('Disable CodeMirror');
});

test('Codex tabs expose relevant controls and a live template example', async ({
    page,
}) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await mountFormatter(page);
    const dialog = page.getByRole('dialog');
    await expect(dialog).toHaveAccessibleName('Source Editor');
    const groups = dialog.locator(
        '[role="tabpanel"]:visible .kanade-source-editor-dialog__formatting-groups',
    );
    await expect(groups.locator(':scope > fieldset > legend')).toContainText([
        english['dialog.formattingOptions'],
        english['dialog.templateLayout'],
        english['dialog.redirectScope'],
    ]);
    const stacked = await groups.evaluate((element) =>
        Array.from(element.children).every(
            (child) =>
                Math.abs(
                    child.getBoundingClientRect().left -
                        element.getBoundingClientRect().left,
                ) < 1,
        ),
    );
    expect(stacked).toBe(true);
    expect(
        await groups.evaluate((element) => getComputedStyle(element).rowGap),
    ).toBe('24px');
    expect(
        await groups
            .locator(':scope > fieldset')
            .evaluateAll((fields) =>
                fields.map(
                    (field) => getComputedStyle(field).borderBlockEndWidth,
                ),
            ),
    ).toEqual(['0px', '0px', '0px']);
    await expect(page.getByRole('tab')).toHaveCount(2);
    await expect(
        page.getByRole('tab', { name: 'Formatting', exact: true }),
    ).toHaveAttribute('aria-selected', 'true');
    await expect(
        page.getByRole('button', { name: 'Format page', exact: true }),
    ).toBeVisible();
    await expect(
        page.getByRole('checkbox', {
            name: 'Fix template aliases',
            exact: true,
        }),
    ).toBeHidden();
    await capture(page, 'formatting-en');
    await page
        .getByRole('checkbox', {
            name: 'Replace redirects with target page titles',
            exact: true,
        })
        .check();
    await expect(
        page.getByRole('checkbox', {
            name: 'Fix template aliases',
            exact: true,
        }),
    ).toBeVisible();

    const formattingTab = page.getByRole('tab', {
        name: 'Formatting',
        exact: true,
    });
    await formattingTab.focus();
    await page.keyboard.press('ArrowRight');
    await expect(
        page.getByRole('tab', { name: 'References', exact: true }),
    ).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('ArrowLeft');
    await expect(formattingTab).toHaveAttribute('aria-selected', 'true');
    const example = dialog.locator('pre');
    const original = await example.innerText();
    await page
        .getByRole('radio', { name: 'Align values', exact: true })
        .check();
    await page
        .getByRole('radio', { name: 'Align names', exact: true })
        .check();
    await expect.poll(() => example.innerText()).not.toBe(original);
    await expect(
        page.getByRole('group', { name: /^Character width for alignment/ }),
    ).toBeVisible();
    const threeToFive = await example.innerText();
    await page.getByRole('radio', { name: '1:2', exact: true }).check();
    await expect.poll(() => example.innerText()).not.toBe(threeToFive);
    const tracks = (await example.innerText()).split('\n');
    expect(tracks).toHaveLength(12);
    expect(tracks[0]).toBe('{{Tracklists');
    expect(tracks[3]).toMatch(/title1.*春日来信.*note1.*length1/u);
    expect(tracks[8]).toMatch(/title1.*漫长的旅途.*note1.*length1/u);
    const indentation = page.getByRole('checkbox', {
        name: 'Indent nested templates',
        exact: true,
    });
    const indentSpaces = page.getByRole('spinbutton', {
        name: 'Spaces per indentation level',
        exact: true,
    });
    const skipFirstLevel = page.getByRole('checkbox', {
        name: 'Leave the first nesting level unindented',
        exact: true,
    });
    await expect(indentation).not.toBeChecked();
    await expect(indentSpaces).toHaveValue('2');
    await expect(indentSpaces).toHaveAttribute('min', '0');
    await expect(indentSpaces).toBeDisabled();
    await expect(skipFirstLevel).toBeDisabled();
    await indentation.check();
    await indentSpaces.fill('12');
    expect(await example.innerText()).toMatch(
        /^ {24}\| heading\s*= Side A.*\| comment\s*= \.\.\.$/mu,
    );
    await skipFirstLevel.check();
    expect(await example.innerText()).toMatch(
        /^ {12}\| heading\s*= Side A.*\| comment\s*= \.\.\.$/mu,
    );
    await indentation.uncheck();
    await indentation.check();
    await expect(indentSpaces).toHaveValue('12');
    await expect(skipFirstLevel).toBeChecked();
    await indentSpaces.fill('0');
    await expect(skipFirstLevel).toBeEnabled();
    expect(await example.innerText()).toMatch(
        /^\| heading\s*= Side A.*\| comment\s*= \.\.\.$/mu,
    );
    await indentSpaces.fill('-1');
    await indentSpaces.blur();
    await expect(indentSpaces).toHaveValue('0');
    await indentSpaces.fill('');
    await indentSpaces.blur();
    await expect(indentSpaces).toHaveValue('2');
    await indentSpaces.fill('9007199254740991');
    await expect(example).toContainText('{{Tracklists');
    await indentSpaces.fill('2');
    const ids = await dialog
        .locator('[id]')
        .evaluateAll((elements) => elements.map((element) => element.id));
    expect(new Set(ids).size).toBe(ids.length);
    await example.scrollIntoViewIfNeeded();
    await capture(page, 'templates-en');

    await page
        .getByRole('button', { name: 'Cancel', exact: true })
        .last()
        .click();
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('#wpTextbox1')).toHaveValue(initialSource);
    expect(errors).toEqual([]);
});

test('template layout fields stack and the preformatted example scrolls within the dialog', async ({
    page,
}) => {
    await mountFormatter(page, { locale: 'ru' });
    const dialog = page.getByRole('dialog');
    const first = dialog.getByRole('group', {
        name: russian['dialog.firstParameterGroup'],
        exact: true,
    });
    const remaining = dialog.getByRole('group', {
        name: russian['dialog.subsequentParameterGroup'],
        exact: true,
    });
    await first
        .getByRole('radio', {
            name: russian['dialog.alignValues'],
            exact: true,
        })
        .check();
    const threeToFive = dialog.getByRole('radio', {
        name: russian['dialog.characterWidthThreeToFive'],
        exact: true,
    });
    const oneToTwo = dialog.getByRole('radio', {
        name: russian['dialog.characterWidthOneToTwo'],
        exact: true,
    });
    const example = dialog.getByRole('region', {
        name: russian['dialog.example'],
        exact: true,
    });
    await expect(example).toHaveJSProperty('tagName', 'PRE');
    await expect(example.locator('code')).toHaveCount(0);
    await dialog
        .getByRole('checkbox', {
            name: russian['dialog.indentBlockTemplates'],
        })
        .check();
    await dialog
        .getByRole('spinbutton', { name: russian['dialog.indentSpaces'] })
        .fill('32');

    for (const [width, height] of [
        [1366, 768],
        [683, 768],
        [375, 667],
    ]) {
        await page.setViewportSize({ width, height });
        const firstBounds = (await first.boundingBox())!;
        const remainingBounds = (await remaining.boundingBox())!;
        expect(remainingBounds.y).toBeGreaterThanOrEqual(
            firstBounds.y + firstBounds.height,
        );
        expect(remainingBounds.x).toBeCloseTo(firstBounds.x, 0);
        expect(remainingBounds.width).toBeCloseTo(firstBounds.width, 0);
        const threeToFiveBounds = (await threeToFive.boundingBox())!;
        const oneToTwoBounds = (await oneToTwo.boundingBox())!;
        expect(oneToTwoBounds.y).toBeGreaterThanOrEqual(
            threeToFiveBounds.y + threeToFiveBounds.height,
        );
        expect(oneToTwoBounds.x).toBeCloseTo(threeToFiveBounds.x, 0);
        const widths = await example.evaluate((element) => {
            const body = element.closest('.cdx-dialog__body')!;
            return {
                example: element.clientWidth,
                wikitext: element.scrollWidth,
                body: body.clientWidth,
                content: body.scrollWidth,
            };
        });
        expect(widths.wikitext).toBeGreaterThan(widths.example);
        expect(widths.content).toBeLessThanOrEqual(widths.body + 1);
    }

    const skipFirstLevel = dialog.getByRole('checkbox', {
        name: russian['dialog.skipFirstLevelIndentation'],
        exact: true,
    });
    await expect(skipFirstLevel).toBeEnabled();
    await skipFirstLevel.focus();
    await page.keyboard.press('Tab');
    await expect(example).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect
        .poll(() => example.evaluate((element) => element.scrollLeft))
        .toBeGreaterThan(0);
});

test('cancel and Escape discard formatting drafts and restore keyboard focus', async ({
    page,
}) => {
    await mountFormatter(page);
    const formatHtml = page.getByRole('checkbox', {
        name: 'Format HTML tags',
        exact: true,
    });
    await formatHtml.check();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('#wpTextbox1')).toHaveValue(initialSource);
    await expect(page.locator('#kanade-source-editor-panel a')).toBeFocused();
    await page.locator('#kanade-source-editor-panel a').click();
    await expect(formatHtml).not.toBeChecked();
});

test('overlapping formatter loads create one dialog and one cleanup owner', async ({
    page,
}) => {
    await mountFormatter(page, { open: false });
    await page.evaluate(() => {
        const original = mw.loader.using;
        const pending: Array<() => void> = [];
        (globalThis as any).__completeDialogLoads = () =>
            pending.splice(0).forEach((resolve) => resolve());
        mw.loader.using = ((modules: string[]) =>
            new Promise((resolve) => {
                pending.push(() => resolve(original(modules)));
            })) as unknown as typeof mw.loader.using;
    });
    await page.locator('#kanade-source-editor-panel a').click();
    await page.locator('#kanade-source-editor-panel a').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.evaluate(() => (globalThis as any).__completeDialogLoads());
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await expect(
        page.locator('#kanade-source-editor-dialog-host'),
    ).toHaveCount(1);

    await page
        .getByRole('button', { name: 'Cancel', exact: true })
        .last()
        .click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(
        page.locator('#kanade-source-editor-dialog-host'),
    ).toHaveCount(0);
});

test('Reset settings removes saved choices and restores the formatter draft without applying it', async ({
    page,
}) => {
    const settings = createDefaultFormatterSettings();
    settings.resolveRedirects = true;
    settings.formatter.indentBlockTemplates = true;
    settings.formatter.indentSpaces = 4;
    settings.formatter.skipFirstLevelIndentation = true;
    await mountFormatter(page, { settings });
    await page.evaluate(() =>
        localStorage.setItem('another-gadget.settings', 'keep this value'),
    );
    const indentation = page.getByRole('checkbox', {
        name: 'Indent nested templates',
        exact: true,
    });
    const indentSpaces = page.getByRole('spinbutton', {
        name: 'Spaces per indentation level',
        exact: true,
    });
    await indentSpaces.fill('12');
    await chooseMore(page, 'Reset settings');
    await expectSuccessNotification(
        page,
        'settings-reset',
        'Settings reset. Saved settings were removed from this browser.',
    );
    expect(await storedSettings(page)).toBeNull();
    expect(
        await page.evaluate(() =>
            localStorage.getItem('another-gadget.settings'),
        ),
    ).toBe('keep this value');
    await expect(indentation).not.toBeChecked();
    await expect(indentSpaces).toHaveValue('2');
    await expect(indentSpaces).toBeDisabled();
    await expect(
        page.getByRole('checkbox', {
            name: 'Replace redirects with target page titles',
            exact: true,
        }),
    ).not.toBeChecked();
    await expect(page.locator('#wpTextbox1')).toHaveValue(initialSource);
    await page
        .getByRole('dialog')
        .locator('.kanade-source-editor-dialog__cancel')
        .click();
    await page.locator('#kanade-source-editor-panel a').click();
    await expect(indentation).not.toBeChecked();
    await expect(indentSpaces).toHaveValue('2');
    expect(await storedSettings(page)).toBeNull();
});

test('failed Reset settings preserves saved settings and the current draft', async ({
    page,
}) => {
    const settings = createDefaultFormatterSettings();
    settings.formatter.indentBlockTemplates = true;
    settings.formatter.indentSpaces = 4;
    await mountFormatter(page, { settings });
    const indentSpaces = page.getByRole('spinbutton', {
        name: 'Spaces per indentation level',
        exact: true,
    });
    await indentSpaces.fill('12');
    await page.evaluate(() => {
        Storage.prototype.removeItem = () => {
            throw new Error('Fixture removal unavailable');
        };
    });
    await chooseMore(page, 'Reset settings');

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('.cdx-message--error')).toContainText(
        'Could not reset settings. Try again.',
    );
    expect(await nativeNotifications(page)).toEqual([]);
    expect(await storedSettings(page)).toEqual(settings);
    await expect(indentSpaces).toHaveValue('12');
    await expect(indentSpaces).toBeEnabled();
    await expect(
        page.getByRole('checkbox', {
            name: 'Indent nested templates',
            exact: true,
        }),
    ).toBeChecked();
    await expect(
        page.getByRole('button', { name: 'Format page', exact: true }),
    ).toBeEnabled();
    await expect(page.locator('#wpTextbox1')).toHaveValue(initialSource);
});

test('format selection uses the range captured before dialog focus moves', async ({
    page,
}) => {
    const source = '[[ Selected ]]\n\n[[ Untouched ]]';
    await mountFormatter(page, { source, open: false });
    const editor = page.locator('#wpTextbox1');
    await editor.focus();
    await editor.evaluate((element: HTMLTextAreaElement) =>
        element.setSelectionRange(0, '[[ Selected ]]'.length),
    );
    await page.locator('#kanade-source-editor-panel a').click();
    await page
        .getByRole('button', { name: 'Format selection', exact: true })
        .click();
    await expect(page.locator('#wpTextbox1')).toHaveValue(
        '[[Selected]]\n\n[[ Untouched ]]',
    );
    expect(
        await page
            .locator('#editform')
            .evaluate((form: HTMLFormElement) =>
                new FormData(form).get('wpTextbox1'),
            ),
    ).toBe('[[Selected]]\n\n[[ Untouched ]]');
});

test('citation formatting keeps names that can be reused outside the selection', async ({
    page,
}) => {
    const lead = 'Lead<ref name="Watts,_2026" />.\n';
    const selection = [
        '{{Sfn|Doe|2026|p=4}}',
        '<references>',
        '<ref name="Watts,_2026">{{cite web|last=Watts|year=2026|title=Example}}</ref>',
        '</references>',
        '* {{Cite book|last=Doe|year=2026|title=Book}}',
    ].join('\n');
    const settings = createDefaultFormatterSettings();
    settings.citationFormatting.enabled = true;
    settings.citationFormatting.compactReferences = false;
    await mountFormatter(page, {
        open: false,
        settings,
        source: lead + selection,
        wikiId: 'enwiki',
    });
    const editor = page.locator('#wpTextbox1');
    await editor.focus();
    await editor.evaluate((element: HTMLTextAreaElement, start) => {
        element.setSelectionRange(start, element.value.length);
    }, lead.length);
    await page.locator('#kanade-source-editor-panel a').click();
    await page
        .getByRole('button', { name: 'Format selection', exact: true })
        .click();

    await expect(editor).toHaveValue(
        /^Lead<ref name="Watts,_2026" \/>\.\n[\s\S]*<ref name="Watts,_2026">\{\{Cite web/u,
    );
    await expect(editor).toHaveValue(
        /<ref name="Doe, 2026" details="p\. 4" \/>/u,
    );
});

for (const [locale, label] of [
    ['en', 'Format'],
    ['zh-Hant', '格式化'],
] as const) {
    test(`the ${locale} Format shortcut formats a selection directly`, async ({
        page,
    }) => {
        const source = '[[ Selected ]]\n\n[[ Untouched ]]';
        await mountFormatter(page, { source, locale, open: false });
        const textarea = page.locator('#wpTextbox1');
        const editor = page.locator('#wpTextbox1');
        await editor.focus();
        await editor.evaluate((element: HTMLTextAreaElement) =>
            element.setSelectionRange(0, '[[ Selected ]]'.length),
        );
        await expect
            .poll(() =>
                textarea.evaluate((element: HTMLTextAreaElement) => [
                    element.selectionStart,
                    element.selectionEnd,
                ]),
            )
            .toEqual([0, '[[ Selected ]]'.length]);
        const shortcut = page.locator(
            '#kanade-quick-access [data-kanade-quick-access-action="source-editor"]',
        );
        await expect(shortcut).toHaveAccessibleName(label);
        await shortcut.click();
        await expect(textarea).toHaveValue('[[Selected]]\n\n[[ Untouched ]]');
        await expect(page.getByRole('dialog')).toHaveCount(0);
        expect((await nativeNotifications(page)).at(-1)?.options.type).toBe(
            'success',
        );
        expect(await storedSettings(page)).toBeNull();
    });
}

for (const [width, height] of [
    [375, 667],
    [683, 768],
    [1366, 768],
]) {
    test(`the References shortcut opens the shared manager and follows editor ownership at ${width}px`, async ({
        page,
    }) => {
        await page.setViewportSize({ width, height });
        const source = '<ref name="Book">{{cite book|title=Example}}</ref>';
        await mountFormatter(page, { source, open: false });
        const shortcut = page.locator(
            '[data-kanade-quick-access-action="source-editor-references"]',
        );
        await expect(shortcut).toHaveAccessibleName('References');
        await expect(shortcut).toHaveAttribute('title', 'Manage references');
        await expect(page.locator('#kanade-quick-access button')).toHaveText([
            'Format',
            'References',
        ]);
        await shortcut.focus();
        await page.keyboard.press('Enter');
        const manager = page.locator('.kanade-source-editor-source-manager');
        await expect(manager).toBeVisible();
        await expect(manager).toContainText('Example');
        await expect(page.locator('#wpTextbox1')).toHaveValue(source);
        await page.keyboard.press('Escape');
        await expect(manager).toBeHidden();
        await expect(shortcut).toBeFocused();
        await page.addScriptTag({
            path: `${projectRoot}dist/kanade-source-editor.min.js`,
        });
        await expect(shortcut).toHaveCount(1);
        await page.evaluate(() => {
            document.getElementById('wpTextbox1')?.remove();
            (window as any).mw.hook('wikipage.content').fire(document.body);
        });
        await expect(page.locator('#kanade-quick-access')).toHaveCount(0);
    });
}

test('the Format shortcut preserves native input composition and works after composition ends', async ({
    page,
}) => {
    const settings = createDefaultFormatterSettings();
    await mountFormatter(page, { settings, open: false });
    const textarea = page.locator('#wpTextbox1');
    const shortcut = page.locator(
        '#kanade-quick-access [data-kanade-quick-access-action="source-editor"]',
    );
    await textarea.dispatchEvent('compositionstart');
    await shortcut.click();
    await expect(textarea).toHaveValue(initialSource);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await textarea.dispatchEvent('compositionend');
    await shortcut.focus();
    await page.keyboard.press('Enter');
    await expect(textarea).toHaveValue('== Heading ==\n\nText');
    await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('author-name conversion is opt-in and preserves names without a comma', async ({
    page,
}) => {
    const source =
        '<ref>{{cite book|title=One|author=Smith, Jane}}</ref>\n<ref>{{cite book|title=Two|author=Jane Smith}}</ref>';
    await mountFormatter(page, { source, wikiId: 'enwiki' });
    await page.getByRole('tab', { name: 'References', exact: true }).click();
    const conversion = page.getByRole('checkbox', {
        name: 'Split comma-separated author names',
        exact: true,
    });
    await expect(conversion).not.toBeChecked();
    await expect(conversion).toBeDisabled();
    await page
        .getByRole('checkbox', {
            name: 'Format citations with the article',
            exact: true,
        })
        .check();
    await conversion.check();
    await page
        .getByRole('button', { name: 'Save settings', exact: true })
        .click();
    expect(
        (await storedSettings(page))?.citationFormatting.convertAuthorNames,
    ).toBe(true);
    await expect(page.locator('#wpTextbox1')).toHaveValue(source);
    await page
        .getByRole('button', { name: 'Format page', exact: true })
        .click();
    await expect(page.locator('#wpTextbox1')).toHaveValue(
        /last\s*=\s*Smith\s*\|\s*first\s*=\s*Jane/u,
    );
    await expect(page.locator('#wpTextbox1')).toHaveValue(
        /author\s*=\s*Jane Smith/u,
    );
});

test('section edits name the formatting scope explicitly', async ({
    page,
}) => {
    await mountFormatter(page, { section: true });
    await page
        .getByRole('button', { name: 'Format section', exact: true })
        .click();
    await expect(page.locator('#wpTextbox1')).toHaveValue(
        '== Heading ==\n\nText',
    );
});

test('storage errors remain readable and formatting can continue without saving', async ({
    page,
}) => {
    await mountFormatter(page);
    await page.evaluate(() => {
        Storage.prototype.setItem = () => {
            throw new Error('Fixture storage unavailable');
        };
    });
    await page
        .getByRole('button', { name: 'Save settings', exact: true })
        .click();
    const message = page.getByRole('dialog').locator('.cdx-message--error');
    await expect(message).toContainText(
        'You can still apply them for this edit.',
    );
    await expect(message).toBeInViewport();
    expect(await nativeNotifications(page)).toEqual([]);
    const styles = await message.evaluate((element) => {
        const style = getComputedStyle(element);
        return { padding: style.paddingTop, border: style.borderTopWidth };
    });
    expect(styles).toEqual({ padding: '12px', border: '1px' });
    await expect(page.locator('#wpTextbox1')).toHaveValue(initialSource);
    await page
        .getByRole('button', { name: 'Format page', exact: true })
        .click();
    await expect(page.locator('#wpTextbox1')).toHaveValue(
        '== Heading ==\n\nText',
    );
});

test('pending redirect lookup locks the draft and announces progress', async ({
    page,
}) => {
    await mountFormatter(page, { source: '[[ Old ]]' });
    await page.evaluate(() => {
        (globalThis as any).mw.Api.prototype.get = () =>
            new Promise((resolve) => {
                (globalThis as any).__finishLookup = () =>
                    resolve({ query: { pages: [{ title: 'Old' }] } });
            });
    });
    await page
        .getByRole('checkbox', {
            name: 'Replace redirects with target page titles',
            exact: true,
        })
        .check();
    await page
        .getByRole('button', { name: 'Format page', exact: true })
        .click();
    await expect(
        page.getByRole('button', { name: 'Applying changes…', exact: true }),
    ).toBeDisabled();
    await expect(
        page.getByRole('button', { name: 'Save settings', exact: true }),
    ).toBeDisabled();
    await expect(
        page.getByRole('checkbox', {
            name: 'Replace redirects with target page titles',
            exact: true,
        }),
    ).toBeDisabled();
    await expect(page.getByRole('progressbar')).toHaveAccessibleName(
        'Applying changes…',
    );
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.locator('#wpTextbox1')).toHaveValue('[[ Old ]]');
    await page.evaluate(() => (globalThis as any).__finishLookup());
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('#wpTextbox1')).toHaveValue('[[Old]]');
});

test('a pending formatter lookup cannot overwrite newer native source', async ({
    page,
}) => {
    await mountFormatter(page, { source: '[[ Old ]]' });
    await page.evaluate(() => {
        (globalThis as any).mw.Api.prototype.get = () =>
            new Promise((resolve) => {
                (globalThis as any).__finishLookup = () =>
                    resolve({ query: { pages: [{ title: 'Old' }] } });
            });
    });
    await page
        .getByRole('checkbox', {
            name: 'Replace redirects with target page titles',
            exact: true,
        })
        .check();
    await page
        .getByRole('button', { name: 'Format page', exact: true })
        .click();
    await expect(
        page.getByRole('button', { name: 'Applying changes…', exact: true }),
    ).toBeDisabled();
    await page
        .locator('#wpTextbox1')
        .evaluate((textarea: HTMLTextAreaElement) => {
            textarea.value = 'newer source from another tool';
            textarea.dispatchEvent(new Event('input', { bubbles: true }));
        });
    await page.evaluate(() => (globalThis as any).__finishLookup());

    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Format page', exact: true }),
    ).toBeEnabled();
    await expect(page.locator('#wpTextbox1')).toHaveValue(
        'newer source from another tool',
    );
});

for (const [locale, saveLabel] of [
    ['en', 'Save settings'],
    ['zh-Hans', '保存设置'],
    ['zh-Hant', '儲存設定'],
    ['ja', japanese['dialog.saveSettings']],
    ['ru', russian['dialog.saveSettings']],
] as const) {
    test(`${locale} keeps content and actions usable at a narrow width`, async ({
        page,
    }) => {
        await page.setViewportSize({ width: 360, height: 740 });
        await mountFormatter(page, { locale });
        const dialog = page.getByRole('dialog');
        await expect(dialog).toHaveAttribute('lang', locale);
        for (const [index, name] of ['formatting', 'references'].entries()) {
            await page.getByRole('tab').nth(index).click();
            await expect(
                dialog
                    .getByRole('tabpanel')
                    .locator('fieldset, input, p, button')
                    .first(),
            ).toBeInViewport();
            const size = await dialog.evaluate((element) => ({
                width: element.clientWidth,
                scroll: element.scrollWidth,
            }));
            expect(size.scroll).toBeLessThanOrEqual(size.width + 1);
            expect(
                await dialog
                    .getByRole('tabpanel')
                    .locator('.cdx-field > .cdx-label')
                    .first()
                    .evaluate(
                        (label) => getComputedStyle(label).paddingBottom,
                    ),
            ).toBe('8px');
            const actions = dialog.locator('.cdx-dialog__footer button');
            await expect(actions).toHaveCount(4);
            await expect(actions.nth(0)).toHaveClass(
                /kanade-source-editor-dialog__primary/u,
            );
            await expect(actions.nth(1)).toHaveClass(
                /kanade-source-editor-dialog__save/u,
            );
            await expect(actions.nth(1)).toHaveAccessibleName(saveLabel);
            await expect(actions.nth(3)).toHaveClass(
                /kanade-source-editor-dialog__cancel/u,
            );
            for (const button of await actions.all()) {
                await expect(button).toBeInViewport();
            }
            await capture(page, `${name}-${locale}-mobile`);
        }
        await dialog
            .locator('.kanade-source-editor-dialog__more button')
            .click();
        await expect(page.getByRole('menu')).toBeInViewport();
        await expect(page.getByRole('menu').getByRole('option')).toHaveCount(
            1,
        );
        for (const item of await page
            .getByRole('menu')
            .getByRole('option')
            .all()) {
            await expect(item).toBeInViewport();
        }
        await capture(page, `menu-${locale}-mobile`);
    });
}

test('RTL layout keeps its reading direction and literal examples intact', async ({
    page,
}) => {
    await mountFormatter(page, { direction: 'rtl' });
    const dialog = page.getByRole('dialog');
    await dialog.locator('pre').scrollIntoViewIfNeeded();
    expect(
        await dialog.evaluate(
            (element) => getComputedStyle(element).direction,
        ),
    ).toBe('rtl');
    await expect(dialog.locator('pre')).toHaveAttribute('dir', 'ltr');
    await capture(page, 'templates-rtl');
});

for (const wikiId of ['enwiki', 'zhwiki', 'examplewiki']) {
    test(`${wikiId} offers HTML formatting and both width ratios while gating conversion rules`, async ({
        page,
    }) => {
        const settings = createDefaultFormatterSettings();
        settings.formatter.normalizeConversion = true;
        const conversionSource = '-{ zh-cn:简体;zh-tw:繁體 }-';
        const source =
            `${conversionSource}\n< ref     name=222      /    >\n` +
            '< ref     name=222   style="key1 : a; key2:b "       >123</ ref>';
        await mountFormatter(page, { wikiId, settings, source });
        await expect(
            page.getByRole('group', {
                name: 'Formatting options',
                exact: true,
            }),
        ).toBeVisible();
        const html = page.getByRole('checkbox', {
            name: 'Format HTML tags',
            exact: true,
        });
        await expect(html).not.toBeChecked();
        await html.check();
        const conversion = page.getByRole('checkbox', {
            name: 'Format language conversion rules',
            exact: true,
        });
        if (wikiId === 'zhwiki') {
            await expect(conversion).toBeChecked();
        } else {
            await expect(conversion).toHaveCount(0);
        }
        await page
            .getByRole('radio', { name: 'Align values', exact: true })
            .check();
        await page.getByRole('radio', { name: '3:5', exact: true }).check();
        await page.getByRole('radio', { name: '1:2', exact: true }).check();
        await page
            .getByRole('button', { name: 'Save settings', exact: true })
            .click();
        expect(
            (await storedSettings(page))?.formatter.characterWidthRatio,
        ).toBe('2:1');
        expect(
            (await storedSettings(page))?.formatter.normalizeConversion,
        ).toBe(wikiId === 'zhwiki');
        expect((await storedSettings(page))?.formatter.formatHtmlTags).toBe(
            true,
        );
        await page
            .getByRole('button', { name: 'Format page', exact: true })
            .click();
        const converted =
            wikiId === 'zhwiki'
                ? '-{zh-cn:简体; zh-tw:繁體;}-'
                : conversionSource;
        const expected =
            `${converted}\n<ref name="222" />\n` +
            '<ref name="222" style="key1: a; key2: b;">123</ref>';
        await expect(page.locator('#wpTextbox1')).toHaveValue(expected);
    });
}

async function chooseMore(page: Page, name: string): Promise<void> {
    await page
        .getByRole('button', { name: 'More options', exact: true })
        .click();
    await page
        .getByRole('menu')
        .getByRole('option', { name, exact: true })
        .click();
}

async function capture(page: Page, name: string): Promise<void> {
    for (const dialog of await page.getByRole('dialog').all()) {
        const body = dialog.locator('.cdx-dialog__body');
        const dimensions = await body.evaluate((element) => ({
            width: element.clientWidth,
            scrollWidth: element.scrollWidth,
        }));
        expect(
            dimensions.scrollWidth,
            `${name}: dialog body must not clip its form horizontally`,
        ).toBeLessThanOrEqual(dimensions.width + 1);
    }
    const dir = process.env.KANADE_SCREENSHOT_DIR;
    if (dir) {
        await mkdir(dir, { recursive: true });
        await page.evaluate(async () => {
            await new Promise<void>((resolve) =>
                requestAnimationFrame(() =>
                    requestAnimationFrame(() => resolve()),
                ),
            );
            await Promise.allSettled(
                document
                    .getAnimations()
                    .filter(
                        (animation) =>
                            animation.effect?.getTiming().iterations !==
                            Infinity,
                    )
                    .map((animation) => animation.finished),
            );
        });
        await page.screenshot({
            path: `${dir}/${name}.png`,
            animations: 'disabled',
        });
    }
}

async function expectCitationRowLayout(
    dialog: Locator,
    columns: boolean,
): Promise<void> {
    const rows = await dialog
        .locator('.kanade-source-editor-source-manager__parameter-row')
        .evaluateAll((elements) =>
            elements.map((row) => {
                const rect = (selector: string) => {
                    const bounds = row
                        .querySelector(selector)!
                        .getBoundingClientRect();
                    return {
                        left: bounds.left,
                        right: bounds.right,
                        top: bounds.top,
                        bottom: bounds.bottom,
                    };
                };
                return {
                    name: rect(
                        '.kanade-source-editor-source-manager__parameter-name',
                    ),
                    value: rect('textarea'),
                    actions: rect(
                        '.kanade-source-editor-source-manager__parameter-menu button',
                    ),
                    padding: getComputedStyle(row.querySelector('td')!)
                        .padding,
                    overflow: row.scrollWidth > row.clientWidth + 1,
                };
            }),
        );
    expect(rows.length).toBeGreaterThan(0);
    for (const { name, value, actions, padding, overflow } of rows) {
        expect(padding).toBe('12px');
        expect(overflow, 'Citation row stays within its available width').toBe(
            false,
        );
        if (columns) {
            expect(name.right).toBeLessThanOrEqual(value.left + 1);
            expect(value.right).toBeLessThanOrEqual(actions.left + 1);
        } else {
            expect(name.bottom).toBeLessThanOrEqual(value.top);
            expect(actions.bottom).toBeLessThanOrEqual(value.top);
        }
    }
}

async function storedSettings(page: Page): Promise<FormatterSettings | null> {
    return page.evaluate((key) => {
        const value = JSON.parse(localStorage.getItem(key) ?? 'null');
        return value?.schemaVersion === 1 ? value.settings : value;
    }, FORMATTER_SETTINGS_STORAGE_KEY);
}

async function nativeNotifications(page: Page): Promise<NativeNotification[]> {
    return page.evaluate(() => (globalThis as any).__notifications);
}

async function expectSuccessNotification(
    page: Page,
    key: string,
    message: string,
    count = 1,
): Promise<void> {
    await expect
        .poll(() => nativeNotifications(page))
        .toEqual(
            Array.from({ length: count }, () => ({
                message,
                options: {
                    autoHide: true,
                    autoHideSeconds: 'short',
                    tag: `source-editor:${key}`,
                    type: 'success',
                },
            })),
        );
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const announcement = dialog
        .locator('.cdx-dialog__body')
        .getByRole('status');
    await expect(announcement).toHaveText(message);
    await expect(announcement).toHaveAttribute('aria-live', 'polite');
    await expect(announcement).toHaveAttribute('aria-atomic', 'true');
    await expect(announcement).toHaveClass(
        /kanade-source-editor-dialog__sr-only/u,
    );
    expect(
        await announcement.evaluate(
            (element) =>
                element.closest('[inert], [aria-hidden="true"]') === null,
        ),
    ).toBe(true);
    await expect(
        dialog.locator(
            '.cdx-dialog__footer .kanade-source-editor-dialog__feedback',
        ),
    ).toHaveCount(0);
    await expect(page.locator('.mw-notification-area-overlay')).toBeEmpty();
}

async function mountFormatter(
    page: Page,
    options: {
        locale?: string;
        direction?: string;
        source?: string;
        pageSource?: string;
        section?: boolean;
        open?: boolean;
        platform?: string;
        wikiId?: string;
        contentLanguage?: string;
        settings?: FormatterSettings;
        codeMirror?: 'available' | 'starting';
    } = {},
): Promise<void> {
    // Every request is served locally; the fixture never contacts a wiki.
    await page.route('**/*', (route) =>
        route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
    );
    await page.goto('https://example.test/wiki/Sandbox?action=edit');
    if (options.settings) {
        await page.evaluate(
            ({ key, settings }) =>
                localStorage.setItem(
                    key,
                    JSON.stringify({ schemaVersion: 1, settings }),
                ),
            {
                key: FORMATTER_SETTINGS_STORAGE_KEY,
                settings: options.settings,
            },
        );
    }
    await page.setContent(
        '<form id="editform"><div id="p-cactions"></div><textarea id="wpTextbox1" name="wpTextbox1" aria-label="Wikitext editor"></textarea></form><div class="mw-notification-area-overlay" role="status"></div>',
    );
    await page.locator('#wpTextbox1').fill(options.source ?? initialSource);
    await page.addScriptTag({ content: runtime });
    await page.addStyleTag({
        path: fileURLToPath(
            import.meta.resolve('@wikimedia/codex/dist/codex.style-bidi.css'),
        ),
    });
    await page.addStyleTag({
        content:
            'body { font: 16px/1.6 sans-serif; margin: 24px; } #p-cactions { margin-bottom: 16px; }',
    });
    await page.evaluate(
        ({
            locale,
            direction,
            section,
            wikiId,
            contentLanguage,
            pageSource,
            platform,
        }) => {
            if (platform != null) {
                Object.defineProperty(navigator, 'platform', {
                    configurable: true,
                    value: platform,
                });
            }
            document.documentElement.lang = locale;
            document.documentElement.dir = direction;
            const settings: Record<string, unknown> = {
                wgAction: 'edit',
                wgPageContentModel: 'wikitext',
                wgUserLanguage: locale,
                wgDBname: wikiId,
                wgWikiID: wikiId,
                wgContentLanguage: contentLanguage,
                wgPageName: 'Sandbox',
                wgCurRevisionId: pageSource == null ? 0 : 123,
                wgNamespaceNumber: 0,
                wgTitle: 'Sandbox',
                wgSection: section ? '1' : undefined,
            };
            if (section) {
                const field = document.createElement('input');
                field.name = 'wpSection';
                field.value = '1';
                document.getElementById('editform')?.append(field);
            }
            type HookCallback = (...args: unknown[]) => void;
            const hooks = new Map<string, Set<HookCallback>>();
            function hook(name: string) {
                const callbacks = hooks.get(name) ?? new Set<HookCallback>();
                hooks.set(name, callbacks);
                const owner = {
                    add(callback: HookCallback) {
                        callbacks.add(callback);
                        return owner;
                    },
                    remove(callback: HookCallback) {
                        callbacks.delete(callback);
                        return owner;
                    },
                    fire(...args: unknown[]) {
                        for (const callback of callbacks) callback(...args);
                        return owner;
                    },
                };
                return owner;
            }
            const notifications: NativeNotification[] = [];
            (globalThis as any).__notifications = notifications;
            (globalThis as any).mw = {
                Api: class {
                    async get(parameters: Record<string, unknown>) {
                        if (parameters.action === 'templatedata') {
                            return { pages: {} };
                        }
                        if (
                            parameters.prop === 'revisions' &&
                            pageSource != null
                        ) {
                            return {
                                query: {
                                    pages: [
                                        {
                                            revisions: [
                                                {
                                                    slots: {
                                                        main: {
                                                            content:
                                                                pageSource,
                                                        },
                                                    },
                                                },
                                            ],
                                        },
                                    ],
                                },
                            };
                        }
                        if (parameters.meta === 'siteinfo')
                            return {
                                query: {
                                    namespaces: {},
                                    namespacealiases: [],
                                    magicwords: [],
                                    functionhooks: [],
                                    variables: [],
                                },
                            };
                        throw new Error(
                            'Unexpected API request in offline formatter fixture',
                        );
                    }
                },
                config: { get: (key: string) => settings[key] },
                hook,
                loader: {
                    using: async () => (name: string) =>
                        name === 'vue'
                            ? (globalThis as any).SourceEditorTestUI.vue
                            : (globalThis as any).SourceEditorTestUI.codex,
                },
                notify(
                    message: string,
                    options: MediaWikiNotificationOptions,
                ) {
                    notifications.push({ message, options });
                },
                util: {
                    addCSS(css: string) {
                        const style = document.createElement('style');
                        style.textContent = css;
                        document.head.append(style);
                        return { ownerNode: style };
                    },
                    addPortletLink(
                        portlet: string,
                        href: string,
                        text: string,
                        id: string,
                        tooltip: string,
                    ) {
                        const parent = document.getElementById(portlet);
                        if (parent == null) return null;
                        const item = document.createElement('li');
                        item.id = id;
                        item.className = 'skin-portlet-item';
                        const link = document.createElement('a');
                        link.className = 'skin-portlet-link';
                        link.href = href;
                        link.title = tooltip;
                        const label = document.createElement('span');
                        label.className = 'skin-portlet-label';
                        label.textContent = text;
                        link.append(label);
                        item.append(link);
                        parent.append(item);
                        return item;
                    },
                    getUrl: (title: string) => `/wiki/${title}`,
                    wikiScript: () => '/w/api.php',
                },
            };
            (globalThis as any).sourceEditorConfig = {};
        },
        {
            locale: options.locale ?? 'en',
            direction: options.direction ?? 'ltr',
            section: options.section ?? false,
            wikiId: options.wikiId ?? 'examplewiki',
            contentLanguage:
                options.contentLanguage ??
                (options.wikiId === 'zhwiki' ? 'zh' : 'en'),
            pageSource: options.pageSource,
            platform: options.platform,
        },
    );
    if (options.codeMirror)
        await configureCodeMirror(page, options.codeMirror);
    await page.addScriptTag({
        content: await readFile(
            `${projectRoot}dist/kanade-source-editor.min.js`,
            'utf8',
        ),
    });
    await page.evaluate(async () => {
        await (window as any)[Symbol.for('kanade.source-editor.startup')];
    });
    if (!options.codeMirror)
        await expect(page.locator('#wpTextbox1')).toBeVisible();
    if (options.open !== false) {
        await page.locator('#kanade-source-editor-panel a').click();
        await expect(page.getByRole('dialog')).toBeVisible();
    }
}
