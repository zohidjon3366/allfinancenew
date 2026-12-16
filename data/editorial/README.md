# All Finance daily editorial releases

A scheduled review selects significant new Uzbekistan tax, finance, banking,
accounting, audit and economy items. Publish no empty filler and no unsupported
tax interpretation. Use the original official notice or legislation. Distinguish
publication, effective/application dates and the covered groups; do not copy
third-party articles or disclose client records. The automation is operated by
the owner-approved Dot schedule, not an extra Render worker.

1. Add a new `YYYY-MM-DD-short-slug.json` in `data/editorial/releases/`. Use its filename minus .json as
   `id`; `date` is the Asia/Tashkent edition date. Add original `uz`, `ru`,
   `en` and `zh` translations, topic codes and exact official source URLs with
   a known publication and/or effective date. Use the first release as a template. Generate and visually inspect an original
   topic-specific horizontal photo, ideally 1200 × 630, JPG, under 250 KB. Add
   it as `assets/img/news/<id>.jpg` in the same commit and set `image` to
   `/assets/img/news/<id>.jpg`. Do not reuse an earlier image or a generic logo
   banner; the build rejects missing or byte-identical covers.
2. Run `npm run build` and `git diff --check`. Verify headlines, numbers,
   dates, applicability, sources, translations and front-end rendering.
3. Publish on the authorised GitHub main branch. The existing Render deployment
   installs the record once and shows it in the usual News list and management
   dashboard. Verify each locale at `/maqola.html?id=<id>` (prepend locale
   for RU/EN/ZH) and `/api/news?lang=<locale>`.
4. The durable, hidden `.editorial-releases/` receipt directory belongs with the
   CMS persistent data. Restore it with `news.json` from a CMS backup rather
   than restoring only the news file. Never delete receipts to force republishing.
   Editing or deleting an item in the CMS remains authoritative. Do not alter a
   published release JSON expecting it to rewrite the CMS; use an accepted CMS
   correction or publish an expressly labelled correction with a new ID.

The release worker runs at startup during the normal code deploy. A future-dated
release will not appear early and does not trigger its own restart.

The same editorial image is used in all language editions, news cards,
article social metadata, and the Telegram worker. The worker waits for
the article and matching public preview; no generic Telegram image is
substituted, and earlier successful posts are not resent. Existing CMS
images are preserved. Archive release images fill in absent CMS images
at read time without rewriting the archive. A new manual CMS publication
requires its own cover; drafts can be saved without one.
