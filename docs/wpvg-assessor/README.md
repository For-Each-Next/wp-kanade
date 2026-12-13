# Article Assessor

Article Assessor prepares video-game article assessments, new-page
registrations, and archive edits on Chinese Wikipedia.

## Install and open

Install Kanade or the standalone `wpvg-assessor.user.js` or `wpvg-assessor.min.js`
using the [installation guide](../../README.md#install-and-use). Choose
**Article Assessor** in page tools on a desktop Chinese Wikipedia article or
talk page. When installed in a userscript manager, supported PetScan results can
open Article Assessor on the wiki.

## Use

- Choose **Submit 1 assessment** or **Submit N assessments** to review assessment
  drafts and new-page registrations before saving.
  [Assessment and batch submission](review-workflow.md#background-drafts-and-batch-submission)
- On the unassessed video-game category, choose **Batch assess articles**.
  Choose a class to save in the background and advance to the next article.
  [Category assessment](review-workflow.md#category-assessment)
- On `Category:未知重要度电子游戏条目`, choose **Batch assess importance**.
  The tool highlights the button that matches the English Wikipedia rating
  when available. Choose an importance to save in the background and advance.
  [Importance assessment](review-workflow.md#importance-assessment)
- On `WikiProject:电子游戏/新进条目`, open **Archive tool** to review the
  proposed list and archive edits. [Archiving](review-workflow.md#new-page-list-archiving)

| Full assessment                                                         | Mini assessment with the diff open                                             |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| ![Full assessment and source review](<images/full assessment (en).png>) | ![Mini assessment and proposed source](<images/mini assessment (zh-Hans).png>) |

The screenshots use [EliGE, revision 95764456][article] and
[Talk:EliGE, revision 95749921][talk] by the [article][article-history] and
[talk-page][talk-history] contributors under [CC BY-SA 4.0][article-license].
[The EliGE portrait][portrait] is by BLAST Premier under [CC BY 3.0][photo-license].
See the [image inventory](images/README.md) for the category view and exact captures.

## Reference

- [Architecture](architecture.md) and [storage inventory](../maintenance.md#article-assessor).
- [Local storage reset](review-workflow.md#clear-local-storage).

[article]: https://zh.wikipedia.org/w/index.php?oldid=95764456
[talk]: https://zh.wikipedia.org/w/index.php?oldid=95749921
[article-history]: https://zh.wikipedia.org/w/index.php?title=EliGE&action=history
[talk-history]: https://zh.wikipedia.org/w/index.php?title=Talk:EliGE&action=history
[article-license]: https://creativecommons.org/licenses/by-sa/4.0/
[portrait]: https://commons.wikimedia.org/wiki/File:Elige.png
[photo-license]: https://creativecommons.org/licenses/by/3.0/
