# Testing

Milestone M1.1 of `docs/architecture/migration-plan.md` (test and CI foundation).

```bash
cd api
npm test                 # the whole suite on PGlite (embedded PostgreSQL), as before
npx tsc --noEmit --noUnusedLocals -p tsconfig.json
npm run test:pg          # the same suite on a real PostgreSQL server (opt-in)
npm run test:pg -- test/sources.test.ts    # one file
npm run check:boundaries # module-boundary lint (also run inside the suite)
```

## Two engines

`test/helpers.ts` `setup()` gives every test context a fresh, migrated database:

- **PGlite (default).** In memory, with `pg_trgm` and `unaccent` loaded from PGlite's contrib bundle.
  **Transactions are real** (`src/db-pglite.ts`): `transaction()` runs `BEGIN/COMMIT/ROLLBACK`, a failure rolls back every
  write, and work outside the open transaction waits until it ends (as with a connection pool). A transaction inside a
  transaction becomes a savepoint (node-postgres refuses nesting; code must not rely on it).
- **PostgreSQL (`npm run test:pg`).** `scripts/test-pg.mjs` creates a throw-away server with the local binaries
  (`PG_BIN`, else `pg_config --bindir`, else the newest `/usr/lib/postgresql/<n>/bin`) in a temporary folder, on a free
  port bound to 127.0.0.1, migrates a template database once and lets each test context copy it; everything is removed
  afterwards. Run as root, the server runs as the `postgres` user. With `TEST_PG_URL` set (a role that may create
  databases), that server is used instead and only the databases the run created are dropped. Nothing else is
  touched. Checked here with PostgreSQL 16.15; production uses 17 (Supabase).
- **Database roles (23 Nov 2026).** Both engines run the suite in one-role mode (`MIGRATION_DATABASE_URL` unset): the
  test connection owns the tables, as before. PGlite has a single user and ignores roles. On PostgreSQL,
  `test/hardening.test.ts` creates a throw-away runtime role (`aip_rt_<random>`, dropped at the end) on its own database
  copy and checks the least-privilege setup of `src/db-roles.ts` (DDL refused, app paths and jobs working as that role;
  `docs/OPERATIONS.md` §5.6). The global request budget is off under `NODE_ENV=test` unless a test sets it.

## Extensions and their fallback

Migration `041_extensions.sql` creates `pg_trgm` and `unaccent` where the server offers them (both are trusted
extensions since PostgreSQL 13; Supabase offers both; PGlite loads both) and does not fail where it cannot.
`src/core/extensions.ts` reports what exists; `fuzzyMatchSql()` uses trigram similarity when `pg_trgm` exists and
folded `LIKE` (`aip_fold`) otherwise. Nothing in Phase 1 requires either extension.

## Guards that run with the suite

- **Admin route inventory** (`test/admin-routes.test.ts`, M1.1, central since M6.6): every admin route is read from
  the composed application and must match a row of `ROUTE_CAPABILITIES` in `src/admin/permissions.ts` (the capability
  it needs to read and to write). A new route without a row fails — and is refused for everyone at run time. The sweep
  then proves the guard on the running app for all seven roles: signed out → 401 on every route; each role without the
  route's capability → 403 on every route (several thousand checks); the read-only reviewer → 403 on every write
  route; and a role holding the capability is not refused by a stricter module guard on any GET route without
  parameters. Add new admin routes to `ROUTE_CAPABILITIES`, then `npm run roles:sync-demo` (see
  `docs/ROLES-AND-CONFIG.md`).
- **Module boundaries** (`scripts/check-boundaries.mjs`, run by `test/foundation.test.ts`): no dataset module imports
  another (the imports between legacy dataset folders that existed on 18 Nov 2026 are frozen in
  `scripts/boundaries-baseline.json`; a new one fails, a removed one must be deleted from the baseline); sealed modules
  (Bias Registry reports, Advisory) are imported only by their own routes, the admin composition and the worker;
  `src/core/*` imports no module, dataset, route or admin code; shared `src/modules/*` import no legacy dataset, route
  or admin code (they may read legacy tables in SQL).
- **Rollback** (`test/foundation.test.ts`): failed transactions leave nothing behind, on both engines.

## Two-step sign-in in tests (M1.3)

