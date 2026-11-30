# Revision Copy interface

Follow the shared [UI guidelines](../ui-guidelines.md) and preserve the native
skin's headings, links, and article markup.

## Placement and layout

Place the native row immediately above parsed content, at
`.vector-body-before-content` on Vector 2022 or its equivalent on other skins.
Use zero row margin and allow wrapping. Render the page link and available
revision link, then the **Copy** and **Tools** actions. Literal wikitext uses
inline code. Actions use the skin font in the shared bracketed action group.

Show the row immediately with three dots in the timestamp position while the
revision loads. Enable **Copy** when the lookup settles. A failed or
unavailable revision leaves a page-only row. Keep the row usable with keyboard
focus, a narrow screen, and dark mode. Hide it when printing.

## Interaction

**Copy** copies both available links. Enter or Space activates a focused
action. Activating a literal link selects its text for native copying.
In ordinary-label mode, the anchors navigate to the displayed page and
revision. Announce success after the clipboard write.

**Tools** opens the Codex Advanced copy dialog. Use its default width and
native actions. Stack borderless fieldsets for **Action**, **Use in**,
**From**, **To**, and **Content** in that order with 24 px between groups.
Include the default wiki prefix in each page reference label. Place the
**Wikitext** preview below **Content**. Preserve Tab order and keep footer
actions reachable while the body scrolls.

Place the two-row optional source-section list under the source page field in
both modes. The searchable combobox numbers and indents headings and adds one
heading per line. Commit manual edits on paste or blur and keep Enter available
for inserting a line break.

Display generated text in a selectable, read-only preview and show progress
there while fetching. The preview can wrap after `/`, `|`, and `#` and keeps
bracket pairs together. The clipboard receives the generated wikitext with its
original newlines.
Follow [input completion](../ui-guidelines.md#completing-an-input).
Allow copying when checked output is ready. Show feedback in the dialog footer
while the form is open. See
[reference inputs and examples](configuration.md#advanced-copy).

## Section controls

Keep the compact `#` control outside the heading's text flow. Click, Enter,
or Space copies the page-section link. A short dwell or ArrowDown opens **Copy
link**, **Copy permalink**, **Copy both**, and **Advanced copy**.
Omit unavailable revision actions and dismiss the popup with Escape. **Advanced
copy** opens the same dialog with the section as its source.

## Visual checks

Review the native row and dialog at desktop, narrow, and mobile widths.
Check long translated labels, the section picker, keyboard order, and focus
restoration. See the [image inventory](images/README.md).
