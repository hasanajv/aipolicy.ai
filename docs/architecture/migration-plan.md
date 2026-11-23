# Migration plan: Phases 1–8 as shippable milestones

## In plain words (for the owner)

The work is cut into about one hundred small steps ("milestones"), each one to three days of focused engineering, each
shipped on its own, each leaving the website working. Every step that changes **visible wording or navigation** on the
website is marked **[COPY]**: it waits for your approval of the exact words (the design and colours never change).
Steps marked **[OWNER]** need another decision from you (a policy, an account, a legal review). Steps marked
**[FREE ACCOUNT]** need a free registration or free API key that you create; nothing in this plan uses a paid data
source.

The order is chosen so that the most useful and the most urgent things come first: correcting the one misleading label
on the Law & Standards pages, making staff sign-in safer before launch, and putting all sources into one list. The
big new features (seven new observatories, cross-database profiles, the new admin home) come after the shared
foundations they need.

---

## 0. Conventions for every milestone

- **Migrations** are numbered from `041_…sql` in the order milestones are implemented (the numbers in the tables below
  are indicative). Implemented so far: `041_extensions.sql` (M1.1), `042_datasets.sql` (M1.4), `043_source_registry.sql`
  (M1.5 and M1.6, one migration); the next free number is `044`. Also implemented: `046_entities.sql` (M1.7) and `047_evidence.sql` (M1.8; documents, passages and claims are new tables filled by the job `evidence-sync`, `intel_documents` is not altered; `docs/ENTITIES-AND-EVIDENCE.md`). Migrations are additive only (new tables, nullable columns, views, widened CHECKs).
  Backfills that touch many rows run as idempotent worker jobs, not inside the migration (start-up migrations stay
  fast on Supabase). Destructive changes (dropping a column or table) are separate milestones, only after one month
  of reconciled operation and the owner's go-ahead.
- **Feature flags** in `settings` (`feature.<name>`) guard every new write path; rollback = flag off (old paths keep
  working because nothing was removed).
- **Tests**: every milestone adds vitest tests in `api/test/` (PGlite) and, from M1.1 on, runs them against real
  PostgreSQL 17 too. Definition of done: `npm test` green on both, `npm run typecheck` clean, site and admin builds
  pass, the milestone's line in `implementation-status.md` updated.
- **Reconciliation**: any milestone that copies data writes counts (source vs target, per subject) to
  `job_runs.stats` and fails loudly on mismatch.
- **Docs**: the module's doc in `docs/` updated in the same milestone.
- **No push** without the owner saying "push" (standing rule).

## 1. Recommended execution order

The brief's phases are kept as the structure, but a few foundation milestones of later phases are pulled forward
because earlier work depends on them:

1. M1.1–M1.4 (test foundation, label correction, mandatory 2FA, dataset metadata)
2. M1.5–M1.13 (source registry, entities, evidence, verification, versions, review, audit)
3. M8.1 (production first day, backups and restore rehearsal) — **in parallel, as soon as the owner launches**
4. M2.1–M2.12 (existing datasets)
5. M4.1–M4.4 (queue, connectors, documents) — needed by Phase 3 connectors
6. Phase 3 (new observatories), then M4.5–M4.11
7. Phase 5, Phase 6, Phase 7, rest of Phase 8

## 2. Phase 1 — Core evidence infrastructure

