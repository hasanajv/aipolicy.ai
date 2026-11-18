# Automation architecture: one ingestion engine

## In plain words (for the owner)

Today aipolicy has four separate collectors: one for news, one for the Law & Standards database, one for the
Algorithm Register and one for the Incident Map. Each reads sources politely and safely, but each keeps its own list
of sources, its own schedule and its own record of what happened. The target is **one engine** that every dataset
uses: sources are registered once (in the admin, without code), the engine fetches them on their schedule, stores
what it retrieved with a fingerprint (so changes can be detected), extracts the text, proposes candidate records,
checks them, and puts them in one review queue. People decide; the engine never publishes on its own unless you
switch on a rule for clearly low-risk updates.

Three kinds of work are kept apart and shown in the admin:

- **A — automatic**: fetching, storing, link checks, fingerprints, language detection, duplicate *candidates*,
  reminders, exports. No AI needed.
- **B — AI-assisted, human-approved**: classification, extraction of fields, matching organisations, drafting news.
  AI suggests; a person approves.
- **C — human decisions**: whether harm is proven, legal interpretation, final incident status, ethics approvals,
  index methodology, advisory independence, sensitive publication.

**Data rule (yours, 18 November 2026):** only publicly available data. No paid subscriptions, paid APIs or paid
databases. Free public APIs and feeds are fine, including those that need a free account or free key that *you*
create. Anything behind a paywall or a paid tier is listed in the source registry as "not collected: paid access",
never bought or bypassed. AI provider costs are separate, controlled by you and paused by default; every Class A job
and every public page works with AI paused.

---

## 1. Pipeline

```mermaid
flowchart LR
  REG[(src_sources<br/>registry)] --> SCHED[scheduler<br/>due sources]
  DISC[source discovery<br/>Wikidata · link mining · promotion] -->|src_suggestions, untrusted| REG
  SCHED --> Q[(job queue<br/>intel_jobs)]
  Q --> CON[connector<br/>rss · api · csv · html · pdf · sitemap · socrata · ckan · manual]
  CON --> RAW[(raw storage<br/>storage/raw/sha256 + HTTP metadata)]
  RAW --> EXT[extraction<br/>text · passages · rows]
  EXT --> CAND[candidates<br/>dataset-specific]
  CAND --> NORM[normalise<br/>dates · countries · names · vocab]
  NORM --> DEDUP[dedup<br/>identifiers · URL · hashes · trigram · AI suggestion]
  DEDUP --> CLS[classify<br/>rules first, AI optional]
  CLS --> VAL[validate<br/>required · vocab · URLs · contradictions · licence]
  VAL --> VER[verification dimensions]
  VER --> REV[(rev_tasks<br/>review queue)]
  REV -->|approve| PUB[publish<br/>version · pub_state · search index]
  PUB --> MON[monitor<br/>recheck · change detection · staleness]
  MON --> Q
```

Every stage writes its outcome on the job (`stats`) and, for documents, on the document row, so any published value
can be traced back: record → version → review decision → claim → passage → document version → attempt → source.

## 2. Job system (reuse, then extend)

What exists and is kept:

- `intel_jobs` queue with `FOR UPDATE SKIP LOCKED` claim, `locked_until` lease, `attempts`/`max_attempts`,
  exponential backoff (5, 20, 80 min), reclaim of expired leases, unique open jobs per source/document/country
  (`api/src/intel/queue.ts`, migrations 017/018/019/021).
- `withJobLock` with heartbeat (`api/src/job-lock.ts`) for singleton jobs; `job_runs` for the worker tick;
  `settings.jobs.paused`; one-minute tick (`api/src/worker.ts`).

Extensions (migration in Phase 4, milestone M4.1):

```sql
ALTER TABLE intel_jobs
  ADD COLUMN queue text NOT NULL DEFAULT 'default',          -- collect, process, ai, verify, export, notify
  ADD COLUMN dataset text,                                   -- incidents, legal, register, procurement, …
  ADD COLUMN idempotency_key text,                           -- e.g. 'collect:nl-algoritmeregister:2026-12'
  ADD COLUMN payload jsonb NOT NULL DEFAULT '{}',
  ADD COLUMN dead_at timestamptz,                            -- moved to dead letter after max_attempts
  ADD COLUMN last_error_class text,                          -- network, http_4xx, http_5xx, robots, parse, ai_unavailable, budget, validation, bug
  ADD COLUMN heartbeat_at timestamptz,
  ADD COLUMN source_registry_id text REFERENCES src_sources(id);
CREATE UNIQUE INDEX intel_jobs_idem_idx ON intel_jobs (idempotency_key) WHERE idempotency_key IS NOT NULL AND status IN ('queued','running','succeeded');
-- type CHECK widened to a registry of job types kept in code (constraint replaced by a lookup table job_types)
CREATE VIEW jobs AS SELECT * FROM intel_jobs;
CREATE VIEW dead_letter AS SELECT * FROM intel_jobs WHERE dead_at IS NOT NULL;
```

