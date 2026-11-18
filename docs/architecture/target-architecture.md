# Target architecture

## In plain words (for the owner)

We keep what works: the same website and app, the same admin panel, the same server program, the same worker and
the same PostgreSQL database. We do **not** add new services, a graph database or a separate search engine.

What changes is the inside of the server program. Today each database (Law & Standards, Register, Incident Map,
News, …) grew its own way of storing sources, evidence, checks and approvals. The target is one shared "evidence
core" that every database uses: one list of sources, one way to store retrieved documents and quotations, one list of
organisations, systems and laws with stable identifiers, one review queue, one record history, one audit log and one
set of publication states. The eleven datasets keep their own tables, rules and pages on top of that core.

This is called a *modular monolith*: one program, divided into clearly separated modules that only talk to each other
through defined functions. It is the cheapest structure for a small team to run and the easiest to keep secure.

Your website design and colours do not change. Navigation and wording changes are proposed separately for your
approval (see `migration-plan.md`).

---

## 1. Decisions

| Decision | Choice | Why |
|---|---|---|
| Process model | Keep two processes from one code base: `api` (HTTP) and `worker` (jobs) | already deployed this way (`deploy/docker-compose.yml`); horizontal scale by adding workers (`SKIP LOCKED` queue) |
| Language/framework | TypeScript, Hono, Node 22 | existing; 149 source files, 353 tests |
| Database | PostgreSQL 17 (Supabase or self-hosted), PGlite for tests/dev | existing; Supabase supports `pg_trgm`, `unaccent`, `pgvector` |
| Front ends | Astro + Preact site and app (unchanged design); Preact admin | existing |
| Queue | Extend `intel_jobs` into the platform job queue | it already has leases, attempts, backoff, uniqueness (`api/src/intel/queue.ts`) |
| Search | PostgreSQL FTS + `aip_fold` + `pg_trgm`; one public search index table | see §6 |
| Vector search | Keep optional `intel_chunks` + pgvector only for Ask aipolicy retrieval and duplicate suggestions | clear use; off without an embedding model |
| Graph | Relationship table in PostgreSQL with recursive CTEs | relationship explorer needs 1–2 hops; no graph DB |
| Files | `HUB_STORAGE_DIR` with separated sub-roots (raw, text, published, research, confidential) | existing volume; object storage later if needed |
| Microservices | none | brief §17 |

## 2. The five layers on one monolith

```mermaid
flowchart TB
  subgraph L5["5 Publication & distribution"]
    SITE[Website + app pages] --- PAPI[Public API /v1 + OpenAPI] --- DL[Downloads & snapshots] --- NEWS[News · Weekly] --- ASK[Ask aipolicy]
  end
  subgraph L4["4 Application & action"]
    ADV[Advisory] --- CORR[Corrections & org responses] --- ACC[Researcher access · API keys · alerts]
  end
  subgraph L3["3 Research & evaluation"]
    LAB[Research Lab] --- EVO[Evaluation Observatory] --- RX[Research exports]
  end
  subgraph L2["2 Intelligence & analysis"]
    PROF[Country / organisation / sector profiles] --- CMP[Comparisons · time series] --- GAP[Gap analysis · alerts] --- GS[Global search]
  end
  subgraph L1["1 Evidence infrastructure"]
    DS[11 dataset modules] --- CORE[Evidence core: entities · sources · documents · claims · relationships · verification · review · versions · publication · audit]
    ING[Ingestion engine: connectors · jobs · AI extraction · dedup · change detection]
  end
  L5 --> L2 --> L1
  L4 --> L1
  L3 --> L1
  L4 --> L2
```

Rules between layers: upper layers read **published** data through the publishing module's views; only layer 1
modules write evidence tables; confidential stores (Registry reports, unpublished research, Advisory) are read only by
their own modules and are never joined into the search index or Ask.

## 3. Domain modules (brief §17) and where today's code goes

