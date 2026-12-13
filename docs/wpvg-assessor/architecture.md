# Article Assessor architecture

Article Assessor reviews assessment and new-page-list changes on Chinese
Wikipedia. See [review workflow](review-workflow.md) for the editor's steps.

## Folder names and ownership

| Source path under `src/wpvg-assessor/` | Responsibility                                                                  |
| -------------------------------------- | ------------------------------------------------------------------------------- |
| `app/`                                 | Startup, workflow composition, read preparation, review, and confirmed saves.   |
| `domain/`                              | Lossless banner updates, comparisons, registration, archiving, and title rules. |
| `platform/mediawiki/`                  | Host title handling, API requests, and category reads.                          |
| `platform/mediawiki/page-metadata.ts`  | Subject metadata and cached creation-time lookups.                              |
| `platform/mediawiki/page-source/`      | Review snapshots and protected edits for talk pages, the list, and archives.    |
| `platform/browser/`                    | Queues, locks, snapshots, and preview styles.                                   |
| `features/assessment/`                 | Compact, full, category, and confirmation interfaces.                           |
| `features/archive/`                    | Archive previews, progress, and recovery.                                       |
| `index.ts`                             | Pure assessment, registration, and comparison exports.                          |

`app/browser.ts` is the standalone entrypoint. It calls `app/startup.ts`, also
used by the aggregate. Startup checks selection and host eligibility before using
Kanade's shared wiki readiness helper. `app/main.ts` supplies adapters and the
operations in `app/workflows/` to `app/interface.ts`. Features receive them through
the tool's `app/contracts/`. The tool uses Kanade's shared title, wikitext, and
MediaWiki capabilities. [Kanade architecture](../architecture.md)

## Dependencies and startup

The `wp-kanade-wpvg-assessor-launcher` link in MediaWiki's page actions menu
(`p-cactions`) opens the interface appropriate to an article, the unassessed
class or unknown importance category, or the exact new-page list. Opening it
loads Vue and Codex through ResourceLoader. Cancelling during loading discards
late results. After the wiki and page checks, `wpvg-assessor=1` opens the same
interface and is consumed once. Cleanup preserves the other URL parameters,
fragment, and host history state.

`platform/browser/source-links.ts` decorates eligible links on
`petscan.toolforge.org`, `petscan.wmcloud.org`, and the Chinese Wikipedia
new-page list. PetScan startup ends
after decoration. Browser listeners and DOM observers follow the current
document and preserve native and modified clicks. The launch marker opens the
tool without submitting an edit.

## Reading and preparing source

