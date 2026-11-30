# Meta Profile Editor

Meta Profile Editor edits contributions, barnstars, quotations, and userboxes
on the configured owner's global user page. The standalone userscript is named
**Meta Contributions Editor** in the manager. [Installation](../../README.md#install-and-use)

## Open and edit the profile

Sign in as `For Each ... Next` and open the global user page. Choose **Edit
contributions** on Meta-Wiki or **Edit profile** on a wiki displaying the same
global profile. [Global user page][profile]

Add a contribution from a title, wikilink, or URL. Public metadata and
attribution lookups can fill some fields. Complete any missing values by hand.
Move ongoing entries to **Articles** or **Reviews**, or use the **Barnstars**,
**Quotations**, and **Userboxes** tabs. Select a record from the list to open
its form. On a narrow screen, **Back to list** returns to the record list.
Each contribution note has its own fieldset alongside **Basic information**.
Open **Item preview** to see the rendered record and its highlighted wikitext.
**Delete** and **Save** appear below the whole record.

Moving an ongoing review looks up its title and assessment on the entry's
Wikipedia. An article title becomes the article's discussion title. For a
linked review section, the Wikipedia lookup checks the article's discussion
page and uses its section anchor when a matching heading is found. An
unmatched explicit discussion link stays with the entry. The move keeps the
display text, existing date, and notes. If the lookup is unavailable, the
editor uses the title and assessment it can derive from the draft. Copy
editing starts with the copy-editing assessment.
Reviewing offers peer review and article-class review assessments. The
assessment can be cleared, and the moved record stays editable before saving.

List and wikitext previews use the same item numbers, including while you
filter. Articles, barnstars, quotations, and userboxes count from the top.
In progress and Reviews count from the bottom.

## Review and save

Either review control opens the changed sections and English edit summary.
Rendered previews fit their content and open links in a new tab.
When the draft is unchanged, review can prepare numbering corrections for the
active tab. Finish pending actions and confirm or cancel any removal before
reviewing. Return to editing or choose **Save on Meta-Wiki**. An edit conflict
or session error keeps the draft in the dialog.

## Ownership

The browser checks the signed-in user, title, and view mode. A wiki displaying
the global profile must identify Meta-Wiki as the canonical source. Supported
Wikimedia wikis use the authenticated MediaWiki API. On another wiki displaying
the verified profile, a native installation can open the Meta-Wiki editor with
`personal-gadgets-edit-contributions=1`.

The adapter in `platform/meta-api.ts` checks the owner, page title, namespace,
and revision. `domain/profile-wikitext.ts` updates the editable records while
preserving other source. Each two-digit numbered comment goes before the first
`;` field and its `:` continuation lines. On confirmation, the adapter asserts
the account and saves against the reviewed revision.

[profile]: https://meta.wikimedia.org/wiki/User:For_Each_..._Next