Target folder layout inside `api/src/` (new code lands here; existing files move only when touched, with re-exports
left at the old path so imports and tests do not break):

```
api/src/
  core/                 shared kernel: db, config, crypto, http (safe fetch), job-lock, errors, vocab
  modules/
    identity/           staff auth, roles, sessions, 2FA, reader accounts
    audit/              tamper-evident audit log
    sources/            source registry, connectors catalogue, source health
    ingestion/          job queue, scheduler, connector runner, raw storage, change detection
    documents/          document store, versions, text extraction, passages
    ai/                 provider abstraction, gate, budgets, prompts, AI operation log
    evidence/           claims, quotations, verification dimensions
    entities/           canonical entities, aliases, identifiers, entity resolution
    relationships/      typed relationships with evidence
    review/             unified review queue, decisions, assignment
    quality/            validation rules, duplicate candidates, staleness
    publishing/         publication states, public views, search index, snapshots, dataset metadata
    datasets/
      incidents/  registry/  legal/  register/  assessments/  procurement/
      evaluations/  enforcement/  accountability/  governance/  standards/
    intelligence/       profiles, comparisons, time series, alerts, Ask
    research/           Lab, research library, exports
    advisory/           engagements, conflict checks, firewall
    newsroom/           AIPolicy News
    newsletter/         AIPolicy Weekly
    notifications/      e-mail, push, reader alerts, staff alerts
    api/                public route composition, OpenAPI, API keys, rate limits
    admin/              admin route composition
```

| Brief module | Existing code that becomes / feeds it | What changes |
|---|---|---|
| identity | `admin/auth.ts`, `admin/totp.ts`, `routes/account.ts`, `account/*` | 7 roles, permission table, mandatory 2FA, session list/revoke |
| evidence/provenance | `intel/records.ts` (evidence), `intel/verify.ts`, `ai/grounding.ts`, `im_sources`, `intel_evidence`, `intel_source_checks` | shared `ev_claims`, `ev_verification` tables; datasets write through it |
| sources | `news/ingest.ts` (`syncSources`), `intel/sources.ts`, `intel/discovery.ts`, `algo_sources`, `im_feeds`, JSON seeds | one `src_sources` registry; existing tables keep connector-specific config and link by `registry_id` |
| ingestion | `intel/queue.ts`, `intel/runner.ts`, `worker.ts`, `job-lock.ts`, `news/jobs.ts`, `algorithms/refresh.ts`, `incidents/monthly.ts` | one queue with idempotency keys and dead letter; monthly jobs enqueue per-source jobs |
| document processing | `intel/fetch.ts` (`extract`, PDF via unpdf/pdftotext), `intel/crawler.ts`, `verify-fetch.ts` | `doc_documents` generalises `intel_documents`; passages table |
| AI extraction | `ai/llm.ts`, `ai/control.ts`, `ai/prompts.ts`, `intel/process.ts`, `news/assess.ts`, `news/write.ts` | task registry with per-task model, monthly ceiling, `ai_operations` link to outputs |
| quality | `incidents/validate.ts`, `incidents/store.ts` checklist, `algorithms/merge.ts` dedup, `news/quality.ts` | shared validators, duplicate-candidate table |
| incidents | `incidents/*`, `routes/incidents.ts`, `admin/incidents.ts` | keep; add reviewer/next-review; link entities |
| registry (Bias Registry) | `routes/reports*.ts`, `registry/*`, `admin/registry.ts` | keep; stays isolated from the core search and Ask |
| legal | `intel/*` (records, verify, monthly, oecd), `routes/intel.ts`, `admin/intel*.ts` | keep tables; add status mapping, change proposals as review tasks |
| register | `algorithms/*` | keep source-level rows; add canonical system entities above them |
| procurement, assessments, evaluation, enforcement, accountability, governance, standards | — | new dataset modules (Phase 3) |
| entity resolution | `registry/org_key`, `admin/advisory.ts` name matching, `algorithms/merge.ts` | `entities` module with alias/trigram matching, never auto-merge uncertain |
| intelligence | `intel/stats.ts`, `intel/assist.ts`, `routes/search.ts` | cross-dataset profiles and search over the index |
| research | `experiments/*`, `routes/research.ts`, research outputs in `admin/weekly.ts` | lifecycle extension; research outputs move to the research area |
| advisory | `admin/advisory.ts` | full lifecycle, conflict review on entities |
| publishing | publication rules spread across routes (`PUB` constants in `routes/intel.ts`, `routes/search.ts`, `incidents/store.ts PUBLISHED`) | one `publishing` module: `pub_state` + public views |
| notifications | `mailer.ts`, `news/push.ts`, `account/alerts.ts`, `experiments/invitations.ts` | one outbox table |
| API | `app.ts`, `routes/*` | OpenAPI, API keys for restricted endpoints, usage analytics |
| administration | `admin/*`, `admin/src` | control centre home, unified review, automation centre, config centre |

