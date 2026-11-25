# aipolicy API

One TypeScript service (Hono on Node 22) with PostgreSQL. It backs the website, the app and the admin panel: Bias Registry reports, AI Policy News,
the monthly newsletter (aipolicy Monthly), the Intelligence Hub and its databases, the observatories, the Research Lab, reader accounts, search and the contact form.

```bash
npm install
cp .env.example .env              # fill in HASH_SECRET and REPORT_ENCRYPTION_KEYS
npm run dev                       # http://localhost:8787  (set DATABASE_URL=pglite://memory to skip Postgres)
npm run typecheck                 # the server code; `npm run typecheck:tests` also checks the tests and scripts
npm test                          # all tests against an in-memory Postgres (PGlite)
npm run test:pg                   # the same tests on a throw-away real PostgreSQL server (docs/TESTING.md)
npm run check:boundaries          # module-boundary lint (also part of npm test)
npm run sources:sync              # keep the central source registry in step (also the hourly worker job)
docker compose up                 # Postgres 17 + API (+ admin panel at /admin)
npm run admin:create -- you@example.org "Your Name"   # first admin account; prints a temporary password
```

Production builds of the site call `https://api.aipolicy.ai` (`../site/.env.production`); set `PUBLIC_API_BASE` to point a
build at another address (see `../site/README.md`). Production runs on Docker: see `../deploy/README.md`, including the
one-time data load (`../deploy/first-data.sh`: Intelligence Hub snapshot, Algorithm Register, Incident Map, the initial
collections of the observatories, the two studies).

`DATABASE_URL=pglite://…` (the embedded database) is for development and tests only: `@electric-sql/pglite` is a
development package and is not in the server image, which always runs on PostgreSQL.

The public API is described at `GET /v1/openapi.json` (`../docs/API.md`). The table below lists the endpoints behind
the website's own forms and accounts.

## Endpoints