Two-step sign-in is mandatory for every staff account in development and production; `STAFF_TWO_STEP_REQUIRED` is
read **only** with `NODE_ENV=test`, where it defaults to off so that older tests can still sign in with a password
alone. The tests of the gate itself (`test/staff-security.test.ts`, the last test of `test/admin-routes.test.ts`) pass
`setup({ STAFF_TWO_STEP_REQUIRED: '1' })`. A test that runs the app with `NODE_ENV: 'production'` must enrol an
authenticator first (see the `staff` helper in `test/weekly.test.ts`).

## Job queue and automation centre (M4.1, M4.2)

`test/job-queue.test.ts` defines two job types in the test file (one writes keyed records into a table the test
creates, one always fails) and proves: one job per idempotency key, no duplicate records after a retry, a re-run or a
crash; dead letter with the last error, manual retry and discard; restart safety (expired lease reclaimed, a stale
worker cannot finish the job); lease heartbeat; per-host limits; a paused type waits. `test/automation-centre.test.ts`
puts one row in each run table and checks the view, the catalogue, the controls, the Home count and the roles.
Heartbeat tests sleep a few hundred milliseconds; under heavy load re-run the file alone.

## HTTP client, connectors and document storage (M4.3, M4.4)

The machine running the tests cannot resolve public names, and no test uses the internet. `test/setup.ts` installs a
stub resolver (`setHostResolver`: `*.private-test` → a private address, `*.nxdomain-test` → no such name, anything else
→ a public address) and every collector test injects a fake fetcher. `test/http-client.test.ts` adds a **real local
server** on 127.0.0.1 for DNS pinning: `setAddressRule()` (tests only) lets 127.0.0.1 count as public, and the stub
resolver answers for names the system resolver cannot resolve (`pinned.test`), so a successful request proves that the
connection went to the address validated before the request (one lookup, original `Host` header); a second, private
answer (rebinding) is refused before any socket is opened. It also covers robots.txt (401/403 closed; 404/5xx/no
answer open; redirect targets), per-host concurrency and gaps, retries (5xx and time-outs only), streamed size limits,
conditional requests, network-failure classification and the User-Agent setting. `test/connectors.test.ts` covers the
free-public-sources guard (paid, not-collected and manual sources refused before any request; dead letter through the
queue), connector selection, each generic connector (CSV with mapping, RSS with 304 from the stored copy, JSON API with
pagination, XLSX by sheet, search endpoint, HTML listing, PDF index with a PDF built in the test), the half-rows guard,
storage by licence (copy vs metadata and checksum only), versions by checksum, the scheduler, the admin routes, text
extraction and language detection. Raw files go to a temporary `HUB_STORAGE_DIR`.

## Register refresh and Incident Map check on the queue (M4.5, M4.6, M2.1, M2.3)

`test/register-queue.test.ts`: one job per source with its key, attempts, documents by licence (copy for CC0, metadata
only when unknown), staging cleared, the shared queue leaves owner-run jobs alone, a 503 retried once then the dead
letter, a refusal not retried, a resumed run reusing its staged download and not writing twice, and the circuit
breaker adding up the hosts of several jobs. `test/incidents-queue.test.ts`: per-feed and per-host jobs, retries, dead
letter and adoption of a retried job, resume without re-reading, the review schedule by status group (settings, review
tasks, data quality, mark reviewed, nothing public), discovery duplicates, manual submission and upload, and the link
check against **real local HTTP servers** on 127.0.0.1 through the pinned client (`setAddressRule` + a stub resolver for
`*.live.test` names): 200/404/503/403, robots.txt 403, HEAD refused then GET, a refused connection, and every host
unreachable (nothing written). The existing Register and Incident Map test files run unchanged.

## Change detection and Law & Standards monitoring (M4.8, M2.7)

`test/change-detection.test.ts`: pure functions (paragraph fingerprints and diff, dates in seven languages, claimed
values, instrument numbers, legal-change rules per language, priorities); a watched official page that changes, served
by a fake fetcher (diff with excerpts, quotation gone, date changed, value no longer stated, amendment and
entry-into-force rules, proposals with old/new passages, the record and its versions untouched until a proposal is
approved, outcomes back on the suggestions, idempotent re-runs, legal timeline, roles on the admin routes); a
metadata-only source (no copy, fingerprints, claims checked against the text in memory); a 404 recorded by a retrieval
(source unavailable task, no status change, closed when the source answers again) and a watched page that answers 410
or fails (not judged); an institution abolished (update proposal applied as an update, versioned); listed items (number
match → amendment proposal; unmatched AI consultation → create proposal; idempotent); the Hub crawler's versions after
a recheck (repeal proposal). Both engines.