Module rules (enforced by a lint rule on import paths, added in Phase 1):

1. A dataset module may import `core/*` and the evidence-core modules, never another dataset module.
2. Cross-dataset reads go through `publishing` (public data) or `intelligence` (published + permitted internal data).
3. `registry` (Bias Registry reports), unpublished `research` and `advisory` are *sealed*: no other module imports their
   tables; the search index and Ask cannot reach them.
4. Every write that changes a public record goes through `review` → `publishing`, which writes the version and the
   audit entry.

## 4. Request and data flow

```mermaid
sequenceDiagram
  participant S as Source (public web/API)
  participant W as Worker (ingestion)
  participant DB as PostgreSQL
  participant AI as AI provider (optional)
  participant R as Reviewer (admin)
  participant P as Public API / site
  W->>DB: claim job (SKIP LOCKED, idempotency key)
  W->>S: fetch (robots.txt, host gap, size cap)
  W->>DB: raw document + checksum + HTTP metadata
  W->>DB: extracted text, passages
  opt AI enabled and within budget
    W->>AI: structured extraction (passages as data)
    AI-->>W: JSON candidate
    W->>DB: ai_operations + candidate (never a record)
  end
  W->>DB: normalise, dedup candidates, validate, verification dimensions
  W->>DB: review task (priority, reasons)
  R->>DB: approve / edit / reject (audited)
  DB->>DB: record version + publication state change + search index row
  P->>DB: read public views only
```

## 5. What stays, what changes

**Stays unchanged:** website and app design and colours; all public URLs; all `/v1` response contracts (additive
changes only); the Bias Registry's encryption, consent and threshold design; the Lab's pre-registration, fingerprint
and allocation engine; the News and Weekly approval rules; the Register's monthly refresh rules; the Incident Map's
editorial states and status groups; the AI pause.

**Changes (additively, with migrations):**

- New core tables (listed in `data-architecture.md` §9): `ent_*`, `src_sources`, `doc_*`, `ev_*`, `rel_*`,
  `rev_*`, `pub_*`, `aud_log`, `ds_datasets`, `ai_operations`, `search_index`.
- `intel_jobs` gains `queue`, `idempotency_key`, `dataset`, `dead_at`, `last_error_class`; a view `jobs` aliases it.
- A single `job_runs` view unions the seven run tables for the automation centre (no data moved).
- Existing dataset tables gain nullable FK columns (`entity_id`, `registry_source_id`, `document_id`) and backfills.
- Roles move from a code constant (`AREAS`) to a permission table, with the four current roles mapped.

**Retired (only after replacement is proven, each with its own milestone):** `briefings` table (no code),
`news_images` (after confirming no rows in production), the `/v1/hub/*` shims (after the site no longer calls them),
`/v1/reports` v1 form (after old app builds age out), JSON source seeds as runtime sources (they remain as seed files
imported once).

