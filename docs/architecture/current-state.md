# Current state of the aipolicy platform (Phase 0 audit, 18 November 2026)

## In plain words (for the owner)

aipolicy is already one real system, not a set of mock-ups. A single server program (the API) serves the website,
the phone app and the admin panel from one PostgreSQL database, and a second program (the worker) runs about twenty
scheduled jobs: it reads news and official sources, refreshes the Algorithm Register, checks Incident Map sources,
prepares the Weekly and deletes data that must not be kept.

Three databases hold real research data today: the **Law & Standards database** (366 published records and 149
institutions in the preview database), the **Algorithm Register** (9,821 public-sector systems from 77 listed
sources) and the **Incident Map** (185 cases). The Bias Registry, the Research Lab, AIPolicy News, the Weekly,
Advisory and reader accounts are built and tested, but they hold no live data yet because the site has not launched
(no reports, no published news, no subscribers, no staff accounts in the preview database).

What is good: careful privacy engineering in the Bias Registry, a strong "AI drafts, people decide" rule in News,
the Weekly and the Hub, honest verification rules for the Law database, real job locks and a real job queue, and 353
automated tests.

What needs work, in order of importance:

1. **One wrong label on public pages.** All 366 published Law & Standards records were published in bulk by a
   script, yet each is stored as "reviewed by a person". The record page therefore says "AI-assisted, reviewed by an
   editor" for records no editor reviewed one by one. This should be corrected first (it needs your approval of the
   wording, not of the fix itself).
2. **Each database invented its own way of describing sources, checks and status.** There are four separate source
   lists (news, Hub, Register, Incident Map), four "how reliable is this source" scales, at least six status
   vocabularies and seven tables that record job runs. They work, but they cannot be compared or searched together.
3. **There is no shared model of organisations, systems or laws.** "The Dutch tax authority" appears as free text in
   the Register, in Incident Map cases and in the Hub, with no common identifier. The relationship explorer, country
   profiles across databases and the seven new observatories all depend on fixing this.
4. **Staff security is decent but not at the brief's level**: two-step sign-in is optional, there are four roles
   instead of seven, sessions cannot be listed or revoked by an administrator, and the activity log is an ordinary
   table rather than a tamper-evident one.
5. **Production has never run.** The server setup, backups, restore, e-mail sending and the monthly jobs have only
   been run locally or in tests.

Nothing found in this audit requires throwing work away. Every recommendation in the other documents keeps the
existing tables and adds to them.

---

## 1. How this audit was done

- Read the binding brief (`docs/architecture/BRIEF-2026-11-18.md`), `CLAUDE.md`, all documents in `docs/`, and the
  READMEs of `api/`, `admin/`, `app/`, `deploy/`.
- Read the code of `api/src` (about 30,000 lines of TypeScript, 149 files), all 40 migrations in `api/migrations/`,
  the admin panel (`admin/src`), the website and app (`site/src`) and the deploy scripts.
- Queried a **copy** of the populated preview database (`scratchpad/audit-arch-pg`, a copy of `scratchpad/pglive`)
  with PGlite. All row counts below come from that copy. The preview database has 39 of 40 migrations applied
  (`schema_migrations` ends at `039_reader_downloads.sql`; `040_reader_phone.sql` is not applied there, so the table
  `reader_phone_codes` is missing in the copy). It was loaded with the first-data steps of `deploy/first-data.sh` and
  the Incident Map preview import; the worker has never run against it (all job, news and crawl tables are empty).
