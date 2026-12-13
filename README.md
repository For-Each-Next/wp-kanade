# Kanade

Kanade provides JavaScript tools for editing and maintaining Wikimedia pages
and identifying sources on game review sites.

## Tools

| Tool                                                     | What it does                                                                                        | Userscript                                                  | Minified script                                             |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------- |
| [Source Editor](docs/source-editor/README.md)            | Format wikitext and citations, manage references, and switch to native CodeMirror.                  | [kanade-source-editor.user.js][source-editor-userscript]    | [kanade-source-editor.min.js][source-editor-wiki-script]    |
| [Revision Copy](docs/rev-copy/README.md)                 | Copy page, revision, and section links and prepare attribution wikitext.                            | [kanade-rev-copy.user.js][revision-copy-userscript]         | [kanade-rev-copy.min.js][revision-copy-wiki-script]         |
| [Draft Copy](docs/draft-copy/README.md)                  | Review attributed copies between articles and drafts on Chinese Wikipedia.                          | [draft-copy.user.js][draft-copy-userscript]                 | [draft-copy.min.js][draft-copy-wiki-script]                 |
| [Meta Profile Editor](docs/meta-contributions/README.md) | Edit contributions, barnstars, quotations, and userboxes on the owner's Meta-Wiki global user page. | [meta-contributions.user.js][meta-contributions-userscript] | [meta-contributions.min.js][meta-contributions-wiki-script] |
| [Article Assessor](docs/wpvg-assessor/README.md)         | Assess video game articles, register new pages, and archive the new-page list on Chinese Wikipedia. | [wpvg-assessor.user.js][wpvg-assessor-userscript]           | [wpvg-assessor.min.js][wpvg-assessor-wiki-script]           |
| [WPVG Source Labels](docs/wpvg-source-labels/README.md)  | Label reviews on Metacritic and OpenCritic using Wikipedia's video game source classifications.     | [wpvg-source-labels.user.js][wpvg-source-labels-userscript] | [wpvg-source-labels.min.js][wpvg-source-labels-minified]    |

The wiki tools support English, Simplified Chinese, and Traditional Chinese.
Source Editor, Revision Copy, and Article Assessor also support Japanese and
Russian. WPVG Source Labels uses Traditional Chinese.

## Install and use

Both [kanade.user.js][kanade-userscript] and [kanade.min.js][kanade-wiki-script]
contain all six tools. Choose one aggregate or the individual scripts you need.
Downloads follow the [latest release][latest-release].

- **Userscript manager.** Import the `.user.js` file into Tampermonkey. You can
  also paste the entire `kanade.min.js` or `wpvg-source-labels.min.js` into the
  Tampermonkey script editor. Source Labels needs the manager's storage, menu,
  style, and cross-origin request APIs.
  [Tampermonkey documentation][tampermonkey]
- **Wiki account.** Paste the complete `.min.js` file for Kanade or a wiki tool into
  `Special:MyPage/common.js` on a supported wiki or `Special:MyPage/global.js`
  on Meta-Wiki to load it across supported Wikimedia wikis.
- **Temporary wiki session.** Paste the complete `.min.js` file into the
  browser console on a supported wiki page.

Reload after installing a persistent copy, then follow the tool guide above.

### Choose which tools run on a page

Add these query parameters to the page URL before loading it. They work with
both installation formats and apply to that page load.

- `?kanade-allow=source-editor` runs only Source Editor where it is supported.
- `?kanade-disallow=rev-copy` skips Revision Copy.
- `?kanade-disallow=all` skips Kanade on that page.

Use any [registered tool ID](docs/architecture.md#tools-and-ownership) or
`all`. Separate multiple IDs with commas or repeat the parameter. See the
[selection rules](docs/architecture.md#page-startup-selection).

## Configuration and data

- [Source Editor settings](docs/source-editor/control-panel.md#settings-and-source-formatting)
  and [runtime options](docs/source-editor/control-panel.md#runtime-options)
- [Revision Copy options](docs/rev-copy/configuration.md#options)
- [Data storage and removal](docs/maintenance.md#data-and-storage-inventory)

## Build and verify

Run `npm ci` and `npm run verify:source` from a Kanade checkout to verify
the source. The development guide covers building the distribution and
running the browser suite in the same checkout. [Development](docs/development.md)

The [script index][script-index] lists install and update paths.
The [release record][release-record] identifies the Kanade source revision,
and the [distribution manifest][distribution-manifest] lists the asset hashes.

## License and credit

Project-owned material uses [CC0 1.0 Universal](LICENSE).
Source Editor builds on [Cacycle's wikEd](https://en.wikipedia.org/wiki/User:Cacycle/wikEd).
Reused code, data, images, and article text retain their applicable terms. See
[third-party notices](THIRD-PARTY-NOTICES.md).

[source-editor-userscript]: https://github.com/For-Each-Next/wp-kanade/releases/latest/download/kanade-source-editor.user.js
[source-editor-wiki-script]: https://github.com/For-Each-Next/wp-kanade/releases/latest/download/kanade-source-editor.min.js
[revision-copy-userscript]: https://github.com/For-Each-Next/wp-kanade/releases/latest/download/kanade-rev-copy.user.js
[revision-copy-wiki-script]: https://github.com/For-Each-Next/wp-kanade/releases/latest/download/kanade-rev-copy.min.js
[draft-copy-userscript]: https://github.com/For-Each-Next/wp-kanade/releases/latest/download/draft-copy.user.js
[draft-copy-wiki-script]: https://github.com/For-Each-Next/wp-kanade/releases/latest/download/draft-copy.min.js
[meta-contributions-userscript]: https://github.com/For-Each-Next/wp-kanade/releases/latest/download/meta-contributions.user.js
[meta-contributions-wiki-script]: https://github.com/For-Each-Next/wp-kanade/releases/latest/download/meta-contributions.min.js
[wpvg-assessor-userscript]: https://github.com/For-Each-Next/wp-kanade/releases/latest/download/wpvg-assessor.user.js
[wpvg-assessor-wiki-script]: https://github.com/For-Each-Next/wp-kanade/releases/latest/download/wpvg-assessor.min.js
[wpvg-source-labels-userscript]: https://github.com/For-Each-Next/wp-kanade/releases/latest/download/wpvg-source-labels.user.js
[wpvg-source-labels-minified]: https://github.com/For-Each-Next/wp-kanade/releases/latest/download/wpvg-source-labels.min.js
[kanade-userscript]: https://github.com/For-Each-Next/wp-kanade/releases/latest/download/kanade.user.js
[kanade-wiki-script]: https://github.com/For-Each-Next/wp-kanade/releases/latest/download/kanade.min.js
[latest-release]: https://github.com/For-Each-Next/wp-kanade/releases/latest
[tampermonkey]: https://www.tampermonkey.net/documentation.php
[script-index]: https://github.com/For-Each-Next/wp-kanade/releases/latest/download/script-index.json
[release-record]: https://github.com/For-Each-Next/wp-kanade/releases/latest/download/kanade-release.json
[distribution-manifest]: https://github.com/For-Each-Next/wp-kanade/releases/latest/download/manifest.json
