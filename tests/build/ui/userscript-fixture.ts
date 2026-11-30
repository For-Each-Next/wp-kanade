import type { Page } from '@playwright/test';

type ManagerOptions = {
    isolated?: boolean;
    addElement?: 'missing' | 'refused' | 'blocked';
    omitRequest?: boolean;
    sourceTable?: string;
    showUnknown?: boolean;
};

type Request = {
    method: string;
    url: string;
    anonymous: boolean;
    onload(response: {
        status: number;
        finalUrl: string;
        responseText: string;
    }): void;
};

type Report = {
    unsafeWindowReads: number;
    addElementCalls: number;
    reads: string[];
    writes: { key: string; value: unknown }[];
    styles: number;
    commands: string[];
    requests: Omit<Request, 'onload'>[];
};

type Manager = { report: Report; commands: Map<string, () => void> };
type FixtureWindow = typeof globalThis & { __managers?: Manager[] };

/** Run the generated script with private manager bindings and an optional separate JS realm. */
export async function runUserscript(
    page: Page,
    source: string,
    options: ManagerOptions = {},
) {
    const canAddElement = /^\/\/ @grant +GM_addElement$/mu.test(source);
    await page.evaluate(
        ({ source, options, canAddElement }) => {
            const host = globalThis as FixtureWindow;
            const report: Report = {
                unsafeWindowReads: 0,
                addElementCalls: 0,
                reads: [],
                writes: [],
                styles: 0,
                commands: [],
                requests: [],
            };
            const commands = new Map<string, () => void>();
            (host.__managers ??= []).push({ report, commands });
            const storage = new Map<string, unknown>([
                [
                    'wpvg-source-settings-v1',
                    { showUnknown: options.showUnknown },
                ],
            ]);
            const frame = options.isolated
                ? document.createElement('iframe')
                : null;
            if (frame) {
                frame.hidden = true;
                document.body.append(frame);
            }
            const realm = (frame?.contentWindow ??
                window) as unknown as typeof globalThis;
            const bindings = {
                window,
                document,
                get unsafeWindow() {
                    report.unsafeWindowReads++;
                    return window;
                },
                GM_addElement:
                    canAddElement && options.addElement !== 'missing'
                        ? (
                              tagName: string,
                              attributes: { textContent: string },
                          ) => {
                              report.addElementCalls++;
                              if (options.addElement === 'refused')
                                  return null;
                              const element = document.createElement(tagName);
                              if (options.addElement === 'blocked') {
                                  element.setAttribute(
                                      'type',
                                      'application/json',
                                  );
                              }
                              element.textContent = attributes.textContent;
                              document.head.append(element);
                              return element;
                          }
                        : undefined,
                GM_getValue(key: string) {
                    report.reads.push(key);
                    return storage.get(key);
                },
                GM_setValue(key: string, value: unknown) {
                    report.writes.push({ key, value });
                    storage.set(key, value);
                },
                GM_addStyle(css: string) {
                    report.styles++;
                    const style = document.createElement('style');
                    style.textContent = css;
                    document.head.append(style);
                },
                GM_registerMenuCommand(title: string, callback: () => void) {
                    report.commands.push(title);
                    commands.set(title, callback);
                },
                GM_xmlhttpRequest: options.omitRequest
                    ? undefined
                    : ({ method, url, anonymous, onload }: Request) => {
                          report.requests.push({ method, url, anonymous });
                          onload({
                              status: 200,
                              finalUrl: url,
                              responseText: JSON.stringify({
                                  parse: {
                                      text: options.sourceTable ?? '',
                                      revid: 628,
                                  },
                              }),
                          });
                      },
            };
            // The manager bindings must stay invisible to regular page scripts.
            // Use the frame's constructor to exercise actual Array/Function realm identity.
            new realm.Function('bindings', `with (bindings) {\n${source}\n}`)(
                bindings,
            );
        },
        { source, options, canAddElement },
    );
}

export function managerReports(page: Page) {
    return page.evaluate(() =>
        ((globalThis as FixtureWindow).__managers ?? []).map(
            ({ report }) => report,
        ),
    );
}

export async function runMenuCommand(
    page: Page,
    install: number,
    title: string,
) {
    await page.evaluate(
        ({ install, title }) => {
            (globalThis as FixtureWindow).__managers![install].commands.get(
                title,
            )!();
        },
        { install, title },
    );
}
