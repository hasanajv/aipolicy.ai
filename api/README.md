# aipolicy API

One TypeScript service (Hono on Node 22) with PostgreSQL. It backs the site's forms: anonymous registry
reports, the newsletter, and the contact form.

```bash
npm install
cp .env.example .env              # fill in HASH_SECRET and REPORT_ENCRYPTION_KEYS
npm run dev                       # http://localhost:8787  (set DATABASE_URL=pglite://memory to skip Postgres)
npm test                          # 15 tests against an in-memory Postgres (PGlite)
docker compose up                 # Postgres 17 + API
```

Connect the site by building it with `PUBLIC_API_BASE=https://api.example` (see `../site/README.md`).
Without that variable the site's forms stay front-end only.

## Endpoints

| Method & path | Purpose | Protection |
| --- | --- | --- |
| `POST /v1/reports` | Anonymous report. Returns the reference ID (claim code) **once**. | captcha, 5/h per client, `Idempotency-Key` |
| `POST /v1/reports/lookup` | Status and message thread for the code holder | 10/h, constant-time miss |
| `POST /v1/reports/messages` | Reporter writes to the analyst (anonymous inbox, no e-mail) | 10/h |
| `DELETE /v1/reports` | Self-service erasure with the code (GDPR Art. 17) | 10/h |
| `POST /v1/subscriptions` | Newsletter sign-up, double opt-in; same answer for every address | captcha, 5/h |
| `POST /v1/subscriptions/confirm` | Confirms from the e-mailed link (posted by the site's confirm page) | single-use token |
| `POST /v1/subscriptions/unsubscribe` | One-click unsubscribe; keeps a suppression hash only | token |
| `POST /v1/contact` | Contact enquiry: stored, then e-mailed to `CONTACT_INBOX` | captcha, 5/h |
| `GET /v1/health` | Liveness | — |

## Security and privacy model

- **No IP addresses are stored.** Rate limiting keys are HMACs of client + day, deleted after 24 h. Request bodies are never logged.
- **Report free text is encrypted by the app** (AES-256-GCM, versioned keys from `REPORT_ENCRYPTION_KEYS`). Story, notes, organisation, system name and link are unreadable to someone holding only the database. Each ciphertext is bound to its report and field.
- **Claim codes:** the reporter gets `AIP-XXXXXX-XXXX-XXXX-XXXX-XXXX-XXXX`. The first part is the reference; the rest is a 100-bit secret stored only as an Argon2id hash. Lost codes cannot be recovered, by design.
- **Coarse data only:** age and gender are the form's bands; the submission date is stored to the day.
- **Retention** (`npm run purge`, run daily): reports are reduced to coded fields after `REPORT_RETENTION_MONTHS` (24); rate-limit rows and idempotency keys after 24 h; unconfirmed sign-ups after 7 days; contact enquiries after 36 months.
- CORS is limited to `SITE_ORIGINS`; bodies over 64 KB are refused; unknown fields are rejected.

## Not built yet (needs decisions or accounts first)

- **Staff console** for triage, verification, outbound inbox messages and the `report_events` audit trail (needs staff accounts with MFA).
- **Evidence uploads** (needs encrypted object storage in CH/EU and virus scanning).
- **Newsletter sending.** The list and double opt-in exist; issues are sent from a separate list tool. `unsubscribeToken()` gives the one-click link per address.
- **Accounts** for Hub and Advisory clients, Hub data (jurisdictions, instruments, crosswalks), DSAR intake.
- **Production choices:** EU/Swiss hosting, managed Postgres with backups, KMS for keys, an EU mail provider with SPF/DKIM/DMARC, and a captcha (Turnstile is wired in; a privacy-preserving alternative may suit better).

Legal prerequisites (DPIA, records of processing, DPO, consent text) come before real reports are accepted.

## AI Policy News (newsroom)

Headlines for the website newsroom (`/newsroom/`) and the app's AI News tab.

- **Sources:** `news-sources.json`. Add each publisher's RSS/Atom feed URL and set `active: true`. Feeds are empty until an engineer verifies them.
- **Collector:** `npm run news:ingest`. Run it every 30–60 minutes (cron or a scheduled job).
  - Requests use the stored ETag / Last-Modified, a 15 s timeout, a 5 MB cap and an identifying User-Agent.
  - Only headline, link, date, publisher and a short excerpt are stored; full articles are never fetched.
  - Items from general sources are kept only when they mention AI.
  - Duplicates across sources are removed by canonical URL (tracking parameters stripped).
  - Each item is tagged by jurisdiction (EU, UK, US, CH, INT, …) and topic (legislation, enforcement, guidance, standards, rights) with transparent keyword rules in `src/news/classify.ts`.
  - Headlines are kept for 18 months.
- **API:** `GET /v1/news?jurisdiction=EU&topic=enforcement&q=…&limit=20&before=<cursor>`. It is public and cached for 5 minutes.
- **Takedown:** `UPDATE news_items SET hidden = true WHERE id = …` removes an item from the feed without losing the record.
- **Next step:** if you want summaries written by a model, add them as a separate, clearly labelled field. Do not overwrite the publisher's own excerpt.
