# Revision Copy screenshots

| Screenshot                                                 | Viewport at DPR 1 | View and source                                                                                                                                                                                         |
| ---------------------------------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Section copy](<section copy (en).png>)                    | 1366 × 1536       | English heading copy menu for Gameplay on [Eternal Sonata, revision 1386312181][en-revision].                                                                                                           |
| [Translation notice](<translation notice (zh-Hans).png>)   | 1366 × 1536       | Simplified Chinese talk-page notice for Gameplay and Development from [Eternal Sonata][en-revision], with **部分翻译** and **有改动** selected. The form is open on [the Chinese article][zh-revision]. |
| [Translation summary](<translation summary (zh-Hant).png>) | 1366 × 1536       | Traditional Chinese edit summary for Gameplay and Development from [Eternal Sonata][en-revision], with **有改動** selected. The form is open on [the Chinese article][zh-revision].                     |

## Reproduction

Prepare the build and browser described in the
[capture setup](../../development.md#maintain-documentation-and-screenshots).

```sh
node scripts/rev-copy/capture-live.mjs --only=english,zh-hans,advanced
```

The built script runs against live wiki pages and API reads in Chromium.
The English viewport keeps the article title and open section menu in frame.
The taller dialog captures show the form and preview. The talk-page notice
uses the preview's resize handle to show the complete text.
The helper dismisses native notices and records its preparation.
The [capture ledger](live-captures.json) records source revisions, skin,
viewport, capture time, and image and build checksums. The verification
pipeline covers offline skin and responsive-form checks.

## Article and image attribution

The article text is by [English][en-history] and [Chinese][zh-history]
Wikipedia contributors under [CC BY-SA 4.0][article-license].
The [English Xbox 360 cover][en-cover], [Chinese PS3 cover][zh-cover], and
gameplay screenshots retain their file-page terms. [English gameplay image][en-game] ·
[Chinese gameplay image][zh-game]

The notices use Wikipedia's citation and alert icons. [Citation icon][citation-icon] ·
[Alert icon][alert-icon]

The [Japanese article source][ja-revision] is by [Japanese Wikipedia
contributors][ja-history] under [CC BY-SA 4.0][article-license].
Capture and test sources also credit the Wikimedia Commons
[Intel C1103 image][intel-photo] by Thomas Nguyen (Pttn / Stelo.xyz) and the
[Nintendo headquarters image][nintendo-photo] by Tokumeigakarinoaoshima, both
under [CC BY-SA 4.0][article-license]. See the file histories for the
[Nintendo logo][nintendo-logo] and [Japanese flag][flag].
[Third-party notices](../../../THIRD-PARTY-NOTICES.md) records the associated sources.

[en-revision]: https://en.wikipedia.org/w/index.php?oldid=1386312181
[en-history]: https://en.wikipedia.org/w/index.php?title=Eternal_Sonata&action=history
[zh-revision]: https://zh.wikipedia.org/w/index.php?oldid=95081087
[zh-history]: https://zh.wikipedia.org/w/index.php?title=信賴鈴音_～蕭邦之夢～&action=history
[ja-revision]: https://ja.wikipedia.org/w/index.php?oldid=111250103
[ja-history]: https://ja.wikipedia.org/w/index.php?title=トラスティベル_～ショパンの夢～&action=history
[article-license]: https://creativecommons.org/licenses/by-sa/4.0/
[en-cover]: https://en.wikipedia.org/wiki/File:Eternal_Sonata.jpg
[zh-cover]: https://zh.wikipedia.org/wiki/File:Eternal_Sonata.jpg
[en-game]: https://en.wikipedia.org/wiki/File:Eternal-sonata-screenshot.jpg
[zh-game]: https://zh.wikipedia.org/wiki/File:Eternal-sonata-screenshot.jpg
[citation-icon]: https://en.wikipedia.org/wiki/File:Question_book-new.svg
[alert-icon]: https://commons.wikimedia.org/wiki/File:Ambox_important.svg
[intel-photo]: https://commons.wikimedia.org/wiki/File:Intel_C1103.jpg
[nintendo-photo]: https://commons.wikimedia.org/wiki/File:Headquarters_of_Nintendo_Co.,_Ltd.jpg
[nintendo-logo]: https://commons.wikimedia.org/wiki/File:Nintendo.svg
[flag]: https://commons.wikimedia.org/wiki/File:Flag_of_Japan.svg