Rules:

- **Idempotency**: every enqueue names a key (source + period, or document hash + stage). Re-running a schedule or
  pressing "Run now" twice never creates two jobs or two records; processing writes are keyed by URL/hash/source id
  (as the Register refresh already does by entry id).
- **Retries**: transient errors (network, 5xx, 429 with Retry-After) back off; permanent errors (robots disallow,
  401/403, 404, parse failure, validation) do not retry and go straight to review or source health.
- **Dead letter**: after `max_attempts` a job gets `dead_at`; the automation centre lists dead jobs with "retry",
  "retry all of this error class", "discard with note".
- **Locks**: queue jobs use leases with a heartbeat every lease/3 while running (same pattern as `withJobLock`);
  singleton schedulers keep `withJobLock`.
- **Per-source concurrency**: one running fetch per host (already enforced by host gaps); add `src_sources.rate_limit_per_min`
  and a per-queue concurrency limit in the runner.
- **Isolation**: one failing source never fails a run — the Register refresh and Incident Map check already behave
  this way; the engine makes it the default (each source is its own job).
- **Monthly runs** (`intel_verification_runs kind=monthly`, `algo_runs`, `im_runs`) stay as *run envelopes*: the run
  record keeps its state machine, but its per-source work is enqueued as normal jobs with the run id in `payload`.
- **One view of runs**: `automation_runs` view unions `job_runs`, `intel_jobs`, `intel_verification_runs`, `algo_runs`,
  `im_runs`, `experiment_ai_runs` with common columns (name, dataset, started, finished, status, processed, created,
  updated, rejected, errors, cost). The admin automation centre reads only this view.

### As built (M4.1 and M4.2, 18 November 2026)

What was built differs from the sketch above in these points:

- **Migrations 055 and 056** (not 059/060). `intel_jobs` gained `queue`, `dataset`, `idempotency_key`, `payload`,
  `lease_minutes`, `claim_token`, `heartbeat_at`, `concurrency_key`, `source_registry_id` (→ `src_sources`), `dead_at`,
  `last_error_class`, `discarded_at/_by`, `discard_note`. The type CHECK is replaced by the lookup table `job_types`
  (queue, dataset, label, class, lease, max attempts, `enabled` = per-type pause, origin legacy/registry) with a
  foreign key. No `jobs` view was added (the table keeps its name); `dead_letter` is a view.
- **Idempotency index** covers every status except `cancelled` and rows discarded from the dead letter (the sketch had
  queued/running/succeeded): enqueueing a key whose job is in the dead letter returns that job, so a scheduler cannot
  bypass a person's retry/discard decision. Discarding frees the key.
- **Dead letter = `status = 'failed'` with `dead_at`** (no new status), so existing pages that count `failed` still work.
  Admin: retry one, retry all of a type (optionally one error class), discard with a mandatory note.
- **Claims** run in a transaction (`FOR UPDATE OF j SKIP LOCKED`, up to 20 candidates); a job with a concurrency key is
  checked again under `pg_advisory_xact_lock(hashtext(key))`. Keys without a row in `job_concurrency` run **one job at a
  time**; admins set other limits per key (`host:…`, `source:…`). The legacy Hub/News claim uses the same function.
- **Leases**: `claim_token` makes finish/fail/heartbeat conditional on still holding the lease; a stale worker changes
  nothing. Heartbeat every lease/3 through `startHeartbeat` in `api/src/job-lock.ts` (extracted from `withJobLock`, which
  uses it too); the legacy Hub/News runner now beats as well.
- **Typed registry** (`api/src/modules/jobs/registry.ts`): `defineJob({ type, payload: zod schema, idempotencyKey,
  concurrencyKey, run })` returns a typed `enqueue`; the worker job `queue` (every minute, up to 4 minutes, several may
  run at once) runs registered types. Bad payloads and `PermanentJobError` go straight to the dead letter. The only real
  registered type so far is `worker_run` ("Run now" from the automation centre). The Register refresh and Incident Map
  intake are **not** on the queue yet (M4.5/M4.6).
