# Operations: logs, readiness, uptime check, security review, key rotation, performance, backups (M8.3, M8.9, M8.10, WP7.2)

23 November 2026. Migrations `165_performance_indexes.sql`, `180_register_sort_keys.sql`. Code: `api/src/core/log.ts`,
`api/src/health.ts` (`/v1/ready`), `api/src/app.ts` (request log, default headers), `api/src/core/global-limit.ts`
(global request budget), `api/src/db-roles.ts` (runtime database role), `api/src/registry/rekey-reports.ts` (report-key
re-encryption), `api/scripts/check-secrets.mjs`, `api/scripts/load-test.mjs`; `deploy/setup.sh`, `deploy/update.sh`,
`deploy/runtime-role.sh`; tests `api/test/operations.test.ts`, `api/test/hardening.test.ts`.

## 1. In plain words (for the owner)

- **Logs.** The server now writes one line per request in a fixed, machine-readable form: when, which kind of page
  (for example "a record of the Enforcement tracker", never the exact address), the result code and how long it took,
  plus a reference number. It never writes what someone typed, searched, reported or their e-mail address. Docker
  keeps the last 100 MB per service and deletes older lines by itself.
- **Is it working?** `https://api.aipolicy.ai/v1/health` says whether the server and its database answer.
  The new `https://api.aipolicy.ai/v1/ready` also says whether the database is up to date and whether the automation
  worker is running. It shows only "ok" or "fail" for those three things, nothing more.
- **Being told when it is down.** Section 4 is a ten-minute task for you, with a free account at an uptime service of
  your choice: it checks `/v1/ready` every few minutes and e-mails you when it fails.
- **Security review.** No password, key or token is stored in the project files (a scan now runs on every change);
  one outdated image library with known weaknesses was updated; the server now tells browsers never to run anything
  from its data answers; the stray script `api/tok.mts` no longer exists. The key-change procedure was rehearsed on a
  copy of the database (section 6): it works for all three key sets. Since the evening follow-up the report key too can
  be changed completely: a new command re-encrypts every report, message, note, summary and reader address and phone
  number, and a check says when the old key may be thrown away.
- **Who may change what in the database.** The server no longer connects as the owner of the tables. It uses a second
  database user that can read and write entries but cannot change or delete tables or switch off the protection of the
  activity log. Only the automatic updates of the database structure and the nightly backup use the owner.
- **Floods.** Besides the limits per visitor, the server now has one budget for all visitors together (200 requests a
  second, at most 32 at the same time); over it, visitors get "try again in a second" instead of a server that slows
  down for everyone. The health and readiness checks are never limited, and the admin panel has its own budget.
- **Speed.** The Algorithm Register's search took about 19 seconds per search on a copy of the real data, and under
  load the whole server served under 2 requests a second. Six new database indexes bring that search to about 0.07 s
  and the server to about 78 requests a second in the same test. The Register's first page without a search took about
  0.6 s; with stored sort keys (migration 180) it takes about 0.04 s for the list itself (section 7.5), and the server
  handles about 150 requests a second in the same test.

---

## 2. Structured logs (M8.3)

**Format.** One JSON object per line; `info` on stdout, `warn` and `error` on stderr (`core/log.ts`):

```json
{"t":"2026-11-23T20:03:57.280Z","level":"info","msg":"request","request_id":"51af58a5-…","method":"GET","route":"/v1/intel/records/:id","status":200,"duration_ms":9}
{"t":"…","level":"error","msg":"unhandled error","request_id":"…","method":"GET","route":"/v1/enforcement/records","error":"Error","code":"XX000","detail":"duplicate key value \"…\" violates constraint"}
{"t":"…","level":"error","msg":"job failed","job":"news","error":"Error","detail":"…"}
```

| Field | Content |
|---|---|
| `request_id` | the proxy's `X-Request-Id` if it has a safe shape (8–64 letters, digits, `.`, `_`, `-`), else a new UUID; returned to the caller as `X-Request-Id`, so a reader's report of a problem can be matched to the line without anything personal |
| `route` | the route **pattern** (`/v1/enforcement/records/:id`), never the address as sent |
| `status`, `duration_ms` | HTTP status, time in the API in milliseconds |
| `error`, `code`, `detail` | error class, PostgreSQL error code, the message after `redact()` (at most 200 characters) |

**Never logged:** request or response bodies, query strings (search words), headers, cookies, IP addresses, e-mail
addresses, tokens, report contents. Two lines of defence: the request line only has the fields above, and every text
value passes an e-mail filter; free text (error messages) additionally passes `redact()`, which removes quoted values
(PostgreSQL quotes the offending value in its messages), token-like strings of 24+ characters and e-mail addresses.
Tested: a request whose address carries an e-mail address, a token and search words, and a database error quoting an
e-mail address, leave none of them in the log (`operations.test.ts`); in the load test (4,945 requests) the log held no
search word.

**Noise:** successful `/v1/health` and `/v1/ready` polls are not logged (the Docker health check calls `/v1/health`
every 15 s); failing ones are logged as `warn`. Other 5xx are `error`.

**Switches:** `LOG_FORMAT=text` gives short readable lines (local development); `LOG_REQUESTS=0` turns request lines
off. Under `NODE_ENV=test` request lines are off unless `LOG_REQUESTS=1`.

**Worker and background paths:** the start line, a failed job and a failed tick are JSON lines too (`worker.ts`). Since
the follow-up of 23 November every message the running API or worker writes outside a request is a JSON line through
`log()` with a `component` field (`automation`, `change-detection`, `hub-monthly`, `hub-archive`, `incidents-monthly`,
`reader-alerts`, `downloads`, `whatsapp`, `account`, `subscriptions`, `contact`, `mail`, `weekly`, `db`, `config`), under
the same rules: no address, number, code, token or e-mail text; free text (error messages) through `redact()`; a web
address only as its host name. Examples: `{"level":"error","msg":"reader alert not sent","component":"reader-alerts","error":"Error"}`,
`{"level":"warn","msg":"change detection failed for a new document version","component":"change-detection","host":"www.example.gov","error":"Error","detail":"…"}`.
Left as plain text on purpose: the summaries the command-line tools print to the operator's terminal (`npm run …`,
`node dist/….js`: import and refresh reports, counts, usage lines) and the two development-only helpers that print a
sign-in link or WhatsApp code to the developer's console (`NODE_ENV=development` only, never in production). Tests:
`hardening.test.ts` ("structured logs outside requests"), `review-fixes.test.ts`, `account-whatsapp.test.ts`.

**Keeping and reading them:** `deploy/docker-compose.yml` now rotates each service's log (json-file, 5 × 20 MB).
On the server: `docker compose -f deploy/docker-compose.yml logs --since 1h api | grep '"level":"error"'`, or for one
reference: `… logs api | grep <request id>`. No external log service is needed; one can be added later by changing the
Docker logging driver.

## 3. Health and readiness

| | `/v1/health` (unchanged) | `/v1/ready` (new) |
|---|---|---|
| Checks | database answers `SELECT 1` within 3 s | database; every migration file shipped with this code is applied; the worker started a job within 5 minutes (`job_runs`, the worker ticks every minute) |
| 200 | `{"ok":true,"status":"ok","db":"ok"}` | `{"ok":true,"status":"ready","checks":{"database":"ok","migrations":"ok","worker":"ok"}}` |
| 503 | `{"ok":false,"status":"degraded","db":"unavailable"}` | `{"ok":false,"status":"not_ready","checks":{…"fail"…}}` |
| Used by | Docker health check, `setup.sh`, `update.sh` | an external uptime monitor (§4) |

`/v1/ready` exposes nothing internal: no versions, counts, times, file names or error text (the admin panel's Settings →
System health has the details). Its answer is reused for 5 seconds, so polling cannot load the database; the worker
check reads `max(started_at)` from the new index `job_runs_started_idx` (0.06 ms with 300,000 rows instead of 21 ms).
The Docker health check stays on `/v1/health`: the worker waits for a healthy API, so the API's health must not depend
on the worker. Right after a fresh setup, `/v1/ready` answers `not_ready` (worker) until the worker's first tick (about
a minute).