The shared revision query reads formatversion 2 page arrays and requires the
query timestamp. Existing-page snapshots require a base timestamp and readable
main-slot source. An explicitly missing talk or archive page returns empty
source with the query timestamp. The combined assessment read shares one query
timestamp across the talk page and list. See [MediaWiki's revisions API][revisions-api].

Subject metadata and creation time describe the requested page itself,
including redirects. Namespace classification uses the shared Chinese Wikipedia
title policy. Registration captures the exact reviewed list revision ID.

The wikitext scanner protects links, comments, and opaque regions. Ordinary
assessment drafts order recognized top-level banners in the opening header
according to the [Chinese Wikipedia layout guide][talk-page-layout]. Notices
and history precede the project shell. Requests, attribution, and archive
banners follow it. Equal-ranked banners retain their source order. Sorting
replaces known banner slots and preserves unknown templates, separators, and
the source beyond the leading header or DYK archive. Nested project order
stays within the shell. Recognized history includes [Old vfd multi][old-vfd-history],
[Multidel][multidel-history], and [Drv-kept][drv-history].

Registration and batch preparation share a validated log snapshot for up to
one minute. An attempted write invalidates it. Whole-list writes recheck the
reviewed revision. Archive preparation and validation use fresh reads.

## Assessment form presentation

Compact and expanded assessments share one draft. Turning off Video games maps
to `NotVG` and retains the prior importance for toggling back. Draft removal
waits for pending synchronization. Queue or storage errors keep the form open.
See [assessment and review](review-workflow.md#assessment-and-review).

## Review, storage, and writes

Queue mutations and submissions hold an exclusive Web Lock scoped by wiki and
account. Recheck the reviewed queue fingerprint under that lock. Selection
changes invalidate stale preparation. The persistent queue is the draft
authority. Read snapshots stay in tab storage. The queue format pools shared log
source. A quota retry may reclaim the creation-date cache. See the
[storage inventory](../maintenance.md#article-assessor) and
[reset procedure](review-workflow.md#clear-local-storage).

Staged submission writes registration first, uses the talk-page save workflow
for each changed lead, and clears finished drafts. Class and importance category
submissions use that same talk-page workflow. All three paths acquire the same
wiki and account lock for submission and share the edit pacing enforced at the
MediaWiki request boundary. Edit attempts, including conflict retries, start
at least six seconds after the previous request finishes. A validated pacing
timestamp in browser storage coordinates tabs. When the timestamp cannot be
shared, the lock stays held through the remaining interval.

Default edit summaries use English. Preserve custom summaries and send the
reviewed talk-page summary with the confirmed write. The
[batch workflow](review-workflow.md#background-drafts-and-batch-submission)
describes how registration summaries are combined.

### Whole-page writes

Registration and archive reviews record the page source and query timestamp.
Existing pages also require a base timestamp and revision ID. The new-page
list adapter requires that revision ID when reading the source.

Registration and edits to existing archive pages send the reviewed revision ID
as `baserevid` with `nocreate`. They omit `basetimestamp` so that revision
conflicts from the same account also stop the write. A reviewed missing archive
uses `createonly`, which fails if the destination has appeared. These writes
send the query timestamp as `starttimestamp` and require MediaWiki to return a
successful edit result. See [MediaWiki's edit API][edit-api].

## Category and archive workflows

The page entrypoint selects a class or importance session by category title.
The category API maps the mode to a fixed category and validates article and
talk namespace results. Category assessment preloads the current article and
next three articles.
It reads talk-page leads and shows rendered article content in a sandboxed
preview. The browser adapter serializes same-origin host styles in cascade
order and passes them to the dialog with their allowed origin through
`CategoryArticleStyles`. Both use the same HTML escaping for stylesheet
attributes and reader text. Inline stylesheet content uses separate CSS
escaping. On wide screens, a contents list to the left links to the article
headings. The reading frame is capped at 960px and the article at 948px including
padding. Class selection captures the exact proposed lead and summary, starts a
protected write, and advances. Failures remain in the tab for explicit retry.
Closing frees the interface while pending saves finish.

Importance sessions read the Chinese article's English language link and
query the English article's Video games project assessment with an anonymous
MediaWiki request. The adapter accepts only Low, Mid, High, or Top. Missing
links, unrecognized ratings, and lookup errors leave every button at its
default weight. These lookups run within the usual preview preloads. A known
English rating highlights the corresponding action. Clicking an importance
button captures the chosen change and starts a background save before
advancing, using the same navigation and recovery as class assessment.

The importance review validates a single recognizable Chinese Video games
banner with unknown or unset importance and changes that parameter in place.
The save workflow checks the selected value against the reviewed draft and
applies the same parameter update to the latest talk-page source. An already
matching importance counts as complete. A missing or ambiguous banner or a
different assigned importance stops the save. The talk-page adapter validates
the latest revision ID and sends it with `nocreate` to protect the update.
Failed reviews stay with their category mode, and pending writes to a talk
page are deduplicated.

Archiving keeps the current and previous UTC months in the source list.
It groups older daily records in annual archives and preserves source order
and line endings within records. Verify all reviewed page revisions before
saving and use create-only writes for new archives. Write destinations first,
then remove confirmed source records. On partial failure, a fresh review
recognizes already saved dates.

## Build and verification

Kanade bundles the Article Assessor templates and scoped styles for its
standalone scripts and the aggregate. Tests cover exact prepared drafts,
conflict and quota recovery, queue locks, protected writes, and compact and
expanded interfaces.
See [distribution formats](../development.md#build-and-verify-distributions) and the
[live image inventory](images/README.md).

[talk-page-layout]: https://zh.wikipedia.org/w/index.php?title=Wikipedia:讨论页版面布局
[old-vfd-history]: https://zh.wikipedia.org/wiki/Template:Old_vfd_multi/doc
[multidel-history]: https://zh.wikipedia.org/wiki/Template:Multidel/doc
[drv-history]: https://zh.wikipedia.org/wiki/Template:Drv-kept/doc
[revisions-api]: https://www.mediawiki.org/wiki/API:Revisions
[edit-api]: https://www.mediawiki.org/wiki/API:Edit
