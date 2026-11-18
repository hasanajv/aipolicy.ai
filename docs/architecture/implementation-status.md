# Implementation status (living document)

## In plain words (for the owner)

This is the one page that says, at any moment, what exists and works, what is half-built, what only shows sample or
preview data, what is still to be built, what depends on outside accounts, and what waits for a person's or an
institution's decision. Every milestone in `migration-plan.md` updates the rows it touches, with the date.

**Baseline:** Phase 0 audit, 18 November 2026. Evidence for each row is in `current-state.md` (section numbers in
brackets). Row counts are from a copy of the preview database.

**QA report:** the parallel end-to-end QA report (`scratchpad/QA-REPORT.md`) did not exist when this baseline was
written. Its results must be merged into the "Existing and working" and "Existing but incomplete" tables when it
arrives; until then, "working" means: implemented, covered by the automated suite (353 tests in 33 files), and
consistent with the data, not re-tested end to end in a browser for this audit.

---

## 1. Existing and working

| Feature | Evidence | Last updated |
|---|---|---|
| Public website and app share one build; labelled specimens without API | `site/`, `app/` [3.1, 3.2] | 18 Nov 2026 |
| Bias Registry: 7-step coded form, encryption, claim codes, anonymous inbox, self-erasure, triage, coding, public thresholds, pulse | `routes/reports*.ts`, `registry/*`; tests `report-form`, `registry` [3.14] | 18 Nov 2026 |
| Incident Map: editorial states, checklist, four status groups, grades A/B/C, public API, explorer, Excel/CSV, monthly check, holds | `incidents/*`; 60 tests in 3 files [3.15] | 18 Nov 2026 |
| Law & Standards database: records, institutions, evidence, proposals, versions, restore/merge, public API (32 endpoints), verification engine with source checks | `intel/*`; tests `intel`, `verify`, `snapshot`, `monthly` [3.4, 3.15] | 18 Nov 2026 |
| Algorithm Register: 9,821 entries, 77 sources, monthly refresh for 13 automatic sources with guards, hide/unhide, change list, Excel | `algorithms/*`; tests `algorithms`, `audit-register` [3.15] | 18 Nov 2026 |
| AIPolicy News pipeline with grounding checks and editor approval | `news/*`; tests `news`, `news-v2` [3.17] | 18 Nov 2026 |
| AIPolicy Weekly with confidentiality classes and version-bound approval | `weekly/*`; test `weekly` [3.17] | 18 Nov 2026 |
| Research Lab: formats, pre-registration, four-eyes approval, protocol fingerprint, allocation, pilot, translations, exports; two prepared studies | `experiments/*`; tests `lab`, `study`, `study3` [3.13] | 18 Nov 2026 |
| Research library (publish step, classification) | `routes/research.ts`; test `research-library` | 18 Nov 2026 |
| Reader accounts by e-mail link; saved items, follows, digests; download tickets and download log | `routes/account.ts`, `account/*`; tests `account`, `downloads` [3.5] | 18 Nov 2026 |
| Staff sign-in: Argon2id, lockout, session cookie, CSRF guard, roles enforced server-side, activity log (see M1.3 and M1.13 below) | `admin/auth.ts` [3.5] | 18 Nov 2026 |
| **M1.3** Staff sign-in hardening: two-step sign-in **mandatory** for every staff account (no skip, no disable; enrolment forced at the next sign-in, after the temporary password); 10 one-time recovery codes (hashed, single use, regenerate); session list with device summary (no IP) and "sign out" one / all others; admin "sign out everywhere" for a team member; all sessions end on password reset, role change, deactivation, two-step reset (password change: all others); separate key `STAFF_TOTP_KEYS` with re-encryption at next sign-in or `npm run admin:rekey-totp`; role **super_admin** (admin powers + granting the role, managing super admins, all-sessions view, sign everyone out, anchoring); CLI `admin:role`, `admin:create --role super_admin [--reset-two-step]`; failed sign-ins and sign-outs logged; admin screens (enrolment, recovery codes, sessions, team) and demo handlers | migration 044, `admin/auth.ts`, `admin/device.ts`, `admin/routes.ts` (team), `admin/security.ts`, `admin/set-role.ts`, `admin/rekey-totp.ts`, `admin/create-admin.ts`, `admin/src/pages/{TwoStep,Account,Team}.jsx`, `test/staff-security.test.ts`, `test/admin-routes.test.ts` | 18 Nov 2026 |
| **M1.13** Tamper-evident activity log: every `admin_audit` entry hash-chained in the database (gapless `seq`, `prev_hash`, `entry_hash` = sha256 over canonical JSON of actor, action, object, time, details) by a trigger; UPDATE/DELETE/TRUNCATE refused by triggers for every role; existing rows back-filled in insertion order; verification reporting the first broken link (admin "Verify the chain now"); daily worker job `audit-anchor` writing the latest seq/hash/count to the archive storage and checking earlier anchors; chain status on the Activity page; no retention limit | migration 045, `modules/audit/chain.ts`, `admin/security.ts`, `worker.ts`, `admin/src/pages/Activity.jsx`, `test/audit-chain.test.ts` | 18 Nov 2026 |
| Advisory firewall: name match with aliases → hold; admin-only decision with reason | `admin/advisory.ts` [3.16] | 18 Nov 2026 |
| **M7.4** Advisory lifecycle ENQUIRY → SCREENING → CONFLICT CHECK → SCOPING → PROPOSAL → APPROVAL → ENGAGEMENT → DELIVERY → REPORT → CLOSE, server-enforced; conflict check recorded per run and mandatory before scoping (name match + entity-reference hook); documented approvals (proposal, independence) with approver, role, reason; reversible stage mapping (certify → report); "Certify" and "Certifications (in development)" removed from the site (changelog v1.12.4) | migration 050, `admin/advisory.ts`, admin *Engagements*/*Firewall*, `test/advisory-lifecycle.test.ts`, `docs/ADVISORY.md` | 18 Nov 2026 |
| **M7.1** Research Lab lifecycle (11 stages derived from status + phase + gate records), ethics-approval records per protocol fingerprint with documents (10 MB, Research area only, downloads logged), configurable gates (ethics, translation review, second review — all OFF by default), second review after the pilot, archive label | migration 051, `experiments/lifecycle.ts`, `admin/lab-gates.ts`, admin Launch plan → *Lifecycle and approvals*, `test/lab-gates.test.ts`, `docs/RESEARCH-LAB.md` §2 | 18 Nov 2026 |
| Research Lab: any ISO 639-1 language (static list), right-to-left layout (ar, he, fa, ur), interface translations of the runner in the database with review state, a language offered only when study texts and required interface strings are complete | migration 052, `experiments/languages.ts`, `experiments/interface-store.ts`, `admin/lab-languages.ts`, `site/src/components/ExperimentRunner.jsx`, `test/lab-languages.test.ts` | 18 Nov 2026 |
| Worker: 20 jobs, job locks with heartbeat, pause/run now, `intel_jobs` queue with leases and backoff | `worker.ts`, `job-lock.ts`, `intel/queue.ts` [3.7] | 18 Nov 2026 |
| AI layer: two providers with fallback, structured output, pause, global daily ceiling, per-area budgets, usage log, editable prompts | `ai/*` [3.11] | 18 Nov 2026 |
| Platform search over Law DB, institutions, countries, news, Weekly, research outputs | `routes/search.ts` [3.17] | 18 Nov 2026 |
| Cookieless audience counts | `routes/collect.ts` | 18 Nov 2026 |
| **M1.1** Test foundation: real transactions in the PGlite adapter (rollback tested); `pg_trgm` + `unaccent` (migration 041, fallback in `core/extensions.ts`); opt-in real-PostgreSQL run `npm run test:pg` (throw-away PostgreSQL 16 server here); admin route inventory + role sweep test; module-boundary lint `npm run check:boundaries` | `src/db-pglite.ts`, `test/helpers.ts`, `scripts/test-pg.mjs`, `scripts/check-boundaries.mjs`, `test/foundation.test.ts`, `test/admin-routes.test.ts`, `docs/TESTING.md` | 18 Nov 2026 |
| **M1.4** Dataset metadata registry: `ds_datasets` (13 rows: 4 public datasets, News, Weekly, 7 planned observatories), `ds_snapshots`; `GET /v1/datasets[/:id]` with counts read live; admin page *Sources & datasets → Datasets* | migration 042, `modules/publishing/datasets.ts`, `routes/datasets.ts`, `admin/datasets.ts`, `test/datasets.test.ts`, `docs/DATASETS.md` | 18 Nov 2026 |
| **M1.5** Central source registry (read side): `src_sources`, `src_attempts`, `src_changes`, `registry_id` on `news_sources`/`algo_sources`/`im_feeds`; idempotent sync job `sources-sync` with reconciliation; `GET /v1/sources[/:id]` (non-sensitive fields) | migration 043, `modules/sources/*`, `jobs/sources-sync.ts`, `routes/sources.ts`, `test/sources.test.ts`, `docs/SOURCE-REGISTRY.md` | 18 Nov 2026 |
| **M1.6** Source registry (write side): admin *Sources & datasets → All sources*: list, search, filter, add, edit (written through to the collector's table), switch on/off, test connectivity (SSRF-safe helper), history; JSON seeds imported once, then managed in the database; one authority scale (tier 1–4) mapped from the four existing scales, native labels unchanged | `admin/sources.ts`, `admin/src/pages/core/*`, `admin/src/demo-sources.js` | 18 Nov 2026 |
| **M1.7** Canonical entities: `ent_entities` (types CTRY, JUR, AUTH, DEPT, INST, ORG, CO, LAW, STD …), names with kind and language, identifiers (ISO 3166 for assigned codes, dataset row ids), mentions (which record names which entity, in which role), duplicate-review queue, reversible merge history, entity history; idempotent sync `entities-sync` with reconciliation (folded-equal names joined only within one scope; everything uncertain to review, never merged automatically); admin *Sources & datasets → Entities / Duplicate review*: search (trigram with folded fallback), detail, names, identifiers, merge with confirmation, undo, split, edit; demo handlers. No public API (Phase 5) | migration 046, `modules/entities/*`, `jobs/entities-sync.ts`, `admin/entities.ts`, `admin/src/pages/core/Entities.jsx`, `admin/src/demo-entities.js`, `test/entities.test.ts`, `docs/ENTITIES-AND-EVIDENCE.md` | 18 Nov 2026 |
| **M1.8** Documents, passages and claims: `doc_documents` (source in the registry, licence, collection method), `doc_versions` (each recorded retrieval: time, HTTP status, headers, SHA-256, stored text), `doc_passages` (quotations located in the stored text), `ev_claims` (record, field, statement, quotation, location, extraction method, separate verification dimensions copied as recorded, existing labels verbatim); idempotent sync `evidence-sync` from `intel_evidence`, `intel_source_checks`, `im_sources`, Register provenance and crawler documents, with per-origin and per-subject reconciliation; changed source rows supersede, removed ones are kept; existing tables and the public API unchanged; admin *Evidence* (summary, documents, retrievals, quotations in context, claims) | migration 047, `modules/evidence/*`, `jobs/evidence-sync.ts`, `admin/src/pages/core/Evidence.jsx`, `test/evidence.test.ts`, `docs/ENTITIES-AND-EVIDENCE.md` | 18 Nov 2026 |
| Supabase lock-down (RLS on, anon/authenticated revoked) at start-up | `migrate.ts:40` [3.3] | 18 Nov 2026 |

## 2. Existing but incomplete

| Feature | What is missing | Planned in |
|---|---|---|
| Law DB public verification labels | 366 bulk-published records stored as `verification='human'`; page says "reviewed by an editor" (F1) | M1.2 |
| Law DB evidence | 0 of 902 evidence rows carry a quote; 481 without grade; 312 of 366 records without a primary-source verification date. Since M1.8 the 902 rows (and 1,033 verification checks with 5,539 checked fields and 2,900 quotations, 2,811 found in the stored text) are also claims in `ev_claims`, recorded as bulk-published, not individually reviewed | M2.6 |
| Law DB legal status | native 14-value vocabulary not mapped to the brief's statuses; no provision-level dates; no amendment history rows (`intel_relationships` empty) | M2.5, M5.1 |
| Incident Map | no reviewer/next review; 0 of 492 sources link-checked; brief fields missing (region/city, investigation date, proceeding, organisation response) | M2.1, M2.2 |
| Algorithm Register | source-level only, no canonical systems (authorities, departments, sub-national units and developers are candidate entities since M1.7; systems: M2.8); 8,562 entries without automation-level coding; 23 sources carried forward manually | M2.8–M2.10 |
| Source registry | one registry with admin editing (M1.5/M1.6 done); the collectors still read their own tables, collection attempts are not yet recorded per source (tests only), suggestions not unified, `docs/NEWS-SOURCES.md`/`POLICY-SOURCES.md` still hand-maintained | M4.3–M4.6, M4.10 |
| Dataset metadata | licence of all four datasets and citation of Incident Map and Register not decided (fields empty); no snapshots yet | M8.5 **[OWNER]** |
| Staff security | M1.3/M1.13 done. Missing: 5 of 7 roles (Researcher, Read-only reviewer) and the table-driven permission matrix; write-only secrets in the admin; alerts to super admins on repeated lockouts; WebAuthn; a runtime database role without the right to drop the audit triggers (today the API's role owns the tables); off-server copies of the audit anchors depend on the monthly backup copy | M6.6, M6.7, M8.1 |
| Global search | omits Register and Incident Map; computed on the fly | M2.12 |
| Ask aipolicy | Law DB only; "published" not "verified"; labelled "in build" | M5.8 |
| Research Lab lifecycle | gates built (M7.1) but OFF until the owner names the ethics approver; approving body is free text; no R/Stata/SPSS exports | owner decision, M7.2 |
| Advisory | conflict check by name + free-text entity reference; resolver against canonical entities (046–049) and checks against Incident Map / Research outputs / Register not yet wired (`setEntityMatcher` hook ready) | M7.4 follow-up, after M1.7 |
| Job monitoring | seven run tables; no dead-letter view; monthly jobs not on the queue | M4.1, M4.2, M4.5, M4.6 |
| AI limits | no global monthly ceiling; keys env-only; outputs not linked to a single AI-operations table | M4.7, M6.7 |
| Deployment | never run on a server; backups never restored; no staging, uptime, structured logs; `/v1/health` does not check the DB | M8.1–M8.3 |
| Tests | no E2E in repo; no CI configured (scripts ready); role sweep covers the four current roles (seven-role matrix with M6.6); real-PostgreSQL run is opt-in and uses PostgreSQL 16 locally (production 17) | M6.6, M8.9 |
| App | never built on a device; push not built | M8.8 |
| WhatsApp sign-in | code complete, never tried against Meta | owner credentials |
| Captcha | API supports Turnstile; no site widget; production runs with `CAPTCHA_PROVIDER=none` | M2.11 |
| Public API | no OpenAPI, no API keys for restricted endpoints | M8.4 |

## 3. Existing demonstration functionality

| What | Where | Label status |
|---|---|---|
| Incident Map cases published by the preview import (184 of 185, `published_by='import (preview)'`) | preview database only; flags refused in production (`INCIDENTS_ALLOW_PREVIEW_PUBLISH`) | the import marks them; production imports leave all in review |
| Law DB snapshot (366 published, 23 held) | loaded by `deploy/first-data.sh` | see F1 (label correction pending) |
| Admin demo build with invented data | `admin/src/backend-demo.js`, `demo-*.js` (incl. `demo-sources.js`: sample sources named "(demo)", sample counts; `demo-entities.js`: sample entities, documents and claims named "(demo)" on example.org addresses), `npm run build:demo` | demo build only; never deploy as the real panel |
| Site demonstration mode | `api/scripts/seed-demo.mts` + `PUBLIC_DEMO=1` | every page carries the demonstration notice; script refuses non-local DBs |
| Registry sample shapes, research specimen previews | site content | labelled "sample shapes, not live data" / "Specimen" (CLAUDE.md rule 5) |
| Registry pulse sample card | `RegistryPulse.jsx` until a live snapshot exists | labelled "Sample" |

## 4. New to be developed

| Item | Milestones |
|---|---|
| Entity resolution beyond names (identifiers, URLs, AI similarity), canonical AI systems, typed relationships with evidence (M1.7 entities and M1.8 claims done) | M2.8, M4.9, M5.1 |
| Verification dimensions | M1.9, M1.10 |
| Record versions and publication states across datasets | M1.11 |
| Unified review queue and workspace | M1.12, M6.2 |
| Dataset snapshots (metadata registry done in M1.4) | M8.5 |
| Observatories 5–11 | M3.0–M3.27 |
| Connector framework, raw storage, change detection, dead letter | M4.1–M4.8 |
| Coverage matrix and population dashboard | M4.11 |
| Typed relationships and explorer; country/organisation/sector profiles; comparisons | M5.1–M5.6 |
| Admin control centre home, universal search, configuration centre, system health | M6.1–M6.8 |
| Corrections and organisation-response workflow | M7.5 |
| OpenAPI and API keys | M8.4 |

## 5. External dependencies

### 5.1 Free registrations or free keys the owner creates (no fees)

| Account | Needed for | Milestone |
|---|---|---|
| Cloudflare Turnstile site key | captcha on public forms | M2.11 |
| CourtListener API token | US court opinions (Enforcement, Incident Map) | M3.2 |
| api.data.gov key (SAM.gov, US Congress API) | US procurement opportunities; US bills for the Law DB | M3.6, M2.7 |
| Uptime monitor (free tier) | availability alerts | M8.3 |
| Any further portal needing a free key | recorded in the source's registration step (`access = free_registration`) | M3.x b-steps |

Free public sources used without any account today: GDELT, US Federal Register, Wikidata, OECD.AI public endpoint,
STIP CSV, the open-data portals of the 13 automatic Register adapters, the 19 seeded regulator/court feeds (including
the CJEU press feed), and the 157 + 36 news and Hub feeds. Planned free sources without an account (to be confirmed
in each registration step): EU TED search API and bulk data, UK Find a Tender / Contracts Finder, USAspending,
EUR-Lex/Cellar, legislation.gov.uk, HUDOC, arXiv, OpenAlex, Crossref.

### 5.2 Paid services (running costs, not data sources)

| Service | Purpose | Status |
|---|---|---|
| Hetzner server | API, worker, TLS | planned |
| Supabase (free or Pro) | PostgreSQL | planned |
| E-mail delivery provider | all e-mail (sign-in links, confirmations, Weekly) | not chosen |
| Meta WhatsApp Business messages | optional reader sign-in codes | not configured |
| OpenAI / Anthropic | AI assistance; **paused by default**, owner-controlled limits | wired |
| Apple Developer, Google Play | app stores | owner |

### 5.3 Paid data sources

None used and none planned. Sources found to require payment are listed as "not collected: paid access".

## 6. Needs human or institutional approval

| Item | Who | Milestone |
|---|---|---|
| New label wording for bulk-published Law records | owner | M1.2 |
| Mandatory 2FA for staff | owner — **decided 18 Nov 2026 (yes), implemented** | M1.3 |
| Promote the owner's account to Super Administrator on the live server (`npm run admin:role -- <e-mail> super_admin`), add `STAFF_TOTP_KEYS` (`deploy/update.sh` does it), enrol his phone and save the recovery codes | owner | M1.3, `LAUNCH-CHECKLIST.md` |
| Public labels of verification dimensions; all other [COPY] items | owner | see `migration-plan.md` §10 |
| Audit-log and other retention periods | owner decided **no time limit** for the audit log (18 Nov 2026, implemented: nothing deletes entries); legal review of §6 remains | M1.13, security §6 |
| Verification of the 23 held and 312 not-primary-verified Law records | editors | M2.6 |
| Publication of Incident Map cases in production (all imported cases start in review) | editors/analysts | ongoing |
| Indicator methodology for the Governance Observatory | researchers | M3.25 |
| Who approves Lab studies (ethics body) and whether to switch the ethics / translation-review / second-review gates on (backend ready, all OFF); launch of the two prepared studies (Module 2 has no hypotheses yet) | owner, ethics body | M7.1 |
| Independence decisions and proposal approvals (Advisory wording decided: "Certify" removed, v1.12.4) | owner / admins | M7.4 |
| Reuse terms of OECD.AI/STIP texts; licence per new source | owner (ask the OECD) | M1.6, M3.x |
| Licence and citation texts of the datasets (public API fields empty until then) | owner | M8.5 |
| Review of news sources whose articles are behind a paywall (headlines are read from public pages; mark as "Not collected: paid access" in the registry where the owner decides so) | owner / editors | M1.6 follow-up |
| DPIA, records of processing, privacy text for accounts, processor agreements | owner + legal | security §9 |
| Production launch steps, backups off-site, restore rehearsal | owner + engineer | M8.1 |

## 7. Change log of this document

| Date | Change |
|---|---|
| 18 Nov 2026 | Baseline written in Phase 0 (no QA report available yet). |
| 18 Nov 2026 | Phase 1: M1.1, M1.4, M1.5, M1.6 implemented (migrations 041–043). Backfill on a copy of the preview database: 298 sources (193 News/Hub, 77 Register, 19 Incident Map feeds, 9 code-defined); 3 "not collected: paid access". |
| 18 Nov 2026 | M1.3 (mandatory two-step sign-in, recovery codes, sessions, super_admin, `STAFF_TOTP_KEYS`) and M1.13 (hash-chained, append-only activity log with anchoring) implemented (migrations 044, 045). |
| 18 Nov 2026 | M1.7 (canonical entities, migration 046) and M1.8 (documents, passages, claims, migration 047). Backfill on a copy of the preview database: 5,700 entities (5,501 candidates; 619 duplicate-review items, none merged automatically), 16,253 mentions; 3,264 documents, 3,822 retrievals, 2,900 passages, 41,768 claims (1,391 bulk-published, not individually reviewed); every reconciliation check passed; a second run changes nothing. |
| 18 Nov 2026 | M7.4 (Advisory lifecycle, migration 050; site: Certify → Report, certification programme removed, changelog v1.12.4) and M7.1 backend (Lab lifecycle, ethics records and documents, configurable gates, migration 051); open-ended study languages with interface translations (migration 052). |
