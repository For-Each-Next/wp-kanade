import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';
import { mountPage } from './offline-page';

export const initialSource = '==Heading==\nText   ';

interface WikiOptions {
    host: string;
    wikiId: string;
    action?: 'edit' | 'view';
    articleId?: number;
    holdResources?: boolean;
    delayedMediaWiki?: boolean;
    includeInterface?: boolean;
    path?: string;
    protocol?: 'http' | 'https';
    query?: string;
    canonical?: string;
    articleHtml?: string;
    config?: Record<string, unknown>;
}

export async function snapshot(page: Page) {
    return page.evaluate(() => {
        const state = (globalThis as any).__independent;
        return {
            loads: state.loads,
            hooks: Object.fromEntries(
                Object.entries(state.hooks).map(([name, listeners]) => [
                    name,
                    (listeners as unknown[]).length,
                ]),
            ),
            portletMounts: state.portletMounts,
            reads: state.reads,
            writes: state.writes,
            copied: state.copied,
            starts: {
                sourceEditor:
                    (window as any)[
                        Symbol.for('kanade.source-editor.startup')
                    ] != null,
                revCopy:
                    (window as any)[Symbol.for('kanade.rev-copy.startup')] !=
                    null,
            },
        };
    });
}

export async function mountWiki(page: Page, options: WikiOptions) {
    const url = new URL(
        options.path ?? '/wiki/Example_game',
        `${options.protocol ?? 'https'}://${options.host}`,
    );
    url.search = options.query ?? '';
    await mountPage(
        page,
        url.href,
        `
        <meta name="generator" content="MediaWiki 1.48">
        ${options.canonical ? `<link rel="canonical" href="${options.canonical}">` : ''}
        <main id="content">
            <h1 id="firstHeading">Example game</h1>
            <nav id="p-cactions"></nav><nav id="p-views"></nav><nav id="p-tb"></nav>
            <div id="mw-content-text"><div class="mw-parser-output">
                ${options.articleHtml ?? '<h2 id="Gameplay">Gameplay</h2><p>Offline article content.</p>'}
            </div></div>
            <form id="editform"><textarea id="wpTextbox1" name="wpTextbox1" aria-label="Wikitext editor">${initialSource}</textarea></form>
            <div id="notifications" role="status"></div>
        </main>
    `,
    );
    if (options.includeInterface !== false) {
        await page.addStyleTag({
            path: fileURLToPath(
                import.meta.resolve('@wikimedia/codex/dist/codex.style.css'),
            ),
        });
        await page.addScriptTag({
            path: fileURLToPath(
                import.meta.resolve('vue/dist/vue.global.prod.js'),
            ),
        });
        await page.addScriptTag({
            path: fileURLToPath(
                import.meta.resolve('@wikimedia/codex/dist/codex.umd.cjs'),
            ),
        });
    }
    await page.evaluate(installHostBoundary, options);
}

