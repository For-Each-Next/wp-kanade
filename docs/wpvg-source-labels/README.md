# WPVG Source Labels

WPVG Source Labels annotates critic reviews on Metacritic and OpenCritic with
Wikipedia's WikiProject Video games source classifications. Use Tampermonkey
with the Kanade aggregate or the standalone Source Labels script.
[Installation](../../README.md#install-and-use)

## Inspect review sources

Open a game's critic-review list on Metacritic or OpenCritic. Choose a WPVG
label to inspect the matching evidence, source notes, and links to the cited
Wikipedia revision. The dialog flags ambiguous and date-dependent matches.
Use the WPVG menu to refresh the source table or hide unmatched labels.
Errors appear in the interface and the last valid source table stays available.
[WikiProject Video games source table][sources]

## Ownership

Startup checks HTTPS on the apex and `www` hosts. Navigation and route polling
activate annotation on critic-review routes. A document marker coordinates
overlapping installations. A page observer follows changes to the review cards.

The review-site adapter reads outlet names and original links. The source-data
adapter validates manager storage, source revisions, and the response origin.
The source-table parser builds typed records from detached HTML. The matcher
ranks those records against review cards and retains the evidence for each label.
[Settings and cache](../maintenance.md#wpvg-source-labels)

[sources]: https://en.wikipedia.org/wiki/Wikipedia:WikiProject_Video_games/Sources