## Known limits

- CI (`.github/workflows/ci.yml`) runs typecheck, `check:boundaries`, the PGlite suite, `npm audit --omit=dev --audit-level=high` for api, admin and site, and the secret scan (`npm run check:secrets`, M8.9).
- Since 1 Dec 2026 (technical backbone review §2.7/§4) CI also runs `npm run check:migrations` (the migration freeze rule, docs/architecture/MIGRATIONS.md) and a second job, `api-postgres`, that runs the whole suite on a `postgres:17` service: `TEST_PG_URL=postgres://postgres@127.0.0.1:5432/postgres npm run test:pg -- --shard=N/4`. Its first shard also migrates a fresh database from zero and compares `pg_dump --schema-only` with the committed `api/schema.sql` (`npm run schema:snapshot -- --check`; refresh the snapshot with `npm run schema:snapshot` on PostgreSQL 17 after a migration; until the first snapshot is committed the check only reports). Locally: `npm run test:pg` (throw-away server from the local binaries) or `TEST_PG_URL=… npm run test:pg -- test/<file>`.
- Operations (M8.3/M8.9/M8.10, `test/operations.test.ts`): `/v1/ready` (not ready before the worker ticks, stale worker, pending migration, nothing internal in the answer), structured request logs (route pattern only; no e-mail address, token or search words; redacted error messages), default CSP/Permissions-Policy headers, the migration-165 indexes usable by the queries as the code writes them, and the secret scanner. Load test: `npm run load-test -- --base <local API>` against a local copy (`docs/OPERATIONS.md` §7.3); not part of the suite.
- End-to-end browser tests are not in the repository.

## Observatories (M3.0, M3.1–M3.4; 18 Nov 2026)

`test/enforcement.test.ts` proves the observatory scaffold through the Enforcement & Litigation Tracker: an
investigation is never a finding (normalisation, checklist, database constraints), the publication rule (system actor
refused, candidate refused, database refuses a published row without a person, blocking items, acknowledged warnings),
the admin workflow and public API end to end (advisor 403, reader gate on CSV/Excel, search index published-only,
`/v1/search` unchanged, unpublish), the rollback switch, candidates from Incident Map legal actions and collection
through the connector interface with a fake fetcher. The admin route inventory has a row for `/observatories`.

## Roles and configuration (M6.6, M6.7; 18 Nov 2026)

`test/roles-config.test.ts`: the permission table (seven roles, existing roles' areas unchanged, least privilege of the
new roles, the demo copy identical to the API table), role assignment by Super Administrators only (audit entry with
the previous role, sign-out), typed settings (validation, rights, history with previous values, reset, append-only
history, AI untouched) and write-only secrets (refused without `CONFIG_SECRETS_KEY`, ciphertext at rest, the value in
no response, history or log, AAD binding, environment wins, rotation to a new key version). Tests set
`CONFIG_SECRETS_KEY` through `setup({ CONFIG_SECRETS_KEY: … })`; no real key is used.

## AI Procurement & Vendor Database (removed 26 Nov 2026)

`test/procurement.test.ts` and `test/fixtures/procurement/` were deleted with the database (removed for good on 26 Nov 2026 (owner decision of 25 Nov 2026, `docs/architecture/DECISIONS.md`: code, tests and sources deleted; migration 273 drops its table)).
What remains is checked where it lives: the public addresses `/v1/procurement/*` answer 404 and the dataset is not listed
(`datasets.test.ts`); a retired database has no review tasks and its monthly step is skipped
(`publication-holds-approvals.test.ts`, with another database set to retired).

## Standards Implementation Tracker (M3.17–M3.20; 23 Nov 2026)

