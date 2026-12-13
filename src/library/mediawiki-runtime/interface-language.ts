/**
 * @file src/library/mediawiki-runtime/interface-language.ts
 * Purpose: Read the MediaWiki user's interface language.
 * Contents: Host preference lookup and English fallback.
 */

export function getMediaWikiInterfaceLanguage(): string {
    return typeof mw === 'undefined'
        ? 'en'
        : String(mw.config.get('wgUserLanguage') || 'en');
}