| ID | Scope | Migration | Code | Tests | Reconciliation / rollback | Approval | Depends on |
|---|---|---|---|---|---|---|---|
| **M1.1** Test and CI foundation | (a) make the PGlite adapter's `transaction()` run `BEGIN/COMMIT/ROLLBACK` (`api/src/db-pglite.ts` today calls `fn(db)` directly); (b) load `pg_trgm` and `unaccent` from `@electric-sql/pglite/contrib`; (c) a test target against real PostgreSQL 17 (docker `pgvector/pgvector:pg17`) with `DATABASE_URL`; (d) route inventory helper that lists every admin route with its guard; (e) import-boundary lint (no dataset module imports another) | none | `api/src/db-pglite.ts`, `api/test/setup.ts`, `api/test/helpers.ts`, `api/vitest.config.ts`, new `api/scripts/check-boundaries.mjs` | existing 353 tests pass on both engines; a new test proves rollback on error | none | — | — |
| **M1.2** Correct the bulk-publication label (finding F1) | 366 Law records published by `snapshot-publish.ts` are stored as `verification='human'`; record pages say "AI-assisted, reviewed by an editor". Add value `bulk`; correct rows whose `verified_by = 'Snapshot 2026-11 publication'` with one version row each (reason text); `snapshot-publish.ts` and `applyProposal` callers pass the right value; site shows a new label for `bulk`; fix the Ask comment ("published, verified") | `041_verification_bulk.sql` (widen CHECK; UPDATE + INSERT versions in a DO block, idempotent) | `api/src/intel/records.ts`, `snapshot-publish.ts`, `routes/intel.ts` (filter accepts `bulk`), `site/src/components/hub/RecordPage.jsx`, `site/src/content/hub/ui.json` | count of `human` with snapshot actor = 0; version rows = 366; label rendered | before/after counts in migration notice; rollback: revert CHECK and UPDATE (versions kept) | **[COPY]** new label text, proposed: "AI-assisted, published from the November 2026 research snapshot, not individually reviewed by an editor"; changelog entry (CLAUDE.md rule 7) | M1.1 |
| **M1.3** Mandatory two-step sign-in and session control | TOTP required for every staff account (gate like `must_change_password`), 10 hashed recovery codes, session list per user, "sign out everywhere", admin revoke, revoke on role change/deactivation; split TOTP key from report keys (`STAFF_TOTP_KEY`, re-encrypt) | `042_staff_sessions.sql` (`staff_sessions.user_agent_family`, `staff_recovery_codes`) | `api/src/admin/auth.ts`, `admin/src/pages/Account.jsx`, `Team.jsx`, `api/src/crypto.ts`, `.env.example`, `deploy/setup.sh` (generate key) | sign-in blocked until TOTP; recovery code single use; revoke kills session | rollback: flag `feature.require_2fa` off | **[OWNER]** confirm 2FA mandatory for all staff | M1.1 |
| **M1.4** Dataset metadata registry | `ds_datasets` (+`ds_snapshots`) seeded for Incident Map, Bias Registry (aggregates), Law & Standards, Algorithm Register, News, Weekly, plus the seven planned observatories marked `planned` and not public; `GET /v1/datasets`, `/v1/datasets/:id` (methodology, coverage, limitations, licence, update policy, version, citation — texts from existing methodology endpoints, no new wording) | `043_datasets.sql` | new `api/src/modules/publishing/datasets.ts`, route `api/src/routes/datasets.ts`, admin read-only page | planned datasets never listed publicly | none | none (no site change) | M1.1 |
| **M1.5** Central source registry (read side) | `src_sources`, `src_attempts`; backfill from `news_sources`, `algo_sources` (77, incl. 41 not ingested with reasons → `access`), `im_feeds` (19), OECD (2), GDELT families (3 rows instead of 617 generated searches); `registry_id` columns on legacy tables; admin "All sources" view across datasets with health and `access` (incl. `not_collected_paid`) | `044_source_registry.sql` | `api/src/modules/sources/*`, backfill job `sources-backfill`, `admin/src/pages/sources/*` | every legacy row has a registry row; job re-run creates nothing | counts per legacy table; rollback: views only, legacy untouched | none | M1.4 |
| **M1.6** Source registry (write side) and seeds | add/edit/enable/disable/test a source in the admin without code; JSON seeds (`news-sources.json`, `hub-sources.json`, `FEED_SEEDS`) imported once and then only as defaults for new installs (admin-edited rows never overwritten, as `managed_in_admin`); generate `docs/NEWS-SOURCES.md`/`POLICY-SOURCES.md` from the DB | `045_source_registry_write.sql` (triggers keep `news_sources`/`im_feeds` in sync) | `news/ingest.ts syncSources`, `intel/sources.ts`, `incidents/store.ts ensureFeeds`, admin | editing in registry updates connector config; seeds do not overwrite | rollback: flag; legacy edit paths remain | none | M1.5 |
| **M1.7** Canonical entities | `ent_entities`, `ent_aliases`, `ent_identifiers`, `ent_match_candidates`; seed CTRY (199), LAW from 160 legal records, AUTH/ORG from 149 institutions (status by publication), JUR from Register; trigram match service; internal admin entity browser (search, aliases, identifiers, merge with review) | `046_entities.sql` (needs `pg_trgm`) | `api/src/modules/entities/*`, admin page | seeding idempotent; merge keeps both ids; uncertain matches never merged | counts = sources; rollback: tables unused | none | M1.1 |
| **M1.8** Documents and passages, claims | `doc_passages`; columns on `intel_documents` (registry source, raw/text paths, extraction method, storage class); `ev_claims`; migrate 902 `intel_evidence` rows and 492 `im_sources` rows as claims (legacy ids kept) | `047_evidence.sql` | `api/src/modules/documents/*`, `modules/evidence/*`, backfill job | claim counts per subject equal; a claim with `quote` must have `quote_found` computed when text exists | nightly reconciliation; rollback: legacy tables remain the read path | none | M1.5 |
| **M1.9** Verification dimensions | `ev_verification`, sealed `registry_verification`; derivation jobs from Hub outcomes (1,172 decisions), Register `*_basis`, Incident sources and publisher; admin record pages show the dimensions | `048_verification_dimensions.sql` | `api/src/modules/evidence/verification.ts`, admin | mapping tests per native value (`data-architecture.md` §6.3); bills never above partially verified | derived rows recomputable; rollback: drop derived rows | none (admin only) | M1.8 |
| **M1.10** Public verification display | Law DB record pages and Incident Map case pages show the separate dimensions instead of (in addition to) today's single label | none | `routes/intel.ts`, `routes/incidents.ts` (additive fields), `site/src/components/hub/RecordPage.jsx`, `incident/CasePage.jsx` | public responses contain no internal basis fields | flag | **[COPY]** labels of each dimension value. **Backend built 23 Nov 2026** (codes-only field behind `publication.public_verification_dimensions`, off; hidden components; DRAFT labels in `site/src/content/drafts/public-fields.json`) | M1.9, M1.2 |
| **M1.11** Versions and publication states | `rec_versions`, `pub_events`; `pub_state` generated column or view per dataset (mapping in `data-architecture.md` §7); one `publishing` helper used by new code | `049_publication.sql` | `api/src/modules/publishing/*` | every dataset's public routes return only `published` (cross-dataset test) | views only | none | M1.1 |
| **M1.12** Unified review tasks (read) | `rev_tasks`, `rev_decisions`; sync job mirrors open items from `intel_proposals`, `im_cases` (candidate/in_review), `im_candidates`, `news_stories` (awaiting_verification), `newsletter_editions` (awaiting_approval), `intel_source_suggestions`; admin "All reviews" list linking to each module's existing screen | `050_review.sql` | `api/src/modules/review/*` | mirrored counts = native counts; decisions still taken in native screens | rollback: hide page | none | M1.11 |
| **M1.13** Tamper-evident audit log | `aud_log` hash chain (HMAC with `AUDIT_CHAIN_KEY`), no UPDATE/DELETE (trigger + grants), `audit()` writes both tables during transition, daily chain verification job, weekly head-hash e-mail to super admin; Activity page reads the union | `051_audit_chain.sql` | `api/src/admin/auth.ts audit()`, `modules/audit/*`, worker job `audit-verify` | tampering a row breaks verification; app role cannot update | rollback: keep writing `admin_audit` only | **[OWNER]** audit retention period (≥6 years proposed) | M1.1 |
| **M1.14** Shared validation library | validators for required fields, vocab, URL scheme (reject credentials), dates at source precision, country codes, duplicate keys, licence present; used by Incident Map checklist and new datasets | none | `api/src/modules/quality/*` (port of `incidents/validate.ts`, `incidents/store.ts` checklist) | Incident Map tests unchanged and green | none | none | M1.1 |