`test/standards-implementation.test.ts` (7 tests): the rules in the database (`std_*` constraints, the triggers
`std_versions_separate` and `std_never_says_complies`, which leaves other observatories untouched) and the checklist ("complies"
in our words, an adoption in our words without a claim, an unsourced body or official reference, the publishing body as
adopter, a quotation from a standards store, keyword-rule warning, the standing note); the catalogue match rules, the
register-entry and Official Journal rules as pure functions (version only where stated, addresses name nothing, laws are not
standards, e-mail removed, act key from ELI and OJ L addresses); the two seeds (an act in the document store gives the
referenced record with its official reference; register entries never get an adopter or a claim; idempotent) with review
queue, versions, quality and search; two-signal links to the standard's and the law's Law & Standards records (one signal
proposes nothing) and to the register entry, confirmed only by a person; the collection through the generic connector with a
**saved real response** (`test/fixtures/standards/ec-ai-act-standardisation.html`, trimmed, CC BY 4.0, noted in the file):
only the Official Journal link, the act not fetched, nothing but what the page states, one act never twice under two
addresses; the publication rule, the 400 messages in words, public API, reader-gated export, unlisted dataset, rollback.

## AI Governance Implementation Observatory (M3.25–M3.27; 23 Nov 2026)

`test/governance-implementation.test.ts` (8 tests): the draft codebook (41 indicators, every field, all 14 dimensions and three
layers, idempotent seed, versions); the database rules (composite indicators refused — score, index, rank, composite —, a
value without source or evidence, a value or 0 in a missing-data state, "no evidence found" without the search, "not
applicable" without the reason, confirmation without a person, a derivation stating absence, a value not of the indicator's
type, approval without a person; no `gov_*` table or column for scores); the researcher's approval (methodology reference
required, version checked, approved entry frozen, a change makes a new draft version and detaches the derivation, decisions
append-only, incomplete entries refused); the derivation from published data only (unpublished and not-AI-specific records
ignored, registers listed but not held ignored, hidden entries not counted, never "no", idempotent, withdrawn when the data
changes); the public rule (proposals, drafts and changed versions never public; not-collected default; missing states with
null values; no staff names); **no aggregate**: every key of every public response, with confirmed values, an approved
methodology and the gate on, holds no score/rank/index/composite/aggregate key, jurisdictions are listed by name, and the
responses do not change when scoring is "enabled"; rollback 404; the admin workflow and permissions (editors work, only
researchers and the Super Administrator decide, admins and editors 403 on approval, advisors 403, messages in words,
activity log). Shared expectations updated: `datasets.test.ts` (no planned dataset; governance unlisted; the planned-not-public
check puts it back to planned), `sources.test.ts` (status in development).

## AI Impact Assessment Registry (M3.9–M3.12; 18 Nov 2026)

`test/impact-assessments.test.ts` (8 tests): the rules in the database (`ia_*` constraints and the trigger
`ia_documents_never_certifies`, which leaves other observatories untouched) and the checklist (certifying words, an
unchecked level, results before completion, sources not on the record, keyword-rule and wording warnings); the keyword
rules for the kind and the document-label rule as pure functions; the Algorithm Register seed (only labelled addresses
become documents, guidance pages only cited, "pending" never a document, structured completion statements, free text
without an address not seeded, no e-mail copied, a proposed link per candidate, idempotent) with review queue, versions,
quality and search; the Canadian collection through the dataset connector with a **saved real response**
(`test/fixtures/impact-assessments/ckan-aia.json`, trimmed, licence in the file): the AIA tool excluded, no document or
JSON file downloaded, only stated fields, no duplicate of a seeded dataset; two-signal links to register entries and the
procurement rule's `HAS_ASSESSMENT`; the publication rule, the 400 messages in words, public API, reader-gated export
(CSV and JSON, two licence columns), listed dataset and `wording: approved` (migration 125), rollback. `test/datasets.test.ts`
"Explore menu (M8.6)": every entry of `site/src/content/navigation.json` `exploreMenu` names a dataset listed by
`GET /v1/datasets`, by its own name and page; no planned or unlisted observatory; the app's More → Explore group is the
same list.

## Source discovery and coverage (M4.10, M4.11; 18 Nov 2026)