What a failure means: `database` — the database container is down (`docker compose ps db`, `… logs db`) or its password changed; `migrations` — the API runs code whose
migrations did not apply (look at `docker compose logs api` from the last start); `worker` — the worker container is
stopped or stuck (`docker compose ps`, `docker compose restart worker`).

## 4. External uptime check — setup for the owner (free account of your choice)

Any free uptime service that can check an HTTPS address and e-mail you works (examples: UptimeRobot, Better Stack,
Freshping, Uptime Kuma on another machine). The platform needs no key or code for it.

1. Create the free account with info@aipolicy.ai (or your own address) as the alert contact.
2. **Monitor 1 — server readiness.** Type: HTTP(S) or "keyword". Address: `https://api.aipolicy.ai/v1/ready`.
   Interval: 5 minutes. Alert when: the status code is not 200 (or, for a keyword monitor, the answer does not contain
   `"status":"ready"`). Alert after: 2 failed checks in a row (avoids alerts during `deploy/update.sh`, which restarts
   the server for about a minute).
3. **Monitor 2 — website.** Address: `https://aipolicy.ai/`. Interval: 5 or 10 minutes. Alert when not 200.
4. Optional **Monitor 3 — admin address** `https://api.aipolicy.ai/admin/` (200 expected).
5. Do not add any header, password or token to a monitor; none is needed. Do not use a public status page that shows
   the server address unless you want it public.
6. When an alert comes: open `https://api.aipolicy.ai/v1/ready` to see which check fails, then §3 above; if the
   address does not answer at all, the server or Caddy is down (`docker compose ps` on the server).

Record in `docs/LAUNCH-CHECKLIST.md` step 9.6 which service was chosen. Nothing in the code depends on it.

## 5. Security review (M8.9, 23 November 2026)

### 5.1 Dependencies (`npm audit`)

| Package | Before | Action | After |
|---|---|---|---|
| `api` | 1 high: `sharp` < 0.35 (bundled libvips / libheif CVE-2026-33327, -33328, -35590, -35591, GHSA-g89c-p67h-r497, GHSA-2jg2-4ch7-h545); used for news images only | `sharp` 0.33.5 → 0.35.5 (same API; news image tests pass, AVIF/WebP/JPEG variants checked) | 0 |
| `admin` | 0 | — | 0 |
| `site` | 0 | — | 0 |
| `app` | 0 | — | 0 |

Nothing left unfixed. CI (`.github/workflows/ci.yml`) now runs `npm audit --omit=dev --audit-level=high` for `api`
(already before), `admin` and `site`, so a new high or critical advisory fails the build; dev-only advisories are
reported by a full `npm audit` locally.

### 5.2 Secret scanning

`npm run check:secrets` (`api/scripts/check-secrets.mjs`, no dependency) scans every file git tracks (or, outside a
checkout, every file except `node_modules`, build output, storage and local `.env` files) for provider keys (OpenAI,
Anthropic, AWS, GitHub, Slack, Stripe, Google, Meta/WhatsApp, Turnstile), private keys, a database address with a
password (local and placeholder addresses excepted), values in our own key-set format (`1:<base64 of 32 bytes>`) and
filled-in `*_SECRET` / `*_TOKEN` / `*_PASSWORD` / `*_API_KEY` / key-set variables in env-style lines. It prints file,
line and rule, never the matched value; a committed `.env` fails. A harmless example can carry `secret-scan: allow`.
Runs as its own CI job and in `operations.test.ts`.

Result on 23 November 2026: 1,630 files, **no credential**. One false positive during tuning (an address containing
`sk-telecom…` in a crawl result) led to the OpenAI rule requiring mixed case and digits. Local, git-ignored env files
found: none besides `site/.env.production`, which holds only the public API address.

`api/tok.mts` (it minted unsubscribe tokens with the real `HASH_SECRET`): **already removed**; no file references it.

### 5.3 Security headers

| Surface | Headers (checked 23 Nov 2026) | Change |
|---|---|---|
| API `/v1`, `/v2`, `/admin/api` | Hono `secureHeaders`: HSTS 180 days + subdomains, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: no-referrer`, COOP same-origin, CORP same-site (news images cross-origin for the app), `X-Permitted-Cross-Domain-Policies: none`, `X-XSS-Protection: 0`; CORS only for `SITE_ORIGINS`, no credentials; `Cache-Control: no-store` unless a route sets a public cache; `X-Robots-Tag: noindex` on admin | **added:** `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'` on every answer that sets none of its own (data is never a page to render), `Permissions-Policy` (camera, microphone, geolocation, payment, usb off), `X-Request-Id` |
| Admin panel `/admin` | strict CSP from `admin/static.ts` (`script-src 'self'`, `style-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'none'`), HTML `no-store`, path traversal refused | kept (its own CSP wins) |
| Weekly web edition, admin previews, news image proxy | their own CSPs (`default-src 'none'; style-src 'unsafe-inline'; img-src https: data:` etc.) | kept |
| Website (Netlify, `site/scripts/security-headers.mjs` → `dist/_headers`) | CSP with SHA-256 hashes for inline scripts (no `'unsafe-inline'` for scripts), `frame-ancestors 'none'`, `upgrade-insecure-requests`, HSTS 2 years + preload, nosniff, `Referrer-Policy: strict-origin-when-cross-origin`, Permissions-Policy, COOP, `X-Frame-Options: DENY` | none needed |

Open (low): `style-src 'unsafe-inline'` on the website (inline style attributes are part of the design; styles cannot
run code); Caddy announces `Server: Caddy` (harmless).

### 5.4 Threat-model check against the brief (§17)

| Brief §17 item | State | Evidence / gap |
|---|---|---|
| Authentication | Argon2id, lockout, mandatory TOTP + recovery codes, session list | security-and-governance.md §2 |
| Server-side authorisation | one permission table, deny by default, route inventory test (thousands of checks) | `admin/permissions.ts`, `admin-routes.test.ts` |
| Input validation | zod schemas on every body; NUL refused; malformed ids → 400 | `app.ts`, route files |
| Output encoding | JSON only from the API; HTML pages escape (Weekly renderer, Astro); now deny-all CSP on data answers | §5.3 |
| CSRF | admin: custom header + same-origin Origin; reader: bearer token in header | security-and-governance.md §2 |
| Rate limits | per client (keyed hash, no IP stored) on forms, sign-in, search (120/10 min), Register lists (240/10 min), exports; **global budget across all clients** (follow-up 23 Nov 2026, §5.5); Caddy edge limits (timeouts, header and body size) | `ratelimit.ts`, `core/global-limit.ts`, `deploy/setup.sh` (Caddyfile); a per-address rate in Caddy needs a plugin (documented, off: `deploy/README.md`) |
| Secure headers | §5.3 | — |
| Secrets management | env (root-only `deploy/.env`), write-only `cfg_secrets`, secret scan in CI | §5.2; gap: per-person API keys for the research export (M8.4) |
| TLS | Caddy automatic certificates, HSTS | — |
| Encryption at rest | report fields, TOTP secrets, config secrets, reader e-mail and phone (AES-256-GCM, app keys); every key set can be rotated completely (report keys since the follow-up, §6) | volume encryption depends on the host (open) |
| Backup / recovery | nightly dump + Hub files; restore rehearsal not yet run | M8.1 (owner) |
| Dependency scanning, vulnerability monitoring | `npm audit` in CI for api, admin, site | §5.1; gap: no scheduled audit between pushes (a weekly CI run, or Dependabot, can be switched on in GitHub settings) |
| Audit logs | hash-chained, append-only, nightly anchor | security-and-governance.md §3 |
| Least privilege | seven roles, minimal new roles; Supabase anon/authenticated roles stripped; **separate runtime database role** (follow-up 23 Nov 2026): migrations as the owner, the app as `aipolicy_app` with row rights only (no DDL, no TRUNCATE/TRIGGER, append-only tables insert-only) | `db-roles.ts`, `migrate.ts`, `deploy/setup.sh`, `deploy/update.sh`; §5.6 |
| No credentials in code, no env exposure | scan clean; `/v1/ready` and errors expose no detail; error answers are `server_error` only; logs redact | §2, §5.2 |
| Availability | — | new finding: before migration 165 one Register search could hold the database for ~19 s, so a handful of requests could exhaust it (fixed, §7); still costly: a 2-letter Register search (`q=da`) matches most entries and cannot use the trigram indexes (≈0.8 s per statement, 13 statements) — rate-limited per client; a minimum of 3 letters for the substring part — done 24 Nov 2026 (owner decision B14) |

