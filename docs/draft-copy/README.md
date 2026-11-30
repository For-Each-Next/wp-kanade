# Draft Copy

Draft Copy prepares attributed copies between an article and its matching draft
on desktop and mobile Chinese Wikipedia. Install either Kanade or the standalone
Draft Copy script. [Installation](../../README.md#install-and-use)

## Prepare and review a copy

Open an existing wikitext article and choose **Copy to draft** from the page
actions, or open its draft and choose **Publish draft**. The action uses the
revision you are viewing. Article copies get a draft header and an empty to-do
list, with categories wrapped and references to local files disabled. Draft
copies into article space remove that draft material and restore the categories
and files.

For an existing destination, Draft Copy looks through both pages' revision
histories for the most recent attributed copy between them. It uses the linked
revision to merge incoming changes with the destination. If the histories
contain no recognized copy, the diff shows the proposed source for manual
review. If changes overlap and the merge fails, Draft Copy reports the conflict
for manual merging.

A new draft opens with a native preview. Other destinations open with a diff.
Review the proposed text and the summary's source link, then save in the wiki
editor. MediaWiki handles any edit conflict after review opens.

## Ownership

The browser checks the host, view mode, namespace, and displayed revision.
The adapter in `platform/mediawiki.ts` validates titles, the source and
destination revisions, the attributed merge base, the edit form, and local file
records. Wikitext conversion and line merging run on the validated inputs.
Opening review sends the proposed text with the destination revision and current
edit token to MediaWiki.