## 3. Phase 2 — The existing datasets (records preserved)

| ID | Scope | Migration | Tests / reconciliation | Approval | Depends on |
|---|---|---|---|---|---|
| **M2.1** Incident Map: first link check and record-keeping fields | run the link step for all 492 sources (0 checked today); add `reviewer`, `next_review_at`, `last_checked_at`; staleness flag in admin | `072_incident_review_fields.sql` (built 18 Nov 2026) | link results stored; published cases unchanged | none | M1.14 |
| **M2.2** Incident Map: brief fields | `region`/`city`, `investigation_date`, `proceeding`, `organisation_response` (+date), court/regulator entity link; editor and API additive | `191_incident_brief_fields.sql` (053 was taken; **built 23 Nov 2026**, public parts behind `publication.incident_brief_fields_public`, off) | API contract additive only; CSV/Excel new columns at the end | **[COPY]** field labels on case page and methodology | M2.1, M1.7 |
| **M2.3** Incident Map: discovery and duplicates | candidates from feeds deduplicated against cases (URL, entity, title trigram), manual-source submission in admin, review via `rev_tasks` | `073_incident_candidates.sql` (built 18 Nov 2026) | duplicate ingestion never creates a second case | none | M1.12, M1.7 |
| **M2.4** Incident Map: AI-assisted draft (class B) | from a candidate's retrieved source: structured draft with quotes (null when unknown), always `in_review`; no code path to publish | none | "AI cannot publish an incident" negative test | **[OWNER]** switch AI on when wanted (paused by default) | M2.3, M4.7 |
| **M2.5** Law DB: brief legal status | derived `legal_status_brief`; ambiguous rows (adopted with past in-force date, etc.) become review tasks; API additive | `190_legal_status_brief.sql` (055 was taken; **built 23 Nov 2026**: derivation job, review queue `legal_status_brief`, mapping screen; API field behind `publication.legal_status_brief_public`, off) | mapping test per native status; no native value changed | **[COPY]** status labels if shown publicly | M1.12 |
| **M2.6** Law DB: primary-source workflow | per-record checklist (official source found → retrieved → metadata compared → provisions → quotes → currency → status), driven by existing verification engine; editor queue for the 23 pending proposals and the 312 records not verified against a primary source | `060_law_review.sql` (done 18 Nov 2026, `docs/LAW-REVIEW.md`) | blocked source never verified (existing) | **[OWNER]** editor time | M1.9 |
| **M2.7** Law DB: change monitoring | `hub-recheck` and document versions produce field-level update proposals as review tasks; never overwrite; legal timelines from versions | none | changed page → proposal, unchanged → nothing | none | M1.12, M4.4 (or current Hub documents) |
| **M2.8** Register: canonical systems | entity clusters (SYS) over source entries: candidates from body+name, trigram, URL; reviewer confirms; system page lists "the same system in other sources" | `056_register_canonical.sql` | no automatic merge; entries untouched | **[COPY]** wording of the linked-entries block | M1.7 |
| **M2.9** Register: new adapters | port collectors for stable carried-forward sources (French CSVs, Swiss CSV, Chilean API, Basque XLSX), each run live and compared with the baseline before enabling | none (**built 23 Nov 2026**, `adapters/pending.ts`, 486 / 486 baseline entries equal on the baseline's files; switched off until `npm run register:compare-adapter` on the real server) | dry-run equality with baseline | none (all free open data) | — |
| **M2.10** Register: provenance values | extend `*_basis` with `extracted`, `ai_suggested`, `human_confirmed`; optional AI suggestions for the 8,562 uncoded automation levels shown only as suggestions | `193_register_provenance.sql` (057 was taken; **built 23 Nov 2026** without AI suggestions: six-value CHECK, confirmations by a person, view `algo_coding_provenance`) | suggestions never shown as source statements | **[COPY]** provenance label "suggested by AI, not stated by the source" | M4.7 |
| **M2.11** Bias Registry: spam and triage aids | Turnstile widget on report/subscribe/contact/sign-in forms (free), language detection, missing-info flags, retention reminders to analysts | none | captcha failure path; reminders | **[OWNER] [COPY]** captcha choice and privacy text; **[FREE ACCOUNT]** Cloudflare Turnstile site key | — |
| **M2.12** Global search covers all public datasets | `search_index` table populated on publish/unpublish for Law DB, Register, Incident Map, News, Weekly, research outputs; `/v1/search` reads it; trigram for partial names; synonyms table | `061_search_documents.sql` (done 18 Nov 2026, `docs/SEARCH.md`; synonyms deferred to M5.7) | nothing unpublished or sealed in the index (test per dataset); result shape additive | **[COPY]** new result group labels on `/search/` | M1.11 |

## 4. Phase 3 — New observatories (Datasets 5–11)

Each observatory follows the same four milestones: **a** schema + admin workspace (internal), **b** source
registration (terms and robots recorded; paid sources marked `not_collected_paid`), **c** connectors + first
collection into the review queue, **d** public explorer + record pages + methodology (**[COPY]**). Nothing is published
without review; no empty country pages are created.

| ID | Observatory | a: tables (`data-architecture.md` §10.2) | b/c: sources (free) | Notes / approval |
|---|---|---|---|---|
| M3.0 | Dataset scaffold | generic record CRUD, review hook, version, pub_state, explorer component (search, filters, facets, sort, pagination, detail, sources, download, methodology) | — | built once, reused by M3.x. **Built 18 Nov 2026** (`066_observatory_scaffold.sql`, `docs/OBSERVATORY-SCAFFOLD.md`) |
| M3.1–M3.4 | 8 Enforcement & Litigation | `enf_actions`, `enf_events`; link to Incident Map by relationships | DPA/regulator decision pages and feeds, EDPB register, CURIA/EUR-Lex, HUDOC, CourtListener **[FREE ACCOUNT]** | investigation ≠ finding enforced in vocab; **[COPY]** explorer. **a–c built 18 Nov 2026** (`067_enforcement.sql`, `docs/ENFORCEMENT.md`; 133 candidates in review); d: pages and API built, pages unlisted until the owner approves the DRAFT wording |
| M3.5–M3.8 | 6 Procurement & Vendors | `pr_tenders`, `pr_contracts`, `pr_parties` | EU TED API + bulk data (free), UK Find a Tender / Contracts Finder OCDS (free), USAspending (free), SAM.gov **[FREE ACCOUNT]** key, national open-data portals | tender ≠ award ≠ deployment; **[COPY]** |
| M3.9–M3.12 | 5 Impact Assessments | `ia_assessments` | Register entries with stated assessments, Canada AIA records, authority publications | existence ≠ safe; **[COPY]** |
| M3.13–M3.16 | 7 Evaluations & Audits | `evo_evaluations`, `evo_results` | arXiv, OpenAlex, Crossref (free, no personal data in requests), AI institutes' and regulators' reports | incompatible metrics never compared; **[COPY]**. **a–c built 18 Nov 2026** (`120_evaluations.sql`, one table `evo_evaluations` — results quoted, no `evo_results`; `docs/EVALUATIONS.md`; 16 candidates on the copy); d: pages and API built, unlisted until the owner approves the DRAFT wording |
| M3.17–M3.20 | 11 Standards Implementation | `std_standards`, `std_adoptions` | standards bodies' free catalogue metadata, EU OJ harmonised-standard references | no standard text (paid/copyright) → `not_collected_paid`; **[COPY]**. **a–c built 23 Nov 2026** (`135_standards_implementation.sql`: `std_standards` = catalogue of versions, `std_adoptions` = one record per piece of evidence; `docs/STANDARDS-IMPLEMENTATION.md`; 41 candidates on the copy); d: pages and API built, unlisted until the owner approves the DRAFT wording |
| M3.21–M3.24 | 9 Accountability & Remedy | `acc_mechanisms` | Law DB texts, ombuds/equality/DPA pages; mostly manual research tasks | formal vs documented vs observed; **[COPY]**. **a–c built 23 Nov 2026** (`140_accountability.sql`, one table `acc_mechanisms`: legal basis and practical availability separate, each with its own source; `docs/ACCOUNTABILITY-REMEDY.md`; 33 candidates on the copy); d: pages and API built, unlisted until the owner approves the DRAFT wording |
| M3.25–M3.27 | 10 Governance Implementation | `gov_indicators`, `gov_indicator_versions`, `gov_observations` | derived from datasets + official reports | infrastructure only; **[OWNER]** researchers approve indicators; **no composite index** without approved methodology. **a–b built 23 Nov 2026** (`145_governance_implementation.sql`: `gov_indicators` + `gov_indicator_versions` + `gov_indicator_approvals`, `gov_observations`, view `gov_public_observations`, disabled `gov_scoring_methodologies`; `docs/GOVERNANCE-IMPLEMENTATION.md`; 41 draft indicators, 132 proposals on the copy); c: pages and API built, unlisted until the owner approves the DRAFT wording; indicators await researchers |

Rollback for every M3.x: the dataset stays `planned` in `ds_datasets` and its public routes return 404.

## 5. Phase 4 — Automated research engine

| ID | Scope | Migration | Tests | Depends on |
|---|---|---|---|---|
| **M4.1** Queue extensions | `queue`, `dataset`, `idempotency_key` (unique), `payload`, `dead_at`, `last_error_class`, `heartbeat_at`, `source_registry_id` on `intel_jobs`; views `jobs`, `dead_letter`; job-type lookup table | `055_job_queue.sql` (built 18 Nov 2026) | double enqueue → one job; dead letter after max attempts; lease reclaim | M1.1 |
| **M4.2** Automation centre data | `automation_runs` view over the seven run tables; admin page: name, dataset, schedule, last/next run, duration, status, processed/created/updated/rejected, errors, retries, estimated cost; run now, pause, resume, retry failed, change schedule | `056_automation_view.sql` (built 18 Nov 2026) | view returns every job type | M4.1 |
| **M4.3** Connector interface and shared HTTP | `Connector` interface; `core/http` consolidating `news/web.ts`, `intel/fetch.ts`, `algorithms/http.ts`; DNS pinning; one robots rule (401/403 robots = closed) | none (built 18 Nov 2026; see automation-architecture.md §3 "As built") | SSRF tests (existing) + rebinding test | M1.5 |
| **M4.4** Raw storage and documents for all connectors | raw bytes under `storage/raw/<sha256>`, HTTP metadata, extraction method, language detection; storage sub-roots (raw, text, published, research, confidential) | `057_documents_storage.sql` (built 18 Nov 2026; 061 was taken) | same content → one raw file | M4.3 |
| **M4.5** Register refresh on the queue | per-source jobs inside the monthly run envelope; existing guards kept | `070_register_queue.sql` (built 18 Nov 2026; staging of the downloads) | existing algorithms tests | M4.1, M4.3 |
| **M4.6** Incident intake on the queue | per-feed jobs; link checks as jobs | `071_incident_queue.sql` (built 18 Nov 2026; staging of feed results and link verdicts) | existing incidents tests | M4.1, M4.3 |
| **M4.7** AI task registry and limits | `ai.tasks` settings, per-task model/limits, **global monthly ceiling**, `ai_operations` (outputs apart from records), admin AI page | `192_ai_task_registry.sql` (062 unused; **built 23 Nov 2026**, `docs/AI-TASKS.md`; the global monthly ceiling already existed and is unchanged; AI paused) | budget reached → `ai_unavailable`, Class A continues | M1.1 |
| **M4.8** Change detection everywhere | version + diff + affected records + field suggestions → review tasks | none | changed source → task; 404 → accessibility broken, record stays | M4.4, M1.12 |
| **M4.9** Dedup engine | identifiers, URL, hash, trigram, optional embeddings → `ent_match_candidates` and duplicate tasks | `095_dedup.sql` (built 18 Nov 2026; `docs/DEDUPLICATION.md`: one engine for every dataset and the entities, explained scores, no AI, decisions by a person) | never auto-merge uncertain | M1.7 |
| **M4.10** Source discovery unified | Wikidata, link mining, promotion, news-discover → `src_suggestions`; trust step (class C) | `085_source_suggestions.sql` (built 18 Nov 2026; 063 was taken; `docs/SOURCE-REGISTRY.md` §10) | discovered sources start untrusted | M1.6 |
| **M4.11** Coverage matrix and population dashboard | per jurisdiction × dataset: sources identified/registered, collected, candidates, verified, published, awaiting review, rejected, duplicates, languages, last collection, limitations | `086_coverage.sql` (built 18 Nov 2026; `docs/COVERAGE.md`) | figures from real queries only | M1.5, M2.12 |

## 6. Phase 5 — Intelligence layer

| ID | Scope | Approval | Depends on |
|---|---|---|---|
| **M5.1** Relationships | `rel_relationships`, `rel_evidence`; migrate `intel_relationships`/`intel_record_institutions` (0 rows); admin confirm/reject; suggestions (class B) | none | M1.7, M1.8 |
| **M5.2** Relationship explorer on record pages | system / law / authority pages show confirmed, evidenced links with source and status | **[COPY]** | M5.1 |
| **M5.3** Country profiles across datasets | latest update date per dataset, missing coverage note ("absence of records ≠ absence of activity"), no empty profiles | **[COPY]** | M2.12, M4.11 |
| **M5.4** Organisation profiles | authorities, regulators, companies, suppliers, developers | **[COPY]** | M5.1 |
| **M5.5** Sector profiles | brief §9 sector list | **[COPY]** | M5.3 |
| **M5.6** Comparisons and time series | coverage-change caveat on every chart | **[COPY]** | M5.3 |
| **M5.7** Search v2 | facets across datasets, synonyms, saved searches for reader accounts. **Backend built 23 Nov 2026** (migration 194: approved-only synonyms; `facets.year`, `facets.type`); reader saved searches and visible wording remain | **[COPY]** | M2.12 |
| **M5.8** Ask aipolicy v2 | retrieval over `search_index` (published only) + record citations; states limits; still labelled "in build" (CLAUDE.md rule 4); off when AI is paused | **[OWNER] [COPY]** | M5.7, M4.7 |
| **M5.9** Alerts | follows on entities and datasets for readers (e-mail digests exist); "real-time alerts" stay "in build" until approved | **[OWNER] [COPY]** | M5.4 |

## 7. Phase 6 — Admin control centre

| ID | Scope | Depends on |
|---|---|---|
| **M6.1** Home: prioritised action queue (awaiting review, failed collections, broken links, outdated records, upcoming jobs, AI spend, pending corrections, security alerts) from real queries | M1.12, M4.2 |
| **M6.2** Unified review workspace (group/filter by dataset, priority, verification, age, risk, reviewer; approve/reject/request evidence/edit/assign/defer/merge/escalate; batch only for low-risk) calling native decision functions | M1.12 |
| **M6.3** Dataset workspaces (counts by state, duplicates, missing fields, outdated, last/next update, coverage) | M3.0 |
| **M6.4** Source health dashboard | M1.6, M4.2 |
| **M6.5** Universal admin search + saved searches | M2.12 |
| **M6.6** Seven roles: `perm_*` tables, `requirePermission`, route×role sweep test, mapping of existing users (**[OWNER]** who is Super Administrator) | M1.1 |
| **M6.7** Configuration centre + `cfg_secrets` (AI keys, SMTP, WhatsApp, VAPID, free portal keys; write-only), retention, publication rules, feature flags | M1.13 |
| **M6.8** System health page + alerts (DB, worker tick, queue depth, storage, AI, e-mail, sources) | M4.2 |

## 8. Phase 7 — Research, Advisory, News, Weekly

| ID | Scope | Approval |
|---|---|---|
| **M7.1** Lab lifecycle: DRAFT → PROTOCOL REVIEW → ETHICS APPROVAL → TRANSLATION REVIEW → PILOT → SECOND REVIEW → FULL LAUNCH → FIELDWORK → ANALYSIS → PUBLICATION → ARCHIVE mapped onto today's `status` + `phase` with gate records (who, when, document); **the two prepared studies' designs and materials unchanged** | **[OWNER]** ethics body; gate wording in admin only |
| **M7.2** Research exports: CSV + R, Stata and SPSS syntax files with labels (no new binary dependencies), codebooks, replication package | none |
| **M7.3** Research outputs move from the Weekly area to Research (roles); link outputs to evaluations | none |
| **M7.4** Advisory lifecycle: ENQUIRY → SCREENING → CONFLICT CHECK → SCOPING → PROPOSAL → APPROVAL → ENGAGEMENT → DELIVERY → REPORT → CLOSE; conflict check on entities (Registry org keys, Incident Map, Research, Register); replace the "Certify" step | **[OWNER] [COPY]** Advisory method wording (`site/src/content/arms/advisory.json` "Certify", "Certifications (in development)") |
| **M7.5** Corrections and organisation responses (public request form, review, dated public history) for all public datasets | **[COPY] [OWNER]** |
| **M7.6** News: dataset updates as candidates; public corrections history per article | **[COPY]** |
| **M7.7** Weekly: sections for new public dataset records; confidentiality gate extended to every dataset | **[COPY]** |

## 9. Phase 8 — Public experience and production

| ID | Scope | Approval / dependency |
|---|---|---|
| **M8.1** Production first day (parallel track): `deploy/setup.sh` on the server, first-data load, first manual backup, off-site copy, **restore rehearsal** into a spare database, SMTP chosen and SPF/DKIM/DMARC | **[OWNER]** Hetzner, Supabase, domain, mail provider (hosting/e-mail are running costs, not data sources) |
| **M8.2** Staging environment (second database, production mode, preview flags refused) | **[OWNER]** |
| **M8.3** Structured logs, `/v1/ready`, external uptime check | **[FREE ACCOUNT]** uptime service of the owner's choice |
| **M8.4** OpenAPI description, versioning policy, API keys for restricted endpoints, usage analytics | none |
| **M8.5** Downloads per dataset: data dictionary, methodology, version, citation, licence, reproducible snapshots | **[COPY] [OWNER]** licence |
| **M8.6** Navigation and IA (Explore menu grouping the observatories, per brief §15) | **[COPY] [OWNER]** |
| **M8.7** Home page: key indicators, latest verified records, links to observatories (real figures only) | **[COPY] [OWNER]** |
| **M8.8** App: first device builds, store submission | **[OWNER]** Apple/Google accounts (`app/README.md`) |
| **M8.9** Security review: dependency scanning in CI, secret scanning, headers, threat-model check, remove `api/tok.mts`, key rotation drill | none |
| **M8.10** Performance review: index audit, load test of public APIs and search | none |
| **M8.11** Final implementation report and population/coverage report | none |

## 10. What the owner is asked to approve, by milestone

| Kind | Milestones |
|---|---|
| Visible wording/navigation **[COPY]** | M1.2, M1.10, M2.2, M2.5, M2.8, M2.10, M2.11, M2.12, M3.x d-steps, M5.2–M5.9, M7.4–M7.7, M8.5–M8.7 |
| Policy decisions **[OWNER]** | M1.3 (mandatory 2FA), M1.13 (audit retention), M2.4 (AI on), M2.6 (editor time), M3.25 (indicator methodology), M5.8/M5.9 (Ask, alerts), M6.6 (Super Administrator), M7.1 (ethics body), M7.4 (Advisory method), M7.5 (corrections policy), M8.1/M8.2/M8.8 (accounts and hosting) |
| Free accounts the owner creates **[FREE ACCOUNT]** | Cloudflare Turnstile (M2.11), CourtListener token (M3.2), SAM.gov / api.data.gov key (M3.6, and US Congress API for the Law DB), uptime monitor (M8.3); any further portal that needs a free key is listed in its b-step |
| Paid data sources | **none** — any source that needs payment is recorded `not_collected_paid` |
