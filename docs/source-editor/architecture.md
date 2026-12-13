# Source Editor architecture

Source Editor uses one startup, formatting service, and reference manager in
the active MediaWiki source editor. Follow the shared
[dependency matrix](../architecture.md#dependency-direction).

## Ownership

| Source location under `src/source-editor/` | Responsibility                                                                 |
| ------------------------------------------ | ------------------------------------------------------------------------------ |
| `app/`                                     | Startup, the shared formatter and reference workflows, and consumer contracts. |
| `domain/`                                  | Wikitext and citation rules, source identities, naming, and validation.        |
| `platform/`                                | Backing-editor operations, browser storage, MediaWiki, and remote reads.       |
| `features/formatter/`                      | Formatting settings, editor preferences, and explicit formatting actions.      |
| `features/reference-previews/`             | Hover, dismissal, and preview presentation in the active source editor.        |
| `features/source-manager/`                 | Lookup, source browsing, citation drafts, article checks, and recovery.        |
| `config/citation-template-data/`           | Generated citation metadata.                                                   |
| `index.ts`                                 | Pure source, citation, scanner, and formatting operations.                     |

## Composition and dependencies

`app/main.ts` resolves immutable runtime options, wiki policy, localization,
services, and adapters. `app/browser.ts` enters through the shared startup
guard. The page-tools entry opens the panel. The bottom-right **Format** and
**References** actions use the shared launcher and the current backing editor.
Replacing the textarea releases its registrations.

`domain/formatting.ts` coordinates article and citation formatting via the
shared wikitext scanner and range operations. `domain/citation-formatter.ts`
owns citation layout and naming. Formatting updates definitions and uses
together and preserves comments, literal regions, and unsupported source.

`domain/short-footnotes.ts` converts active `{{Sfn}}` calls during citation
formatting when their anchor resolves to one stand-alone CS1 bibliography
list item. The formatter moves that item into the named reference list and
keeps its citation anchor available. Each converted call carries its own
locator in `details`. Conversion requires the calls and bibliography item
in the formatting range and leaves unresolved calls and unsupported
parameters intact.

`domain/reference-markup.ts` decodes names and groups at the wikitext boundary.
The formatter, reference manager, and `{{r}}` conversion pass decoded names and
groups to the same native `<ref>` serializer. Formatting retains existing
`details` entities. A new details value is encoded before insertion. See
[reference names](reference-names.md).

Direct formatting uses accepted session settings or saved defaults for the
selection, section, or page. The formatter reads [redirect targets][query-api]
in batches of up to 50 titles. The adapter follows normalized and converted
titles and returns only redirect mappings. An API error or malformed mapping
stops formatting before source is written. The reference manager resolves
citation links through a separate single-article lookup.

Metadata and redirect lookups recheck source, selection, page, textarea, and
editor version before a write. Input, composition, or navigation can invalidate
work.

## Native editor ownership

The platform adapter loads [MediaWiki CodeMirror][codemirror] through
ResourceLoader when needed and reuses the instance registered for that
textarea. It transfers selection and scroll position through the native
editor APIs. MediaWiki owns the edit history and native preferences. The
[control panel guide](control-panel.md#native-source-editing) describes the
default editor setting and shortcut.

The panel checks the captured editor and source before formatting. The
shortcut checks the page and textarea before completing an asynchronous
editor switch. A failed host load leaves the editor usable and allows a
retry. Source Editor applies the saved editor choice when attaching to a
new native editing page.

## Reference previews

The panel persists the optional hover preference in the formatter settings
record. Saving or resetting updates the active editor. The hover preference
defaults to disabled when absent. Formatting uses its own accepted settings.

The hover surface adapter owns pointer-to-source mapping for the textarea and
the active CodeMirror view. Source ranges come from the wikitext scanner.
Resolution uses the decoded name and effective reference group in the current
draft. The MediaWiki adapter sends the matched definition and any reuse
details to the current wiki's parse API and validates the returned markup
before the card mounts it. Repeated hovers can reuse a bounded page-local
result. An editor switch, source change, or disabled preference dismisses
the card and invalidates pending display.

## Reference-management sessions

The manager owns lookup, article analysis, citation drafts, and review
recovery. It gives every request a session, input, and backing-source identity.
Closing or changing any of those invalidates old results. Review fixes can undo
their own changes while protecting unrelated edits.

Dialogs use the wiki's Vue and [Codex][codex] components. Reference views use
scoped widths for long source. TemplateData descriptions are read on demand
for the selected template and kept in the current manager session. Mounted components release
listeners and restore focus when they close.

## Backing-editor contract

`src/library/mediawiki-edit-box/` follows ready, toggle, and destroy hooks to
find the active CodeMirror, textarea, or VisualEditor source surface. It checks
the shared read, write, focus, and selection operations on a backend registered
on the textarea. Source Editor uses that backend when it also provides
`writePreservingPosition` to retain selection and scroll position. Otherwise
it uses the active native editor. CodeMirror writes use transactions,
and textarea writes dispatch input events. MediaWiki owns review and
publication of the page edit.

## Wiki-specific content policy and metadata

Wiki identity sets namespace and date rules. Interface locale selects labels.
The formatter starts with the shared canonical article, File, Template, and
Category namespace catalog. Verified siteinfo replaces that catalog on each
wiki. Link redirect rewriting requires validated namespace data, and template
redirect rewriting also requires the wiki's magic words. English and Chinese
Wikipedia have explicit citation policies. Unknown wikis retain unverified
values.

English Wikipedia formats a month-only date such as `2026-07` as `July 2026`.
Chinese Wikipedia uses `2026-07`. Normalization preserves precision, including
year, month, and full-date cases. Script-title decisions use the wiki's content
language. See [English date guidance][enwiki-dates] and
[Chinese CS1 date rules][zhwiki-dates].

Formatting settings use a validated `{ schemaVersion: 1, settings }` envelope
and are applied in memory or saved explicitly. See the
[control panel](control-panel.md#settings-and-source-formatting) for settings
behavior and [CS1 maintenance](cs1.md) for metadata generation and validation.

## Build and verification

Kanade builds the standalone Source Editor pair and aggregate from the
Source Editor entrypoints in this checkout.
Bundled icon and entity-decoder credits are in
[third-party notices](../../THIRD-PARTY-NOTICES.md).

Tests cover source and selection protection, native editor switching and undo,
stale reads, citation verification, and recovery. Follow the shared
[verification policy](../development.md#build-and-verify-distributions) and
[capture inventory](images/README.md).

[codex]: https://doc.wikimedia.org/codex/latest/
[codemirror]: https://www.mediawiki.org/wiki/Extension:CodeMirror
[query-api]: https://www.mediawiki.org/wiki/API:Query#Resolving_redirects
[enwiki-dates]: https://en.wikipedia.org/wiki/Help:CS1_errors#bad_date
[zhwiki-dates]: https://zh.wikipedia.org/wiki/Module:Citation/CS1/Date_validation
