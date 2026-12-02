---
name: kanade-create-tool
description: Create a new standalone Kanade tool for Wikimedia or game review sites. Scaffold its script repository, register its artifacts in WP, and verify it in the Kanade collection.
---

# Create a Kanade tool

Work from the WP workspace. The new `wp-kanade-<id>` repository owns the
operation, startup, and tests. WP owns `repositories.json`. Kanade owns the
public guides, downloads, and aggregate startup checks.
[Kanade ownership](../../../docs/architecture.md#tools-and-ownership)

## Define and scaffold the tool

- Read the WP and Kanade `AGENTS.md` files, the WP tool design guide, and
  Kanade's UI guidelines. Define the entry point, eligible hosts, pages, frames
  and accounts, accepted inputs, result, and data changes. Identify where
  validation and failure feedback belong.
  [WP tool design][tool-design] · [Kanade UI guidelines](../../../docs/ui-guidelines.md)
- Choose a script ID and artifact basename using lowercase letters, digits,
  and hyphens. Check the catalog and Kanade's existing download names. Run
  `npm ci` in WP using Node.js 26 or newer and npm 11 or newer. If the library
  checkout is missing, run
  `npm run workspace -- bootstrap --target wp-kanade-library`. With WP and
  the library at fetchable commits with matching release versions, run
  `node tools/templates/kanade-script/scaffold.mjs <id>` from WP. The scaffold
  reads both `HEAD` commits to set the dependency pins.
  [Script template][template]
- Initialize `wp-kanade-<id>` as an independent Git checkout and set its
  `origin` to the GitHub URL for the catalog entry. Read its generated
  `AGENTS.md`. Document the contract in the script repository before
  implementing the tool. Create its lockfile with
  `npm install --package-lock-only --ignore-scripts`, then run `npm ci` there.

## Implement the standalone script

- Replace the scaffold's example behavior and metadata. In `tool.mjs`, declare
  the installer identity, host matches, frame policy, startup roles, manager
  grants and connection hosts, bundled assets, and notices as applicable.
  Keep route and account eligibility in the script. Use the pinned library's
  selection and startup helpers so `kanade-allow` and `kanade-disallow` apply
  and overlapping standalone and aggregate installs mount once.
  [Runtime identity](../../../docs/architecture.md#runtime-identity)
- Validate external data at the owning boundary and keep pure rules separate
  from browser and network effects. Use MediaWiki's ResourceLoader modules
  for wiki dialogs. Follow the interface language guide for new localized
  tools (`en`, `zh-Hans`, `zh-Hant`). Keep host editors and drafts intact and
  require an explicit apply or save action for edits.
  [Dependency direction](../../../docs/architecture.md#dependency-direction) ·
  [Interface language](../../../docs/ui-guidelines.md#interface-language)
- Use local fixtures to test eligible and ineligible pages, boundary failures,
  stale results, and the user operation as applicable. For browser tests,
  follow the template's Playwright, catalog, and CI settings and install
  Chromium with `npx playwright install chromium`. Run `npm run verify` in the
  script checkout. The build supplies `<basename>.user.js`,
  `<basename>.min.js`, and `kanade-handoff.json` in `dist/`.

## Register and verify integration

- Add one `kind: script` entry to WP's catalog with `build: build`, dependencies
  on `wp` and `wp-kanade-library`, and an `artifact.id` and `artifact.basename`
  matching `tool.mjs`. Kanade discovers the script through its catalog role.
  [Workspace catalog][catalog]
- Add `docs/<id>/README.md` in Kanade and update its public tool table and
  architecture registry. Document the supported install modes, operation, and
  stable download names. Update the storage inventory or notices when the tool
  introduces persistent data or incorporates third-party material.
  [Public tool table](../../../README.md#tools) ·
  [Storage inventory](../../../docs/maintenance.md#data-and-storage-inventory) ·
  [Third-party notices](../../../THIRD-PARTY-NOTICES.md)
- Extend Kanade's offline fixtures to verify install and update metadata and
  each supported native wiki and manager startup path. Cover overlapping
  standalone and aggregate installations. From WP, bootstrap any missing
  checkouts with `npm run workspace -- bootstrap --target wp-kanade` and
  install locked dependencies and Chromium with
  `npm run workspace -- install --target wp-kanade` as needed. Then run
  `npm run workspace -- validate --target wp-kanade` to assemble and test
  Kanade from clean, committed script checkouts at the catalog version. Run
  `npm run verify:source` in Kanade while preparing inputs for the full run.
  Follow WP's coordinated release workflow when publication is requested.
  [Distribution verification](../../../docs/development.md#build-and-verify-distributions) ·
  [WP engineering workflows][workflows]

[catalog]: https://github.com/For-Each-Next/wp/blob/trunk/repositories.json
[template]: https://github.com/For-Each-Next/wp/tree/trunk/tools/templates/kanade-script
[tool-design]: https://github.com/For-Each-Next/wp/blob/trunk/docs/tool-design.md
[workflows]: https://github.com/For-Each-Next/wp/blob/trunk/docs/workflows.md
