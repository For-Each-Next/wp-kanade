# Development and releases

Use Node.js 26 and npm 11 or newer. Kanade builds all installation formats
from this checkout and tests them with offline wiki and userscript manager
fixtures.

## Verify a checkout

Install the locked dependencies and Playwright Chromium, then run the
complete verification suite from Kanade.

```sh
npm ci
npx playwright install chromium
npm run verify
```

GitHub CI installs Playwright Chromium and its Linux dependencies before
running the same verification suite.

| Command                 | Purpose                                                                               |
| ----------------------- | ------------------------------------------------------------------------------------- |
| `npm run verify:source` | Check dependencies, docs, formatting, lint, types, unused code, and unit tests.       |
| `npm run verify`        | Run source checks, build the distribution, and verify artifacts and browser behavior. |
| `npm run build`         | Build the distribution in `dist/`.                                                    |
| `npm run check:dist`    | Verify the built artifact inventory, metadata, and checksums.                         |
| `npm run test:ui`       | Build the distribution and run the offline Playwright scenarios.                      |
| `npm run check:docs`    | Check local Markdown link targets and the screenshot inventories.                     |

## Change a workflow

Each tool owns its Vue templates, host integration, fixtures, and domain
rules. Keep tool `index.ts` exports pure and follow the
[dependency rules](architecture.md#dependency-direction) and
[runtime identities](architecture.md#runtime-identity).

Place new runtime code under `src/<id>/` and fixtures under `tests/<id>/`.
Declare startup roles, hosts, assets, and notices in `tools/<id>.mjs`, then
add the metadata to the [tool registry](../tools/registry.mjs). Add a public
guide under `docs/<id>/` and cover the standalone and aggregate
entrypoints in the browser tests. [WP tool design guide][wp-tool-design]

## Build and verify distributions

Rolldown bundles the browser entrypoints from this checkout. esbuild
minifies the compact format. Vue, Codex, and CodeMirror use MediaWiki
ResourceLoader modules. The build uses the tool metadata and the shared
browser startup library for both standalone and aggregate installations.

| Artifact                      | Install or build contract                                                  |
| ----------------------------- | -------------------------------------------------------------------------- |
| `kanade.user.js`              | Self-contained userscript with permissions for wiki and review sites.      |
| `kanade.min.js`               | Minified, self-contained native wiki script and manager install.           |
| `<basename>.user.js`          | Standalone installation and update entry point.                            |
| `<basename>.min.js`           | Standalone native wiki script. Both Source Labels formats use the manager. |
| `script-index.json`           | Script identities, host scope, and current and versioned install URLs.     |
| `kanade-release.json`         | Version, tag, and Git revision and tree of the Kanade checkout.            |
| `manifest.json`, `SHA256SUMS` | Inventory and integrity for every release asset, including the index.      |

Compatibility downloads preserve the manager identities of
`kanade-standalone.user.js` and `kanade-wpvg-assessor.user.js`, and support
native wiki loading through `kanade-wpvg-assessor.min.js`. Each uses the same
compiled tool as its canonical counterpart. [Installation guide](../README.md#install-and-use)

Both aggregate builds use the same host, frame, and URL selection rules. A
native or page-world manager load calls the wiki program directly. An isolated
manager load uses `GM_addElement` to start the program in the page world
with the selected tools. The tools own their startup guards. PetScan and
review-site startup use the document and run separately from the wiki
program. Browser tests exercise both realms and duplicate installs.
[Tampermonkey sandbox][tampermonkey-sandbox] ·
[Tampermonkey script elements][tampermonkey-add-element]

## Publish a version

WP publishes the release set from selected clean checkouts. Kanade uses the
workspace's UTC version `YYYY.MDD.N` in packages, userscripts, and release
metadata. WP verifies the release record, distribution manifest, and build
receipt against the selected Kanade source. [WP release workflow][wp-release]

## Maintain documentation and screenshots

Record storage keys and recovery details in the
[data inventory](maintenance.md#data-and-storage-inventory).

For maintained image galleries, use the built script with native host modules
for read-only captures. Install Playwright Chromium and build `dist/` from
the same checkout where you run the recipe. The recipes read labels from
`src/` and block wiki write requests. Record page revisions, attribution,
language, dimensions, and hashes in the inventory and capture ledger.

[tampermonkey-add-element]: https://www.tampermonkey.net/documentation.php?q=GM_addElement
[tampermonkey-sandbox]: https://www.tampermonkey.net/documentation.php?q=sandbox
[wp-release]: https://github.com/For-Each-Next/wp/blob/trunk/docs/workflows.md#prepare-and-publish-a-release
[wp-tool-design]: https://github.com/For-Each-Next/wp/blob/trunk/docs/tool-design.md