- **One view of runs**: `automation_runs` is a plain view (always current; no refresh job) over `job_runs`,
  `intel_jobs`, `intel_verification_runs` (Hub monthly → `hub-monthly`, rechecks → `hub-verify`), `algo_runs`,
  `im_runs`, `newsletter_editions` (one Weekly preparation each) and `experiment_ai_runs` (grouped per press of Run).
  `ai_runs` is a cost source (by `ref`), not a run table; `job_locks` decides whether an unfinished tick is `running` or
  `interrupted`. The catalogue table `automation_jobs` (kind worker/queue/manual, area, dataset, schedule source) is
  written from the code. Counts come from each table's own stats; where a table does not record a figure it is NULL.
- **Schedules**: only the monthly trio (`intel.monthly`) and the Weekly preparation (`newsletter.schedule`) are
  settings and can be changed in the centre; every other schedule is in `worker.ts` and shown read-only with a note.
  Pause/Resume uses the existing `settings.jobs.paused` for worker jobs and `job_types.enabled` for queue types.

## 3. Connectors

One interface (generalising the Register's `adapters/types.ts`):

```ts
interface Connector {
  type: 'rss' | 'api_json' | 'api_xml' | 'csv' | 'xlsx' | 'html_listing' | 'sitemap' | 'pdf_index' | 'search_api'
      | 'socrata' | 'ckan' | 'gov_uk_search' | 'browser' | 'manual';
  discover?(src: Source, ctx: Ctx): AsyncIterable<{ url: string; meta?: object }>;   // list items/files
  fetch(item, ctx): Promise<RawDocument>;                                           // via core/http safeFetch
  extract(raw: RawDocument, ctx): Promise<Extracted>;                               // text, passages or rows
}
```

Shared `core/http` (from `api/src/news/web.ts` `publicHttpUrl`/`safeFetch`/`parseRobots`/`robotsAllows`,
`api/src/intel/fetch.ts` `fetchDoc`/`extract`, `api/src/algorithms/http.ts`) provides: robots.txt (cautious rule:
robots.txt that answers 401/403 means closed — as the Register and Incident Map already do), host gap, conditional
requests, streaming size caps, public-address check on every redirect, one identifying User-Agent per purpose, and
DNS pinning for the request (closing the documented DNS-rebinding gap). The connector type is configuration on the
source; adding a source of a known type needs no code.

Existing code folded in without breaking it:

| Today | Becomes | Compatibility |
|---|---|---|
| News collector (`news/ingest.ts`, `news/jobs.ts`, `news_crawl` jobs) | connectors `rss`, `html_listing`, `search_api` (GDELT), `api_json` (Federal Register); news-specific stages (dates, cluster, assess, select, write) remain the `newsroom` module's processing steps | `news_sources` stays the config table; `registry_id` added; schedule unchanged |
| Hub crawler (`intel/crawler.ts`: feed, api, search, sitemap, html_listing, pdf_index, browser) | the same connector types (it is already the most general implementation) | `crawl_source` job type kept as an alias |
| Hub discovery (`intel/discovery.ts`), news discovery (`news-discover`) | `discovery` jobs writing `src_suggestions` | both keep their logic; suggestions unified |
| OECD importer (`intel/oecd.ts`) | `api_json` + `csv` connectors for two registered sources (`oecd-ai-policy-navigator`, `oecd-stip-compass`) | text stays internal until reuse terms are confirmed |
| Register adapters (`algorithms/adapters/*`) | `csv`, `api_json`, `socrata`, `ckan`, `gov_uk_search` connectors + per-source mapping functions | refresh rules (half-rows guard, re-keying, carried forward) unchanged; `algo_sources.registry_id` added |
| Incident intake (`incidents/monthly.ts`, `im_feeds`) | `rss`/`html_listing` connectors + incident candidate step + link-check jobs | `im_candidates` remains the candidate table; review via `rev_tasks` mirror |
| Verification fetcher (`intel/verify-fetch.ts`) | `verify` queue using core/http; `browser` connector only for anti-robot/empty answers, never to pass login/paywall/CAPTCHA | unchanged rules |

### As built (M4.3 and M4.4, 18 November 2026)

What was built differs from the sketch above in these points:

- **One HTTP module, `src/core/http.ts`** (not `core/http/`), used by every collector. The older helpers are thin
  wrappers over it and keep their exported names and return shapes, so no caller changed: `news/web.ts` (`politeGet`,
  `robotsAllowed`, `safeFetch`, `publicHttpUrl`, `privateIp`, `parseRobots`… re-exported), `intel/fetch.ts`
  (`fetchDoc`, `robotsCheck`), `intel/verify-fetch.ts` (`verifierFetcher`, robots through the browser), `algorithms/http.ts`
  (`createContext`, plus `contextFromClient`), `incidents/monthly.ts` (`politeClient`: `text`, `check`), the admin
  "Test connectivity" and the news image downloader (through `safeFetch`). Every existing test passed unchanged.
  `net-health.ts` stays the outage classifier; the client reports every failure to a run's `NetworkTracker`.
- **DNS pinning**: `safeFetch` resolves each step's host once (`resolvePublic`: every address must be public, IPv6/NAT64
  rules unchanged, fail-closed), then connects through an undici `Agent` whose `connect.lookup` returns only the
  validated addresses (`pinnedAgent`, cached per host and address set); Host header and TLS SNI keep the original
  name. Node's global `fetch` is replaced by undici's own `fetch` (`realFetcher`) so the Agent and fetch are the same
  library. Dependency: **`undici` 6.29.1** (MIT; the version bundled in Node 22.23, so behaviour is Node's own fetch).
- **One robots rule**: 2xx → rules of our agent (else `*`), first 500 KiB; **401/403 → everything disallowed**; any other
  status or no answer → nothing disallowed. robots.txt is read once per agent and origin (concurrent first requests
  share one read). The Hub and the generic connectors also check every redirect target; the newsroom, Register and
  Incident Map clients keep their earlier behaviour (no per-redirect robots check) — the only rule that differed
  between them before, kept as it was to avoid a behaviour change (`robotsOnRedirect`). Crawl-delay is honoured where
  the client asks for it (Register, connectors).
- **Politeness shared by every client in the process**: per-host gap (each client's own gap applies; GDELT 5.5 s) and
  per-host concurrency (default one request at a time; `job_concurrency` rows `host:<name>` raise it via
  `loadHostLimits`); a source's `rate_limit_per_min` widens the gap for its collection. Retries (5xx, time-outs,
  connection failures; never 4xx, 429, robots or a failed lookup) are opt-in: the migrated helpers keep 0 (as before),
  connectors use 2. User-Agents per purpose from `HTTP_UA_<PURPOSE>` (defaults: the existing names).
- **HTML, feed and CSV primitives moved to core** without changes (`core/html.ts`, `core/feed.ts`, `core/tabular.ts`,
  `core/storage.ts`); the old modules re-export them. Seven frozen cross-dataset import edges were removed from the
  boundaries baseline.
- **Connector interface** `src/modules/connectors/types.ts` (families api, feed, dataset, html, pdf, search, manual;
  `collect(src, ctx) → { documents, items, notes }`), registry and runner `registry.ts`, generic connectors
  `generic.ts` (`rss`, `api_json`/`api_xml`, `csv`/`xlsx`/`json`/`xml`, `html_page`, `html_listing`, `sitemap`, `pdf`,
  `pdf_index`, `search_api`, `manual`) with field mapping in `connector_config`. Dataset connectors implement the same
  interface in their folders: `algorithms/connector.ts` (every Register adapter), `incidents/connector.ts` (intake
  feeds with the keyword rules), `news/connector.ts` (newsroom sources via `previewSource`); `src/jobs/collect.ts`
  composes them. The existing collectors' own runs (news cycles, monthly Register refresh and Incident Map check, Hub
  crawler) are **not** moved: they use the shared client but keep their runners and schedules until M4.5/M4.6.
  Running a legacy-backed source through its connector stores documents and reports items; it writes no dataset record.
