# Revision Copy architecture

Revision Copy generates link and attribution wikitext from Wikimedia page context.

## Source ownership

| Source path under `src/rev-copy/` | Responsibility                                                 |
| --------------------------------- | -------------------------------------------------------------- |
| `app/`                            | MediaWiki readiness, context, startup, and consumer contracts. |
| `domain/`                         | Site identity, titles, prefixes, and deterministic wikitext.   |
| `platform/mediawiki/`             | Revision and attribution lookups and host modules.             |
| `platform/browser/`               | Clipboard and supported-skin insertion points.                 |
| `features/revision-row/`          | Inline copying and navigation.                                 |
| `features/section-links/`         | Heading controls and popup lifecycle.                          |
| `features/advanced-copy/`         | Attribution dialog, request state, and explicit copying.       |
| `index.ts`                        | Pure public rules.                                             |

`domain/wiki-site.ts` supplies host and project definitions for page context
and reference parsing. `domain/attribution.ts` generates output in the
receiving wiki's language. See the [shared dependency rules](../architecture.md#dependency-direction).

## Page and revision identity

Use the displayed `wgRevisionId` and read its timestamp by `revids` from the
local [Action API][revision-api]. For a diff, keep
`Special:Diff/old/new` and label it with the newer revision's timestamp.
Incomplete or timed-out results leave the page-only row available.

Each revision lookup has a five-second timeout. The tab cache keeps up to 200
validated responses by wiki, API path, and revision ID. Equal pending requests
share one lookup. Failures can be retried on reload or remount.

Qualify wikitext links relative to `window.revCopyConfig.homeWiki`
(`w:zh` by default). Mobile hosts share their desktop wiki identity. Revision
labels use the site's content language and UTC seconds, independent of the
translated interface.

## DOM and lifecycle

Both scripts run in page context. During early startup, they queue a module
callback so initialization waits for `mediawiki.base` to provide
`mw.loader.using`. The row mounts after `mediawiki.util`, `mediawiki.api`, and
the DOM are ready and shows a timestamp placeholder while the revision
lookup is pending. The startup guard prevents duplicates, and page and
content checks discard stale results. See [MediaWiki startup][startup].

Heading controls use the rendered section ID or `#top` for the page title.
**Advanced copy** receives the section and displayed revision. Reopening the
same context retains form edits. Changing the starting section or switching
between a heading and the row starts a new form. See
[interface behavior](ui-guidelines.md).

## Advanced copy

The native row is available before Vue or Codex loads. The dialog resolves
source and destination independently. Edits and closing invalidate pending
results. See [reference and language rules](configuration.md#advanced-copy).

The attribution adapter shares pending reads and caches up to 200 decoded
results by endpoint and parameters. Cross-origin Wikimedia reads omit
credentials. See the [revision][revision-api], [language link][langlinks-api],
and [section][parse-api] APIs.

Summaries can name a missing destination. A source or notice that requires a
revision evicts missing results so the lookup can be retried.

## Build and tests

See [development](../development.md) for build and browser checks and the
[image inventory](images/README.md) for live captures.

[revision-api]: https://www.mediawiki.org/wiki/API:Revisions
[langlinks-api]: https://www.mediawiki.org/wiki/API:Langlinks
[parse-api]: https://www.mediawiki.org/wiki/API:Parsing_wikitext
[startup]: https://github.com/wikimedia/mediawiki/blob/master/resources/src/startup/startup.js