function installHostBoundary(options: WikiOptions): void {
    const globals = globalThis as any;
    const state = {
        copied: [] as string[],
        loads: [] as string[][],
        hooks: {} as Record<string, unknown[]>,
        portletMounts: [] as string[],
        reads: [] as Record<string, unknown>[],
        writes: [] as Record<string, unknown>[],
        releaseResources: () => {},
    };
    const values: Record<string, unknown> = {
        wgAction: options.action ?? 'view',
        wgArticleId: options.articleId ?? (options.action === 'edit' ? 0 : 1),
        wgDBname: options.wikiId,
        wgWikiID: options.wikiId,
        wgCurRevisionId: 0,
        wgRevisionId: 123,
        wgContentLanguage: 'en',
        wgServerName: options.host,
        wgNamespaceNumber: 0,
        wgNamespaceIds: { draft: 118 },
        wgPageName: 'Example game',
        wgPageContentModel: 'wikitext',
        wgTitle: 'Example game',
        wgUserLanguage: 'en',
        wgUserName: 'Fixture editor',
        ...options.config,
    };
    class Api {
        async get(params: Record<string, unknown>) {
            state.reads.push(params);
            if (params.revids != null) {
                return {
                    query: {
                        pages: [
                            {
                                title: 'Example game',
                                revisions: [
                                    {
                                        revid: 123,
                                        timestamp: '2026-07-01T12:00:00Z',
                                    },
                                ],
                            },
                        ],
                    },
                };
            }
            if (params.meta === 'siteinfo') {
                return {
                    query: {
                        namespaces: {},
                        namespacealiases: [],
                        magicwords: [],
                        functionhooks: [],
                        variables: [],
                    },
                };
            }
            if (params.action === 'templatedata') {
                return { pages: {} };
            }
            throw new Error(
                `Unexpected offline API get: ${JSON.stringify(params)}`,
            );
        }
        async post(params: Record<string, unknown>) {
            if (params.action === 'parse')
                return { parse: { text: '<p>Offline article preview.</p>' } };
            throw new Error('Unexpected offline API post');
        }
        async postWithToken(_token: string, params: Record<string, unknown>) {
            state.writes.push(params);
            throw new Error(
                'Live writes are disabled for the independent-installation fixture',
            );
        }
    }
    const loaded = options.holdResources
        ? new Promise<void>((resolve) => {
              state.releaseResources = resolve;
          })
        : Promise.resolve();
    const mediaWiki = {
        Api,
        ForeignApi: Api,
        Title: {
            newFromText(title: string) {
                return {
                    getNamespaceId: () => values['wgNamespaceNumber'],
                    getMainText: () => title.slice(title.indexOf(':') + 1),
                };
            },
        },
        config: { get: (key: string) => values[key] },
        loader: {
            using(modules: string | string[]) {
                state.loads.push(Array.isArray(modules) ? modules : [modules]);
                return loaded.then(() => (name: string) => {
                    if (name === 'vue') {
                        return {
                            ...globals.Vue,
                            createMwApp: globals.Vue.createApp,
                        };
                    }
                    if (name === '@wikimedia/codex') return globals.codex;
                    throw new Error(`Unexpected module: ${name}`);
                });
            },
        },
        hook(name: string) {
            const listeners = (state.hooks[name] ??= []);
            return {
                add(listener: unknown) {
                    listeners.push(listener);
                    return this;
                },
                remove(listener: unknown) {
                    const index = listeners.indexOf(listener);
                    if (index >= 0) listeners.splice(index, 1);
                    return this;
                },
            };
        },
        notify(message: string) {
            document.getElementById('notifications')!.textContent = message;
        },
        util: {
            addPortletLink(
                portlet: string,
                href: string,
                text: string,
                id: string,
            ) {
                const link = document.createElement('a');
                link.href = href;
                link.textContent = text;
                const item = document.createElement('li');
                item.id = id;
                item.append(link);
                document.getElementById(portlet)!.append(item);
                state.portletMounts.push(id);
                return item;
            },
            getUrl(title: string, parameters: Record<string, string> = {}) {
                const url = new URL(
                    `/wiki/${encodeURIComponent(title)}`,
                    location.origin,
                );
                for (const [key, value] of Object.entries(parameters))
                    url.searchParams.set(key, value);
                return url.href;
            },
            wikiScript: () => '/w/api.php',
            addCSS(css: string) {
                const style = document.createElement('style');
                style.textContent = css;
                document.head.append(style);
                return { ownerNode: style };
            },
        },
    };
    Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
            async writeText(text: string) {
                state.copied.push(text);
            },
        },
    });
    globals.RLQ = {
        push(callback: () => void) {
            callback();
        },
    };
    globals.sourceEditorConfig = {};
    globals.__independent = { ...state, mediaWiki };
    if (!options.delayedMediaWiki) globals.mw = mediaWiki;
}
