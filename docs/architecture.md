# Architecture

Kanade assembles six standalone tools and an aggregate installation from
the artifacts of independently verified script repositories. See
[distribution formats](development.md#build-and-verify-distributions) for
the userscript manager and native wiki entrypoints.

## Tools and ownership

| Tool                                                | Registry ID and directory | Artifact basename      | Scope                                                                                         |
| --------------------------------------------------- | ------------------------- | ---------------------- | --------------------------------------------------------------------------------------------- |
| [Source Editor](source-editor/README.md)            | `source-editor`           | `kanade-source-editor` | Wikitext formatting and reference management in Wikimedia source editors.                     |
| [Revision Copy](rev-copy/README.md)                 | `rev-copy`                | `kanade-rev-copy`      | Page, revision, section, and attribution copying on supported Wikimedia sites.                |
| [Draft Copy](draft-copy/README.md)                  | `draft-copy`              | `draft-copy`           | Copying between articles and drafts on desktop and mobile Chinese Wikipedia.                  |
| [Meta Profile Editor](meta-contributions/README.md) | `meta-contributions`      | `meta-contributions`   | Editing the configured owner's Meta-Wiki global user page.                                    |
| [Article Assessor](wpvg-assessor/README.md)         | `wpvg-assessor`           | `wpvg-assessor`        | Assessment and new-page workflows on desktop Chinese Wikipedia, plus PetScan link decoration. |
| [WPVG Source Labels](wpvg-source-labels/README.md)  | `wpvg-source-labels`      | `wpvg-source-labels`   | Critic-review source classifications on Metacritic and OpenCritic.                            |

Each tool is developed in `For-Each-Next/wp-kanade-<id>`, where `tool.mjs`
declares its entrypoints, host matches, userscript metadata, and bundled
notices. Kanade owns the public artifact names and the aggregate's
dispatcher. Tools validate the page before mounting. See the
[interface catalogs](ui-guidelines.md#interface-language).

## Ownership

In a script checkout, runtime and test files use the script ID.

```text
src/<tool>/
  index.ts                 Pure public API
  app/
    browser.ts             Browser entrypoint
    main.ts                Composition and startup
    contracts/             Consumer ports and workflow types
    workflows/             Review, cancellation, and recovery
  domain/                  Pure rules and models
  platform/                Browser, MediaWiki, network, and storage adapters
  features/                Rendering and interface lifecycle
  i18n/                    Catalogs and interface-language resolution
  config/                  Static policy and generated data
  types/                   Ambient host and build declarations
wp-kanade-library/
  src/library/             Shared browser capabilities
  scripts/                 Shared build and verification code
```

Tests mirror source under `tests/<tool>/` and `tests/library/` in their
owning repositories. The Kanade integration tests load the assembled
artifacts. Public tool guides live under `docs/<tool>/` in Kanade. See
[development](development.md).

## Dependency direction

| Owner             | Permitted dependencies and responsibilities                                                 |
| ----------------- | ------------------------------------------------------------------------------------------- |
| Domain            | Pure domain and library rules.                                                              |
| Workflows         | Domain, consumer contracts, and injected operations. Own review and acceptance.             |
| Platform          | Consumer contracts, pure rules, and shared host adapters.                                   |
| Features          | Domain, i18n, consumer contracts, and injected workflows. Own interface state and disposal. |
| Composition       | Platform, workflows, features, and shared capabilities. Wires services and owns startup.    |
| Library           | Own contracts and shared capabilities.                                                      |
| Public `index.ts` | Intentional pure operations and types.                                                      |

ESLint enforces these directions. Share Kanade-only capabilities through
`wp-kanade-library`. Reuse the WP package when the contract spans products.
Consumers define their adapter interfaces.

## Runtime identity

| Surface                              | Contract                                                                    |
| ------------------------------------ | --------------------------------------------------------------------------- |
| Project and package                  | Kanade / `kanade`                                                           |
| Wiki startup                         | `Symbol.for('kanade.<tool>.startup')`                                       |
| Shared launcher                      | `Symbol.for('kanade.quick-access.v1')`                                      |
| Owned DOM and CSS                    | `kanade-<tool>-<purpose>` and `kanade-quick-access`                         |
| Source Editor pre-load configuration | `window.sourceEditorConfig`                                                 |
| New preference and cache keys        | `kanade:<tool>:<purpose>:v<schema>`, scoped by wiki or account where needed |
| Capture proxy                        | `KANADE_BROWSER_PROXY`                                                      |

Composition validates configuration once and injects resolved options. Each tool
owns its startup guard and coordinates standalone and aggregate mounts on the
same page. Article Assessor shares storage, review locks, and link decoration
across its installation formats.
WPVG Source Labels uses the `data-sumire-wpvg-started` document marker.
[Storage inventory](maintenance.md#data-and-storage-inventory)

The Kanade aggregate uses the `Kanade` name and `kanade` namespace. The
standalone scripts have these userscript manager identities.

| Standalone `@name`        | `@namespace`       |
| ------------------------- | ------------------ |
| Source Editor             | `source-editor`    |
| Revision Copy             | `rev-copy`         |
| Draft Copy                | `sumire`           |
| Meta Contributions Editor | `sumire`           |
| Article Assessor          | `wpvg-assessor`    |
| WPVG Source Labels        | `personal-gadgets` |

### Page startup selection

Standalone and aggregate entrypoints read `kanade-allow` and `kanade-disallow`
for all six tools. Draft Copy, Meta Profile Editor, Article Assessor, and WPVG
Source Labels also read `sumire-allow` and `sumire-disallow`.
Each applicable pair must select the tool for it to start. Values accept
comma-separated IDs and repeated parameters. Matching trims whitespace and
accepts a registered ID or `all`. A matching disallow takes precedence. An
allowlist, when present, must match the tool. An empty or unrecognized
allowlist selects no tools within its scope. Host and page eligibility still
apply to each selected tool.

## Composition and shared capabilities

The aggregate entrypoint runs its registered host, frame, and selection checks
before dispatch. Wiki tools start in the page's JavaScript realm through their
own startup functions. The standalone scripts use the same functions. Each tool
applies its page and account rules before mounting. Article Assessor can decorate
Chinese Wikipedia result links and PetScan results before MediaWiki is ready.
Metacritic and OpenCritic start WPVG Source Labels with the userscript manager
APIs.

Wiki startup checks the page realm before reading MediaWiki or its ResourceLoader
queue. It shares one startup per tool across installations and waits for the
page configuration and module loader. When the host queue exists, a module
callback wakes startup as soon as MediaWiki is ready. Bounded polling also
handles a missing or undrained queue. Page departure cancels pending readiness
and releases the startup guard. MediaWiki supplies Vue, Codex, and CodeMirror
through ResourceLoader. A tool that reports an initialization failure releases
its startup guard so another installation attempt can retry. Article Assessor
also releases `Symbol.for('sumire.wpvg-assessor.startup')` after failed startup.

| Library path under `src/library/`      | Responsibility                                                        |
| -------------------------------------- | --------------------------------------------------------------------- |
| `browser-startup/`                     | Host eligibility, page-local tool selection, and MediaWiki readiness. |
| `i18n/`                                | Interface-language and variant resolution and formatted messages.     |
| `wikitext/`                            | Source-preserving scans and range transformations.                    |
| `wiki-titles/`                         | Namespace catalogs and title operations.                              |
| `logging/`                             | Structured logs, timings, and sensitive-value redaction.              |
| `citoid/`, `citation-metadata/`        | Citoid requests and Zotero-to-CS1 template selection.                 |
| `mediawiki-edit-box/`                  | Editor discovery, native input events, and backing-editor operations. |
| `quick-access/`                        | Shared page launcher registration and rendering.                      |
| `notifications/`, `mediawiki-runtime/` | Notifications and ResourceLoader modules.                             |

Kanade adapters validate operation fields and translate missing pages,
unreadable results, and request failures into workflow results.
[WP MediaWiki readers][wp-readers]

### Native source editors

MediaWiki owns the active CodeMirror, textarea, or VisualEditor source surface,
including preferences and undo history. The textarea-local
`mediawiki-gadgets.edit-box-backend` symbol is the integration point.
See [Source Editor's backing-editor contract](source-editor/architecture.md#backing-editor-contract).

### Shared launcher

Source Editor registers **Format**, **References**, and the CodeMirror action
in one launcher. Actions wrap in keyboard order. Registration tokens protect
replacement actions during disposal. Page tools remain available after a
launcher load error.

## State lifetime and asynchronous ownership

Keep drafts and selection with their dialog session. Recheck the owning editor
or revision before accepting results and allow failed reads to be retried.
[Storage keys and retention](maintenance.md#data-and-storage-inventory)

## Editing and copying

- Source Editor applies reviewed changes to the active editor. MediaWiki owns
  publication. [Source Editor architecture](source-editor/architecture.md)
- Revision Copy uses the displayed revision for links. Attribution forms keep
  the reviewed source and destination until copying.
  [Revision Copy architecture](rev-copy/architecture.md)

See [UI guidelines](ui-guidelines.md) for accessibility and interaction policy
and [third-party notices](../THIRD-PARTY-NOTICES.md) for reused material.

[wp-readers]: https://github.com/For-Each-Next/wp/blob/trunk/docs/workflows.md#install-and-update-shared-code