- **Free public sources only** is enforced in the runner (and in "Collect now" and manual submission): access other
  than `public`/`free_registration`, collection `none` and manual sources are refused before any request.
- **Queue**: job type `collect_source` (queue `collect`, class A; idempotency `collect:<source>:<hour>`, concurrency
  `source:<id>`; network/5xx retried, other failures recorded on the source, not-collectable → dead letter) and worker
  job `collect-sources` (every 30 minutes) for registry-managed sources. Every connector collection writes
  `src_attempts`; registry-managed sources get their health fields updated.
- **M4.4, migration `057_documents_storage.sql`** (not 061; the plan's number was taken): no new document table — the
  M1.8 tables are extended (`doc_documents`: collection method `connector`, current checksum, last retrieved/changed,
  content versions; `doc_versions`: version number, request URL, storage policy and basis, ETag/Last-Modified,
  extraction status, language method/confidence, rows, connector, attempt) plus `doc_raw_files` and
  `src_sources.raw_storage`. Raw copies under `raw/<2 hex>/<sha256>`, texts under `text/<sha256>.txt`; copies only where
  the licence/terms permit, otherwise metadata and checksum only; a new version only when the checksum changes;
  no retention limit. Storage sub-roots `published/`, `research/`, `confidential/` of the sketch were not created:
  nothing writes there yet. Text extraction reuses the existing libraries (unpdf, pdftotext, exceljs,
  fast-xml-parser); language detection uses **`franc` 6.2.0** (MIT), see `docs/ENTITIES-AND-EVIDENCE.md` §9.
- **Admin**: source page "Collect now", connector settings (JSON) and "Copies of retrieved documents"; registry sources
  of a configurable method can be switched on; *Evidence → Raw document storage* (storage report, manual submission).

### As built (M4.5 and M4.6, 18 November 2026)

- **Migrations 070 and 071** (no plan number had been given; 070–074 were reserved). The Register refresh and the
  Incident Map check keep their **run envelopes** (`algo_runs` / `im_runs`, worker jobs `register-monthly` and
  `incidents-monthly`, their locks, schedules from `intel.monthly`, the admin "run now" buttons): the owner sees the
  same schedule and controls. Inside a run the work is queue jobs of the shared queue:
  `register_source` (one per adapter = per source), `incident_feed` (one per enabled feed) and `incident_links` (one per
  host). Each has an idempotency key per source/feed/host, period and run (`…:run-<id>.<retries>`), the queue's lease
  heartbeat, retries (a 5xx or network failure once more, at once: `retryBackoffMinutes: 0`) and dead letter.
- **Owner-run job types.** New `defineJob` options: `runBy: 'owner'` (the shared `queue` worker job leaves the type
  alone; the run works its own jobs with `runOwnJobs`, which claims only jobs whose payload carries the run's key —
  `claimNext(…, { payload })`) and `retryBackoffMinutes`. A dead-letter retry of such a job after its run has finished
  queues a new run (`adoptRetried` in each module), so the automation centre's "Retry" keeps working.
- **Staging keeps the guards exact.** Jobs stage what they fetched (`algo_refresh_fetches`/`algo_refresh_files`,
  `im_run_items`) with their part of the network circuit breaker (`NetworkTracker.snapshot()`/`absorb()`); the run joins
  them and only then writes, so "an outage writes nothing", the half-rows and match guards, re-keying, hidden
  carry-forward, "a failed source keeps its rows" and "a snapshot only when a source succeeded" are unchanged. A run
  taken up after a crash reuses staged downloads and does not write an applied source twice.
- **Attempts and documents.** Every try writes `src_attempts` (`modules/sources/attempts.ts`; the registry row is created
  from the legacy table when the hourly sync has not seen it yet, `ensureLegacySource`). Register files and intake feeds
  go through `storeDocument` (copy only where the licence permits). The link check stores no documents (HEAD/short GET).
- The Register adapters and the intake feed parser are the same code the M4.3 connectors wrap; the jobs call them with
  the runs' own clients (purposes `register` and `incidents`, robots rules and messages unchanged), not through
  `collectSource`, so no behaviour changed. Dry runs (`--dry-run`) still read in place and write nothing (no jobs).

## 4. Sources for the datasets (free and public only)

The rule of §0 applies to every row. "Owner creates free account" marks sources that need a free registration or a
free API key; the key is stored in `cfg_secrets` and the source's `access = 'free_registration'`. Terms of use and
robots.txt of each source are checked and recorded in `src_sources.terms_note` in the source-registration milestone
of its dataset **before** the first collection; any source found to require payment is recorded `not_collected_paid`.

| Dataset | Primary connectors and sources (examples; registration milestone confirms each) | Default schedule (brief §6) |
|---|---|---|
| News | existing 157 feeds + GDELT DOC API (free, no key) + US Federal Register API (free) | every 10 min per source frequency (existing) |
| Incident Map | regulator/court/DPA press feeds (existing 19); EUR-Lex/CURIA (free); national court portals with free access; HUDOC (ECHR, free); CourtListener API (free; **owner creates free account** for an API token); regulator decision registers | daily (feeds), weekly (court portals), monthly link check (existing) |
| Law & Standards | existing Hub sources; EUR-Lex/Cellar SPARQL and RSS (free); legislation.gov.uk API (free); US Congress API via api.data.gov (**owner creates free key**); national gazettes with feeds; OECD.AI, STIP (free, terms to confirm) | weekly + monthly reconciliation (existing monthly run) |
| Algorithm Register | existing 13 automatic adapters (open data: CSV, JSON, Socrata, CKAN, GOV.UK API); candidates for new adapters among the 23 carried-forward sources with stable files (French CSVs, Swiss CSV, Chilean API, Basque XLSX) | monthly (existing) |
| Impact assessments | official register entries with `impact_assessment` (from the Register); Canada AIA open-government records (free); DPIA/FRIA publications on authority sites (html/pdf) | weekly/monthly |
| Procurement | EU TED API and TED bulk XML/CSV (free; the search API is anonymous — **owner creates free account** only if a key becomes necessary); UK Find a Tender and Contracts Finder OCDS APIs (free); USAspending.gov API (free); SAM.gov opportunities API (**owner creates free key**); national open-data procurement portals (e.g. France BOAMP/DECP, Spain PLACSP ATOM feeds) where free | daily/weekly |
| Evaluations | arXiv API, OpenAlex API, Crossref API (free; send a project contact address the owner chooses, never personal data); government AI institutes' publication pages; regulator investigation reports | weekly/monthly |
| Enforcement | DPA and regulator decision pages/feeds; EDPB register of decisions; courts as above; competition/consumer authorities' case registers | daily/weekly |
| Accountability mechanisms | official legal texts (Law DB), ombuds/equality body/DPA complaint pages; mostly manual research tasks with source capture | quarterly |
| Governance indicators | derived from the datasets above + official reports; researcher coding | quarterly/annually |
| Standards implementation | ISO, IEC, CEN-CENELEC, ETSI, NIST catalogue pages and free metadata; EU harmonised-standards references in the Official Journal (free). **Standards texts are not collected** (copyright; paid) — recorded as `not_collected_paid` | monthly/quarterly |

Paid-only services that look relevant (commercial legal databases, paid procurement intelligence, paid news archives,
paid journal APIs) are registered, if at all, with `access = 'not_collected_paid'` so coverage reports can state the
gap honestly.

## 5. Stages in detail

| Stage | Class | Implementation (reuse) |
|---|---|---|
| Raw storage | A | `storage/raw/<sha256>` + `intel_documents` row with HTTP status, headers, ETag, Last-Modified, retrieval time, licence (extends `intel/fetch.ts`, `verify-fetch.ts` evidence storage) |
| Text extraction | A | HTML readability (`articleText`/`pageText`), PDF (`unpdf`, `pdftotext`), CSV/XLSX rows (`exceljs`), JSON/XML (`fast-xml-parser`). OCR is not configured: scanned PDFs flagged `needs_ocr` (existing) |
| Passages | A | split by headings/pages into `doc_passages` with page and section |
| Language detection | A | small local detector (dependency-free n-gram or `franc`-class library, chosen in M4.4); stored on documents and candidates |
| Candidates | A/B | dataset-specific parser (rules) produces candidate rows; AI extraction optional (B) via `ai` module with quote-or-null schema (as `intel-extractor`) |
| Normalise | A | dates (`YYYY`, `YYYY-MM`, `YYYY-MM-DD` kept at source precision — existing rule), ISO countries, `aip_fold` names, vocab mapping |
| Dedup | A (candidates) / B–C (decision) | identifiers (`ent_identifiers`), canonical URL (`canonical()`), content hash, simhash (news), trigram similarity, embeddings when configured; `ent_match_candidates` and duplicate review tasks; **never auto-merge** uncertain |
| Classify | A rules → B AI | keyword rules first (`news/classify.ts`, `algorithms/derive.ts`, incident keyword rules); AI only where rules fail; provenance recorded (`classification_confidence`) |
| Validate | A | shared validators: required fields per dataset, controlled vocab, URL scheme, date sanity, contradictions between sources, licence present, publication readiness checklist (generalising `incidents/store.ts` checklist) |
| Verification dimensions | A (program) / B (AI claim check) | `intel/verify.ts` engine generalised: any subject with claims can be checked |
| Review | B/C | `rev_tasks` with reasons; mandatory human review for: new incidents, legal status changes, important legal interpretations, new enforcement decisions, high-impact corrections, ambiguous relationships, new index scores, conflicting sources (brief §7) |
| Publish | per rule | approval → `pub_state`, `rec_versions`, `pub_events`, `search_index` in one transaction |
| Monitor | A | rechecks, link checks, staleness (`next_review_at` < today), change detection (§7) |

Auto-apply rules (admin-configurable per dataset, off by default, like `intel.rules` and `news.autopublish` today):
only for Class A updates that change no meaning — e.g. a Register field refreshed from the same official source
(already automatic and logged), a dead-link flag, a retrieval date. Everything else is a review task.

## 6. AI layer

Extends `api/src/ai/*`; never required for public pages or Class A jobs.

- **Provider abstraction** (exists): OpenAI, Anthropic, ordered fallback, structured JSON only, zod re-validation,
  timeout, per-request model, provider restriction.
- **Task registry** (new, `ai/tasks.ts` + settings `ai.tasks`): per task (`incident.classify`, `legal.extract`,
  `register.classify`, `procurement.extract`, `assessment.extract`, `evaluation.summarise`, `enforcement.classify`,
  `entity.match_suggest`, `relationship.suggest`, `source.compare`, `news.assess`, `news.write`, `weekly.write`,
  `ask.answer`, `translate`): enabled, provider, model, max input/output tokens, timeout, max attempts, fallback
  allowed, daily and monthly USD limits, prompt name.
- **Limits**: keep the global daily ceiling and pause (`ai/control.ts`); add a **global monthly ceiling**
  (`ai.control.monthlyUsd`, default chosen by the owner) and per-task daily/monthly limits; checks before every call
  use `ai_runs` sums (as today).
- **Credentials**: environment first, else `cfg_secrets` (encrypted, write-only in the admin; see
  `security-and-governance.md`).
- **Logging**: `ai_runs` (exists: task, provider, model, tokens, cost, prompt version, ref) + new `ai_operations`
  holding the structured output, output hash, input reference (document id/version hash, never confidential text)
  and the prompt version, **apart from approved records**. Records reference `ai_operation_id`; approval copies values,
  it never points the public view at AI output.
- **Grounding**: every extracted value needs a quote found verbatim in the passage (`ai/grounding.ts`), page/section,
  document id; unsupported values are dropped and listed; unknown = null.
- **Sealed data**: Registry reports, unpublished research and Advisory material are never sent to a model by the
  engine. (Lab benchmark calls use study materials by design and stay under the Lab's own controls.)
- **Paused behaviour**: tasks return `ai_unavailable`; candidates wait in a `needs_ai` state; rules-only processing
  continues; nothing is lost (as today for News and the Hub).

## 7. Change detection

1. On each fetch compare `content_hash` with the latest document version (exists for Hub documents; extended to all
   connectors; Register refresh compares by row content hash).
2. If changed: store a new `intel_document_versions` row (raw path, hash, HTTP status) and compute a text diff summary
   (`diff` package, already a dependency).
3. Find affected records: claims whose `document_id` is this document, and records whose `official_url` /
   `entry_url` / source URL match.
4. Re-run extraction on changed passages; produce field-level change suggestions with the new quotation.
5. Create `rev_tasks` (kind `update`, reasons `source_changed`, plus `legal_status_change` etc.); for the Law DB this
   reuses update proposals (`intel_proposals action=update`).
6. Keep the previous version; publish only after approval (or an auto-apply rule for Class A fields).
7. A page that disappears (404/410) is **not** proof a record is invalid: it sets `source_accessibility = broken`
   and a review task; the record stays published with the dated label.

### As built (M4.8 and M2.7, 18 November 2026)

`docs/CHANGE-DETECTION.md` has the detail. Differences from the sketch above:

- **Migration 080** (080–084 were reserved): `chg_changes`, `chg_suggestions`, `chg_legal_events`, `chg_watches`,
  `doc_versions.paragraph_fp` (12-hex fingerprint per paragraph, kept for every version, also metadata-only ones), and
  the `rev_tasks.kind` values `source_change` / `source_unavailable` (CHECK widened keeping earlier values). No new
  `intel_document_versions` rows: the shared `doc_versions` (M4.4) are the versions; the Hub crawler's own versions are
  read where they are.
- **Two paths, one row per change.** `storeDocument` calls `onNewVersion` with the new text in memory (so a
  metadata-only source is still checked); the daily `change-detect` job scans the versions every other writer recorded
  (evidence-sync copies of verification retrievals, Hub crawler versions after `hub-recheck`). `change_key` makes both
  meet in one row; the first scan sets a baseline unless `--backfill`.
- **Diff** with the `diff` package (`diffArrays` over paragraph fingerprints), stored as hunks; paragraph excerpts only
  where the licence permits a copy.
- **Affected records** come from `ev_claims` (with `doc_passages`) of every dataset with claims and from `chg_watches`;
  matching by `official_url`/`entry_url` alone was not needed because the watches and the claims carry the documents.
- **Step 4 without AI**: no re-extraction; fixed rules find quotations no longer in the text, claimed values no longer
  stated, a different date in the same passage, and legal events (keyword/number/date patterns per language).
- **Step 5**: one review queue `source_change` (per-row dataset and area, a small extension of `QueueDef`: `perRow`);
  Law & Standards suggestions with a value become `intel_proposals` `action=update` (an institution update is now
  applied as an update by `applyProposal`); outcomes flow back (`applied` with the record version, `dismissed`).
- **Step 7**: `source_accessibility` on the record is not touched by this milestone (M1.9 derives it); a 404/410 is a
  `source_unavailable` suggestion and task, closed automatically when the source answers again.
- **M2.7 monitor**: worker `law-monitor` (every 6 hours; each watched address and each official listing weekly) and
  queue type `law_listing` (one per gazette/parliament source and ISO week), through the connector layer and its
  free-public-sources guard. Congress.gov and the EUR-Lex web service are registered switched off (owner creates the
  free accounts).

## 8. Schedules (defaults, configurable per source and dataset in the admin)

| Work | Default |
|---|---|
| Critical regulatory sources | daily (feeds), weekly (pages) |
| News | every 10 min scheduler, per-source frequency (existing) |
| Procurement | daily (APIs), weekly (portals) |
| Legal | weekly + monthly reconciliation run (existing `hub-monthly`) |
| Registers | monthly (existing `register-monthly`) |
| Standards | monthly/quarterly |
| Evaluations | weekly/monthly |
| Incidents | daily (feeds) / weekly (courts) / monthly link check (existing `incidents-monthly`) |
| Assessments | weekly/monthly |
| Governance indicators | quarterly/annually (research-led) |
| Staleness scan, reminders | daily |
| Search index rebuild, dataset snapshots | nightly / on release |
| Retention | daily 03:30 (existing) |

## 9. Automation classes in the admin

Each job type and each review-task kind carries its class; the admin automation centre and the review workspace show
it as a column and filter. Mapping (brief §18):

| Class | Tasks |
|---|---|
| A | monitoring, downloads, RSS/API collection, raw storage, link checks, hashes, metadata, language detection, normalisation, duplicate candidates, completeness checks, reminders, job monitoring, retries, exports, indexing, dashboard refresh, routine notifications, Register refresh of official fields, retention |
| B | incident/legal/system/procurement classification, organisation matching, assessment extraction, evaluation summaries, enforcement classification, relationship suggestions, material source changes, news drafting, Weekly drafting, Ask answers (shown with citations and limits, never stored as records) |
| C | harm proven, legal interpretation, final incident status, high-impact corrections, protocol and ethics approval, index methodology, final findings, advisory independence, sensitive publication, confidential information, trusting a newly discovered source |

## 10. Failure behaviour

- Source down: attempt recorded, consecutive failures counted, source health shown; after N (default 3) failures a
  notification to source owner; never disables an official source automatically (discovered, never-successful sources
  may be disabled after 3 failures, as `intel/discovery.ts` does now).
- AI provider down or budget reached: AI tasks wait; Class A continues.
- Worker down: schedules catch up within the existing catch-up windows (monthly jobs: 3 days); queue leases expire
  and jobs are reclaimed.
- Bad data from a source (fewer than half the rows, ids changed): source refresh refused, rows untouched (existing
  Register guard generalised to every tabular connector).
- A job never writes a partially updated record: dataset writes happen in one transaction per record (note: PGlite's
  `transaction()` in tests does not roll back — M1.1 fixes the test adapter so this is actually tested).
