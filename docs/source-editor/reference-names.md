# Reference Names

Source Editor generates stable reference names from citation authors,
dates, source identities, and part locators. Structured HTML comments can
override one component or exclude a field without changing displayed citation
text.

## Named footnote reuse

Source Editor uses single spaces in generated names, including between
authors, years, locators, and numeric collision suffixes. For example, the
second distinct Watts citation from 2026 uses `name="Watts, 2026b"`.
Full-page formatting updates underscore-separated citation names together
with their reuses. Selection and section formatting keep existing
names so references elsewhere on the page can still use them.

An existing footnote is matched by its name and reference group together.
Forward calls such as `<ref name="Book" />` can appear before their full
definition. A rename updates the definition and its reuses together, including
native sub-references with different `details` values. In prose, `group=""`
selects the default group. List-defined references inherit their enclosing
list's group.

Source Editor decodes names and groups once before matching. `é` and
`&eacute;` identify the same value. An escaped literal such as `&amp;eacute;`
retains its own identity when formatting, converting a `{{r}}` call, or
previewing or reusing a source. Generated names retain bare ampersands such
as `A & B` and unknown entity text. Output escapes quotes, angle brackets,
and recognized entity sequences that are part of a name's literal value.

Repeated identical full definitions share one source entry. Editing that source
updates identical copies together. Conflicting full definitions are kept in
place during formatting so Cite can continue reporting the conflict. See
[Help:Cite on multiple uses of a footnote](https://www.mediawiki.org/wiki/Help:Cite#Multiple_uses_of_the_same_footnote)
and [sub-referencing](https://meta.wikimedia.org/wiki/WMDE_Technical_Wishes/Sub-referencing).

## Name aliases

For a non-Latin author or organization name, an HTML comment beginning with `#`
supplies its reference-name form without changing the citation display:

```wikitext
| author = 山田花子 <!-- # Yamada, Hanako -->
| publisher = セガ <!-- # Sega -->
```

Formatting puts one space between the value and its reference-name comment,
and normalizes the comment to `<!-- # Alias -->`. Both `<!-- # Alias -->` and
`<!--# Alias -->` are accepted as input.

The source editor fills a reference-name spelling when the same creator has
one known spelling in the article or draft. The row menu can fill it again or
edit it. The spelling appears after the value while the field is unfocused.
A highlighted row uses non-Latin text in the reference name and has no
alternate spelling.

## Source identities

On a `url` field, the same comment supplies an explicit source-identity key.
The actual URL is the fallback key, so only continuation pages need to point
back to an unmarked base page:

```wikitext
| url = https://example.test/interview
| page = 1
```

```wikitext
| url = https://example.test/interview/2 <!-- # /interview -->
| page = 2
```

The real links remain unchanged. Matching source keys suppress same-year letter
suffixes and allow page values to distinguish reference names.

## Exclusion directives

Add `!no-author` to a field's comment to exclude that field from the
author-fallback chain. It can share a comment with a reference-name override:

```wikitext
| website = 游民星空 <!-- !no-author # Youmin Xingkong -->
```

The corresponding `!no-date` and `!no-part` directives exclude a field from the
reference name's date or part locator:

```wikitext
| publication-date = 2025-05-20 <!-- !no-date -->
| time = 1:15:41 <!-- !no-part -->
```
