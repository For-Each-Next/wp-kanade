---
name: kanade-development
description: Develop and verify Kanade's installer metadata, aggregate startup, and distribution.
---

# Kanade development

Read the [integration instructions](../../../AGENTS.md), the
[tool guides](../../../docs/architecture.md#tools-and-ownership), and the
[development guide](../../../docs/development.md).

## Trace an installation

- Identify the artifact, host, and installation mode. Both aggregate builds
  carry manager metadata. Review-site tools need manager APIs in either format.
  [Distribution contracts](../../../docs/development.md#build-and-verify-distributions)
- Trace the matches, frame rules, grants, and artifact name to the owning
  tool's `tools/<id>.mjs`. Keep page eligibility and duplicate initialization in
  the tool. [Runtime identity](../../../docs/architecture.md#runtime-identity)

## Verify aggregate startup

- Preserve native, page-world manager, and isolated manager loading. The wiki
  program is closed when serialized, so it can reach MediaWiki and its
  ResourceLoader queue in the page world.
  [Aggregate composition](../../../scripts/integrated-entry.mjs)
- Run `npm run verify` in Kanade. The offline
  fixtures cover delayed MediaWiki, overlapping installations, host
  callbacks, and the user operation. Run `npm run verify:source` to check
  source and documentation without building the distribution.
  [Native loader](../../../tests/build/ui/offline-page.ts) ·
  [Manager fixture](../../../tests/build/ui/userscript-fixture.ts)
- For Revision Copy, give the visible revision an ID distinct from the latest
  revision. Assert the copied revision ID and timestamp.
  [Browser regression](../../../tests/build/ui/distribution.spec.ts)
