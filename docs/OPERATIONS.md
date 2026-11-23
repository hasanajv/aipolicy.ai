# Operations: logs, readiness, uptime check, security review, key rotation, performance (M8.3, M8.9, M8.10)

23 November 2026. Migration `165_performance_indexes.sql`. Code: `api/src/core/log.ts`, `api/src/health.ts`
(`/v1/ready`), `api/src/app.ts` (request log, default headers), `api/scripts/check-secrets.mjs`,
`api/scripts/load-test.mjs`; tests `api/test/operations.test.ts`.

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
  copy of the database (section 6): it works for the two-step and configuration keys; the report key can be added but
  its old version must be kept.
- **Speed.** The Algorithm Register's search took about 19 seconds per search on a copy of the real data, and under
  load the whole server served under 2 requests a second. Six new database indexes bring that search to about 0.07 s
  and the server to about 78 requests a second in the same test. The Register's first page without a search still
  takes about 0.6 s (section 7.4).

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

**Worker:** the start line, a failed job and a failed tick are JSON lines too (`worker.ts`). Other `console.*` lines of
individual jobs (about 140 in the code base, counts and progress) are unchanged plain text: they never contained
personal data, and converting them is not needed for monitoring (deferred, §8).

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

What a failure means: `database` — Supabase unreachable or the password changed; `migrations` — the API runs code whose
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
| Rate limits | per client (keyed hash, no IP stored) on forms, sign-in, search (120/10 min), Register lists (240/10 min), exports | `ratelimit.ts`; gap: no global limit across clients (a distributed flood); Caddy has none |
| Secure headers | §5.3 | — |
| Secrets management | env (root-only `deploy/.env`), write-only `cfg_secrets`, secret scan in CI | §5.2; gap: per-person API keys for the research export (M8.4) |
| TLS | Caddy automatic certificates, HSTS | — |
| Encryption at rest | report fields, TOTP secrets, config secrets, reader e-mail (AES-256-GCM, app keys) | volume encryption depends on the host (open) |
| Backup / recovery | nightly dump + Hub files; restore rehearsal not yet run | M8.1 (owner) |
| Dependency scanning, vulnerability monitoring | `npm audit` in CI for api, admin, site | §5.1; gap: no scheduled audit between pushes (a weekly CI run, or Dependabot, can be switched on in GitHub settings) |
| Audit logs | hash-chained, append-only, nightly anchor | security-and-governance.md §3 |
| Least privilege | seven roles, minimal new roles; Supabase anon/authenticated roles stripped | gap: the API's database role owns the tables (could drop triggers); a separate runtime role is later hardening |
| No credentials in code, no env exposure | scan clean; `/v1/ready` and errors expose no detail; error answers are `server_error` only; logs redact | §2, §5.2 |
| Availability | — | new finding: before migration 165 one Register search could hold the database for ~19 s, so a handful of requests could exhaust it (fixed, §7); still costly: a 2-letter Register search (`q=da`) matches most entries and cannot use the trigram indexes (≈0.8 s per statement, 13 statements) — rate-limited per client; a minimum of 3 letters for the substring part is a candidate code change |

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
- **REPORT_ENCRYPTION_KEYS:** append `,2:<new>` → `update.sh`. New reports, messages and reader e-mail addresses use
  version 2. **There is no re-encryption command for report keys**: version 1 must stay in the environment as long as
  any value written with it exists (report narratives are redacted after 24 months, but reader e-mail addresses and
  phone numbers have no end date). Check before ever removing a version (read-only):
  `SELECT get_byte(story_enc, 0) AS key_version, count(*) FROM reports WHERE story_enc IS NOT NULL GROUP BY 1;` and the
  same for every other column encrypted with these keys: `reports.{contact,link,notes,org,system}_enc`,
  `report_messages.body_enc`, `report_coding.summary_enc`, `report_events.rationale_enc`,
  `reader_users.{email,phone}_enc`, `reader_login_tokens.email_enc` (and `staff_users.totp_secret_enc` where
  `totp_key = 'report'`). Rotating the report key
  therefore limits what a *future* leak of the new key exposes; it does not retire the old key. A re-encryption
  command is deferred (§8).
- **HASH_SECRET:** not rotatable without side effects (it keys e-mail lookups, rate-limit keys, session and unsubscribe
  tokens): rotating it signs everyone out and breaks existing unsubscribe links and reader e-mail lookups. Only on a
  suspected leak, with the engineer.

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

The trigram indexes are created only where `pg_trgm` exists (Supabase and PGlite have it); a test proves the planner can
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

### 7.4 Remaining hot spots (not solvable by an index; deferred)

- **Register first page and country lists** (`/v1/algorithms/systems`, ~620 ms on PostgreSQL alone, 1.45 s under load):
  the default order sorts all 9,821 entries by `aip_fold(regexp_replace(name_original, …))`, which costs ~515 ms per
  request; no index can serve it because the leading sort keys are positions in lists passed per request. Fix: a
  stored sort key (a column kept out of record snapshots, exports and change detection, or a side table maintained by
  trigger) and the route ordering by it — a code change in `routes/algorithms.ts` and `modules/publishing/versions.ts`;
  expected ≈ 20 ms. Until then the per-client limit (240 per 10 min) applies.
- **Register dashboard** (~90–170 ms, 12 aggregate scans of the table) and **admin Home** (~170–200 ms, many small
  queries) are acceptable; a short server-side cache would halve them.
- **2-letter Register searches** (§5.4).
- **Admin workspace "Algorithm Register"** (~160–230 ms): reads JSON snapshots of the 12 latest versions; acceptable.

## 8. Deferred

| Item | Why | Next step |
|---|---|---|
| Register stored sort key | code + snapshot exclusion, not an index | §7.4 |
| Report-key re-encryption command | touches the sealed Registry module and reader accounts (several AAD formats) | a `registry:rekey-reports` command with a dry run and counts per version |
| Minimum length for Register substring search | behaviour change | 3 letters for the ILIKE part (words still match from 2) |
| Global (all-client) rate limit / Caddy limit | needs a decision on limits | Caddy `rate_limit` plugin or a server-wide budget |
| Scheduled dependency audit between pushes | GitHub setting | weekly CI schedule or Dependabot alerts (owner's GitHub settings) |
| Remaining plain-text `console.*` lines in jobs | not needed for monitoring | convert gradually to `log()` |
| Separate runtime database role | Supabase role setup (owner) | security-and-governance.md §3 |
| Uptime monitor account | owner's free account | §4 |