- **QA report:** `scratchpad/QA-REPORT.md` (the parallel end-to-end test engineer's report) **did not exist when this
  document was written**. Its findings are therefore not included; `implementation-status.md` has a row reserved for
  them. Classifications below are based on code reading, the automated test suite's contents and the data, not on a
  fresh end-to-end run.
- The project folder is not a git repository in this environment (`git status` fails), so no history was consulted.

## 2. Architecture map

```mermaid
flowchart LR
  subgraph Public
    WEB[Website · site/ · Astro 5 + Preact islands · Netlify]
    APP[App · app/ · Capacitor shell around the same site build, PUBLIC_APP=1]
  end
  subgraph Staff
    ADM[Admin panel · admin/ · Preact SPA served at /admin]
  end
  subgraph Server["One Node 22 codebase: api/"]
    API[API process · Hono · src/server.ts → src/app.ts]
    WRK[Worker process · src/worker.ts · 20 jobs, 1-minute tick]
    Q[(intel_jobs · shared job queue)]
  end
  DB[(PostgreSQL 17 · 120 tables · Supabase in the deploy plan · PGlite in dev/tests)]
  FS[(HUB_STORAGE_DIR · archive, evidence texts, register raw files)]
  subgraph External
    SRC[Public sources: 157 news/policy feeds, 36 Hub sources, GDELT searches,<br/>Wikidata, OECD.AI, STIP, 13 register adapters, 19 incident feeds]
    OAI[OpenAI · primary model]
    ANT[Anthropic · fallback]
    SMTP[SMTP provider · not chosen]
    WA[Meta WhatsApp Cloud API · not configured]
  end
  WEB -- /v1/* --> API
  APP -- /v1/* --> API
  ADM -- /admin/api/* cookie --> API
  API --- DB
  WRK --- DB
  WRK --- Q
  API --- FS
  WRK --- FS
  WRK -- robots.txt, host gap --> SRC
  WRK -- structured JSON only, paused by default --> OAI
  WRK -.-> ANT
  API --> SMTP
  WRK --> SMTP
  API --> WA
```

The same `api/` code base produces both processes (`node dist/server.js`, `node dist/worker.js`). Both run the
migrations at start-up under an advisory lock (`api/src/migrate.ts`, lock id 774201), and on every start the server
enables row-level security and revokes all rights from Supabase's `anon`/`authenticated` roles
(`lockPublicApi`, `api/src/migrate.ts:40`).

## 3. Module by module

Classification words: **working** (code complete, tested in the suite, behaves as documented), **partial** (works
but lacks parts the brief or its own docs require), **prototype** (exists, not yet usable for real work),
**demonstration data** (the feature shows sample or preview-imported data, labelled or not).

### 3.1 Frontend: website (`site/`)

- Astro 5 static build with Preact islands; fonts self-hosted through `@fontsource/*` (Sora, Source Serif 4, Space
  Grotesk); no external analytics, no map-tile provider (the world map loads `/intelligence-hub/map.json` from the
  site itself, `site/src/components/hub/WorldMap.jsx:34`).
- 86 page files under `site/src/pages` (including dynamic routes), 82 component files. Live data only when
  `PUBLIC_API_BASE` is set; otherwise islands show labelled specimens.
- Build guards: `scripts/check-no-internal.mjs` (the `internal/` folder must never be in the build),
  `scripts/security-headers.mjs` (CSP; adds Cloudflare Turnstile only when `PUBLIC_TURNSTILE_SITE_KEY` is set).
- **Navigation today** (`site/src/content/navigation.json`, read by `Header.astro`): Home · Services (menu: Bias
  Registry, Research, Intelligence Hub, Advisory) · Alignment · About · Contact, an account icon and the "AI Policy
  News" button. Note: `docs/TRANSFORMATION-REPORT-2026-11.md` §3 says the navigation was rebuilt as "Research ·
  Intelligence Hub · Registry · News · Weekly"; the current file does not show that. Treat the file as the truth and
  the report as out of date on this point.
- Information architecture by area:

| Area | Pages | Data source |
|---|---|---|
| Home, About, Methodology, Services, Alignment, Advisory, Press, Changelog, Privacy, Imprint, Contact | static Astro pages from `site/src/content/*.json` | content files |
| Bias Registry | `/registry/`, `/report-bias/` (7-step form), `/report-bias/status/`, `/registry/delete/` | `/v2/reports`, `/v1/reports/*`, `/v1/registry/{stats,pulse}` |
| Incident Map | `/registry/incident-map/` + `cases`, `case`, `timeline`, `changes`, `methodology` | `/v1/incidents/*` |
| Law & Standards (Hub) | `/intelligence-hub/` entrance, `/intelligence-hub/law-and-standards/` and 25 sub-pages (countries, records, institutions, compare, calendar, sectors, atlas, ask, reports, …) | `/v1/intel/*`, legacy `/v1/hub/*` |
| Algorithm Register | `/intelligence-hub/algorithm-register/` + 8 sub-pages | `/v1/algorithms/*` |
| Research | `/research/`, `/research/library/`, `/research/output/`, `/experiments/` (+ preview, protocol, results) | `/v1/research/*`, `/v1/experiments/*` |
| News | `/news/` (front, article, section, region, search, briefing, bookmarks), legacy `/newsroom/` | `/v1/news/*` |
| Weekly | `/newsletter/` (+ confirm, edition, preferences, unsubscribe) | `/v1/newsletter/*`, `/v1/subscriptions/*` |
| Accounts and search | `/auth/`, `/account/`, `/search/` | `/v1/account/*`, `/v1/search` |

- Status: **working** (built, browser-checked per `docs/TRANSFORMATION-REPORT-2026-11.md` §3 and §11).
- Gaps vs brief §15: no per-dataset explorer for the seven new observatories (they do not exist), no global search
  across the Register and the Incident Map (see 3.17), nav does not name the evidence datasets.
- Copy inconsistency for the owner (not changed): `site/src/content/arms/advisory.json:76` lists an Advisory step
  "Certify" and ":89–91" "Certifications (in development)", while `site/src/content/methodology.json:70` says "We do
  not certify systems." The brief §12 forbids certification claims.

### 3.2 App (`app/`)

Capacitor wrapper around the same site build (`PUBLIC_APP=1`), bottom tab bar (`site/src/components/AppTabBar.astro`),
live updates through `@capgo/capacitor-updater` in manual mode with all Capgo endpoints disabled
(`app/README.md`). **Partial**: never compiled or run on a phone (`app/README.md`, "Checked by reading the project
files on 17 November 2026"); push notifications not built (code for web push exists in `api/src/news/push.ts`, tables
`push_subscriptions`/`push_sends`, needs `VAPID_*`).

### 3.3 Backend (`api/`)

Hono on Node 22 (`api/src/app.ts`). Global middleware: `secureHeaders`, NUL-byte rejection, default `Cache-Control:
no-store`, CORS limited to `SITE_ORIGINS` on `/v1` and `/v2`, 64 KB body limit, client key = HMAC of client + day
(`api/src/ratelimit.ts`; no IP stored). Error handler maps PostgreSQL 22P02/22021 to 400 and 23503 to 404 and logs
only the error class. **Working.** One `Deps` object (db, cfg, mail, captcha, ai) is passed to every route module.

### 3.4 Database schema and migrations

40 migrations (`api/migrations/001…040`), applied in order by `api/src/migrate.ts` in one transaction under an
advisory lock; idempotent SQL (`IF NOT EXISTS`). **120 tables** in the preview copy (121 with 040 applied). Table
prefixes show the modules: `reports*`/`report_*` (Registry), `experiment*` (Lab), `intel_*` (Law & Standards),
`algo_*` (Register), `im_*` (Incident Map), `news_*` (News), `newsletter_*` (Weekly), `reader_*` (accounts),
`staff_*`/`admin_audit` (staff), plus shared `countries`, `settings`, `job_runs`, `job_locks`, `ai_runs`,
`prompt_versions`, `rate_limits`.

Full list with row counts in the preview copy (creating migration in brackets; owning module):

| Table | Rows | Purpose and key columns | Module |
|---|---:|---|---|
| `countries` [006, ext. 017/018] | 199 | ISO alpha-2 `code`, `slug`, `priority` 1–3, `languages`, `research_note` | shared |
| `settings` [006] | 18 | `key`→`value` jsonb runtime configuration (news.*, newsletter.*, ai.prices, incidents.*). Unused: `news.pictures` (seeded by migrations 009 and 021, read by no code; kept as data, safe to ignore) | shared |
| `schema_migrations` [001] | 39 | applied migrations | shared |
| `rate_limits` [001] | 168 | `bucket`, `key_hash` (HMAC), `window_start` | shared |
| `idempotency_keys` [001] | 0 | report submission dedup, 24 h | Registry |
| `job_runs` [006] | 0 | worker run log: `job`, `started_at`, `ok`, `stats`, `error` | worker |
| `job_locks` [006] | 0 | `job`, `locked_until` | worker |
| `ai_runs` [006] | 0 | every AI call: `task`, `provider`, `model`, tokens, `cost_usd`, `prompt_version`, `ref` | AI |
| `prompt_versions` [021] | 0 | admin-edited prompts with `version`, `active` | AI |
| `staff_users` [004] | 0 | `role` ∈ admin/analyst/editor/advisor, Argon2id hash, `totp_secret_enc`, `totp_enabled`, lockout | identity |
| `staff_sessions` [004] | 0 | `token_hash` (HMAC), `stage` totp/full, `expires_at` | identity |
| `admin_audit` [004] | 0 | `actor_id`, `actor_name`, `action`, `target`, `detail` jsonb, `at` | audit |
| `reports` [001, ext. 002/013] | 0 | coded answers, `*_enc` AES-GCM ciphertexts, `claim_hash`, consents, `expires_on`, `priority`, `flags`, `org_key` | Registry |
| `report_events` [001] | 0 | status trail, `rationale_enc` | Registry |
| `report_messages` [001] | 0 | anonymous inbox, `body_enc` | Registry |
| `report_coding` [013] | 0 | analyst coding: `verification` ∈ unverified/plausible/corroborated/verified/not_credible, `ai_role` | Registry |
| `registry_pulse` [014] | 0 | fortnightly aggregate snapshots | Registry |
| `research_exports` [002] | 0 | who exported de-identified data and why | Registry/Research |
| `firewall_entries` [005] | 0 | organisations under examination, `aliases`, `reason` | Advisory firewall |
| `engagements`, `engagement_events` [005] | 0, 0 | Advisory pipeline, `independence` state, `no_veto_confirmed` | Advisory |
| `contact_enquiries` [001] | 0 | contact form (plain text name/e-mail) | audience |
| `subscriptions`, `suppressions` [001] | 0, 0 | double opt-in list, suppression hashes | Weekly |
| `newsletter_editions`, `_versions`, `_candidates`, `_deliveries`, `_test_sends`, `_events` [022] | 0 each | Weekly workflow, version-bound approval (`approved_hash`) | Weekly |
| `research_outputs` [022, ext. 027] | 0 | research library, `classification` ∈ public…restricted, `published_at` | Research |
| `experiments` [005, ext. 015/016/030/031] | 1 | study protocol, `status` ∈ draft/review/approved/live/paused/closed, `prereg_hash`, `protocol_version`, `translations` | Lab |
| `experiment_responses`, `_starts`, `_events`, `_amendments`, `_invitations`, `_invite_deliveries`, `_screens`, `_screenouts`, `_steps`, `_ai_runs` | 0 (events 1) | fieldwork, pilot flag, protocol version per response, AI-only benchmark | Lab |
| `news_sources` [003, ext. 005/006/017/018/021] | 0 | **the shared source registry of News and the Hub** (58 columns: tier, grade, crawl_method, frequency, robots status, health, image licence) | News/Hub |
| `news_items`, `news_item_texts` [003/006] | 0, 0 | collected headlines; article text kept 30 days | News |
| `news_stories`, `news_story_links`, `news_story_versions` [006/021] | 0 | story pipeline, 12 statuses, claims, quality checks | News |
| `news_categories`, `news_tags` [021] | 7, 49 | taxonomy | News |
| `news_briefings` [021] | 0 | Daily Briefing | News |
| `news_image_assets`, `news_image_variants` [021] | 0 | licensed images | News |
| `news_images` [009] | 0 | **legacy**: only referenced by the retention job (`api/src/worker.ts:167`) | News |
| `push_subscriptions`, `push_sends` [021] | 0 | web push (needs VAPID keys) | News |
| `briefings` [006] | 0 | **orphan**: first Weekly Briefing; no code reads or writes it | — |
| `intel_records` [017, ext. 028] | 366 | Law & Standards records: `kind` ∈ legal/policy/discussion/consultation/enforcement/court/agreement/research, `status`, dates as text, `state`, `evidence_grade`, `verification` ∈ human/automatic, `verification_outcome`, `version`, `search` tsvector | Law DB |
| `intel_institutions` [017] | 149 | institutions (129 distinct countries + international) | Law DB |
| `intel_record_institutions` | 0 | record↔institution roles | Law DB |
| `intel_evidence` [017] | 902 | field-level evidence: `field`, `claim`, `quote`, `url`, `grade`, `page`, `section`, `doc_hash`, `quote_found`, `human_verified` — **0 of 902 rows carry a quote**; 481 have no grade | Law DB |
| `intel_proposals` [017] | 538 | review queue: 515 approved, 23 pending (13 legal, 9 policy, 1 agreement); all carry `extras.snapshot` | Law DB |
| `intel_record_versions` [017] | 366 | full snapshot + field changes per version | Law DB |
| `intel_developments` [017] | 366 | dated developments (strategy 169, new_legislation 114, legislative_proposal 46, international 37) | Law DB |
| `intel_documents`, `intel_document_versions` [017] | 0, 0 | retrieved documents with `content_hash`, text, versions | Hub ingestion |
| `intel_jobs`, `intel_job_logs` [017, ext. 018/019/021] | 0, 0 | **the platform's job queue** (Hub and News job types), lease, attempts, backoff | ingestion |
| `intel_source_countries`, `intel_source_events`, `intel_source_suggestions` | 0 | source↔country, crawl history, discovered sources | Hub sources |
| `intel_external_refs` [019/020] | 0 | OECD.AI and STIP entries (internal only) | Hub discovery |
| `intel_verification_runs` [028] | 3 | baseline, recheck, manual runs (and monthly runs) | Law DB verification |
| `intel_source_checks` [028/029] | 1,033 | one check per source attempt: `access`, `http_status`, `sha256`, `evidence_path`, `outcome` (supports 273, partly 178, does_not_support 265, contradicts 72, access_blocked 128, error 50, retrieved_not_assessed 46, broken_link 21) | Law DB verification |
| `intel_record_verifications` [028] | 1,172 | decision per subject per run, three confidences, `needs_human_review` | Law DB verification |
| `intel_archives` [028] | 0 | monthly archive files | Law DB |
| `intel_provisions`, `intel_targets`, `intel_milestones`, `intel_implementation`, `intel_commitments`, `intel_relationships`, `intel_findings`, `intel_briefings`, `intel_chunks`, `intel_coverage` | 0 each | built, unpopulated | Law DB |
| `intel_groups`, `intel_group_members`, `intel_sectors`, `intel_themes` | 20, 407, 17, 16 | regions/organisations, taxonomy | Law DB |
| `algo_systems` [034, ext. 035/037] | 9,821 | Register entries: `id` `AR-…`, `kind`, `source_id`, `source_record_id`, original-language fields, `*_basis` provenance, `possible_duplicate_of`, `first_seen`/`last_seen`/`withdrawn_at`, `hidden_*` | Register |
| `algo_sources` [034] | 77 | 36 ingested, 41 listed not ingested; licence, mandate, `refresh_mode`, `last_refresh_*` | Register |
| `algo_coverage`, `algo_landscape` | 173, 26 | coverage rows, registers worldwide | Register |
| `algo_snapshots`, `algo_changes`, `algo_runs`, `algo_files`, `algo_admin_log` | 1, 0, 0, 1, 0 | snapshot history and refresh runs | Register |
| `im_cases` [035, ext. 036/037/038] | 185 | Incident Map cases (184 published by "import (preview)", 1 in review); `legal_status`, generated `status_group`, `evidence_grade` | Incident Map |
| `im_sources`, `im_timeline`, `im_history`, `im_changes` | 492, 541, 474, 184 | sources (86 with quote; **none link-checked yet**), timeline, audit trail, public change list | Incident Map |
| `im_feeds`, `im_candidates`, `im_runs`, `im_files`, `im_corrections` | 19 (15 enabled), 0, 0, 0, 0 | intake feeds and monthly runs | Incident Map |
| `reader_users`, `reader_login_tokens`, `reader_sessions`, `reader_saved`, `reader_follows`, `reader_alert_log`, `reader_downloads` (+ `reader_phone_codes` with 040) | 0 each | reader accounts | accounts |
| `page_views`, `visitors_daily`, `visitors_weekly`, `analytics_salts` | 0 each | cookieless audience counts | audience |

Data observations from the preview copy:

- **Law & Standards**: 366 records in 115 jurisdictions (`policy` 169, `legal` 160, `agreement` 37). Statuses: adopted
  191, in_force 88, drafted 46, in_preparation 20, partially_applicable 12, withdrawn 3, repealed 2, expired 2, null 2.
  Verification outcomes: verified_primary 53, verified_multiple 1, partially_verified 55, secondary_only 101,
  unable_to_verify 108, access_blocked 40, broken_link 8. **All 366 have `verification = 'human'`,
  `analysis_origin = 'ai'` and `verified_by = 'Snapshot 2026-11 publication'`**; 54 have `last_verified_at`.
- **Algorithm Register**: 9,821 systems, 48 distinct jurisdiction values; kinds: official_register 7,221,
  research_compilation 1,447, commercial_ai_category 468, oversight_compendium 275, academic_repository 193,
  non_official_open_database 120, official_survey 97. Policy-area provenance: source_field 6,487, rule 1,930,
  not_coded 1,404. Automation level: not_coded 8,562, rule 1,139, source_field 120. 2 rows flagged as possible
  duplicates. None withdrawn, none hidden.
- **Incident Map**: 185 cases, 35 countries. Status groups × grades: established 91 (A 66, B 23, C 2),
  alleged_or_pending 55 (A 32, B 15, C 8), reported 31 (A 1, B 4, C 26), not_upheld 8 (A 6, B 2). 184 were
  published by the preview import flag (`published_by = 'import (preview)'`), which is refused in production
  (`docs/INCIDENT-MAP.md`, "Preview data"). Source types: press 257, regulator_decision 74, court_ruling 65,
  ngo_report 46, official_report 23, operator_statement 21, peer_reviewed_study 5, legislative_record 1.

### 3.5 Authentication and authorisation

**Staff** (`api/src/admin/auth.ts`): password (Argon2id, ≥12 chars, lockout after 5 failures for 15 min, rate
limit) → optional TOTP (RFC 6238, replay-protected by `totp_last_step`, secret encrypted with the report keys) →
HttpOnly SameSite=Strict cookie on `/admin`, 12 h absolute / 2 h idle; only an HMAC of the token is stored; CSRF by
`X-Admin-Request: 1` plus same-origin `Origin` (`csrfGuard`); must-change-password on first login. Changing one's
password deletes one's other sessions. **Working**, with gaps: TOTP is **optional** (`auth.ts:151`, `if
(u.totp_enabled)`), no administrator view of sessions, no forced revocation other than deactivating the user,
TOTP secrets share the Registry encryption keys.

Role matrix (`AREAS`, `api/src/admin/auth.ts:24–43`, enforced server-side by `requireArea` in
`api/src/admin/routes.ts`):

| Area | admin | analyst | editor | advisor |
|---|:-:|:-:|:-:|:-:|
| dashboard, enquiries | ✓ | ✓ | ✓ | ✓ |
| reports (Bias Reports **and Incident Map**) | ✓ | ✓ | | |
| experiments, research (exports), firewall | ✓ | ✓ | | |
| hub (Law DB, verification, monthly run, **Algorithm Register**), news | ✓ | | ✓ | |
| newsletter (Weekly **and research library outputs**), audience | ✓ | | ✓ | |
| advisory | ✓ | | | ✓ |
| team, automation (AI control, jobs, schedules), activity log | ✓ | | | |

`admin/README.md`'s table matches this except that it does not mention the Incident Map or the Register. Several
actions are further restricted to `admin` inside a module (e.g. Weekly approval, Incident Map "publish anyway" and
bulk unpublish, Advisory independence decisions).

**Readers** (`api/src/routes/account.ts`, `api/src/account/*`): no passwords; e-mail sign-in link (15 min, single
use) or WhatsApp 6-digit code (10 min, 5 tries); e-mail and phone stored encrypted and looked up by keyed hash;
bearer session token (60 days) kept in the browser's `localStorage`; reader sessions never authenticate against
`/admin` (tested in `api/test/account.test.ts`). Bulk downloads need a reader session or a 2-minute HMAC ticket
(`api/src/account/downloads.ts`) and are logged in `reader_downloads`. **Working** (e-mail); WhatsApp **partial**
(never tried against Meta; `docs/LAUNCH-CHECKLIST.md`).

**Registry reporters**: claim code `AIP-…` whose secret part is stored only as an Argon2id hash; lookup, messages and
self-erasure by code (`api/src/routes/reports.ts`). **Working.**

**Research export API**: `GET /v1/research/export.csv` protected by one static bearer token
(`RESEARCH_EXPORT_TOKEN`, ≥32 chars, constant-time compare; `api/src/routes/research.ts:169`). There is no per-person
attribution for this path (the admin-panel export does record person and purpose in `research_exports`).

### 3.6 API routes (counted from the route files)

Public (`/v1`, `/v2`), 134 handlers:

| Module | Mount | Handlers | Notes |
|---|---|---:|---|
| Registry | `/v2/reports` (1), `/v1/reports` (4), `/v1/registry` (2) | 7 | captcha + rate limits + idempotency |
| Law & Standards | `/v1/intel` (32), `/v1/intel/dataset` (2), legacy `/v1/hub` (4) | 38 | includes `POST /ask`, `POST /reports` (AI) |
| Algorithm Register | `/v1/algorithms` | 15 | per-route rate limits, accent folding |
| Incident Map | `/v1/incidents` | 10 | published only |
| News | `/v1/news` | 14 | sitemap, RSS, images, web push |
| Weekly | `/v1/newsletter` (5), `/v1/subscriptions` (4) | 9 | includes mail-provider webhook |
| Research | `/v1/research` (5), `/v1/experiments` (11) | 16 | |
| Accounts | `/v1/account` | 20 | |
| Search | `/v1/search` | 2 | |
| Misc | `/v1/contact`, `/v1/collect`, `/v1/health` | 3 | `health` does not check the database |

Admin (`/admin/api`), about 290 handlers: `auth` 8; core `routes.ts` 17 (dashboard, enquiries, subscribers, research
exports, team, activity); `registry` 15; `incidents` 27; `experiments` 35; `intel` 66; `intel/verification` 9;
`intel/monthly` 12; `intel/register` 10; `news` 46; `newsletter` (Weekly + research outputs) 28; `automation` 8;
`audience` 1; advisory and firewall (`advisory.ts`, own sub-routers) ≈ 9. Endpoint detail per module is in
`api/README.md`, `docs/INTELLIGENCE-HUB.md`, `docs/ALGORITHM-REGISTER.md`, `docs/INCIDENT-MAP.md`,
`docs/AIPOLICY-NEWS.md`, `docs/AIPOLICY-MONTHLY.md`, `docs/RESEARCH-LAB.md`.

There is **no OpenAPI description**, no API versioning policy beyond the `/v1` prefix, and no API keys for
third-party clients (brief §16).

### 3.7 Background jobs and schedules (`api/src/worker.ts`)

One tick per minute; each due job runs under `withJobLock` (`api/src/job-lock.ts`: row in `job_locks`, optional
heartbeat) and writes a `job_runs` row. Jobs can be paused (`settings.jobs.paused`) and run by hand
(`npm run job -- <name>`, admin "Run now").

| Job | Schedule (UTC) | Does |
|---|---|---|
| `news` | every 10 min | sync `news-sources.json`, schedule crawls and a cycle, work news queue types for 9 min |
| `news-publish` | every minute | publish scheduled, approved articles |
| `news-daily` | 19:40 | Daily Briefing (AI) |
| `news-discover` | 04:20 | suggest sources |
| `hub` | every 5 min | work Hub queue types for 4 min |
| `hub-schedule` | every 30 min | queue due crawls, bring in news |
| `hub-recheck` | Sun 04:15 | queue re-read of official pages |
| `hub-verify` | every 5 min | admin-requested verification rechecks (optional Playwright) |
| `hub-oecd` | monthly, after 04:45 | queue OECD.AI/STIP import |
| `hub-discovery` | 03:05 | queue Wikidata/GDELT discovery for 40 countries |
| `hub-coverage` | 02:15 | coverage snapshot |
| `hub-monthly` | every minute (fires on configured day) | monthly run state machine (`api/src/intel/monthly.ts`) |
| `register-monthly` | every minute (same day) | Register refresh (`api/src/algorithms/refresh.ts`), no AI |
| `incidents-monthly` | every minute (same day) | Incident Map intake, link check, status flags, snapshot (`api/src/incidents/monthly.ts`), no AI |
| `weekly` | every minute | prepare on configured weekday, send approved editions |
| `invite` | every minute | study invitations |
| `reader-alerts` | hourly | reader digests |
| `pulse` | every other Monday 06:00 | Registry pulse |
| `retention` | 03:30 | `runRetention` + article text 30 d, AI logs 13 months, salts, visitors, pictures, page views 25 months, job runs 90 d |

The queue (`intel_jobs`, `api/src/intel/queue.ts`) has `FOR UPDATE SKIP LOCKED` claiming, leases
(`locked_until`), attempts with exponential backoff, uniqueness of open crawl/process/discovery jobs, and `failed` as
the terminal state. It serves both the Hub and the News job types (constraint in `021_news_v2.sql:250`). The Register
and Incident Map monthly jobs **do not** use the queue; they have their own run tables (`algo_runs`, `im_runs`) with
"one open run" unique indexes (037).

**Run-record tables: seven** — `job_runs`, `intel_jobs`(+`intel_job_logs`), `intel_verification_runs`, `algo_runs`,
`im_runs`, `experiment_ai_runs`, `ai_runs`. They answer the same questions (what ran, when, outcome, counts) in seven
shapes, so the admin has to look in several places (brief §14.4 asks for one automation centre).

Status: **working** in tests (`api/test/worker.test.ts`, `monthly.test.ts`, `algorithms.test.ts`,
`incidents.test.ts`); **never run in production** (`deploy/README.md`, "Honest status").

### 3.8 Collection scripts and connectors

| Collector | Code | Method | Sources | Status |
|---|---|---|---|---|
| News collector | `api/src/news/ingest.ts`, `web.ts`, `jobs.ts`, `stages.ts` | RSS/Atom with autodiscovery, listing pages, GDELT DOC API, US Federal Register API | `api/news-sources.json` (157: 155 rss, 1 gdelt, 1 federal_register) + one GDELT search per country generated in `api/src/news/sources.ts` | working in tests; never run live at scale |
| Hub crawler | `api/src/intel/crawler.ts`, `fetch.ts` | feed, api, search, sitemap, html_listing, pdf_index, browser (Playwright optional) | `news_sources` rows with `hub = true`, seeded from official entries of `news-sources.json` + `api/hub-sources.json` (36) | working in tests; 0 documents in preview DB |
| Hub source discovery | `api/src/intel/discovery.ts` | Wikidata SPARQL + GDELT searches (421) + promotion + link suggestions | generated per country | working in tests |
| OECD importer | `api/src/intel/oecd.ts` | public JSON endpoint `api.oecd.ai/policy-initiatives/public`, STIP CSV | 2 indexes | working; reuse terms unconfirmed (kept internal) |
| Law verification fetcher | `api/src/intel/verify.ts`, `verify-fetch.ts` | HTTP, then Playwright only for anti-robot/empty answers; manual checks | cited URLs | working; 1,033 checks in preview DB |
| Register adapters | `api/src/algorithms/adapters/{us-federal,nl,eu-pstw,canada,uk-atrs,open-data,common}.ts`, `http.ts` | CSV, JSON, Socrata, CKAN, GOV.UK API | 13 automatic sources (8,408 rows); 23 carried forward manually (1,413 rows); 41 listed, not ingested | working; dry-run live 17 Nov 2026 |
| Incident intake | `api/src/incidents/monthly.ts`, seeds `FEED_SEEDS` in `api/src/incidents/constants.ts` | RSS/HTML feeds + keyword rules, link check | 19 seeded feeds (15 enabled) | working in tests; 0 candidates in preview |
| Snapshot builders | `api/src/intel/snapshot.ts`, `algorithms/build-snapshot.ts`, `incidents/build-snapshot.ts` | one-time import from research folders outside the repo | — | working |

All collectors use **free, public** access (no API keys besides AI providers; confirmed by search for key/token
parameters in `src/news`, `src/intel`, `src/algorithms`, `src/incidents`). This already meets the owner's data-access
rule of 18 November 2026.

Shared primitives exist (`publicHttpUrl`, `safeFetch`, `parseRobots`, `robotsAllows` in `api/src/news/web.ts`, reused
by `intel/fetch.ts`, `algorithms/http.ts`, `incidents/monthly.ts`), but each collector keeps its own host-gap
setting (`CRAWL_HOST_GAP_MS`, `REGISTER_HOST_GAP_MS`, `INCIDENTS_HOST_GAP_MS`), robots cache, User-Agent string and
size limits. Remaining SSRF limit documented in `docs/INCIDENT-MAP.md`: DNS answers are checked before, not pinned
for, the request (DNS rebinding).

### 3.9 Datasets and schemas

| Dataset (brief §4) | Today | Schema | Status |
|---|---|---|---|
| 1 Incident Map | `im_*` | close to brief fields; missing: city/region split, investigation date, proceeding, organisation-response separate from `subject_position`, reviewer, next review, explicit verification status | **working** (data are preview-published) |
| 2 Bias Registry | `reports*` | coded codebook 3.0.0, encryption, consents | **working**, no live reports |
| 3 Law & Standards | `intel_*` | rich; legal-status vocabulary differs from brief's 10 statuses; no provision-level dates; amendments via `intel_relationships` (0 rows) | **working**; data from the November snapshot |
| 4 Algorithm Register | `algo_*` | source-level entries only; no canonical system records; classification provenance has 3 of the 5 brief values | **working** |
| Registry reports (brief §2 "Registry reports") | `reports`, `report_coding` | — | **working** |
| 5–11 new observatories | — | — | **absent** (some precursors: `intel_records.kind = enforcement/court` for Dataset 8; `intel_records` subtype `standard` for Dataset 11; register `impact_assessment` field for Dataset 5) |
| Research Lab studies | `experiments*` | two prepared studies in `api/data/studies/` | **working**, 1 draft in preview |
| News | `news_*` | — | **working**, empty |
| Weekly | `newsletter_*` | — | **working**, empty |

### 3.10 Source registries: where source lists live

| # | Registry | Where | Count |
|---|---|---|---|
| 1 | News + Hub sources | table `news_sources`; seeds `api/news-sources.json` (157) and `api/hub-sources.json` (36), synced every run (`syncSources`, `api/src/intel/sources.ts`) unless `managed_in_admin` | 0 rows in preview (worker never ran) |
| 2 | GDELT per-country searches | generated in code: `api/src/news/sources.ts` (196) and `api/src/intel/discovery.ts` (421) | 617 |
| 3 | Register sources | table `algo_sources`, loaded from `api/data/algorithm-register/snapshot-2026-11/`; adapters in code | 77 |
| 4 | Incident feeds | table `im_feeds`, seeded from `FEED_SEEDS` in `api/src/incidents/constants.ts` | 19 |
| 5 | OECD indexes | URLs in `api/src/intel/oecd.ts` | 2 |
| 6 | Source-authority host lists | regexes in `api/src/intel/oecd.ts` (`OFFICIAL`, `OFFICIAL_MORE`, `LEGAL_IGO`, `IGO`, `REPUTABLE`) | — |
| 7 | Documentation copies | `docs/NEWS-SOURCES.md`, `docs/POLICY-SOURCES.md` (hand-maintained lists) | — |

The brief (§6, §26) forbids scattered hard-coded source lists and asks for one registry editable without code. Today
there are four tables or files of record plus generated lists and two documentation copies.

**Four authority scales**: news `tier` 1–3; Hub `grade` A–E (`api/src/intel/taxonomy.ts:123`); verification `tier`
1–4 from the host (`tierOfLink`); Incident Map `evidence_grade` A–C; plus the Register's `kind` of record.

### 3.11 AI integration (`api/src/ai/*`)

- `llm.ts`: provider order `AI_PROVIDER_ORDER` (OpenAI Responses API with strict JSON schema; Anthropic Messages
  with structured output and server-side fallback), zod re-validation, per-request model, timeout, provider
  restriction; raw calls for the Lab benchmark; images (`gpt-image-2`) and embeddings.
- Gate on every call (`llm.ts`, ~line 163): `AI_ENABLED`, admin pause (`settings.ai.control`, starts paused unless
  `AI_START_PAUSED` is `0`/`false`; stored at the first start, so restarts keep the admin's choice), a **global daily** USD ceiling (default 5).
- Per-area limits: News `news.budget` daily 3 / monthly 60 / 400 calls; Weekly `newsletter.budget` monthly 10 / per
  edition 2; Hub `intel.limits.extractionsPerDay` 300; verification `HUB_VERIFY_AI_BUDGET_USD` 5 per run; Ask
  `INTEL_ASK_DAILY_MAX`. There is **no global monthly** ceiling (brief §7).
- Logging: `ai_runs` (task, provider, model, tokens, cost, prompt version, ref; never prompt or output text);
  `prompt_versions` lets admins edit prompts; 11 prompt files in `api/prompts/`.
- Grounding: `api/src/ai/grounding.ts` (quote must appear verbatim). AI outputs are stored apart from records in
  `intel_proposals`, `intel_documents.extraction`, `news_stories` drafts, `newsletter_versions`, `intel_source_checks`.
- Keys only in environment variables (never in DB, never sent to the browser). The brief's "credentials encrypted"
  configuration centre (§14.9) does not exist.
- Status: **working**, paused by default; public features do not depend on AI.

### 3.12 Admin panel (`admin/`)

Preact SPA (`admin/src/main.jsx`, `sections.jsx`), menu by area: Audience · AIPolicy News · AIPolicy Weekly · Bias
Reports (Case queue, Overview, Messages, Public summary, **Incident Map**) · Research (Experiments, Research data
export) · Intelligence Hub (Overview, Verify, Verification centre, Documents, Crawler, Monthly run, **Algorithm
Register**, Archive, Sources, Countries, OECD index, Directory, AI & costs, Analytics, Audit trail) · Advisory
(Engagements, Independence register) · Enquiries · Settings (AI & automation, Databases: updates, Team, Activity log).
Strict CSP, `noindex`. A demo build with invented data exists (`npm run build:demo`, `admin/src/backend-demo.js`,
`demo-*.js`). **Working**; gaps vs §14: no unified review workspace across datasets, no universal search or saved
searches, home page is per-arm cards rather than one prioritised action queue, no configuration centre.

### 3.13 Research Lab

`api/src/experiments/*`, `api/src/routes/experiments.ts`, `api/src/admin/experiments.ts` (35 handlers). Six formats,
inbox task, server-side balanced/simple allocation with signed tokens, pre-registration, four-eyes approval, SHA-256
protocol fingerprint (`prereg_hash`), amendments with `protocol_version` on every response, pilot (`phase = soft`)
flagged responses, translations with review state, CSV/XLSX/codebook exports, AI-only benchmark
(`experiment_ai_runs`). Two prepared studies (`api/data/studies/module-2-conjoint.json`, `module-3-inbox.json`); the
preview DB holds one (`ai-tools-welfare-offices`, draft). **Working.** Gaps vs §11: lifecycle has 6 statuses
(draft/review/approved/live/paused/closed) + soft/full phase; no ethics-approval, translation-review gate as a
lifecycle state, second review after pilot, analysis/publication/archive states; no R/Stata/SPSS export formats
(CSV/XLSX only).

### 3.14 Bias Registry

`api/src/routes/reports*.ts`, `api/src/registry/*`, `api/src/admin/registry.ts`. AES-256-GCM field encryption bound to
report and field, Argon2id claim codes, no IP, day-precision dates, triage priority and flags
(`api/src/registry/triage.ts`), org matching by keyed hash, separate consents, retention 24 months, self-erasure,
public statistics only above `REGISTRY_PUBLIC_MIN`=50 with cell suppression `REGISTRY_CELL_MIN`=10, opening a case is
audited. **Working**, no live data. Gaps vs brief §4.2: no spam detection beyond rate limits (captcha widget not on
the site: no `captcha` reference in `site/src` components; `CAPTCHA_PROVIDER=none` in `deploy/setup.sh`), no language
detection, no retention reminders, no audit of every message/download in a tamper-evident log; advisors have no
access (correct).

### 3.15 Incident Map, Law & Standards DB, Algorithm Register

See 3.4/3.8/3.9 and the dedicated docs. All three: **working**. Specific gaps:

- Incident Map: no reviewer/next-review fields; discovery is keyword RSS only; no AI drafting (by design, hook empty).
- Law DB: published labels problem (see finding F1 in §5); no change-monitoring proposals beyond Hub recheck; legal
  status vocabulary needs mapping to the brief's ten values; 23 snapshot proposals pending.
- Register: no canonical "system" entity above source entries; possible-duplicate flag only by country+body+name.

### 3.16 Advisory

`api/src/admin/advisory.ts`; stages enquiry/scoping/proposal/active/delivered/closed/declined plus steps
Scope/Data audit/Measure/Remediate/**Certify**; automatic name match against `firewall_entries` (accent- and
legal-form-insensitive) puts an engagement on hold; only admins clear it with a reason; advisors never see why.
**Partial** vs brief §12 (no screening, conflict-check, approval, report states; "Certify" contradicts the no-
certification rule; firewall is a name list, not linked to entities or to Registry/Incident/Research records).

### 3.17 Newsroom, newsletter, search

- News (`api/src/news/*`, `docs/AIPOLICY-NEWS.md`): 13-stage pipeline on the shared queue, grounding checks, editor
  queue, auto-publish off by default, image licence rule. **Working**, never run live.
- Weekly (`api/src/weekly/*`, `docs/AIPOLICY-MONTHLY.md`): confidentiality classes, scan for identifiers, version-bound
  approval, resumable sending, PDF via Chromium. **Working**, never sent live.
- Search (`api/src/routes/search.ts`): Law DB records, institutions, countries, news, Weekly editions, research
  outputs; computed on the fly with `to_tsvector('simple', …)` + `ILIKE`. **Does not search the Algorithm Register or
  the Incident Map.** Each of those has its own folded FTS (`aip_fold`, migration 037). Hub semantic search via
  `intel_chunks` (0 rows) when an embedding model is configured. No `unaccent`/`pg_trgm` extensions are used.
- Ask (`api/src/intel/assist.ts`, `POST /v1/intel/ask`): AI answers over **published** Law DB records only (the code
  comment says "published, verified"; published records are not all verified). Labelled "in build" on the site.

### 3.18 Tests

`api/test/`: **33 test files, 353 `it`/`test` cases** (vitest, PGlite, fake web, fake AI). Largest: algorithms 29,
incidents 25, audit-incidents 25, verify 23, study 22, intel 20, account-whatsapp 16, api 15, admin 14. No tests in
`admin/` or `site/` (the site build runs `check-no-internal.mjs`; the transformation report mentions 29 manual
browser checks). Against brief §23, notable gaps:

- no end-to-end browser tests in the repository;
- no permission-matrix test that walks every admin route for every role (some role checks in `admin.test.ts`,
  `registry.test.ts`);
- no test that public search never returns unpublished or confidential rows across *all* datasets;
- no restore test of backups; no test against real PostgreSQL in CI (PGlite only; and the PGlite `transaction()` in
  `api/src/db-pglite.ts` runs the callback without BEGIN/COMMIT, so rollback behaviour is not exercised by tests);
- negative tests that exist and should be kept: blocked source never verified (`verify.test.ts`), unpublished case
  never public (`incidents.test.ts`, `audit-incidents.test.ts`), Weekly never sends unapproved versions
  (`weekly.test.ts`), reader session cannot reach admin (`account.test.ts`).

### 3.19 Deployment, backups, logging, monitoring

- `api/Dockerfile`, `api/docker-compose.yml` (all-in-one: pgvector/pg17, api, worker, backup; note the dev compose
  publishes `8787` on all interfaces), `deploy/docker-compose.yml` (api, worker, caddy 2.8 with automatic TLS,
  backup; database on Supabase), `deploy/setup.sh`, `update.sh`, `first-data.sh`.
- Backups: nightly `pg_dump -Fc` 01:30 UTC kept 30 days; Hub storage tarball kept 7 days; same server only.
  **Never run or restored on a real server.**
- Logging: `console.*` (103 call sites in `api/src`), no structured logs, no error tracker, no metrics; health check
  `/v1/health` returns `{ok:true}` without touching the database. Job health is visible in the admin (job_runs).
- **Partial**: no staging environment, no uptime monitor, no off-site backups, no dependency/vulnerability scanning.

### 3.20 Environment variables

Read by code (`api/src`, `api/scripts`): `ADMIN_UI_DIR, AI_ENABLED, AI_PROVIDER_ORDER, AI_START_PAUSED,
ANTHROPIC_API_KEY, ANTHROPIC_BASE_URL, ANTHROPIC_MODEL, CAPTCHA_PROVIDER, CONSENT_VERSION, CONTACT_INBOX,
CRAWL_HOST_GAP_MS, DATABASE_POOL_MAX, DATABASE_SSL_CA, DATABASE_URL, DEMO_SEED, HASH_SECRET, HTTPS_PROXY,
HUB_STORAGE_DIR, HUB_VERIFY_AI_BUDGET_USD, HUB_VERIFY_BROWSER, HUB_VERIFY_INLINE_MAX, HUB_VERIFY_MODEL,
INCIDENTS_ALLOW_PREVIEW_PUBLISH, INCIDENTS_HOST_GAP_MS, INTEL_ASK_DAILY_MAX, MAIL_DKIM_SELECTOR, MAIL_FROM,
MAIL_WEBHOOK_SECRET, NODE_ENV, OPENAI_API_KEY, OPENAI_BASE_URL, OPENAI_EMBED_MODEL, OPENAI_IMAGE_MODEL, OPENAI_MODEL,
PDF_CHROMIUM_PATH, PORT, PUBLIC_API_URL, PUBLIC_SITE_URL, REGISTER_HOST_GAP_MS, REGISTRY_CELL_MIN,
REGISTRY_PUBLIC_MIN, REPORT_ENCRYPTION_KEYS, REPORT_RETENTION_MONTHS, RESEARCH_EXPORT_TOKEN, SITE_DIR, SITE_ORIGINS,
SITE_REBUILD_HOOK, SMTP_URL, TRUST_PROXY, TURNSTILE_SECRET, VAPID_PRIVATE_KEY, VAPID_PUBLIC_KEY, VAPID_SUBJECT,
WHATSAPP_ACCESS_TOKEN, WHATSAPP_API_VERSION, WHATSAPP_DEV_CODES, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_TEMPLATE_LANG,
WHATSAPP_TEMPLATE_NAME`.

**Not in `api/.env.example`:** `DEMO_SEED` (demo script guard), `HTTPS_PROXY` (development proxy),
`INCIDENTS_HOST_GAP_MS`, `REGISTER_HOST_GAP_MS`, `SITE_DIR` (preview server). In `.env.example` but read only by
Docker Compose: `POSTGRES_PASSWORD`. Site build: `PUBLIC_API_BASE`, `PUBLIC_APP`, `PUBLIC_DEMO`,
`PUBLIC_TURNSTILE_SITE_KEY`, `NEWS_BUILD_API`; admin build `VITE_DEMO`.

Secrets: `HASH_SECRET` (all HMACs), `REPORT_ENCRYPTION_KEYS` (Registry ciphertexts **and** staff TOTP secrets **and**
reader e-mail/phone), provider keys, `TURNSTILE_SECRET`, `MAIL_WEBHOOK_SECRET`, `RESEARCH_EXPORT_TOKEN`,
`WHATSAPP_ACCESS_TOKEN`, `VAPID_PRIVATE_KEY`, `SMTP_URL`. All in `deploy/.env` (root-only).

### 3.21 External integrations

| Integration | Use | Paid? | Status |
|---|---|---|---|
| Supabase (PostgreSQL) | production database (deploy plan) | free or Pro $25/month (hosting) | planned, not run; CA bundled in `api/certs/` |
| Hetzner + Caddy | server, TLS | hosting | planned |
| Netlify | static site | free tier | in use for the site |
| OpenAI / Anthropic | AI | per use, owner-controlled, paused by default | wired |
| SMTP provider | all e-mail | to be chosen | not configured (`SMTP_URL` empty → mail is not sent) |
| Meta WhatsApp Cloud API | reader sign-in codes | per message (owner cost) | not configured |
| Cloudflare Turnstile | captcha | free | API supports it; site widget not built |
| GDELT, Wikidata, US Federal Register, OECD.AI, STIP, register portals, regulator feeds | collection | free, public | wired |
| Map tiles, web fonts, analytics | — | — | none external (self-hosted) |

## 4. Duplication, inconsistency and debt

| Theme | Evidence | Effect |
|---|---|---|
| Four source registries | `news_sources`, `algo_sources`, `im_feeds`, generated GDELT lists, JSON seeds, docs copies (§3.10) | no single source health view; brief §6 violated |
| Four authority scales | news tier 1–3, Hub grade A–E, verification tier 1–4, incident grade A–C (§3.10) | incomparable |
| Status vocabularies | `reports.status` (9), `report_coding.verification` (5), `experiments.status` (6), `news_stories.status` (12), `newsletter_editions.status` (13), `intel_records.state` (9) + `status` (legal), `intel_proposals.status` (5), `verification_outcome` (10), `im_cases.state` (5) + `legal_status` (13) + `status_group` (4), `algo_systems.status` | no common publication state; brief §22 asks for consistent status language |
| Seven run tables | §3.7 | no one automation view |
| Three "evidence" models | `intel_evidence` (field-level, quote), `im_sources` (per case, `supports`, `quote`), `algo_systems` (`entry_url`, `content_hash`), `intel_source_checks` | claims and passages not shared |
| No shared entities | organisations as free text in `algo_systems.public_body`, `im_cases.deployer/developer`, `intel_institutions.name`, `firewall_entries.organisation`, `engagements.client_org` | no profiles, no relationships, firewall by string match |
| Hub vocabulary for verification ≠ human review | `intel_records.verification` set to `human` by any `applyProposal` without `automatic` (`api/src/intel/records.ts:116`) | finding F1 |
| Orphan/legacy tables | `briefings` (no code), `news_images` (retention only), legacy `/v1/hub/*` shims, `/v1/reports` (v1 form), `/newsroom/` pages | small |
| Stray file | `api/tok.mts` (mints unsubscribe tokens for a given address with the real `HASH_SECRET`; absolute paths) | dev leftover; should not ship (the dead-code engineer may remove it) |
| One key for three purposes | `REPORT_ENCRYPTION_KEYS` encrypts reports, TOTP secrets and reader contact data | key separation |
| Placement oddities | research outputs administered under the Weekly area (editors), Register under the Hub area, Incident Map under Registry area | role confusion when roles grow |
| Docs drift | TRANSFORMATION-REPORT nav claim; ARCHITECTURE.md says `news` every 30 min (code: 10); `admin/README.md` lacks Incident Map/Register | |

## 5. Key findings

| # | Finding | Evidence |
|---|---|---|
| F1 | 366 published Law records carry `verification='human'` though bulk-published by script; record page shows "AI-assisted, reviewed by an editor" | DB copy; `api/src/intel/snapshot-publish.ts`; `api/src/intel/records.ts:116`; `site/src/components/hub/RecordPage.jsx:198`; `site/src/content/hub/ui.json:990` |
| F2 | 0 of 902 Law DB evidence rows hold a verbatim quote; 481 have no grade | DB copy |
| F3 | 184 of 185 Incident Map cases are preview-published; 0 of 492 sources link-checked | DB copy (`published_by`, `im_sources.last_checked`) |
| F4 | Register is source-level only; 8,562 of 9,821 rows have no automation-level coding | DB copy |
| F5 | Source registries and authority scales are fragmented (4 + 4) | §3.10 |
| F6 | No canonical entities or typed relationships; `intel_relationships` empty | DB copy, schema |
| F7 | 2FA optional, 4 roles, no session management, non-tamper-evident audit log | `api/src/admin/auth.ts` |
| F8 | Global search omits Register and Incident Map | `api/src/routes/search.ts` |
| F9 | Seven run tables; one good queue (`intel_jobs`) not used by the monthly jobs | §3.7 |
| F10 | AI gate good (pause + daily ceiling) but no global monthly ceiling, keys env-only | `api/src/ai/control.ts`, `llm.ts` |
| F11 | Production never exercised (server, backups, restore, mail, schedules) | `deploy/README.md` |
| F12 | Collectors already use only free public sources | §3.8 |
| F13 | Strong Registry privacy engineering; Weekly confidentiality gate; Lab protocol locking | §3.13, 3.14, 3.17 |
| F14 | 353 tests, but no E2E, no role-matrix sweep, no real-Postgres CI, PGlite transactions not real | §3.18 |
| F15 | Advisory "Certify" step and certification copy contradict the no-certification rule | §3.16, §3.1 |
