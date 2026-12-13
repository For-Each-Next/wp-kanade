---
name: kanade-create-tool
description: Create a Kanade tool for Wikimedia or game review sites and verify its standalone and aggregate installation.
---

# Create a Kanade tool

Work from Kanade. Each tool owns its operation, startup, and fixtures
within the repository. Kanade builds the standalone downloads and aggregate
installation from those sources.
[Kanade ownership](../../../docs/architecture.md#tools-and-ownership)

## Define the operation

- Read Kanade's `AGENTS.md`, the WP tool design guide, and the UI guidelines.
  Define the entry point, eligible hosts, pages, frames and accounts, accepted
  inputs, result, and data changes. Identify where validation and failure
  feedback belong.
  [WP tool design][tool-design] · [Kanade UI guidelines](../../../docs/ui-guidelines.md)
- Choose a tool ID and artifact basename using lowercase letters, digits,
  and hyphens. Check them against the existing tool IDs and download names.
  Record the contract under `docs/<id>/`, then add the runtime under
  `src/<id>/` and fixtures under `tests/<id>/`.

## Implement and register the tool

- Add `tools/<id>.mjs` to the [tool registry](../../../tools/registry.mjs). Declare
  the installer identity, host matches, frame policy, startup roles, manager
  grants and connection hosts, bundled assets, and notices as applicable.
  Keep route and account eligibility in the tool runtime. Use the shared
  selection and startup helpers to apply `kanade-allow` and
  `kanade-disallow` and mount once across overlapping installs.
  [Runtime identity](../../../docs/architecture.md#runtime-identity)
- Validate external data at the owning boundary and keep pure rules separate
  from browser and network effects. Use MediaWiki's ResourceLoader modules
  for wiki dialogs. Follow the interface language guide for new localized
  tools (`en`, `zh-Hans`, `zh-Hant`). Keep host editors and drafts intact and
  require an explicit apply or save action for edits.
  [Dependency direction](../../../docs/architecture.md#dependency-direction) ·
  [Interface language](../../../docs/ui-guidelines.md#interface-language)
- Update the public tool table and architecture registry. Document the
  supported install modes, operation, and stable download names. Update the
  storage inventory or notices for persistent data and third-party material.
  [Public tool table](../../../README.md#tools) ·
  [Storage inventory](../../../docs/maintenance.md#data-and-storage-inventory) ·
  [Third-party notices](../../../THIRD-PARTY-NOTICES.md)

## Verify the distribution

- Use local fixtures for eligible and ineligible pages, boundary failures,
  stale results, and the user operation.
- Cover install and update metadata, supported native wiki and manager
  startup paths, and overlapping standalone and aggregate installations.
  Install locked dependencies and Playwright Chromium in Kanade, then run
  `npm run verify`. The build supplies `<basename>.user.js` and
  `<basename>.min.js` in `dist/`.
  Follow WP's coordinated release workflow when publication is requested.
  [Distribution verification](../../../docs/development.md#build-and-verify-distributions) ·
  [WP engineering workflows][workflows]

[tool-design]: https://github.com/For-Each-Next/wp/blob/trunk/docs/tool-design.md
[workflows]: https://github.com/For-Each-Next/wp/blob/trunk/docs/workflows.md