| Method & path | Purpose | Protection |
| --- | --- | --- |
| `POST /v2/reports` | The report form (codebook 3.0.0, coded answers). Returns the reference ID (claim code) **once**. Computes priority and flags. | captcha, 5/h per client, `Idempotency-Key` |
| `GET /v1/registry/pulse` | The fortnightly Registry pulse (headline figures for the report page and the app); `{ live: false }` until the threshold | cached 1 h |
| `GET /v1/registry/stats` | Public Registry statistics: totals and trends only; small groups hidden; nothing until `REGISTRY_PUBLIC_MIN` reports qualify | cached 1 h |
| `POST /v1/reports/lookup` | Status and message thread for the code holder | 10/h, constant-time miss |
| `POST /v1/reports/messages` | Reporter writes to the analyst (anonymous inbox, no e-mail) | 10/h |
| `DELETE /v1/reports` | Self-service erasure with the code (GDPR Art. 17) | 10/h |
| `POST /v1/subscriptions` | Newsletter sign-up, double opt-in; same answer for every address | captcha, 5/h |
| `POST /v1/subscriptions/confirm` | Confirms from the e-mailed link (posted by the site's confirm page) | single-use token |
| `POST /v1/subscriptions/unsubscribe` | One-click unsubscribe; keeps a suppression hash only | token |
| `POST /v1/contact` | Contact enquiry: stored, then e-mailed to `CONTACT_INBOX` | captcha, 5/h |
| `GET /v1/health` | Liveness | — |
| `GET /v1/datasets` · `GET /v1/datasets/:id` | Dataset metadata: description, coverage, update policy, version, licence, citation, limitations, methodology link and record counts read live (`../docs/DATASETS.md`). Planned observatories are never listed | cached 5 min |
| `GET /v1/sources` · `GET /v1/sources/:id` | The central source registry, non-sensitive fields only; `access=not_collected` lists sources registered but not collected, e.g. "Not collected: paid access" (`../docs/SOURCE-REGISTRY.md`) | 120 per 10 min, cached 5 min |
| `GET /v1/account/methods` | Which sign-in ways this server offers: `{ email, whatsapp }` | cached 60 s |
| `POST /v1/account/login` · `POST /v1/account/session` | Reader sign-in by e-mail link (`next`: a page on the site to return to) | captcha, 5/h per client, 3 links per address in 15 min |
| `POST /v1/account/whatsapp/start` · `/whatsapp/verify` | Reader sign-in by a 6-digit WhatsApp code: same account system and session as e-mail. `503 whatsapp_not_configured` until `WHATSAPP_*` is set | captcha, 5/h per client, 3 codes per number in 15 min; codes: 10 min, single use, 5 tries |
| `POST/DELETE /v1/account/email` · `POST /v1/account/phone/{start,verify}` · `DELETE /v1/account/phone` | Signed-in reader adds the other sign-in way (verified by the same flows) or removes one while another remains | reader session |
| `POST /v1/account/download-ticket` | `{ path }` of one bulk download with its filters → `{ url, expires_in }`: the same address with a 2-minute ticket | reader session, 60 per 10 min |
| `GET /v1/intel/export.{csv,json}` · `/v1/intel/dataset/download` · `/v1/algorithms/{export.csv,dataset}` · `/v1/incidents/{export.csv,dataset}` | Bulk downloads of the three databases. **Need a reader account** (`Authorization: Bearer` or `?ticket=`), otherwise `401 sign_in_required`; each download is recorded (reader, database, format, filters, time; no IP) | reader session or ticket, 60/h per reader |

## Admin panel

The staff panel is served at `/admin` (UI in `../admin`, API under `/admin/api`). See `../admin/README.md` for roles and the first sign-in.

| Method & path | Purpose |
| --- | --- |
| `POST /admin/api/auth/login`, `/auth/login/code`, `/auth/logout` | Sign in with a password, then a 6-digit code if two-step sign-in is on |
| `GET /admin/api/auth/me` · `POST /auth/password` · `POST /auth/two-step/{setup,enable,disable}` | Own account |
| `GET /admin/api/dashboard` · `GET /meta` | Overview counts, status list, role map |
| `GET /reports` (views, filters, priority order) · `GET /reports/views` · `GET /reports/stats` · `GET /reports/public-preview` · `GET /reports.xlsx` · `GET /reports/:id` · `POST /reports/:id/{status,assign,note,messages,duplicate}` · `PUT /reports/:id/coding` · `GET /inbox` | Registry workflow (see `../docs/REGISTRY.md`). Opening a case file is logged |
| `GET/POST /enquiries[/:id]` | Contact enquiries, open/done, note |
| `GET /subscribers` · `GET /subscribers.csv` · `DELETE /subscribers/:id` | Newsletter list. Removal keeps a suppression hash |
| `GET /news/items` · `POST /news/items/:id` · `GET/POST /news/sources[/:id]` · `POST /news/sources/:id/fetch` | Headlines and feed sources. Sources edited here are no longer overwritten by `news-sources.json` |
| `GET /research/exports` · `POST /research/export` | De-identified CSV with k-anonymity. The person and the purpose are recorded |
| `GET/POST /team[/:id]` · `POST /team/:id/{reset-password,reset-two-step}` | Admins only |
| `GET /activity` | Admins only. Append-only activity log |
| `GET /datasets` | Dataset metadata registry incl. planned observatories (read-only). Admin, analyst, editor |
| `GET /sources` · `GET /sources/meta` · `GET /sources/:id` · `POST /sources` · `PUT /sources/:id` · `POST /sources/:id/{enable,test}` · `POST /sources/sync` | Central source registry: list, search, filter, add, edit, switch on/off, test connectivity (SSRF-safe helper), history. Admin, analyst, editor; editing limited to the roles of the datasets a source feeds; every write logged |

## Security and privacy model

- **No IP addresses are stored.** Rate limiting keys are HMACs of client + day, deleted after 24 h. Request bodies are never logged.
- **Report free text is encrypted by the app** (AES-256-GCM, versioned keys from `REPORT_ENCRYPTION_KEYS`). Story, notes, organisation, system name and link are unreadable to someone holding only the database. Each ciphertext is bound to its report and field.
- **Claim codes:** the reporter gets `AIP-XXXXXX-XXXX-XXXX-XXXX-XXXX-XXXX`. The first part is the reference; the rest is a 100-bit secret stored only as an Argon2id hash. Lost codes cannot be recovered, by design.
- **Coarse data only:** age and gender are the form's bands; the submission date is stored to the day.
- **Retention** (`npm run purge`, run daily): reports are reduced to coded fields after `REPORT_RETENTION_MONTHS` (24); rate-limit rows and idempotency keys after 24 h; unconfirmed sign-ups after 7 days; contact enquiries after 36 months.
- CORS is limited to `SITE_ORIGINS`; bodies over 64 KB are refused; unknown fields are rejected.
- **Reader accounts** (`src/routes/account.ts`): no passwords. E-mail address and mobile number are encrypted by the app and looked up by keyed hashes; sign-in links, WhatsApp codes and session tokens are stored only as keyed hashes. Numbers, codes, links and tokens are never logged. Codes compare in constant time.
- **Download tickets** (`src/account/downloads.ts`): an HMAC (`HASH_SECRET`) over the reader id, the exact path and query, and an expiry 2 minutes ahead. Nothing is stored; a ticket opens only that file with those filters, and dies with the account.
- **WhatsApp sign-in** (`src/account/whatsapp.ts`): WhatsApp Business Platform Cloud API, an approved authentication template carrying the code. Set `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_TEMPLATE_NAME` (and `WHATSAPP_TEMPLATE_LANG`, default `en`). In development, `WHATSAPP_DEV_CODES=1` prints the code to the console instead of sending it (ignored in production). Not yet tried against Meta: see `../docs/LAUNCH-CHECKLIST.md`, "WhatsApp sign-in".

## Not built yet (needs decisions or accounts first)

- **Evidence uploads** (needs encrypted object storage in CH/EU and virus scanning).
- **Paid plans and client accounts** for Hub and Advisory (free reader accounts exist: `/v1/account`, see `src/routes/account.ts`), DSAR intake.
- **Production choices:** EU/Swiss hosting, managed Postgres with backups, KMS for keys, an EU mail provider with SPF/DKIM/DMARC, and a captcha (Turnstile is wired in; a privacy-preserving alternative may suit better).

Legal prerequisites (DPIA, records of processing, DPO, consent text) come before real reports are accepted.

## AI Policy News

The news pages of the website (`/news/`) and the app's AI News tab. Sources, collection, selection, writing, checks,
editorial workflow, costs and the public API (`/v1/news/*`): see [../docs/AIPOLICY-NEWS.md](../docs/AIPOLICY-NEWS.md) and
`../docs/NEWS-SOURCES.md`. The worker collects by itself (job `news`, every 10 minutes); `npm run news:ingest` runs the
collector once by hand. Nothing is public until an editor approves it, unless an administrator switches on automatic
publication in the news settings (off by default).

## Research: the Experiments Lab

Surveys, A/B experiments, choice games, card games and quick polls: design, preview links, pre-registration with a second approver, fieldwork with recruitment links and quality flags, statistics, exports and published results. See `../docs/RESEARCH-LAB.md`.

## Intelligence Hub

Crawler, AI processing, verification, public API `/v1/intel`, admin API `/admin/api/intel`: see [../docs/INTELLIGENCE-HUB.md](../docs/INTELLIGENCE-HUB.md).

## Global Algorithm Register

The Hub's second database: algorithmic and AI systems that public bodies have declared in official registers. Snapshot in `data/algorithm-register/`, code in `src/algorithms/`, public API `/v1/algorithms`,
admin API `/admin/api/intel/register`, monthly refresh without AI: see [../docs/ALGORITHM-REGISTER.md](../docs/ALGORITHM-REGISTER.md).

```bash
npm run register:build-snapshot -- "<research folder>"   # rebuild data/algorithm-register/snapshot-2026-11 from the collectors' output
npm run register:import-snapshot                          # load the snapshot (first import = baseline; running it again adds nothing)
npm run register:refresh -- --dry-run                     # download the automatic sources again and show what would change
npm run register:refresh -- --source nl-algoritmeregister # refresh one source and record a new snapshot
```

## Automation: news, the databases, aipolicy Monthly

See `../docs/ARCHITECTURE.md` for the full picture. In short:

- `npm run worker` runs the schedule (docker compose starts it as the `worker` service).
- `npm run job -- news` runs one job now. Job names: `news`, `news-publish`, `news-daily`, `news-discover`, `hub`, `hub-schedule`, `hub-recheck`, `hub-verify`, `hub-oecd`, `hub-discovery`, `hub-coverage`, `hub-monthly`, `register-monthly`, `incidents-monthly`, `weekly`, `invite`, `reader-alerts`, `pulse`, `sources-sync`, `retention` (the list in `src/worker.ts`). In Docker: `docker compose exec worker node dist/worker.js <job>`.
- Set `OPENAI_API_KEY` + `OPENAI_MODEL` (primary) and `ANTHROPIC_API_KEY` (fallback). Prompts are in `prompts/`.
- `npm run job -- hub-monthly` starts the Intelligence Hub monthly run for the previous month (if it does not exist) and advances it one step; the worker normally does this itself on day 1 at 00:00 UTC (settings `intel.monthly`). It is a worker job, not a system cron, and has not been exercised in production: see `../docs/HUB-MONTHLY.md`. `npm run hub:monthly -- status` shows the schedule and the latest runs.
- `npm run job -- incidents-monthly` queues and carries out the monthly check of the AI Incident Map (Bias Registry) now: candidates from official feeds, link check of published cases, status review flags, snapshot. `npm run incidents:monthly -- --dry-run` reads and reports without writing. `npm run incidents:build-snapshot -- "<research folder>"` and `npm run incidents:import-snapshot` rebuild and load the cases (always in review). No AI; it never publishes. See `../docs/INCIDENT-MAP.md`.
- `npm run job -- register-monthly` queues and carries out a refresh of the Global Algorithm Register now; the worker does this itself on the Hub's monthly day and hour. `npm run register:refresh -- --dry-run` downloads and compares without writing anything. No AI is used. See `../docs/ALGORITHM-REGISTER.md`.
- Nothing is published or sent automatically: stories wait on the News desk, proposed changes to the databases wait for a person in their review lists, and aipolicy Monthly (worker job `weekly`: the job and the folder `src/weekly/` keep their old name) is drafted after each monthly update and sent only after an administrator has read, approved and published it (`../docs/AIPOLICY-MONTHLY.md`).

## Backups

`docker compose up -d` (this folder's all-in-one setup; the production setup in `../deploy/` has its own backup service, see `../deploy/README.md`) also starts a `backup` service: every night at 01:30 UTC it writes a full database backup
(`pg_dump` custom format) to the `backups` volume and keeps 30 days. Bias reports stay encrypted inside the
backup; keep `REPORT_ENCRYPTION_KEYS` safe and separate, or the reports in a backup cannot be read.

Copy backups off the server regularly (for example to object storage). To restore one:

```
docker compose cp backup:/backups/aipolicy-2026-11-16.dump ./restore.dump
docker compose exec -T db pg_restore --clean --if-exists -U aipolicy -d aipolicy < ./restore.dump
```

The database backup does not contain the Intelligence Hub files (monthly archive, retrieved source texts): they are in
the `hub_storage` volume (`HUB_STORAGE_DIR`, `/app/storage` in the `api` and `worker` containers). Back that volume up
as well; see `../docs/HUB-MONTHLY.md`, "Backups".

For production set `POSTGRES_PASSWORD` in `.env`. The database port is bound to the server itself only.