### 5.5 Global request budget and edge limits (follow-up, 23 November 2026)

**In the API** (`api/src/core/global-limit.ts`, registered in `app.ts` after the security headers, so a refusal carries
them): every request counts against one budget in the process's memory, whoever sends it; no database write per request.

| Setting (`deploy/.env`) | Default | Meaning |
|---|---|---|
| `RATE_LIMIT_GLOBAL_RPS` | 200 | average requests per second, all public routes together (token bucket) |
| `RATE_LIMIT_GLOBAL_BURST` | 400 | how many may arrive at once before the average applies |
| `RATE_LIMIT_GLOBAL_CONCURRENCY` | 32 | requests in progress at the same time (the database pool has 5–10 connections; beyond that a request only waits) |
| `RATE_LIMIT_ADMIN_RPS` / `_BURST` | 30 / 120 | the admin panel's own budget, so a public flood cannot lock staff out |
| `RATE_LIMIT_KEYED_RPS` / `_BURST` | 200 / 400 | one ceiling for all requests with a valid API key together (M8.4) |

**With API keys (M8.4).** A request carrying `X-API-Key` does not draw on the anonymous budget; once `apiKeys()` has
validated the key it draws on the keyed ceiling, on top of the key's own requests-per-minute ceiling and its route-limit
multiplier (both unchanged, `modules/api/middleware.ts`, `ratelimit.ts`). Anonymous traffic is limited exactly as
without keys. A made-up key costs one indexed lookup and is answered 401; the concurrency cap counts every public
request, keyed or not, so such requests cannot pile up either. Tests: `hardening.test.ts` ("API keys: …").

`0` switches a limit off; a value that is not a number ≥ 0 stops the server at start. Over a limit: `429
{"error":"rate_limited"}` with `Retry-After: 1`, the same answer the per-client limits give (no new wording on the site).
**Never limited:** `/v1/health`, `/v1/ready`. Under `NODE_ENV=test` the defaults are off (set explicitly in the tests of
the budget). The budget is per API process; behind several processes, divide the numbers.

Measured on the PostgreSQL copy (§7.5, same machine, load average ≈ 8): 8 users for 60 s — 148–158 requests/s, no
request refused by the global budget (the only 429s were the per-client search limit); 96 users for 20 s (a flood) —
about 70 requests/s served, ≈ 39,000 refused at once, **0 errors**, and `/v1/health` answered 200 every second
throughout.

**In Caddy** (`deploy/setup.sh` writes the Caddyfile; stock Caddy 2.8, no plugin): headers within 10 s, body within
60 s, headers at most 16 KB, body at most 11 MB (the largest legitimate upload is 10 MB), idle connections closed after
2 minutes — slow or oversized requests are cut before they reach the API. A per-address request rate in Caddy needs the
`caddy-ratelimit` module (a custom Caddy build); the steps and a suggested limit (600 per minute per address) are in
`deploy/README.md`, "Limits at the edge"; not switched on (owner decision: an extra build step and third-party module).

### 5.6 Separate runtime database role (follow-up, 23 November 2026)