`test/discovery.test.ts`: the deterministic rules (address key, official hosts, country from the host, classification of
registers, procurement, legislative, standards and regulator addresses, RSS autodiscovery, publication-page patterns,
terms links, licences, paywall and sign-in signs, addresses in text, CKAN and Socrata answers, the free-and-public
finding); one row per address with merged evidence; registered addresses skipped and same-site finds pointed at their
source; a full run against a **local fake web** (robots.txt with a sitemap, a home page with a feed and publication
links, a robots refusal, a terms page with a licence, one CKAN catalogue) and local documents — nothing registered,
switched on or trusted, robots.txt respected, the second run adds nothing; the Hub's earlier list kept in step; the
review queue; administrators-only decisions (accept switched off, reject with reason, merge fills empty fields only,
paid findings registered as not collected). `test/coverage.test.ts`: counts from seeded rows in every dataset (zeros,
"not applicable", sub-national units, records without a jurisdiction, verification dimensions, the data-quality run,
Bias Registry small counts withheld), idempotence, administrators only, matrix filters, drill-down, limitations, CSV and
Excel exports in the activity log. `test/intel.test.ts` (country discovery) now expects suggestions instead of sources.

## Deduplication engine (M4.9; 18 Nov 2026)

`test/relationships.test.ts` (M5.1, M2.8): the unified view `rel_all` has one row per row of every link table with its native value; the brief's 13 types are in the vocabulary; a decision without a staff account is refused by the database and `rel_decisions` is append-only; the register rules propose with evidence, a second run creates nothing, a proposal whose mention is gone is marked gone and comes back, a decided one is untouched; the review list is limited to both records' areas, shows the shared document and each side's sources, decisions need a reason, an observatory link is decided on `obs_links` with trail and version and appears publicly only once confirmed; links decided elsewhere answer 409; a person's proposal needs evidence; batches: low-risk rule-based only, capped by `publication.batch_max_low_risk`, all or nothing; canonical systems form only from confirmed SAME_SYSTEM links, keep a stable id through growth, merge (the other id resolves) and split, never change an entry (checksum), are admin only (hub area) with an append-only history.

`test/dedup.test.ts`: the normalisation (accents, special letters, Cyrillic and Greek, function words of several languages,
legal forms, word order, acronyms, addresses, CELEX, dates); explained scores (conflicting identifiers, other kinds,
other countries count against a pair); the engine on seeded records of Law & Standards, the Incident Map, the Register,
the Enforcement observatory and canonical entities (pairs with reasons, nothing in a dataset changed, a second run
writes nothing); the `record_duplicate` review tasks with their per-row area; coverage "unresolved duplicates"; the
decisions through the admin API (publication rule, confirmation, field choice, archive and redirect with versions for
Law & Standards, sources added and 301 for the Incident Map, `same_system` link for the Register, "different" remembered,
"related" for entities, the entity merge); roles (pairs only of the person's datasets, edit right to decide, advisors
refused); the daily job on the shared queue (one per day). Shared expectations updated: `review-tasks.test.ts` (18
queues), `coverage.test.ts` (Law & Standards duplicates now 0, not "not applicable").

## Admin control centre (M6.1, M6.2, M6.8; 18 Nov 2026)

`test/control-centre.test.ts`: review-workspace decisions forwarded to the datasets' own routes (state, native and
workspace activity-log lines, append-only `rev_decisions`, task resolved), reasons required, decisions not offered
refused, batches only for low-risk dismissals within the configured limit, area scoping, the read-only reviewer, native
refusals recorded, assignment and deferral, SLA ageing from the configured days; the Home action queue for four roles;
the system health report from seeded rows; alerts opened once, e-mailed only as configured, closed when the check
passes (a fake mailer collects the mail). The automation catalogue is written with `syncJobCatalog(db, true)` before
the alert test, as the worker does at start.

## Owner decisions of 18 Nov 2026, night (WhatsApp, ethics, public timelines, public coverage)

- `test/account-whatsapp.test.ts` ("switched off, set up in the configuration centre"): off with every value filled in
  until the switch is on; the stored token (resolveSecret) reaches Meta's request; the environment wins value by value;
  `WHATSAPP_ENABLED=1`; the panel state never holds a value; the text settings are checked and Super-Administrator-only.
