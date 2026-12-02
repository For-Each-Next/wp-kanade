# Contributor instructions

Read the [affected tool guide and dependency rules](docs/architecture.md),
[development](docs/development.md), and [UI guidelines](docs/ui-guidelines.md).
Use the [Kanade development skill](.agents/skills/kanade-development/SKILL.md)
for tool workflows, browser startup, and distribution regressions.
Use the [Kanade tool creation skill](.agents/skills/kanade-create-tool/SKILL.md)
when adding a new standalone tool to the collection.

Kanade owns the public distribution and cross-script startup checks. Each
script repository owns its runtime, tests, and locked build. The shared
Kanade library owns reusable browser and build code. Assemble releases
from verified artifacts for the source revisions selected by WP.
Preserve the [registered IDs and runtime identities](docs/architecture.md#runtime-identity).

Preserve host editor ownership, explicit review and save actions, user
drafts and recovery records, and third-party attribution.

<!-- wp:workflow configs/agent-workflow.md sha256=dd4415bf64b2bac69b3d986e57034d85a2fa5296d00fe3e0945ce0b361a431ae -->

## Shared engineering workflow

Describe workflow and contract changes in the product's Markdown before
implementing them. Validate incoming data at the adapter, entrypoint,
or configuration loader that owns its contract. Use the resulting
types downstream and test the boundary and user behavior.

Install with the product lockfiles and run `npm run verify`. WP owns
shared code and reusable CI. Update the immutable WP dependency in a
reviewable product change. Product builds and tests use local fixtures
for wiki interactions.
<!-- /wp:workflow -->
