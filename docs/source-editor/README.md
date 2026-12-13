# Source Editor

Source Editor formats wikitext and citations and manages references in the
active
MediaWiki source editor. Accepted changes return to that editor for review.

## Features

- Switch the open source page to native [CodeMirror][codemirror].
- Format selected text, a section, or a page.
- Generate citations from URLs, identifiers, text, or manual details.
- Browse, reuse, and review existing sources and sub-references.
- [Preview named references](control-panel.md#preview-references) in either
  native source editor.
- [Preview local article links](control-panel.md#preview-article-links) in
  the textbox or CodeMirror.

## Install and open

Build or obtain `kanade-source-editor.user.js` or `kanade-source-editor.min.js` using the
[root installation guide](../../README.md#install-and-use). Open **Edit
source**,
then select **Source Editor** in page tools. Disable the userscript or remove
the
wiki script to uninstall.

For an account-wide Wikimedia installation,
use [Meta-Wiki global.js][global-script].
A wiki administrator can install the compact file as
`MediaWiki:Gadget-source-editor.js` with this gadget entry.

```text
* source-editor[ResourceLoader]|source-editor.js
```

## Use

Use the bottom-right shortcuts to format the active source, manage references,
or switch the native editor. The [control panel](control-panel.md) lets you
adjust formatting and save a preset for future edits.

![Default CodeMirror preference above highlighted Nintendo wikitext](<images/formatting (en).png>)

Screenshot source is [Nintendo, revision 1379167316][nintendo-revision] by
[English Wikipedia contributors][nintendo-history] under
[CC BY-SA 4.0][article-license]. See [capture provenance](images/README.md).

Open the manager from the **References** shortcut or **References → Manage
references**. Filter sources in **Source content**. When one source matches,
press Enter to insert its reference at the editor selection and return to the
editor. Choose **Generate source** to start a draft. Leave the field empty for
manual entry. Review the draft before inserting or updating a citation.

The **Label** column shows the reference name with spaces in place of
underscores. Unnamed citations can use their author and year as a label.
If a label is unavailable for a short footnote, the table shows its
`{{Sfn}}` call.
The **Source** column shows the title with its language in parentheses
when available. Hover over a linked title to see its URL. The author,
publication or website, and date appear below as separate chips. Click a chip
to select its full text for copying. Given names appear first when the
citation uses separate name fields or a recognizable comma-delimited name.

Pasting a web URL into **Source content** or a citation URL field removes
its `utm_source` query parameter.

In **Edit citation source**, select **Duplicate source** to copy the draft.
The dialog lists every citation field and lets you choose how to inherit each
one before reviewing and inserting the new citation.

- **Keep** copies the field's value and existing key by default.
- **Use as key** uses the current text as the field's key and leaves the
  field ready for a new value. The key supplies [reference-name text](reference-names.md)
  or, for `url`, a [shared source key](reference-names.md#source-identities).
- **Clear** empties the field's value, key, and reference-name directives.

## Reference

- [Control-panel workflows and settings](control-panel.md).
- [Reference names](reference-names.md) and [CS1 maintenance](cs1.md).
- [Architecture](architecture.md) and the [image inventory](images/README.md).

Source Editor builds on [Cacycle's wikEd](https://en.wikipedia.org/wiki/User:Cacycle/wikEd). See
[third-party notices](../../THIRD-PARTY-NOTICES.md).

[codemirror]: https://www.mediawiki.org/wiki/Help:Extension:CodeMirror
[global-script]: https://meta.wikimedia.org/wiki/Special:MyPage/global.js
[nintendo-revision]: https://en.wikipedia.org/w/index.php?oldid=1379167316
[nintendo-history]: https://en.wikipedia.org/w/index.php?title=Nintendo&action=history
[article-license]: https://creativecommons.org/licenses/by-sa/4.0/
