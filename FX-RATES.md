# Public FX display

Native pages: `/foydali-valyuta.html` and RU/EN/ZH equivalents. Read-only
`GET /api/exchange-rates` serves a snapshot from the existing service.
It never contacts a provider for an individual page view.

- Official Central Bank reference rates use the documented CBU JSON and
  preserve its nominal and effective date. They are not buy/sell quotes.
- Poytaxt Bank and Turonbank publish their own open FX data with timestamps
  and BANK/APP/ATM channel values. USD desk is the default. Nonquoted sides
  are blank; an unavailable currency/channel never falls back to another.
- dollar-kurs.uz authorizes commercial reuse of its documented public feed.
  The feed lacks channel metadata: these rows are always a separate section.
  Their time is the provider's fetch, not a bank's own quote timestamp.
  Provider failures, stale records and duplicate two-bank coverage are omitted.
- Sources are attributed in the UI. No scraping or reuse from valyutalarkursi.uz;
  no promise that a branch will accept these indicative quotes.

The process checks its persistent `fx-rates-cache.json` and attempts refresh
every six hours on the existing server, with limited response sizes/timeouts.
Failed updates keep the last good snapshot explicitly labeled last-known;
without any good snapshot, return unavailable. `FX_RATES_DISABLED=1` is for
offline tests. Run `npm run build` and verify live JSON source statuses;
do not announce availability until egress from Render is verified.