## 6. Search: evaluation and decision

Requirements (brief §17, §15): exact, partial, filters, facets, synonyms, aliases, languages, relevance, never index
confidential content.

| Option | Assessment |
|---|---|
| PostgreSQL FTS (`tsvector`, `'simple'` config) | already used by `intel_records.search`, `algo_systems.search`, `im_cases.search`; good for word and prefix search, ranking, filters in the same query |
| `aip_fold` (migration 037) | an IMMUTABLE accent/case folding function, usable in generated columns and indexes (the `unaccent()` function is only STABLE, so it cannot be used in a generated column without a wrapper). Keep it as the folding standard everywhere |
| `unaccent` extension | useful for query-time folding of scripts `aip_fold` does not cover; available on Supabase and in PGlite 0.5.16 contrib (`@electric-sql/pglite/contrib/unaccent`), but `api/src/db-pglite.ts` does not load extensions today. Optional |
| `pg_trgm` | **needed** for partial-word and misspelling matches on names and aliases, and for duplicate candidates (similarity on titles, organisation names). Available on Supabase and PGlite contrib (`pg_trgm`). Add with a GIN `gin_trgm_ops` index on folded names |
| language-specific stemming | not now: content is in many languages and original-language text must stay findable; `'simple'` + trigram is predictable. Revisit per language if relevance complaints arise |
| synonyms | a `search_synonyms` table (term → expansions, per language) applied when building the query; avoids custom dictionaries the hosted DB cannot install |
| external engine (OpenSearch, Meilisearch, Typesense) | not justified: well under a million public rows (9,821 + 366 + 185 + news), one more service to run and secure, and a second copy of data that must respect publication states. Reconsider above ~1–2 million indexed rows or if facet latency exceeds ~300 ms at p95 |

Design: one table `search_index` (`data-architecture.md` §9.10) with one row per **published** record of any dataset
(entity type, id, dataset, title, folded text tsvector, trigram column, country, year, facets jsonb, url, updated
at). It is maintained by the `publishing` module on every publish/unpublish (same transaction) and rebuilt nightly by
a job; it is the only table the public search and Ask retrieval read. Confidential datasets never write to it, and a
test asserts that no row exists for any unpublished or sealed record.

## 7. Configuration and secrets

- Keep secrets in the server environment (`deploy/.env`, root-only) for bootstrap secrets: `DATABASE_URL`,
  `HASH_SECRET`, `REPORT_ENCRYPTION_KEYS`, a new `SETTINGS_ENCRYPTION_KEY`.
- Add an encrypted settings store for secrets the owner should manage in the admin (AI keys, SMTP, WhatsApp, VAPID,
  free API keys of data portals): table `cfg_secrets` (name, ciphertext AES-256-GCM under `SETTINGS_ENCRYPTION_KEY`,
  set_by, set_at, last4 only for display). Never returned by the API; write-only fields in the admin. Environment
  values take precedence when present, so current deployments keep working.
- Split keys: separate `STAFF_TOTP_KEY` and `READER_CONTACT_KEY` from `REPORT_ENCRYPTION_KEYS` (key rotation script
  re-encrypts; old version kept for decryption).

## 8. Observability and operations

- Structured JSON logs (one small logger in `core/log.ts`, fields: time, level, module, job, request id; never
  bodies, never personal data) replacing `console.*` gradually.
- `/v1/health` (liveness) stays; add `/v1/ready` (DB reachable, migrations current) and an admin "System health" page
  (DB, worker last tick, queue depth, failed jobs, storage free space, AI provider status, mail status, source
  connectivity).
- External uptime check on `/v1/ready` (a free service the owner chooses).
- Staging: a second Supabase project + the same Docker images with `NODE_ENV=production` and preview flags refused.

## 9. Non-goals

No microservices, no message broker, no graph database, no separate search engine, no client-side rewrite, no design
change, no paid data source, no feature that requires AI for public pages to work.
