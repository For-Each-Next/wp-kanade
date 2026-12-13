# Revision Copy usage and configuration

See the [tool guide](README.md) for installation and everyday copying.

## Options

Set these options before the script runs and reload to apply changes.

```js
window.revCopyConfig = {
  homeWiki: 'w:zh',
  displayWikitext: true,
};
```

`homeWiki` is where copied links will be pasted. Links to that wiki omit an
interwiki prefix. `displayWikitext: false` shows ordinary navigation links in
the row. The copy actions still generate wikitext.

## Home wiki prefixes

| Project           | Example                |
| ----------------- | ---------------------- |
| Wikipedia         | `w:zh`, `w:en`, `w:ja` |
| Wiktionary        | `wikt:en`              |
| Wikibooks         | `b:en`                 |
| Wikinews          | `n:en`                 |
| Wikiquote         | `q:en`                 |
| Wikisource        | `s:en`                 |
| Wikiversity       | `v:en`                 |
| Wikivoyage        | `voy:en`               |
| Wikimedia Commons | `c`                    |
| Meta-Wiki         | `m`                    |
| Wikispecies       | `species`              |
| Wikidata          | `d`                    |
| MediaWiki.org     | `mw`                   |

Use the project's actual language code. Trailing colons are optional. With the
default home wiki, a local example is `[[:Intel 1103]]`. Foreign links use a
prefix such as `[[:w:en:Intel 1103]]` or `[[:c:Category:Intel 1103]]`.
Copied links keep ordinary title and section punctuation in wikitext, as in
`[[:w:en:Fire Emblem: Fortune's Weave]]`.

## Pages and skins

The row works on viewing pages of supported Wikimedia hosts, including
category, talk, file, Special, and missing pages. Known revisions use
permanent links. See [page and revision identity](architecture.md#page-and-revision-identity)
for diff links, timestamp language, and lookup retries.

## Section links

Use the [section controls](ui-guidelines.md#section-controls) to copy a heading
link or open **Advanced copy** for that section. Select **Partial translation**
if you used only part of the selected source.

## Advanced copy

Choose **Translate** or **Copy & paste**, then choose the intended edit summary
or source talk-page notice. Copy & paste can also prepare a cut-page summary.
Select whether the reuse was partial or modified. Review the generated wikitext
and choose **Copy wikitext**.

Enter a title such as `en:Example` or paste a Wikimedia URL into the **From**
and **To** fields. Each label shows the default wiki prefix for a plain title.

| Mode         | From default                                                                           | To default   |
| ------------ | -------------------------------------------------------------------------------------- | ------------ |
| Translate    | Current wiki, or `en` on Chinese Wikipedia. Section actions start on the current wiki. | `zh`         |
| Copy & paste | Current wiki                                                                           | Current wiki |

Changing mode updates the defaults and preserves typed values. An empty field
uses the displayed revision for the current wiki or a language-linked title for
another wiki. A URL can specify its own wiki, revision, and section.

Use `Page title#Section` or a section URL in **From** or **To** to point to a
specific section. In either mode, **Add a source section** searches the source
revision's headings by number, title, or anchor. Nested headings are indented.
Each choice adds a line to **Source sections (optional)**, where you can also
type or edit headings. **§0** adds `#top` for the lead. The attribution includes
the chosen headings and any section specified in **From**. Chinese output
separates section names with `、`.

An English translation notice uses a heading such as **Translated to the
Chinese Wikipedia** and names the selected sections of the article or page.
A blank list and a page reference without a section generate a whole-page
notice.

| Example input                               | Result                                                  |
| ------------------------------------------- | ------------------------------------------------------- |
| `ja:FIRE BIRD (Roseliaの曲)`                | The Japanese article's current revision at lookup time. |
| `w:ja:FIRE BIRD (Roseliaの曲)`              | The same reference with an explicit project prefix.     |
| A Wikimedia URL with `oldid` and `#section` | Its exact revision and decoded fragment.                |
| `ja` or `ja:`                               | Resolve the other endpoint's Japanese language link.    |
| `:ja`                                       | The local page titled `ja`.                             |

Opening the dialog or changing a mode or option can generate output. Follow
the [input completion and retry guidance](../ui-guidelines.md#completing-an-input)
when entering page references. Reload to check a newer revision by title.

A source revision is required. Talk-page notices also require a destination
revision, while an edit summary can name a destination that is yet to be
created. Destination summaries use the destination language. Cut-page summaries
and source talk notices use the source language. Summaries omit final periods.
Edit summaries fit within 255 UTF-8 bytes. Multi-section summaries list
section names after `§§` and cite the source revision. The generator shortens
the revision citation when needed and asks for fewer sections if the full list
still exceeds the limit. A cut summary for a new page needs a title that fits.
Talk notices retain punctuation and a signature. See
[Japanese Wikipedia's translation guidance][translation-guidance].

For example, a Japanese-to-Chinese edit summary can look like this.

```wikitext
翻譯自[[:w:ja:FIRE BIRD (Roseliaの曲)]]（[[:w:ja:Special:PermaLink/110930823|2026年9月7日 10:07:23]]版）
```

Attribution is available in English, both Chinese variants, Japanese, Russian,
Korean, French, German, Spanish, Portuguese, Italian, and Arabic. Copy one pair
at a time.

## Troubleshooting

If the toolbar is missing after importing `kanade-rev-copy.user.js`, check that the
script is enabled and reload the page. In Chrome-based browsers, check
[Tampermonkey's permission to run userscripts][tampermonkey-permission].

If clipboard access fails, allow it for the site or select the text and copy
it manually.

[translation-guidance]: https://ja.wikipedia.org/wiki/Wikipedia:翻訳のガイドライン
[tampermonkey-permission]: https://www.tampermonkey.net/faq.php?locale=en&q=Q209