- `test/lab-gates.test.ts` ("the owner as ethics approver"): migration 115's settings, launches refused for everyone
  until the owner signs, date and reference required, documents, re-approval after an amendment, older records not
  counting, only a Super Administrator changes the rule. **Since migration 115 the ethics gate is on**: Lab tests that
  launch studies for other reasons call `labGatesOff(ctx.db)` (`test/helpers.ts`) through a local `setup` wrapper
  (arms, lab, lab-languages, study, study3).
- `test/change-detection.test.ts`: the public timeline of a record and of an institution (approved change with its
  source; never the pending proposal, suggestions, events or names; 404 when unpublished).
- `test/coverage.test.ts` ("public coverage view"): published aggregates only, public datasets only, nothing internal,
  the Bias Registry under its public rule (threshold, small counts withheld, consent).

## Public API description, keys, usage, dictionaries, snapshots (M8.4/M8.5; 23 Nov 2026)

`test/openapi.test.ts` (11 tests; `docs/API.md`): the route inventory — every `/v1`/`/v2` route of the composed app is described in `routes/openapi.ts` or listed in `NOT_DESCRIBED` with a reason, every described operation exists, no stale exclusion; bulk downloads ⇔ reader requirement; a well-formed 3.1 document (unique operation ids, declared path parameters, resolvable `$ref`s, observatory enum filters as parameters); the description version in the API changelog, deprecation headers and the six-month notice; every described GET without parameters answers on an empty database; API keys (anonymous unchanged, wrong/revoked/expired → 401, hash only, per-key ceiling 429, route limits per key × multiplier, a forwarded `apikey:` address cannot pose as a key, never deleted, administrators only, activity log without the value); usage per route pattern and key with no address, query or value; dictionaries from the definitions (observatory columns = export columns, vocabularies, codebook meanings, 404 when unlisted); snapshots (checksum = SHA-256 of the served bytes, stable versions, no new version without a change, aggregate-only manifest, frozen rows). **Adding a public route fails this file until it is described** (or excluded with a reason).

`test/seo-eligibility.test.ts` (12 tests; `docs/API.md` §10, `docs/SEO-ARCHITECTURE.md` Part 4): indexing eligibility per dataset — Incident Map (eligible, thin, no source address, no subject's position, held, duplicate, merged, unpublished), Law & Standards (verified, unverified, short, held by the source audit, duplicate, merged, draft, deleted), observatories (half of the public fields, planned dataset), country pages, Bias Registry never; the public key trigger (given at publication, unique, never removed, one redirect hop, never reused); the records feed equals the public detail answers; news and research follow the routes' own publication rules; the manifest hash; the rebuild throttle (6 hours, only on change, failed calls not counted) and IndexNow (baseline, key-file check, added/changed/removed only). The website side is checked by `site/scripts/seo-check.mjs` in every website build.

## Ask aipolicy research assistant (24 Nov 2026)

`test/research-assistant.test.ts` (7 tests; `docs/RESEARCH-ASSISTANT.md`): meta (in build, not a subscription, every listed database with what it can and cannot answer, missing data, wording keys of the content file); the keyword mapping (themes, sectors, jurisdictions, years, dictionary fields, remaining words; "nothing matched" said plainly); results from published data only (a case in review, a hidden Register entry, a candidate, a draft and an unlisted database never appear), no ranking or score key anywhere, comparisons by name with zeros, records by title, citations, sources, licences, confirmed links only; exports and saved sessions for signed-in readers only and each reader's own; usage counted without any question text; the admin page switch (administrators only, logged); the AI task seeded off with no budget; the AI mode refused while AI is paused and while the task is off (the provider is never called), and, switched on in a throw-away database, answering from published records only with every statement cited.

## Monthly update (24 Nov 2026)

`test/monthly-update.test.ts` (both engines) runs the owner's whole "Run monthly update" offline: a fake fetcher, a
small imported register, one Incident Map feed that answers and one that does not, an enforcement source with one
matching item and one whose page is gone, the Hub sources answering 404; the test's clock moves 30 minutes per tick and
releases retries, standing in for the other workers. It checks that the public state is identical before and after
(nothing published), that candidates wait for review, the report per dataset, the Excel file and the logged notice;
one run at a time, cancel, roles; a step taken up again after its worker died (nothing created twice); and the
configuration-centre switch that holds the scheduled collectors while maintenance keeps running (`docs/MONTHLY-UPDATE.md` §7).
Each of the two full-run tests takes 10–20 s on PGlite.

