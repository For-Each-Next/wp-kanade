# CS1 validation and TemplateData

Source Editor uses TemplateData to offer citation fields and labels. It uses
the host wiki's rendered CS1 tracking categories to review the references in
the user's draft. [Source Editor architecture](architecture.md#wiki-specific-content-policy-and-metadata)

## Refresh citation fields

Run the updater from Kanade after installing its locked dependencies.

```sh
npm run update:template-data
npm run verify:source
```

The updater reads the supported templates from
`src/source-editor/domain/templates.ts`, then retrieves TemplateData from
English and Chinese Wikipedia with `curl`. It uses the English parameter
order and metadata where available and adds distinct Chinese fields. Fetch
failures or templates missing from both sites stop the update before it writes
files.
Review canonical titles, field order, aliases, and date types in
`src/source-editor/config/citation-template-data/generated/`. Other
citation templates use TemplateData from the current wiki.
