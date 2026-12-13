# Source Editor control panel

Open **Source Editor** in page tools on an **Edit source** page. The Formatting
tab starts with editor preferences, then groups text cleanup, template
layout, and redirects. The References tab provides **Manage references** above
the citation formatting settings. The bottom-right **Format** shortcut applies
accepted settings to the selection, section, or page. The adjoining
**References** shortcut opens the manager directly.

## Settings and source formatting

Choose **Format selection**, **Format section**, or **Format page** to apply
the draft choices. Source Editor keeps the selection or caret near its
original place and preserves the view. Review the result before publishing.
Cancel or Escape discards unapplied settings. **Save settings** stores choices
for the current wiki and browser and leaves the source as it is. **More →
Reset settings** restores defaults and removes the saved record. Missing or
invalid saved settings use defaults. A storage failure retains the current
draft. See the [storage inventory](../maintenance.md#data-and-storage-inventory).

Choose HTML normalization, redirects, and template layout as needed. Chinese
Wikipedia also offers language-conversion formatting. Nested template
indentation defaults to two spaces per level when selected. The first and
remaining parameter layout choices are stacked. The live **Layout example**
shows alignment and the Latin-to-Chinese character width choices. Scroll
horizontally within the example to read long lines.
Bullet markers such as `*` and `*:` are followed by one space before the item.

## Native source editing

On a supported source page, use **Enable CodeMirror** or **Disable CodeMirror**
at the bottom right to switch the editor for the current edit. The shortcut
keeps the selection and scroll position and returns focus to the editor.
To choose the editor for future edit pages, set **Enable CodeMirror by default**
in the Formatting tab and choose **Save settings**. **More → Reset settings**
restores MediaWiki's default editor choice. The native
[MediaWiki CodeMirror][codemirror] editor keeps the same draft and provides the
**Syntax** toolbar action and preferences for highlighting, search, folding,
line numbering, and appearance.

## Preview references

In the Formatting tab, select **Show reference previews on hover** and choose
**Save settings**. Hover over a named reuse such as `<ref name="example" />`
in the textbox or CodeMirror to see the rendered citation. Source Editor
matches the name and group against definitions in the current draft. A
section edit can preview definitions present in that section.

Long previews scroll, links open in a new tab, and Escape dismisses the
preview. This setting starts off. When enabled, the current wiki receives the
matched citation text and any details on the reuse for rendering. Clear the
checkbox and save to turn it off, or use **More → Reset settings**.
[MediaWiki Reference Previews][reference-previews]

## Preview article links

On an **Edit source** page, hover over a local article link such as
`[[Earth]]` or `[[Earth#Orbit|its orbit]]` in the textbox or CodeMirror.
The preview shows the article's published introduction and a thumbnail
when available. Select the title to open the link destination in a new tab,
or press Escape to dismiss it. Source Editor sends the target title to the
current wiki's summary service on hover.

## Add a source

In the manager's **Sources** tab, type in **Source content** to filter existing
sources. If one source matches, press Enter to insert its reference at the
editor selection and close the manager. Choose **Generate source** to start a
citation from a URL, identifier, or citation text. Leave the field empty to
enter details manually. In **Create citation source**, type in **Citation
template** to filter the available templates. Review the fields and wikitext
preview.

**Insert** puts a named citation reuse at the cursor or selection and adds its
definition to the article's reference list. Section edits without a list in
the draft get an inline citation. CodeMirror keeps the insertion caret visible.
For an existing source, **Apply** updates the reference and keeps the draft open.
**Save** returns to the source list.
**Save and edit article** updates the source and focuses the article editor.
Use MediaWiki to publish the article edit. Validation errors leave the draft
open.

## Browse and reuse

To remove a native reference, choose the red **Delete source** button in its
row and review the definition. Confirm to remove it and its matching uses from
the draft. **Undo session changes** can restore the draft while it still matches
the session's last edit.

Filter by keyword or section. A named footnote shares one entry within its
reference group. A source title with a valid HTTP or HTTPS URL opens it in a
new tab. If that URL is unavailable, a valid archive URL is used instead.
Choose **Use source** to insert a reference or the edit action to change its
details. Bibliography citations retain their short footnote behavior.

Hold Ctrl or Command while choosing **Use source** to add a page number,
timestamp, quotation, or other wikitext detail. **Reuse sub-reference** inserts
another use with the same details. **Edit sub-reference** updates the uses
represented by that row. Clearing its details turns them into ordinary calls.

## Format and review references

In the References tab, turn on **Format citations with the article** to apply
inline or block layout, reference organization, and script-title options with
the explicit format action. Choose **Separate reference definitions with a
blank line** to space definitions in `<references>` lists. **Split comma-separated author names**
turns `author=Smith, Jane` into `last=Smith | first=Jane` for unambiguous
values and respects existing split fields. Generated names use spaces,
as in `Watts, 2026b`. See [reference names](reference-names.md).

Citation formatting can also convert `{{Sfn}}` footnotes when the selected
range includes an unambiguous matching bibliography list item. The converted
footnotes share one named reference. The `details` attribute uses `p. 7` for
one page and `pp. 7–8` for multiple pages. Each locator stays visible with
compact calls enabled.

Script-title options cover foreign non-Latin languages, all foreign
languages, or all languages, according to the target wiki's content language.
Organizing references preserves details and separates distinct reference
groups.

The manager's **Tools** tab can open the References tab in Source Editor. When
consistency changes have already been applied, review whether to keep or undo
them before leaving. **Check CS1 issues** uses the live host checker on English
and Chinese Wikipedia. New citations on those wikis need a successful check.
Local validation provides immediate feedback and supports other wikis.

## Reference-manager interaction and layout

The Sources tab stacks the source lookup and section filters above the table.
The draft table caption places the template selector above its actions. Empty
fields show descriptions available in TemplateData. Each parameter has a menu
with its available operations, including inserting, deleting, and setting a
reference-name spelling. The wikitext preview follows the parameter table.
See the [architecture guide](architecture.md#reference-management-sessions) and
[live screenshots](images/README.md).

## Runtime options

Set `window.sourceEditorConfig` before loading the script.

```js
window.sourceEditorConfig = { logLevel: 'warn' };
```

`logLevel` accepts `silent`, `error`, `warn`, `info`, and `debug`, with
`warn` as the default. Startup validates this option once. Reload to apply
a change.

[codemirror]: https://www.mediawiki.org/wiki/Help:Extension:CodeMirror
[reference-previews]: https://www.mediawiki.org/wiki/Help:Reference_Previews
