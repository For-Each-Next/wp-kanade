# Development and releases

Use Node.js 26 and npm 11 or newer. Run script-specific commands in the owning
`wp-kanade-<id>` checkout. Kanade tests the assembled distribution with
offline wiki and userscript manager fixtures.

| Command                 | Purpose                                                            |
| ----------------------- | ------------------------------------------------------------------ |
| `npm run verify:source` | Check dependencies, formatting, lint, types, docs, and unit tests. |
| `npm run verify`        | Run source checks, assembly, artifact checks, and browser tests.   |
| `npm run build`         | Assemble the distribution in `dist/`.                              |
| `npm run check:dist`    | Compare the output with the plan, verified inputs, and checksums.  |
| `npm run test:ui`       | Build the distribution and run the offline Playwright scenarios.   |
| `npm run check:docs`    | Check Markdown links and the screenshot inventories.               |

## Change a workflow

The script repository owns Vue templates, host integration, fixtures, and
tool-specific rules. Keep tool `index.ts` exports pure and follow the
[dependency rules](architecture.md#dependency-direction) and
[runtime identities](architecture.md#runtime-identity).

Start with the [Kanade script template][wp-tool-template]. Register the
script and its artifact contract in the WP repository catalog.
Declare entrypoints, hosts, assets, and notices in the owning repository's
`tool.mjs`. Add its public usage guide to Kanade.
[WP tool design guide][wp-tool-design]

## Build and verify distributions

Each script pins the Kanade library to a full Git commit. Rolldown bundles the
browser entrypoints, and esbuild minifies the compact format. Vue, Codex, and
CodeMirror use MediaWiki ResourceLoader modules.

Kanade can install the pinned library from a sibling checkout. A standalone
checkout uses `vendor/kanade-library.tar.gz` and verifies its Git revision and
SHA-256 against `kanade-library.json` before extraction.

When updating the library pin, regenerate the archive from the selected commit
and record its SHA-256 in `archiveSha256`. Commit the pin and archive together.
Run these commands from Kanade after updating the revision in the pin file.

```sh
revision=$(node --print 'require("./kanade-library.json").revision')
git -C ../wp-kanade-library archive --format=tar.gz \
    --output="$PWD/vendor/kanade-library.tar.gz" "$revision" \
    src scripts tests/library/support
shasum -a 256 vendor/kanade-library.tar.gz
```

Use [WP's workspace workflow][wp-release] to build script artifacts and
assemble Kanade. To assemble with an existing set of verified outputs, install
Kanade's locked dependencies and set both inputs when running the integration
commands.

```sh
npm ci
npx playwright install chromium
KANADE_RELEASE_PLAN=/path/to/release-plan.json \
KANADE_ARTIFACTS=/path/to/build-receipts \
npm run verify
```

A release build requires the exact clean Kanade checkout declared in the
plan. A workspace development plan produces an index and manifest marked
`development`.

Each script entry in the plan identifies its repository, full commit and tree,
script ID, and reserved artifact basename. Kanade uses the integration member's
dependency order to assemble the selected scripts. Under the artifact root,
each script member has a `dist/` directory and `build-receipt.json`. The
receipt records the source revision, version, and SHA-256 digest and length of
every file. Kanade checks the receipt against the plan, verifies the inventory
and digests, and copies the standalone installation pair from each verified
output. The script's checked `kanade-handoff.json` supplies metadata and
compiled wiki and document startup programs for the aggregate. The aggregate
uses its pinned library for the page handoff and host selection.

| Artifact                      | Install or build contract                                                  |
| ----------------------------- | -------------------------------------------------------------------------- |
| `kanade.user.js`              | Self-contained userscript with permissions for wiki and review sites.      |
| `kanade.min.js`               | Minified, self-contained native wiki script and manager install.           |
| `<basename>.user.js`          | Standalone installation and update entry point.                            |
| `<basename>.min.js`           | Standalone native wiki script. Both Source Labels formats use the manager. |
| `script-index.json`           | Script identities, host scope, and current and versioned install URLs.     |
| `kanade-release.json`         | Source revisions, dependency pins, and hashes for inputs and outputs.      |
| `manifest.json`, `SHA256SUMS` | Inventory and integrity for every release asset, including the index.      |

The distribution also serves `kanade-standalone.user.js` and
`kanade-wpvg-assessor.user.js` for their existing manager identities, plus
`kanade-wpvg-assessor.min.js` for native wiki loading. Each uses the same compiled
tool as its canonical counterpart. [Installation guide](../README.md#install-and-use)

Both aggregate builds use the same host, frame, and URL selection rules. A
native or page-world manager load calls the wiki program directly. An isolated
manager load uses `GM_addElement` to start the program in the page world
with the selected tools. The tools own their startup guards. PetScan and
review-site startup use the document and run separately from the wiki
program. Browser tests exercise both realms and duplicate installs.
[Tampermonkey sandbox][tampermonkey-sandbox] ·
[Tampermonkey script elements][tampermonkey-add-element]

## Publish a version

WP selects the immutable sources and publishes the release set. Kanade uses
the workspace's UTC version `YYYY.MDD.N` in packages, userscripts, and release
metadata. Verify versioned downloads before advancing the latest release.
[WP release workflow][wp-release]

## Maintain documentation and screenshots

Record storage keys and recovery details in the
[data inventory](maintenance.md#data-and-storage-inventory).

For maintained image galleries, use the built script with native host modules
for read-only captures. Keep the source repositories beside Kanade with
the selected commits available, so the capture recipes read the translators'
labels from the same source used to assemble the release. Record the page revisions, attribution, language,
dimensions, and hashes in the inventory and capture ledger. Keep verification
captures outside the galleries.

[tampermonkey-add-element]: https://www.tampermonkey.net/documentation.php?q=GM_addElement
[tampermonkey-sandbox]: https://www.tampermonkey.net/documentation.php?q=sandbox
[wp-release]: https://github.com/For-Each-Next/wp/blob/trunk/docs/workflows.md#prepare-and-publish-a-release
[wp-tool-design]: https://github.com/For-Each-Next/wp/blob/trunk/docs/tool-design.md
[wp-tool-template]: https://github.com/For-Each-Next/wp/tree/trunk/tools/templates/kanade-script