| Connection (`deploy/.env`) | Database user | Used for |
|---|---|---|
| `MIGRATION_DATABASE_URL` | the owner of the tables (`aipolicy` in the server's own `db` container since 1 Dec 2026; on a managed database its admin user) | migrations (applied at every start of the API and the worker, and by every command), the nightly backup and a restore |
| `DATABASE_URL` | `aipolicy_app` (`DATABASE_APP_ROLE`) | everything else: the API, the worker, the commands |

`migrate(db)` (`api/src/migrate.ts`) is still what every entry point calls; when `MIGRATION_DATABASE_URL` is set it
applies the migrations through that connection, whatever connection it was given, and at the end of the same
transaction brings the runtime role's grants up to date (`grantRuntimeRole`, `api/src/db-roles.ts`):

- `SELECT, INSERT, UPDATE, DELETE` on every table the owner has in `public` (plus `MAINTAIN` on PostgreSQL 17, so the
  jobs' `ANALYZE` works; on 15/16 an `ANALYZE` of a table it does not own is skipped with a warning, never an error);
  `SELECT` on views; `USAGE, SELECT` on sequences; `EXECUTE` on functions; `USAGE` on the schema;
- **insert and read only** on the append-only tables (`admin_audit`, `cfg_history`, `rev_decisions`,
  `gov_indicator_approvals`, `rel_decisions`, `algo_canonical_history`, `ds_snapshots`) and **read only** on
  `schema_migrations`; `SELECT, UPDATE` on `audit_chain_head` (the activity-log trigger moves it, with the inserting
  user's rights);
- nothing else: it owns nothing, so it cannot `CREATE`, `ALTER`, `DROP`, create an index or a function, switch a
  trigger off, `TRUNCATE`, or grant; `CREATE` on the schema is revoked where an older PostgreSQL gave it to everyone;
- on Supabase every table has row-level security with no policy (Supabase's own web API sees nothing); the runtime
  role gets one policy per table, for itself only (`aip_runtime_access`), which also leaves `anon`/`authenticated` locked.

Each run starts from `REVOKE ALL` per table, so a privilege granted by hand does not linger. Temporary tables (search and
evidence syncs) and advisory locks work for any user. `node dist/db-roles-cli.js setup` (as the owner: create the role or reset
its password from `DATABASE_URL`, migrate with grants, then connect as the role, read, and try a `CREATE TABLE`, which must
fail) and `… check` (read-only: the checks below and the same connection test) print only `ok`/`FAIL` lines.

**Server:** `deploy/setup.sh` writes both addresses (both passwords are 64 random hex characters; the owner's is also
`POSTGRES_PASSWORD` for the `db` container), builds, starts the database, runs `db-roles-cli.js setup`, then starts the
rest. (On a managed database whose pooler spells users `<role>.<project ref>`, the runtime address keeps that suffix.) On an
existing server `deploy/update.sh` moves `.env` over once (copy of the old file: `deploy/.env.before-runtime-role`); if the
role cannot be set up it puts the old file back and the server keeps running as one user (nothing else changes). Copy
the new `deploy/.env` to the password manager (LAUNCH-CHECKLIST 3.7). The backup container dumps and restores as the
owner (`MIGRATION_DATABASE_URL`); after a restore run `db-roles-cli.js setup` again (the restore recreates the tables without
grants; `deploy/README.md`).

**Tests:** PGlite has a single user, so the suite runs without roles (one-role mode, as before). On PostgreSQL
(`npm run test:pg`) `hardening.test.ts` creates a throw-away runtime role on its own copy of the template database,
runs `migrate(<runtime connection>, { MIGRATION_DATABASE_URL: owner })` and checks: all `checkRuntimeRole` checks pass;
`CREATE TABLE`, `DROP TABLE`, `CREATE INDEX`, `CREATE OR REPLACE FUNCTION`, `ALTER TABLE … DISABLE TRIGGER`, `TRUNCATE`,
`UPDATE admin_audit`, `DELETE FROM schema_migrations` and `DELETE` on every append-only table are refused; the app as
that role answers health, dataset and Register lists, accepts a report, serves the admin report list, writes to the
activity log, runs the versions and search syncs (temporary tables, `ANALYZE`); a table created later is usable after
the next grant run. The role is dropped at the end.

**Drill on the PostgreSQL 16 copy with the real data** (`p8b`, 9,821 Register entries; owner `postgres`, runtime
`aipolicy_app`): `db-roles-cli.js setup` — role created, migrations current, grants refreshed, all nine checks `ok`, 3 s;
a later `migrate` (grants refresh at every start) 2 s; `DROP TABLE reports` as the runtime role: "must be owner of
table reports". The API started as the runtime role (its only database connections were `aipolicy_app`) and served the
load test — 8 users, 30 s: 132.7 requests/s, 0 errors, no error line in its log. The jobs `versions-sync`,
`search-sync` (temporary table, `ANALYZE`), `review-sync`, `quality-report`, `coverage`, `entities-sync` (`ANALYZE`),
`evidence-sync` and `verification-sync` (temporary tables) all finished as the runtime role with exit code 0 and no
permission error.

**Not yet on a real server** (first real test, LAUNCH-CHECKLIST 3.4): the role setup against the server's own `db`
container (PostgreSQL 17; the owner `aipolicy` is the container's administrator, as in the PostgreSQL 16 drill above).

## 6. Key rotation drill

Rehearsed on 23 November 2026 on a **copy** of the database (`scratchpad/p8a-drill-pg`, from `p3h-pg`), with throw-away
keys, using the real commands. Seed: one staff two-step secret (STAFF_TOTP_KEYS v1), one configuration-centre secret
(CONFIG_SECRETS_KEY v1), one Bias Registry report submitted through `POST /v1/reports` (REPORT_ENCRYPTION_KEYS v1).

| Step | Keys in the environment | Result |
|---|---|---|
| 1 seed | `1:K1` / `1:T1` / `1:C1` | all three stored under version 1 |
| 2 add version 2 | `1:K1,2:K2` / `1:T1,2:T2` / `1:C1,2:C2` | everything still readable; nothing re-encrypted yet |
| 3 `npm run admin:rekey-totp` | same | "Two-step secrets: 1; re-encrypted now: 1." → version 2 |
| 3 `npm run config:rekey-secrets` | same | "Stored secrets: 1; re-encrypted with key version 2: 1." → version 2 |
| 4 new report | same | written under report key 2; the old report stays version 1 and readable |
| 5 remove old two-step and config keys | `1:K1,2:K2` / `2:T2` / `2:C2` | everything readable |
| 6 negative: report key 1 removed | `2:K2` / … | old report **unreadable** (as expected) |
| 7 negative: config key 2 missing | `CONFIG_SECRETS_KEY=1:C1` | stored secret unreadable, treated as absent (as designed) |

**Procedure (production).** Generate a key with `openssl rand -base64 32`. Always keep a copy of the new `deploy/.env`
in the password manager **before** restarting (LAUNCH-CHECKLIST 3.7).

- **STAFF_TOTP_KEYS:** append `,2:<new>` → `bash deploy/update.sh` → `docker compose -f deploy/docker-compose.yml exec api
  node dist/admin/rekey-totp.js` → check Settings → System health shows no secret under an old key → remove `1:<old>`
  → `update.sh`. Nobody has to enrol again.
- **CONFIG_SECRETS_KEY:** append `,2:<new>` → `update.sh` → Settings → Configuration → "Re-encrypt with the current key"
  (or `node dist/admin/rekey-config-secrets.js` in the api container) → remove `1:<old>` → `update.sh`.
- **REPORT_ENCRYPTION_KEYS** (re-encryption command since the follow-up, §6.1): append `,2:<new>` → `update.sh` (new
  values use version 2 at once) → `docker compose -f deploy/docker-compose.yml exec api node dist/registry/rekey-reports.js
  --dry-run` (read-only: values per column and key version, how many would be re-encrypted, any unreadable) → the same
  without `--dry-run` (re-encrypts) → `… rekey-reports.js --verify` (read-only; it must say "Older key versions in use:
  none" and "unreadable … 0") → remove `1:<old>` → `update.sh` → `--verify` once more. Locally: `npm run
  registry:rekey-reports -- [--dry-run | --verify] [--batch N]`. The run can be repeated or interrupted at any time:
  each batch (default 200 rows) is its own transaction and only values not yet under the newest version are touched.
  Exit code 1 when a value cannot be decrypted with the configured keys (it is left as it is, never deleted).
- **HASH_SECRET:** not rotatable without side effects (it keys e-mail lookups, rate-limit keys, session and unsubscribe
  tokens): rotating it signs everyone out and breaks existing unsubscribe links and reader e-mail lookups. Only on a
  suspected leak, with the engineer.

### 6.1 Report-key re-encryption (`registry:rekey-reports`, follow-up of 23 November 2026)

**Columns** (each value is `[version][iv][tag][ciphertext]`; the authenticated data binds it to its row and field, so the
command decrypts with exactly the AAD the application uses):

| Column | AAD | Written by |
|---|---|---|
| `reports.story_enc`, `notes_enc`, `org_enc`, `system_enc`, `link_enc`, `contact_enc` | `<ref>\|story` … `<ref>\|contact` | report forms v1 and v2 (`contact_enc` is no longer written; old values, if any, are covered) |
| `report_messages.body_enc` | `<ref of its report>\|message` | reporter and analyst messages |
| `report_coding.summary_enc` | `<ref>\|summary` | analyst coding |
| `report_events.rationale_enc` | `<ref>\|event` | status reasons and internal notes |
| `reader_users.email_enc`, `phone_enc` | `reader\|<user id>\|email`, `…\|phone` | reader accounts |
| `reader_login_tokens.email_enc` | `reader-login\|<email hash>\|email` | sign-in links not yet opened |
| `staff_users.totp_secret_enc` where `totp_key` is `report` or empty | `staff\|<user id>\|totp` | two-step secrets from before `STAFF_TOTP_KEYS`: moved to `STAFF_TOTP_KEYS` when set, else to the newest report key |

Found by searching the code for every use of `cfg.reportKeys` and every `bytea` column of the migrations; the files,
images, PDFs and configuration secrets (`cfg_secrets`, its own key) are not encrypted with the report keys.

**Guarantees:** idempotent (a value under the newest version is skipped; a second run reports 0); resumable (batches in
key order, one transaction each; an interrupted run keeps every finished batch); safe next to the running app (an update
applies only while the stored value is still the one read, so a value the app rewrote meanwhile is kept); dry run and
verification never write (not even a migration); output and the activity-log entry (`admin_audit`, actor "command
line") hold counts only.

**Drill (23 November 2026, evening)** on the database copy `scratchpad/p8b-pg` (from `p5a-pg`; full migrations to 180),
with throw-away keys K1–K3 and the real command; data written and read through the application's own routes (report
form, reporter messages and lookup, admin note, coding and reply, reader sign-in and `/v1/account/me`); the reader phone
number and a legacy two-step secret written with the application's own functions (WhatsApp is not configured):

| Step | `REPORT_ENCRYPTION_KEYS` | Result |
|---|---|---|
| 1 seed | `1:K1` | 3 reports with messages, note, coding, reply; 2 readers with phone; 1 two-step secret under the report key; 15 of 15 values read back through the app |
| 2 add version 2, seed more | `1:K1,2:K2` | 2 more reports, 2 more readers, 1 more secret (version 2); 26 of 26 read back |
| 3 `--dry-run` | same | 55 values in 11 columns, 32 to re-encrypt, 0 unreadable, "older versions still in use: 1"; fingerprint of all 12 columns identical before and after |
| 4 interrupted run (batches of 2, stopped after the 3rd batch) | same | the finished batches stayed (all `story_enc` now version 2); 26 of 26 still read back |
| 4b full run, `--batch 2` | same | 27 re-encrypted (the rest were done in step 4), 0 unreadable, "older versions in use: none"; 26 of 26 read back |
| 4c second run | same | re-encrypted 0; fingerprint unchanged (idempotent) |
| 4d `--verify` | same | 0 to re-encrypt, 0 unreadable, none in use |
| 5 remove version 1 | `2:K2` | 26 of 26 read back; `--verify` clean |
| 6 negative: unrelated key only | `3:K3` | `--verify`: 55 of 55 unreadable, exit code 1; the app cannot read them (as expected) |
| 7 rotate again with a sign-in link pending | `2:K2,3:K3`, then `3:K3` | 55 re-encrypted to version 3 (the new link was already version 3); with `3:K3` alone 26 of 26 read back, `--verify` clean, and the pending sign-in link opens and the account's e-mail reads back |

Covered additionally by `hardening.test.ts` on both engines: every column above counted (including a pending sign-in
link re-encrypted), the app reads everything with the new key alone, a wrong key changes nothing, an interrupted run
resumes, a value the app rewrote between runs is not overwritten, and legacy two-step secrets move to `STAFF_TOTP_KEYS`.

When a key may have leaked: rotate as above, end all staff sessions (Settings → Security → "Sign everyone else out"),
and record the event in the activity log.

## 7. Performance review (M8.10)

### 7.1 Method

A profiler (`scratchpad/p8a-scripts/profile.mts`) runs 74 hot routes in-process against the database copy — public
lists, filtered lists, details, exports, changes of every listed dataset, the Law & Standards, Register and Incident
Map endpoints, six site searches and the suggestion box, and the admin Home, review queue (three views), admin search
(two queries), workspaces (list and three datasets), source health, sources and quality — 5–7 times each, recording
every SQL statement and its time; the slowest statements were then run with `EXPLAIN (ANALYZE, BUFFERS)`. Two engines:
PGlite (the copy `scratchpad/p8a-pg`, from `p3h-pg`) and a real PostgreSQL 16 server with the same data
(`scratchpad/p8a-scripts/copy-to-pg.mts`; 9,821 Register entries, 10,760 search documents, 42,508 claims, 3,449
documents, 1,464 review tasks).

### 7.2 Findings and indexes (migration 165)

| Hot query | Before | After | Index |
|---|---|---|---|
| Register search `/v1/algorithms/systems?q=police`: 13 statements, each `aip_fold(col) ILIKE aip_fold('%…%')` on 4 columns → sequential scan folding 39,284 values | one statement 1,458 ms; **request 19.2 s** (PostgreSQL), 32.8 s (PGlite) | one statement 5.5 ms (BitmapOr of the two word indexes, four trigram indexes and the primary key); **request 70 ms** (PostgreSQL), 113 ms (PGlite) | `algo_systems_{name,name_en,body,unit}_fold_trgm_idx` — GIN trigram on `aip_fold(name_original / name_en / public_body / subnational_unit)` |
| Admin search, documents scope (`FOLD_MATCH` over title, address, publisher) | 190 ms (sequential) | 2.2 ms | `doc_documents_find_trgm_idx`, `doc_documents_find_fold_trgm_idx` (lower / aip_fold of the same expression) |
| Admin search request (all scopes) | 338 ms PG / 590 ms PGlite | 152 ms PG / 254 ms PGlite | (the documents index above) |
| Worker heartbeat `max(started_at) FROM job_runs` (`/v1/ready`, System health; ~300,000 rows after 90 days) | 21 ms (parallel sequential scan) | 0.06 ms (index-only) | `job_runs_started_idx (started_at DESC)` |

The trigram indexes are created only where `pg_trgm` exists (the server's PostgreSQL 17, PGlite and managed databases have it); a test proves the planner can
use them for the queries **exactly as the code writes them** (`operations.test.ts`). If `aip_fold` is ever redefined,
these expression indexes must be rebuilt (noted in the migration). Index-only migration: no table, column or view
change, so record snapshots, exports and version history are untouched. Applying it took 2.6 s on PostgreSQL and 8.9 s
on PGlite with the full data.

Checked and **not** changed (already indexed or fast): site search (`search_documents` GIN indexes; 5–26 ms per
request on PostgreSQL), observatory lists/details/exports (3–17 ms), Law & Standards lists and details (3–20 ms),
Incident Map (3–16 ms), review queue (7–9 ms), source health (9–13 ms). A candidate index `rec_versions (subject_type,
at DESC, id DESC)` for the workspace "recent changes" was tested and not added: the planner keeps the existing
`rec_versions_at_idx`, which is as fast for these data.

### 7.3 Load test

`npm run load-test -- --base http://127.0.0.1:8811 --concurrency 8 --duration 60` (`api/scripts/load-test.mjs`; no
external service; 31 public paths: dataset metadata, lists with and without filters, three detail pages, the Register
dashboard and map, all observatory lists, six searches and suggestions). Server: `tsx src/server.ts` on this machine
(shared with other work, load average ≈ 10), `TRUST_PROXY=1`, real PostgreSQL 16 with the copied data, each virtual
user with its own made-up client address so per-client rate limits apply as on the site.

| | Before migration 165 | After |
|---|---|---|
| Requests in 60 s | 176 | 4,697 |
| Throughput | 1.6 req/s | **77.5 req/s** |
| Errors / rate-limited | 0 / 0 | 0 / 0 |
| p50 / p95 / p99 (all paths) | 41 ms / 54,117 ms / 54,784 ms | **31 ms / 313 ms / 1,512 ms** |
| Register search `q=police` p50 | 54.6 s | 184 ms |
| Register search `q=education` p50 | 54.1 s | 130 ms |
| Site search p50 (5 queries) | 45–141 ms | 31–88 ms |
| Register first page (no filter) p50 | 1,607 ms | 1,450 ms |

Before the indexes, eight users searching the Register occupied every database connection and everything else
waited; after, the remaining slow path is the Register's first page (§7.4).

### 7.4 Remaining hot spots

- **Register first page and country lists** — **fixed by migration 180** (§7.5).
- **Register dashboard** (~90–170 ms, 12 aggregate scans of the table) and **admin Home** (~170–200 ms, many small
  queries) are acceptable; a short server-side cache would halve them.
- ~~2-letter Register searches~~ (§5.4): substring matching from 3 letters since 24 Nov 2026 (B14).
- **Admin workspace "Algorithm Register"** (~160–230 ms): reads JSON snapshots of the 12 latest versions; acceptable.

### 7.5 Register stored sort keys (migration 180, follow-up of 23 November 2026)

`algo_systems.name_sort` and `body_sort` are **generated stored columns** holding exactly the expression the route
used to compute for every row and request (leading punctuation and spaces removed, then `aip_fold`): PostgreSQL writes
them on every insert and update, so no write path can forget them (the same mechanism as `search_fold` and `start_sort`
of migration 037). Indexes `algo_systems_name_sort_idx (name_sort, id)` and `algo_systems_body_sort_idx (body_sort,
name_sort, id)`. `routes/algorithms.ts`: two lines (the name key and the public-body sort read the columns; nothing else
in the file changed). Kept out of record versions (`versions.ts` removes them from the snapshot, as `start_sort`), of
the CSV/Excel exports (fixed column list) and of the public detail (named fields); change detection compares source
fields only. If `aip_fold` is ever redefined, the columns must be recomputed (noted in the migration).

**Same order, proven:** every id of the list in the API's order for ten orderings (default, default descending, name
both ways, public body both ways, country, `country=NL`, withdrawn included by name, official descending; 9,821 or 1,803
ids each) was dumped from the PostgreSQL copy before and after the migration: **identical** in all ten. The existing
sort tests of `algorithms.test.ts` pass unchanged. `versions-sync` afterwards wrote **0** new Register versions.
Applying the migration to 9,821 entries: a few seconds (whole `migrate` command 8.8 s including start-up).

| `/v1/algorithms/systems…` (PostgreSQL 16 copy, in-process, median of 7) | before: request / list statement | after: request / list statement |
|---|---|---|
| first page (default order, with facets) | 572 ms / 515 ms | 135 ms / 22 ms |
| first page without facets (`facets=0`) | 548 / 531 | 38 / 22 |
| page 200 | 621 / 554 | 177 / 65 |
| `country=NL` (1,803 entries) | 103 / 72 | 44 / 5.6 |
| `sort=name` | 595 / 531 | 56 / 0.8 |
| `sort=name&dir=desc` | 600 / 518 | 79 / 12 |
| `sort=public_body` | 1,100 / 1,045 | 52 / 0.7 |

PGlite (the same copy, before): first page 955 ms (list statement 884 ms), `sort=public_body` 1,767 ms. What remains of
the first page is the eleven facet counts (≈ 100 ms; unchanged, and skipped with `facets=0`).

**Under load** (`npm run load-test`, 8 users, 60 s, same PostgreSQL copy, `TRUST_PROXY=1`, load average ≈ 8): Register
first page p50 **241 ms** (p95 339 ms; was 1,450 ms p50 in §7.3); whole server **148 requests/s** (was 77.5), p50 33 ms,
p95 223 ms, p99 326 ms, 0 errors; the slowest path is now the Register dashboard (p50 270 ms). Raw results:
`scratchpad/p8b-load-after.json`, `p8b-before-pg.json`, `p8b-after-pg.json`, `p8b-order-{before,after}.json`.

## 7.6 Updating the datasets: the monthly update (24 November 2026)

The datasets are updated when the owner asks: Settings → Monthly update → **Run monthly update** (Super Administrators
and Administrators). Full description: `docs/MONTHLY-UPDATE.md`. What an operator needs to know:

- **What must run.** The `worker` service, with the job `monthly-update` not paused (AI & automation). The Law & Standards
  crawl and the official-page re-check also use the Hub queue (job `hub`, Hub crawler not paused); without it those two
  steps stop waiting at their limit (24 h and 12 h) and the update ends "finished with problems".
- **Scheduled collectors are held** while the configuration-centre switch *Run collectors only through the monthly
  update* is on (default): `hub-schedule`, `hub-recheck`, `hub-oecd`, `hub-discovery`, `law-monitor`, `collect-sources`,
  `source-discovery` and the five observatory collectors do not start on their schedule; `hub-monthly`,
  `register-monthly` and `incidents-monthly` start no scheduled run (requested runs are still carried out). Retention,
  system health, the activity-log anchor, the syncs, deduplication, data quality, coverage, News and Weekly keep their
  schedules. The automation centre shows held jobs without a next run. System health lists a held collector with an old
  last run while the switch is on; that is expected and raises no alert.
- **Watching a run.** The page refreshes itself every few seconds; on the server
  `docker compose -f deploy/docker-compose.yml exec worker node dist/jobs/monthly-update.js status` prints the latest run
  step by step; the worker logs `monthly update finished` with the run and its status.
- **Starting from the server:** `… exec worker node dist/jobs/monthly-update.js start --by "<name>"`. One run at a time.
- **Restart safety.** A restart of the worker during a run loses nothing: the step job's lease expires and it runs
  again, finding what it already started by its keys. Cancel stops queued work at once and a working step at its next
  source.
- **E-mail notice.** With `SMTP_URL` set, the person who started the run gets one e-mail with counts and a link; without
  it the notice is a log line. No address is stored in the run.
- **Nothing is published by a run.** The Algorithm Register is compared only; apply its refresh in Settings → Databases:
  updates when the report shows the changes you expect.

## 8. Deferred

| Item | Why | Next step |
|---|---|---|
| ~~Register stored sort key~~ | **done** (migration 180, §7.5) | — |
| ~~Report-key re-encryption command~~ | **done** (`registry:rekey-reports`, §6.1) | — |
| ~~Minimum length for Register substring search~~ | **done 24 Nov 2026** (owner decision B14): `SUBSTRING_MIN = 3` in `routes/algorithms.ts` — the ILIKE part runs from 3 letters; words (prefix) and ids still match from 2; Changelog v1.14.7 | — |
| ~~Global (all-client) rate limit~~ | **done** in the API (§5.5); Caddy edge timeouts and sizes done | a per-address rate in Caddy needs the `caddy-ratelimit` plugin — owner decision B16 (24 Nov 2026): **no, not now** (steps kept in `deploy/README.md`) |
| Scheduled dependency audit between pushes | GitHub setting | weekly CI schedule or Dependabot alerts (owner's GitHub settings) |
| ~~Remaining plain-text `console.*` lines in jobs~~ | **done** for the running API and worker (§2); command-line summaries stay plain text on purpose | — |
| ~~Separate runtime database role~~ | **done** in code and deploy scripts (§5.6) | first run on the server's database (LAUNCH-CHECKLIST 3.4) |
| Register dashboard and admin Home caching | acceptable today (§7.4) | a short server-side cache |
| Running the whole PostgreSQL suite as the runtime role | the targeted test covers the app's paths; many tests do DDL on their own connection | an optional `TEST_PG_RUNTIME_ROLE=1` harness mode |
| Uptime monitor account | owner's free account | §4 |
| ~~Off-server backup and a restore rehearsal (audit risk R19)~~ | **done 1 Dec 2026** (§9) | owner: key pair and an off-server account (§9.2); first drill on the real server (§9.4) |
| Observatory pages under load (§9.8) | 0.9–1.8 s at 8 simultaneous users | a short server-side cache of the six observatory counts |

---

## 9. Backups, restore and the monthly restore drill (WP7.2, 1 December 2026)

Code: `deploy/backup/` (`backup.sh`, `restore-from-backup.sh`, `scheduler.sh`, `lib.sh`, `Dockerfile`),
`deploy/restore.sh`, `deploy/update.sh` (backup before every update), `deploy/docker-compose.yml` (service `backup`,
volume `backup_status`), `deploy/backup.env.example`; `api/src/modules/health/backup-status.ts` (System health and alert
e-mails), `admin/src/pages/core/Health.jsx` (the Backups card); test `api/test/backup-status.test.ts`; rehearsal helper
`api/scripts/backup-load-pglite.mts`. Audit risk R19 (`docs/architecture/AIPOLICY-2.0-AUDIT.md`).

### 9.1 In plain words (for the owner)

- **Every night at 01:30 UTC** the server makes one backup of everything that cannot be rebuilt from the code: the whole
  database and the stored files (uploaded documents, the Intelligence Hub archive, evidence, exports).
- **It is locked before it leaves the server.** It is encrypted with your *public* key. Only your *private* key can open
  it, and that key is never on the server: it lives in your password manager (and, ideally, on a USB stick). Someone
  who steals the server, or the backup storage, cannot read the backups.
- **It is copied off the server** to a storage account you choose (cheapest good choice: a Hetzner Storage Box, about
  EUR 4 a month for 1 TB; today's backups are about 45 MB each, so even a much bigger platform fits many times over).
  The copy is checked after the upload.
- **Old backups are deleted by a fixed rule**: the newest backup of each of the last 7 days, of the last 4 weeks and of
  the last 12 months is kept (about 23 backups, about 1 GB today). On the server itself only the newest 2 are kept.
- **Before every update** (`bash deploy/update.sh`) an extra backup is made. If it fails, the update stops before
  anything changes; the site keeps running the previous version.
- **If a backup fails, or there has been no backup for 26 hours**, Admin → Settings → System health shows a red alert
  and, if alert e-mails are switched on (Settings → Configuration → Notifications), you get an e-mail.
- **Once a month you run a restore drill** (§9.4, about 5 minutes): one command restores the newest backup into a
  scratch copy, checks that every table has exactly as many rows as when it was saved, asks a temporary copy of the API
  a few questions, and deletes the copy. The live site is not touched.
- **Rehearsed on 1 December 2026** on a copy of the real data (§9.7): the backup took 8 s, the restore 42 s, and all
  293 tables (288,548 rows) and all 610 files came back exactly.

### 9.2 What you set up once (about 20 minutes)

1. **The key pair, on your own computer** (not on the server). Install `age` (macOS: `brew install age`; Windows:
   `winget install FiloSottile.age`; Linux: `apt install age`), then:
   ```bash
   age-keygen -o aipolicy-backup-key.txt
   ```
   It prints `Public key: age1…`. The file holds the private key (`AGE-SECRET-KEY-1…`). Put the file's text into your
   password manager **now** and keep a second copy offline. **Without it no backup can ever be opened, by anyone.**
   (Optional: a second person's public key as well, so either of you can restore.)
2. **An off-server storage account**, your choice. Either a **Hetzner Storage Box** (Hetzner Console → Storage Boxes →
   smallest size; in its settings switch on *SSH support*) or **any S3-compatible bucket** (Hetzner Object Storage,
   Backblaze B2, Cloudflare R2, …). Use a bucket key that can reach only that bucket. If the provider offers *object
   lock* or versioning, switch it on: then even someone who takes over the server cannot delete the backups.
3. **The settings, on the server.** Open `deploy/backup.env.example` and copy the lines you need into `deploy/.env`
   (`nano deploy/.env`): `BACKUP_AGE_RECIPIENTS=` your public key `age1…`; `BACKUP_REMOTE=offsite:aipolicy-backups`;
   and the `RCLONE_CONFIG_OFFSITE_…` lines of your provider (example A or B in that file). Values go only into
   `deploy/.env`, never into GitHub. For a Storage Box the password is entered *obscured* (the command is in the example
   file).
4. `bash deploy/update.sh` — it rebuilds the backup container and makes the first backup straight away (the pre-update
   backup). Its last line says `backup written: … off-site: ok`.
5. Copy `deploy/.env` to your password manager again (it now holds the storage account's key).
6. Check: Admin → Settings → System health → **Backups** shows "Off the server" and the time of the backup.

Until steps 1–4 are done the nightly backup still runs, but **unencrypted and on the server only**, and System health
shows the warning "Backups are not copied off the server". A backup is never sent off the server unencrypted: with
`BACKUP_REMOTE` set and no public key, the backup fails on purpose.

### 9.3 What a backup contains and how it is checked

One file per backup, `aipolicy-<UTC time>-<daily|manual|pre-migration>.tar.age`, plus `….tar.age.sha256` (its checksum,
to detect damage without the key). Inside, after decryption:

| File | What |
|---|---|
| `db.dump` | `pg_dump` of the `public` schema, custom format, compressed (all tables, data, indexes, functions, triggers) |
| `storage.tar.gz` | the stored-files volume (`HUB_STORAGE_DIR`) |
| `manifest.json` | time, kind, PostgreSQL version, extensions, migrations (count, last), **row count of every table**, number of files, SHA-256 and size of both files |

The dump and the row counts are taken inside **one** read-only database snapshot, so the counts match the dump exactly
even while the site keeps writing. A restore is accepted only if every count, the migrations and both checksums match.

| Setting (in `deploy/.env`) | Default | Meaning |
|---|---|---|
| `BACKUP_AGE_RECIPIENTS` | — | public key(s) `age1…`, comma-separated |
| `BACKUP_REMOTE` | — | `<name>:<folder or bucket>` (rclone), or an absolute folder (a mounted disk) |
| `RCLONE_CONFIG_<NAME>_…` | — | the storage account (type, host or endpoint, user/key, password); no rclone config file is used |
| `BACKUP_TIME` | `0130` | HHMM, UTC |
| `BACKUP_KEEP_DAILY` / `_WEEKLY` / `_MONTHLY` | 7 / 4 / 12 | retention off the server |
| `BACKUP_KEEP_PREMIGRATION` | 5 | backups made by `update.sh` |
| `BACKUP_LOCAL_KEEP` | 2 | newest bundles also kept on the server (fastest restore) |

A backup by hand: `docker compose -f deploy/docker-compose.yml run --rm --no-deps -T backup backup.sh manual`.
The log: `docker compose -f deploy/docker-compose.yml logs backup --tail=20`. The list: `bash deploy/restore.sh list`.

### 9.4 The monthly restore drill (step by step)

On the first working day of each month:

1. `ssh root@<server>` and `cd aipolicy.ai`.
2. `bash deploy/restore.sh drill` (or `bash deploy/restore.sh drill <backup name from "list">`).
3. Paste your private key (`AGE-SECRET-KEY-1…`) when asked; it is not shown, is kept in memory only and is deleted at
   the end.
4. Wait (about 1–3 minutes today). It: creates the scratch database `aipolicy_restore_check` and a scratch folder;
   fetches the backup from the storage account; checks the checksum; decrypts; restores; compares every table's row
   count, the migrations and the files with the backup; starts a temporary API on the copy (not reachable from the
   internet) and asks it 8 public questions; deletes everything again.
5. It ends with `✓ Restore drill passed`. Write the date, the backup name, the row total and the time into your drill
   log. Anything else: copy the lines to the engineer. The live site is never touched by the drill.

### 9.5 Disaster recovery (step by step)

**The data is damaged, the server is fine** (e.g. a wrong mass change): `bash deploy/restore.sh list`, choose the backup
from before the damage, `bash deploy/restore.sh live <backup name>`, paste the key, type `RESTORE`. It stops the API
and the worker, makes one last backup of the current state (just in case), empties the database, restores the backup and
its files, gives the server's database role its rights again, starts everything and waits until it answers.
Everything written after that backup is lost.

**The server is lost:**
1. Create a new server and run the setup as on the first day (`deploy/README.md` §2, `docs/LAUNCH-CHECKLIST.md`).
2. Put your saved `deploy/.env` (password manager) back in place: `nano deploy/.env`, paste, save. It holds the keys
   that decrypt the bias reports and staff two-step secrets inside the database, and the storage account settings.
3. `bash deploy/update.sh` (rebuilds with those settings; its pre-update backup of the empty new database is harmless).
4. `bash deploy/restore.sh live latest`, paste the private key, type `RESTORE`.
5. Point the DNS record to the new server's address if it changed; check the website and Admin → System health.
Restore with the same code version as the backup or newer: the manifest names the last migration, and newer code
simply applies its newer migrations at start.

### 9.6 What the alerts mean

| Alert (System health, alert e-mail) | Meaning | What to do |
|---|---|---|
| **The last backup failed** (critical) | the reason is in the alert, e.g. "failed during copy off the server: upload failed" | storage account full, key changed, provider down: fix, then run a backup by hand (§9.3) |
| **No successful backup for more than 26 hours** (critical) | the backup container is not running or stuck | `docker compose -f deploy/docker-compose.yml ps` and `… logs backup --tail=30`; `bash deploy/update.sh` restarts it |
| **No backup has been recorded** (critical) | the status file does not exist yet (new server, or the container never ran) | run a backup by hand |
| **Backups are not copied off the server** (warning) | `BACKUP_REMOTE`/`BACKUP_AGE_RECIPIENTS` not set | §9.2 |
| **The last backup has a warning** (warning) | e.g. a file changed while being archived (it is in the next backup), or old backups could not be deleted off the server | usually nothing; if it repeats, tell the engineer |

**`update.sh` says "The backup before the update failed"**: nothing was changed or started; the site keeps running the
previous version. Fix the cause (lines above the message; usually the storage account), then run `bash deploy/update.sh`
again. Only if the backup system itself is broken and the update is the fix, and with a recent backup in hand:
`UPDATE_WITHOUT_BACKUP="I accept the risk" bash deploy/update.sh`.

The API reads the backup status from a small file the backup container writes (`backup-status.json` in the volume
`backup_status`, mounted read-only into the API and the worker as `BACKUP_STATUS_FILE`). Nothing about backups is
public: `/v1/health` and `/v1/ready` are unchanged.

### 9.7 Rehearsal record, 1 December 2026

Done in the development sandbox (no Docker there): a throw-away PostgreSQL 16 server; the database copy
`scratchpad/pg-final-v4` (PGlite) copied, brought up to the current migrations (167) and loaded into PostgreSQL with
`api/scripts/backup-load-pglite.mts` (293 tables, 288,548 rows; 108 s); a copy of the stored-files folder (610 files,
43 MB); a throw-away age key; the off-server target an rclone remote configured only by environment variables
(`RCLONE_CONFIG_OFFSITE_TYPE=local`). Then the scripts exactly as in the container: `backup.sh`, the server's copies
deleted (server "lost"), `restore-from-backup.sh --backup latest` into a second, empty database and an empty folder.

| | Result |
|---|---|
| Database on disk | 412 MB (restored: 363 MB — freshly packed) |
| `db.dump` / `storage.tar.gz` / encrypted bundle | 33.0 MB / 13.3 MB / **46.3 MB** |
| Backup time | **8 s** (dump 5 s, files 1 s, encrypt + copy + check 2 s) |
| Restore time | **42 s** (fetch 1 s, decrypt 0 s, database 41 s incl. ANALYZE, files 0 s, checks 0 s) |
| Checks | bundle checksum ok; both inner checksums ok; migrations 167 / `308_update_approval_batches.sql` equal; **all 293 tables equal (288,548 rows)**, also compared live ↔ restored directly; 610 files, byte-identical (`diff -r`) |
| API on the restored copy | answered after 4 s; 8/8 public questions 200 |
| Negative checks | damaged bundle → refused (checksum); wrong private key → refused; non-empty target → refused; database down / invalid public key → backup failed, status file says why, last success kept |

Found and fixed during the rehearsal: (1) a dump of the `public` schema re-creates the schema `public`, which every
new database already has, so a plain `pg_restore` into a fresh database failed — the restore now skips that one entry;
(2) such a dump does not create the extensions (`pg_trgm`, `unaccent`), whose indexes the restore needs — the manifest
lists them and the restore creates them first; (3) `pg_restore` leaves no planner statistics — the restore now runs
`ANALYZE` (without it the Register's first page took 0.85 s instead of 0.4 s). The old README restore command had all
three problems and had never been run.

Not yet run: the Docker parts (`deploy/restore.sh`, the `backup` image, the `update.sh` step, and since 1 Dec 2026 the
server's own database container `db`, PostgreSQL 17, which the backup and restore now use) on a real server; they
were checked with `bash -n`, shellcheck, `docker compose config` and stand-in `docker`/`git` commands, which showed the
order of the steps (backup before the runtime-role step and the migrations; a failed backup stops the update) and that
the key and the scratch folder are deleted at the end. An rclone upload to a real Storage Box or bucket: first real test
in §9.2 step 4.

### 9.8 Load test, 1 December 2026

`node scripts/load-test.mjs --base http://127.0.0.1:<port> --concurrency N --duration 45` against `tsx src/server.ts`
on the restored copy above (PostgreSQL 16, this 4-core sandbox shared with other work, `TRUST_PROXY=1`). The path list
now also covers the 2.0 arms: Observatories (list, one observatory, two record lists), Analysis (6 endpoints), the
Knowledge Engine summary (`/v1/records/meta`, `/v1/graph/entities`) and News & Publications (3 endpoints) — 46 paths in all
with the detail pages.

| Simultaneous users | Requests | Throughput | Errors / 429 | p50 | p95 | p99 |
|---|---|---|---|---|---|---|
| 2 | 883 | 29 req/s | 0 / 0 | 13 ms | 407 ms | 668 ms |
| 8 | 1,768 | 39 req/s | 0 / 0 | 54 ms | 1,062 ms | 1,845 ms |
| 16 | 2,567 | 56 req/s | 0 / 0 | 159 ms | 1,040 ms | 1,825 ms |
| 8, **before the JIT fix** | 614 | 9 req/s | 0 / 0 | 43 ms | 2,356 ms | **25,227 ms** |

**Fixed: PostgreSQL's JIT compiler.** `/v1/records/meta` (the Knowledge Engine's summary over the `ke_records` view)
took **10–25 s**: the view's large cost estimate makes PostgreSQL compile the query (JIT, ~0.8 s of compiling and a
slow plan); the same query takes 0.2 s with JIT off. JIT brings nothing to this kind of short web query, so the server's
connections now switch it off (`PGOPTIONS=-c jit=off` for the `api` and `worker` services in
`deploy/docker-compose.yml`; node-postgres and libpq read it; no code change; since the database moved onto the server, its `db` service also sets `jit=off` for every connection). Effect at 8 users: 9 → 39 requests a
second, p99 25.2 s → 1.8 s, `/v1/records/meta` p50 24.9 s → 0.5 s.

**Fixed afterwards (same day, follow-up)** — measured with the same tool on a fresh copy of the same data (PostgreSQL 16,
`TRUST_PROXY=1`, this shared sandbox; isolated runs: only the two paths, 30 s; mixed run: all 46 paths, 8 users, 45 s;
raw results `scratchpad/p7perf-results/`):

| | Before | After |
|---|---|---|
| `/v1/observatories`, 1 user (p50) | 280 ms (already with the six counts at once; 0.66 s in the run above) | **4 ms** |
| `/v1/observatories`, 8 users (p50 / p95) | 581 / 887 ms (mixed run: 1,512 / 1,972 ms) | **11 / 23 ms** (mixed run: 11.5 / 20 ms) |
| `/v1/algorithms/systems` first page, 1 user (p50) | 487 ms | **237 ms** |
| `/v1/algorithms/systems` first page, 8 users (p50 / p95) | 1,296 / 1,727 ms (mixed run: 736 / 1,116 ms) | **289 / 422 ms** (mixed run: 450 / 610 ms) |
| Mixed run, whole server | 48.5 req/s, p95 924 ms | 53.9 req/s, p95 731 ms |

- **Observatories list** (`api/src/routes/observatories.ts`): each of the six counts is one large statement over the
  record views whose *planning* alone takes about 0.1 s. The six now run at once, and their result is reused for
  60 s (`OBSERVATORY_COUNTS_TTL_MS`; concurrent requests share one computation; a failure is not kept). The answer was
  already cacheable for 5 minutes, so this adds no new staleness. Which observatories are listed (the rollback switch)
  and their texts are still read on every request; `/v1/observatories/{key}` and the record lists still count afresh.
  Published records only, as before (the same `lensSql(…, true)`).
- **Register first page**: the regression came from migration 205 (public coding, 24 Nov 2026), after the November
  measurement: every list, count and facet statement joined the view `algo_public_coding`, which reads `algo_systems`
  a second time with all fourteen text columns its confirmation check hashes (a 6 MB hash per statement; ~45 ms each,
  12 statements per request). Two changes, same answers: (1) `api/src/routes/algorithms.ts` joins the view only in a
  statement that reads a public-coding column (`pc.`), and picks the page from `algo_systems` before joining when the
  filters and the order do not need it (the view has exactly one row per entry, guaranteed by a unique index);
  (2) **migration 309** redefines the view so the source-text hash is computed only for an entry with a current
  confirmation (same columns and values; `algorithms.test.ts` compares it with the migration-205 definition on
  confirmations that match by content, match by source text, are stale or superseded). 17 Register list and facet
  answers (default, page 200, every sort, filters, search, withdrawn included) and the observatories list were
  compared byte for byte before and after: identical.

**Remaining hot spots**: the observatory page `/v1/observatories/{key}` (about 0.4 s alone, 1.1–1.4 s at 8 users) and
its record lists (0.4–0.8 s / 0.4–1.1 s) — mostly PostgreSQL *planning* the large record-view statements on every
request (0.1–0.15 s each). The fix with the most effect is a prepared statement (plan kept per connection) or the same
short cache for the counts of one observatory; neither is done yet (the prepared statement touches the shared database
layer, `api/src/db.ts`). The Register first page still runs eleven facet counts (~5 ms each, ~20 ms for the two
public-coding ones); `facets=0` answers in ~55 ms.
- Everything else in the run above — Analysis (p50 23–29 ms at 8 users), News (9–37 ms), site search (64–90 ms), Hub and observatory-family
  record lists (28–46 ms), the four detail pages (30–46 ms) — is fast.
