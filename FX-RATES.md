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

The four homepages display a compact USD/UZS sidebar to the right of the services on wide screens, or above the services on narrow screens. Extra rows can be expanded in place.
It groups confirmed exchange-office quotes separately from channel-unspecified
quotes. The highest and lowest fresh numbers are marked separately in each group and column, not across unverified channels; ties share the mark unless every value is equal. Bank logos are size-optimized local assets from the [Central Bank
directory](https://cbu.uz/en/credit-organizations/banks/head-offices/), mapped
by bank ID; see `data/bank-logo-sources.json`. Bank names stay visible if an
asset is missing. Original currencies and filters remain on the detail page.

The existing server attempts a refresh once per daily window, opening at
10:00 Asia/Tashkent (05:00 UTC). After a restart it catches up only if no
attempt is recorded in the current window. The persistent `fx-rates-cache.json`
keeps the attempt timestamp even when providers fail. Incoming response sizes
and timeouts remain limited.
Failed updates keep the last good snapshot explicitly labeled last-known;
without any good snapshot, return unavailable. `FX_RATES_DISABLED=1` is for
offline tests. Run `npm run build` and verify live JSON source statuses;
do not announce availability until egress from Render is verified.
