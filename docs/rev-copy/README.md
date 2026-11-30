# Revision Copy

Revision Copy prepares wikitext for Wikimedia pages, displayed revisions,
sections, and translation or copy attribution.

## Features

- Copy a page link together with its exact revision or comparison.
- Copy section links and prepare attribution for edit summaries and talk pages.
- Use the site's timestamp language and the selected interface language.

## Install and open

Import `kanade-rev-copy.user.js` in Tampermonkey and reload the wiki page. Use
`kanade-rev-copy.min.js` for a wiki script or a console session. The toolbar appears
above page content. See the [root installation guide](../../README.md#install-and-use).
Disable the userscript or remove the wiki script to uninstall.

## Use

Choose **Copy** to copy available links. Select one link's wikitext with a
click, Enter, or Space to copy it manually. A missing or failed revision
lookup leaves the page link available.

Choose **Tools** to open Advanced copy for an edit summary or talk-page
notice. Enter the source and destination, then review and copy the generated
wikitext.
Hover on a heading's `#` action or press ArrowDown to open its copy menu.
The section menu can seed the same attribution form.
For a translation edit summary or talk-page notice, use **Add a source
section** to list several headings from the source revision.

| Section links                                                     | Translation talk-page notice                                                                     | Translation edit summary                                                                                 |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| ![English section-link copy menu](<images/section copy (en).png>) | ![Simplified Chinese notice with two source sections](<images/translation notice (zh-Hans).png>) | ![Traditional Chinese edit summary with two source sections](<images/translation summary (zh-Hant).png>) |

The screenshots use [Eternal Sonata, revision 1386312181][en-revision] by
[English Wikipedia contributors][en-history] and
[信賴鈴音 ～蕭邦之夢～, revision 95081087][zh-revision] by
[Chinese Wikipedia contributors][zh-history], under
[CC BY-SA 4.0][article-license]. The [image inventory](images/README.md) links
the separate cover and game image terms.

## Reference

- [Usage and configuration](configuration.md).
- [Architecture](architecture.md) and [interface](ui-guidelines.md).

[en-revision]: https://en.wikipedia.org/w/index.php?oldid=1386312181
[en-history]: https://en.wikipedia.org/w/index.php?title=Eternal_Sonata&action=history
[zh-revision]: https://zh.wikipedia.org/w/index.php?oldid=95081087
[zh-history]: https://zh.wikipedia.org/w/index.php?title=信賴鈴音_～蕭邦之夢～&action=history
[article-license]: https://creativecommons.org/licenses/by-sa/4.0/
