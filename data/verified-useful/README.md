# Maintaining the Useful information pages

The existing Render volume (including `useful-admin-data.json` and its
admin UI) is independent of these source-checked, public annotations.
The generated HTML sits before the existing dynamic calendar/rent component
in the four locales. It does not reset the stored calendar or rent table.

Daily review: use BuxgalterPRO's public calendar/rent/current-information
pages to spot changes. Check the relevant official notice and current law
first; check the effective date, special cases and, for local rental rates,
the applicable Kengash decision. Do not transcribe whole third-party pages,
infer a local rate, or move a special-date deadline based only on weekend rules.

- Add/update only verified deadline entries in `calendar.json`. Keep older
  entries unless explicitly archiving them, use YYYY-MM-DD local dates, a
  primary-source HTTPS link and independently reviewed UZ, RU, EN, ZH text.
- Update `rent.json` only for the verified statutory note. It does not set
  numeric rates; if applicable rates change, review the official local
  source and update the appropriate stored table separately.
- Set `checked` to the review date when content changes, run
  `node scripts/render-verified-useful.js --write`, `npm run build` and
  `git diff --check`. Submit the data and the eight generated-page diffs
  together; publish via the existing GitHub/Render service. No new service
  or public write endpoint is needed.
- Verify the four live calendar and rent pages and confirm the original
  `/api/useful-custom/calendar` and `/api/useful-custom/rent` data still load.
  If there are no supported changes, do not publish a new build.
