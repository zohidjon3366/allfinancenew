# Maintaining the Useful information pages

Review the public BuxgalterPRO calendar, rent and current-information pages
for leads. Verify each relevant change with the current official law or notice,
including the effective date and specific taxpayers to whom it applies.
For rental rates verify local Kengash decisions; do not guess rates or copy
whole third-party pages. If there is no verified change, do not publish.

- Update `calendar.json` with ISO dates, stable unique IDs, categories
  (`hisobot`, `hisobot_tolov`, `tolov`, `ariza`, or `boshqa`), official URLs,
  and independently reviewed Uzbek, Russian, English and Chinese text.
  Retain historic entries unless explicitly archiving them. Published dates
  share the native calendar controls and are not written to the CMS.
- Update `rent.json` only for sourced rent-law notes, not table data.
  Any rate change requires evidence for the locality and a separate
  update of the appropriate CMS table.
- Set `checked` to the date reviewed when content changes. Run
  `npm run build` (includes `node scripts/verify-useful-sources.js`)
  and `git diff --check`. No HTML generation is needed for data updates.
- Publish via existing GitHub/Render, then check the four locale calendar and
  rent pages. Confirm that date/month/type/search controls and previously
  stored July items (or other archived entries) still work.
- The Render volume, CMS seed and admin API are independent and untouched.
  There is no new service and no public write endpoint.

The public service directory and original guides are in `links.json`. Use exact
official service or document URLs (an operator must be in the official directory),
write original local text and cite the primary legal sources. The read-only overlay
removes BuxgalterPRO navigation without rewriting saved CMS data. Run the same build
checks, then click each local guide card and verify the sidebar and legislation tiles.
