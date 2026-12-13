/**
 * @file tests/library/i18n.test.ts
 * Purpose: Tests shared locale resolution and named interpolation.
 *
 * Table of contents:
 * 1. Imports
 * 2. Constants and state
 * 3. Test scenarios
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import {
    createI18n,
    resolveLocale,
    wikiInterfaceLocale,
} from '../../src/library/i18n/messages.ts';

test('resolves exact, Chinese variant, base, and English locales', () => {
    const locales = ['en', 'fr', 'zh-Hans', 'zh-Hant'];

    assert.equal(resolveLocale('FR', locales), 'fr');
    assert.equal(resolveLocale('zh_CN', locales), 'zh-Hans');
    assert.equal(resolveLocale('zh-TW', locales), 'zh-Hant');
    assert.equal(resolveLocale('fr-CA', locales), 'fr');
    assert.equal(resolveLocale('de', locales), 'en');
    assert.equal(resolveLocale('zh-Hant-TW', locales), 'en');
    assert.equal(resolveLocale('zh-unknown', locales), 'en');
    assert.equal(resolveLocale('de', ['fr']), 'fr');
    assert.equal(resolveLocale('de', []), 'en');
});

test('formats named values in the selected catalog', () => {
    const i18n = createI18n(
        { greeting: 'Hello, {name}.' },
        { fr: { greeting: 'Bonjour, {name}.' } },
        'fr-CA',
    );

    assert.equal(i18n.interfaceLocale, 'fr');
    assert.equal(i18n.msg('greeting', { name: 'Editor' }), 'Bonjour, Editor.');
    assert.equal(i18n.msg('greeting'), 'Bonjour, {name}.');
});

test('translations resolve MediaWiki variants and retain plain-text interpolation', () => {
    const english = { greeting: 'Hello {name}', fallback: '{count} items' };
    const translations = {
        'zh-Hans': { greeting: '你好 {name}', fallback: '' },
        'zh-Hant': { greeting: '您好 {name}', fallback: '' },
    };
    for (const locale of ['zh', 'zh_CN', 'zh-sg', 'zh-Hans']) {
        assert.equal(
            createI18n(english, translations, locale).interfaceLocale,
            'zh-Hans',
        );
    }
    for (const locale of ['zh-tw', 'zh_HK', 'zh-Hant']) {
        assert.equal(
            createI18n(english, translations, locale).interfaceLocale,
            'zh-Hant',
        );
    }
    const translate = createI18n(english, translations, 'zh-hant');
    assert.equal(
        translate.msg('greeting', { name: '<script>{count}</script>' }),
        '您好 <script>{count}</script>',
    );
    assert.equal(translate.msg('fallback', { count: 0 }), '0 items');
    assert.equal(translate.msg('fallback'), '{count} items');
    assert.equal(
        createI18n(english, translations, 'fr').msg('greeting'),
        'Hello {name}',
    );
});

test('the three-language wiki catalogs use the variant for generic Chinese', () => {
    for (const language of ['zh-tw', 'zh_HK', 'zh-hant-TW', 'zh-mo']) {
        assert.equal(wikiInterfaceLocale(language, 'zh-cn'), 'zh-Hant');
    }
    for (const language of ['zh-hans', 'zh_CN', 'zh-sg', 'zh-my']) {
        assert.equal(wikiInterfaceLocale(language, 'zh-tw'), 'zh-Hans');
    }
    assert.equal(wikiInterfaceLocale('zh', 'zh_TW'), 'zh-Hant');
    assert.equal(wikiInterfaceLocale('ZH', undefined), 'zh-Hans');
    assert.equal(wikiInterfaceLocale('en-gb', 'zh-tw'), 'en');
    assert.equal(wikiInterfaceLocale(undefined, 'zh-tw'), 'en');
});
