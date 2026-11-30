# Third-party notices

All project-owned code and documentation in Kanade is dedicated under
[CC0-1.0](LICENSE). The following third-party material retains its own terms.
The project's dedication does not relicense fetched wiki content, icons, libraries,
or contributors' article text.

Installation scripts carry the notices declared in the owning script repositories.
Kanade includes those notices with the compiled tools. This file also records
documentation and test-fixture credits, fetched-content terms, and licenses.

## Codex icons

This distribution includes selected icon artwork and vector paths from
`@wikimedia/codex-icons` 2.8.0. The artwork is by the Wikimedia Foundation Design
System Team and contributors, from the [Codex icon collection](https://doc.wikimedia.org/codex/latest/icons/overview.html),
under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Selected icon data
is bundled and minified; the artwork is otherwise unmodified. The package
software has the MIT license reproduced below.

## HTML entity decoder

Source Editor includes the HTML entity decoder and named entity table from
[`entities` 9.0.0](https://github.com/fb55/entities/tree/v9.0.0), by Felix Böhm
and contributors, under the BSD-2-Clause license reproduced below.

## Wikimedia data

Bundled Wikimedia data retain their applicable project status and terms. The
[Wikimedia Terms of Use](https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use)
describe reuse licenses and attribution. The software license does not change
the source data's terms.

## Source Editor citation template data

Citation TemplateData snapshots in `src/source-editor/config/citation-template-data/`
come from the [English Wikipedia TemplateData API](https://en.wikipedia.org/w/api.php?action=templatedata&format=json&titles=Template%3ACite_web)
and [Chinese Wikipedia TemplateData API](https://zh.wikipedia.org/w/api.php?action=templatedata&format=json&titles=Template%3ACite_web).
Generated modules identify their templates and source data. The
[TemplateData maintenance guide](docs/source-editor/cs1.md)
describes the update workflow.

## MediaWiki site configuration

Bundled namespace names and aliases reflect MediaWiki site configuration.

## Fetched Wikimedia content

Cached source template markup, metadata, citations, article excerpts, previews,
Wikidata responses, and the WikiProject Video games source table retain their
applicable source terms. The
[Wikimedia Terms of Use](https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use)
describe reuse licenses and attribution for fetched content and submitted
contributions.

## Article fixtures and screenshots

The Source Editor citation regression excerpt contains reference and heading excerpts
from [《地球冒险3》, revision 94690392](https://zh.wikipedia.org/w/index.php?title=%E5%9C%B0%E7%90%83%E5%86%92%E9%99%A93&oldid=94690392),
by [Chinese Wikipedia contributors](https://zh.wikipedia.org/w/index.php?title=%E5%9C%B0%E7%90%83%E5%86%92%E9%99%A93&action=history),
under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
It retains inline definitions, forward references, and template-valued `details`
attributes while omitting article prose and other sources for regression tests.

The [Source Editor image inventory](docs/source-editor/images/README.md)
credits the article revisions and contributors for its Nintendo and Eternal
Sonata captures. The [Revision Copy image inventory](docs/rev-copy/images/README.md)
credits the article text and media in its captures. Revision Copy's
[wiki fixtures](https://github.com/For-Each-Next/wp-kanade-rev-copy/blob/trunk/tests/rev-copy/fixtures/wiki-examples.json) record the Intel 1103
source revisions and the terms for their Commons media.

The Article Assessor source fixture uses
[BanG Dream! 少女樂團派對, revision 94028176](https://zh.wikipedia.org/w/index.php?title=BanG%20Dream!%20%E5%B0%91%E5%A5%B3%E6%A8%82%E5%9C%98%E6%B4%BE%E5%B0%8D&oldid=94028176),
by [Chinese Wikipedia contributors](https://zh.wikipedia.org/w/index.php?title=BanG%20Dream!%20%E5%B0%91%E5%A5%B3%E6%A8%82%E5%9C%98%E6%B4%BE%E5%B0%8D&action=history),
under CC BY-SA 4.0. The fixture also includes a user-supplied lead from
[Talk:BanG Dream! 少女樂團派對](https://zh.wikipedia.org/wiki/Talk:BanG_Dream!_少女樂團派對),
by the [talk-page contributors](https://zh.wikipedia.org/w/index.php?title=Talk:BanG_Dream!_少女樂團派對&action=history),
under CC BY-SA 4.0. The fixture metadata records the supplied provenance.
The [Article Assessor image inventory](docs/wpvg-assessor/images/README.md)
credits the article, talk-page, and category revisions and the portrait
by BLAST Premier.

## Host runtimes and development dependencies

Production Vue and Codex components come from MediaWiki ResourceLoader. They
are not bundled as additional runtimes. Their packages and all build/test tools
retain the licenses distributed with the dependencies.

## MIT: Codex icon software

```text
MIT License

Copyright (c) 2011-2022 Wikimedia Design & OOUI team and other contributors.

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
"Software"), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE
LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION
OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION
WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

## BSD-2-Clause: entities

```text
Copyright (c) Felix Böhm
All rights reserved.

Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:

Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.

Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.

THIS IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS,
EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

## BSD-3-Clause: diff

Draft Copy bundles the `diff` 9.0.0 line-change implementation by Kevin Decker
and contributors. [jsdiff](https://github.com/kpdecker/jsdiff)

```text
BSD 3-Clause License

Copyright (c) 2009-2015, Kevin Decker <kpdecker@gmail.com>
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this
   list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

3. Neither the name of the copyright holder nor the names of its
   contributors may be used to endorse or promote products derived from
   this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```
