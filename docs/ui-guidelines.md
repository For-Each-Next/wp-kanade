# UI guidelines

Wiki dialogs use MediaWiki's Vue and [Wikimedia Codex][codex] modules. Draft
Copy opens the native wiki edit form. WPVG Source Labels uses native controls,
a dialog, and scoped CSS on review sites. [WP interface guidance][wp-interface]

## Default components and layout

Keep Codex defaults and use host [design tokens][codex-tokens] in scoped CSS.
Preserve native headings, tool links, and article content.

Follow [Codex form spacing][codex-form-spacing]. Use 24 px between sections,
16 px between fields and their section headings, and 12 px between choices or
footer actions. Let Codex fields supply their default spacing in a simple stack.
When a container sets the spacing with `gap`, reset the corresponding field
margins. Keep visible labels 4 px from controls on desktop and 8 px on mobile.
Use 12 px inside a module containing a group of fields and 24 px inside one
containing the entire form.
Use whitespace and headings to group fields. Keep dividers where they mark a
component boundary or make data rows easier to follow.

Use the default [Dialog][codex-dialog] width for forms. Keep wider tables,
comparisons, and previews within the viewport. Stack columns as space narrows.

Use sentence-case task titles, labels for values, and placeholders for examples.
Name the target page in a write review.

## Fields and actions

Use [Field][codex-field] for labels and validation. Group related inputs in a
labeled fieldset and give every field its own label. Use
[ToggleSwitch][codex-switch] for immediate settings, buttons for commands, and
checkboxes for draft choices applied later.

Place the primary action at the reading end of a row or first in a stack. Match
keyboard order to visual order. Label icon buttons and preserve focus as rows
change. [Codex action guidance][codex-action-order]

Keep native titles, close controls, and footer actions reachable while the body
scrolls. Explain blocked actions. Validate completed inputs and submissions.
Retain entered values and focus the first invalid field after a failed submission.

## Loading and request feedback

Use [ProgressBar][codex-progress-bar] for a region or dialog and
[ProgressIndicator][codex-progress-indicator] for a single item. Label the
operation. Use indeterminate progress until there is a meaningful total.

Show completion beside the affected content. Preserve drafts and reviewed
results through failures and mark superseded results stale.

## State lifetime and saved configuration

| Lifetime                   | Use                                                                                                                 |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Dialog memory              | Unapplied form values, selected source, and request identity. Dispose listeners and invalidate requests on close.   |
| Page memory                | Bounded lookups and disposable caches. Recheck page, editor, and input identity.                                    |
| Session storage            | Validated snapshots or recovery scoped to the tab and origin.                                                       |
| Local storage              | Preferences and intentionally persistent queues. Save explicitly, validate on read, and document reset or recovery. |
| Userscript manager storage | Source Labels preferences and validated source-table cache. Data follows the installed script identity.             |

Use the shared [key and schema rules](architecture.md#runtime-identity). Scope
account-dependent stores by wiki and account. Keep pending work available
after storage errors. See the [storage inventory](maintenance.md#data-and-storage-inventory).

## State, language, and review

### Completing an input

Run lookups and checks after a paste updates the value, Enter in a single-line
input, or blur. Preserve newlines in multiline inputs and let IME composition
finish before processing completion. Typing updates the draft and invalidates
older output. Reuse equal pending or successful requests and let a deliberate
completion retry a failure.

Accept results while their input, host, and owning session still match. Follow
the tool's review policy and require an explicit apply or save action.

### Feedback and lifecycle

Preserve source, selection, and undo history through optional failures. Render
user and API text safely. Label actions by their effect, such as saving
preferences, applying source changes, copying text, or publishing wiki edits.
Restore focus to the opener when a dialog closes and release only owned
resources.

### Interface language

Maintain matching keys and placeholders across a tool's catalogs. Resolve
the wiki interface language and variant once. Use base catalogs for regional
Japanese and Russian tags when those languages are available, and English for
unsupported wiki locales. Use Taiwan vocabulary for Traditional Chinese,
including **設定**, **清單**, **字元**, **原始碼**, and **語法凸顯**.
Keep article text, citation details, and timestamps in their source
conventions.

## Verification

Check 375 × 667, 683 × 768, and 1366 × 768 CSS pixels. Check long translations,
reading order, keyboard operation, visible focus, labels, errors, progress, and
reachable actions. For manual acceptance, record the browser, assistive
technology, locale, and workflow. See
[maintenance](maintenance.md#release-assessment) and
[screenshot guidance](development.md#maintain-documentation-and-screenshots).

[codex]: https://doc.wikimedia.org/codex/latest/
[codex-tokens]: https://doc.wikimedia.org/codex/latest/using-codex/developing.html#using-design-tokens
[codex-form-spacing]: https://doc.wikimedia.org/codex/latest/style-guide/constructing-forms.html#spacing
[codex-dialog]: https://doc.wikimedia.org/codex/latest/components/demos/dialog.html
[codex-field]: https://doc.wikimedia.org/codex/latest/components/demos/field.html
[codex-switch]: https://doc.wikimedia.org/codex/latest/components/demos/toggle-switch.html
[codex-action-order]: https://doc.wikimedia.org/codex/latest/style-guide/using-links-and-buttons.html#types-and-order-of-buttons
[codex-progress-bar]: https://doc.wikimedia.org/codex/latest/components/demos/progress-bar.html
[codex-progress-indicator]: https://doc.wikimedia.org/codex/latest/components/demos/progress-indicator.html
[wp-interface]: https://github.com/For-Each-Next/wp/blob/trunk/docs/tool-design.md#interface
