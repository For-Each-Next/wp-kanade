# Source Editor screenshots

| Screenshot                                     | View                                                       | Source and contributors                                                                         |
| ---------------------------------------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| [Formatting](<formatting (en).png>)            | **Enable CodeMirror by default** above highlighted source. | [Nintendo, revision 1379167316][en-nintendo], [English Wikipedia history][en-history].          |
| [Edit citation](<edit citation (zh-Hans).png>) | A citation's parameters and block wikitext preview.        | [信賴鈴音 ～蕭邦之夢～, revision 94743103][zh-sonata], [Chinese Wikipedia history][zh-history]. |
| [Sources](<sources (zh-Hant).png>)             | The reference manager's existing source list.              | [信賴鈴音 ～蕭邦之夢～, revision 94743103][zh-sonata], [Chinese Wikipedia history][zh-history]. |

## Capture procedure

Prepare the build and browser described in the
[capture setup](../../development.md#maintain-documentation-and-screenshots).

```sh
node scripts/source-editor/capture-live.mjs
```

Use Playwright Chromium and live wikitext source pages at 1366 × 768, DPR 1.
The script scrolls to the English edit box, uses WikiEditor's native resize
handle to size the textbox to nearly the viewport height, and enables
CodeMirror through the bottom-right shortcut if needed. The Chinese images open
the reference manager and leave the underlying article source unchanged. The
edit example opens “ディレクションチームインタビュー” and scrolls to the last
citation parameters above the wikitext preview. Native notices are dismissed
as capture preparation.

Use `--locales=en,zh-Hans` for a subset. The
[capture ledger](live-captures.json) holds the exact source revisions,
dimensions, and hashes. The script checks the original source and read-only
state before taking each image.

## Attribution

The article source and citations are licensed
under [CC BY-SA 4.0][article-license].
[Third-party notices](../../../THIRD-PARTY-NOTICES.md) credits the test fixtures.

[en-nintendo]: https://en.wikipedia.org/w/index.php?oldid=1379167316
[en-history]: https://en.wikipedia.org/w/index.php?title=Nintendo&action=history
[zh-sonata]: https://zh.wikipedia.org/w/index.php?oldid=94743103
[zh-history]: https://zh.wikipedia.org/w/index.php?title=信賴鈴音_～蕭邦之夢～&action=history
[article-license]: https://creativecommons.org/licenses/by-sa/4.0/
