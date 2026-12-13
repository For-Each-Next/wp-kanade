# Data and recovery

See [architecture](architecture.md) for ownership and [development](development.md)
for verification and releases.

## Data and storage inventory

Wiki storage belongs to an origin and browser profile. Session storage also
belongs to a tab. Same-origin scripts and people with access to the profile
can read stored data. The userscript manager keeps WPVG Source Labels data
under the installed script's identity.

| Owner                            | Data and key                                                                                                                        | Retention or removal                                                                   |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Source Editor settings           | Local `kanade:source-editor:formatter-settings:v1`, schema 1. Stores formatting, default editor, and reference preview preferences. | **Reset settings** removes the record.                                                 |
| Source Editor siteinfo           | Local `kanade:source-editor:siteinfo:v1:<wiki>`.                                                                                    | Valid for 24 hours. Reads remove invalid or expired records.                           |
| Source Editor TemplateData       | Local `kanade:source-editor:template-data:v1`. Stores wiki identity and up to 64 entries.                                           | Refresh after seven days. A failed refresh can retain older data.                      |
| Source Editor source and lookups | Host editor and page memory, including drafts and reference results.                                                                | Tool memory ends on reload. Copy or save unsaved source before leaving.                |
| Revision Copy                    | Page memory, with up to 200 validated results in each revision and attribution cache.                                               | Reload clears the caches. Copied text uses the browser and operating-system clipboard. |
| Draft Copy                       | Page memory for revision reads and the proposal. The proposal passes to the destination's edit form.                                | Save or copy the reviewed source in the native editor before leaving.                  |
| Meta Profile Editor              | Dialog memory for draft changes and previews.                                                                                       | Save or copy unsaved records before closing the dialog.                                |

### Article Assessor

Standalone and aggregate installs use these same keys on Chinese Wikipedia.
Account-scoped keys end with the URL-encoded wiki and account identity.

| Record         | Key                                                                                | Retention                                                                             |
| -------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Staged reviews | Local `sumire.wpvg-assessor.assessment-queue.v1:<encoded wiki/account identity>`   | Closing retains drafts. Confirmed saves remove completed work.                        |
| Read snapshots | Session `sumire.wpvg-assessor.assessment-cache.v1:<encoded wiki/account identity>` | Ends with the tab session. Cached list reads can serve preparation for one minute.    |
| Creation dates | Local `sumire.wpvg-assessor.creation-datetimes.v1`                                 | Holds up to 2,048 entries. A queue write can reclaim this cache when storage is full. |
| Edit pacing    | Local `sumire.wpvg-assessor.next-edit.v1:<encoded wiki/account identity>`          | Stores the earliest allowed time for the next edit.                                   |

### WPVG Source Labels

| Record                     | Manager key               | Retention                                                                                                                                                               |
| -------------------------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Validated source table     | `wpvg-source-cache-v2`    | Schema 2 stores the source URL, revision, fetch time, and parsed records. Review pages refresh the cache after 24 hours and keep the last valid table if refresh fails. |
| Unmatched-label preference | `wpvg-source-settings-v1` | Stores `showUnknown`, which defaults to visible.                                                                                                                        |

The standalone script and the Kanade aggregate use their own manager storage.

### Remove stored data

Save or copy unsaved work before uninstalling. To clear Article Assessor local
data while the tool is installed, use its
[reset command](wpvg-assessor/review-workflow.md#clear-local-storage). To remove
other records, close the tool's tabs after disabling it. Remove wiki keys in
each origin's storage inspector and manager keys from the corresponding
userscript's storage.

## Services and transmitted data

| Service                                              | Purpose and retention                                                                                                                                                                                                                                                                                                                                                                                       |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [MediaWiki Action API][action-api]                   | Titles, revisions, templates, and siteinfo. Source Editor requests CS1 tracking categories and reference previews. Revision Copy's remote attribution reads omit credentials. Meta Profile Editor reads and saves the verified profile with MediaWiki authentication. Article Assessor reads article and project pages and sends reviewed edits to Chinese Wikipedia. Wikimedia controls service retention. |
| Native wiki edit form                                | Draft Copy passes the proposal and attribution summary to the destination wiki for preview or diff. The user saves in MediaWiki.                                                                                                                                                                                                                                                                            |
| WikiWho                                              | Meta Profile Editor may look up public authorship metadata for a Wikipedia article. The service controls retention.                                                                                                                                                                                                                                                                                         |
| [WikiProject Video games source table][source-table] | WPVG Source Labels requests one fixed page from the English Wikipedia Action API without credentials. Source matching and review URLs stay in the browser.                                                                                                                                                                                                                                                  |
| [Citoid][citoid]                                     | Source Editor sends a URL, identifier, or bibliographic text to the host citation endpoint. Citoid controls retention.                                                                                                                                                                                                                                                                                      |
| [Wayback availability][wayback]                      | Source Editor sends a sanitized URL to find an existing snapshot. The Internet Archive controls retention.                                                                                                                                                                                                                                                                                                  |

Review the data inventory before adding telemetry, synchronization, stored
fields, or a service. Browser-local records remain under the user's control.

## Recover work

Use the native editor while investigating a host-module failure. Reference
lookups support entry by hand or retry when Citoid or Wayback is unavailable.
Meta Profile Editor keeps the draft open after a failed save. For unfinished
Article Assessor edits, reopen the review using the same wiki and account.
Category save failures can be recovered in the same tab.
[Assessor recovery](wpvg-assessor/review-workflow.md#conflicts-and-failures)

## Release assessment

The screenshot inventories record the Chromium version, locale, and wiki
revisions for live read-only checks. The
[WP release workflow](https://github.com/For-Each-Next/wp/blob/trunk/docs/workflows.md#prepare-and-publish-a-release)
runs the offline distribution suite.

Source Editor's Chromium checks cover mouse and keyboard switching, selection
and scroll restoration, saved editor preferences, and citation rows at mobile,
tablet, and desktop widths. The live captures cover the native CodeMirror
editor on English Wikipedia and the reference manager on Chinese Wikipedia.

Revision Copy's offline Chromium checks cover userscript startup on an English
Wikipedia fixture with inline scripts blocked. Translation dialog checks cover
keyboard completion, picking sections, switching between summaries and
notices, and native copying from the read-only preview. Input fields fit and
dialog actions remain reachable at 320, 375, 683, and 1366 CSS pixels.

Article Assessor's offline browser checks cover compact and full assessments,
category review, and archiving. The live captures show both assessment forms
and the category reader on Chinese Wikipedia. [Article Assessor screenshots](wpvg-assessor/images/README.md)

Record manual checks with the browser, locale, and tested workflow. See
[UI guidelines](ui-guidelines.md#verification).

[action-api]: https://www.mediawiki.org/wiki/API:Main_page
[citoid]: https://www.mediawiki.org/wiki/Citoid
[source-table]: https://en.wikipedia.org/wiki/Wikipedia:WikiProject_Video_games/Sources
[wayback]: https://archive.org/help/wayback_api.php
