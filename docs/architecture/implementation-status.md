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
| Staff sign-in: Argon2id, lockout, TOTP (optional), session cookie, CSRF guard, four roles enforced server-side, activity log | `admin/auth.ts` [3.5] | 18 Nov 2026 |
| Advisory firewall: name match with aliases → hold; admin-only decision with reason | `admin/advisory.ts` [3.16] | 18 Nov 2026 |
| Worker: 20 jobs, job locks with heartbeat, pause/run now, `intel_jobs` queue with leases and backoff | `worker.ts`, `job-lock.ts`, `intel/queue.ts` [3.7] | 18 Nov 2026 |
| AI layer: two providers with fallback, structured output, pause, global daily ceiling, per-area budgets, usage log, editable prompts | `ai/*` [3.11] | 18 Nov 2026 |
| Platform search over Law DB, institutions, countries, news, Weekly, research outputs | `routes/search.ts` [3.17] | 18 Nov 2026 |
| Cookieless audience counts | `routes/collect.ts` | 18 Nov 2026 |
| **M1.1** Test foundation: real transactions in the PGlite adapter (rollback tested); `pg_trgm` + `unaccent` (migration 041, fallback in `core/extensions.ts`); opt-in real-PostgreSQL run `npm run test:pg` (throw-away PostgreSQL 16 server here); admin route inventory + role sweep test; module-boundary lint `npm run check:boundaries` | `src/db-pglite.ts`, `test/helpers.ts`, `scripts/test-pg.mjs`, `scripts/check-boundaries.mjs`, `test/foundation.test.ts`, `test/admin-routes.test.ts`, `docs/TESTING.md` | 18 Nov 2026 |
| **M1.4** Dataset metadata registry: `ds_datasets` (13 rows: 4 public datasets, News, Weekly, 7 planned observatories), `ds_snapshots`; `GET /v1/datasets[/:id]` with counts read live; admin page *Sources & datasets → Datasets* | migration 042, `modules/publishing/datasets.ts`, `routes/datasets.ts`, `admin/datasets.ts`, `test/datasets.test.ts`, `docs/DATASETS.md` | 18 Nov 2026 |
| **M1.5** Central source registry (read side): `src_sources`, `src_attempts`, `src_changes`, `registry_id` on `news_sources`/`algo_sources`/`im_feeds`; idempotent sync job `sources-sync` with reconciliation; `GET /v1/sources[/:id]` (non-sensitive fields) | migration 043, `modules/sources/*`, `jobs/sources-sync.ts`, `routes/sources.ts`, `test/sources.test.ts`, `docs/SOURCE-REGISTRY.md` | 18 Nov 2026 |
| **M1.6** Source registry (write side): admin *Sources & datasets → All sources*: list, search, filter, add, edit (written through to the collector's table), switch on/off, test connectivity (SSRF-safe helper), history; JSON seeds imported once, then managed in the database; one authority scale (tier 1–4) mapped from the four existing scales, native labels unchanged | `admin/sources.ts`, `admin/src/pages/core/*`, `admin/src/demo-sources.js` | 18 Nov 2026 |
| Supabase lock-down (RLS on, anon/authenticated revoked) at start-up | `migrate.ts:40` [3.3] | 18 Nov 2026 |

## 2. Existing but incomplete

| Feature | What is missing | Planned in |
|---|---|---|
| Law DB public verification labels | 366 bulk-published records stored as `verification='human'`; page says "reviewed by an editor" (F1) | M1.2 |
| Law DB evidence | 0 of 902 evidence rows carry a quote; 481 without grade; 312 of 366 records without a primary-source verification date | M1.8, M2.6 |
| Law DB legal status | native 14-value vocabulary not mapped to the brief's statuses; no provision-level dates; no amendment history rows (`intel_relationships` empty) | M2.5, M5.1 |
| Incident Map | no reviewer/next review; 0 of 492 sources link-checked; brief fields missing (region/city, investigation date, proceeding, organisation response) | M2.1, M2.2 |
| Algorithm Register | source-level only, no canonical systems; 8,562 entries without automation-level coding; 23 sources carried forward manually | M2.8–M2.10 |
| Source registry | one registry with admin editing (M1.5/M1.6 done); the collectors still read their own tables, collection attempts are not yet recorded per source (tests only), suggestions not unified, `docs/NEWS-SOURCES.md`/`POLICY-SOURCES.md` still hand-maintained | M4.3–M4.6, M4.10 |
| Dataset metadata | licence of all four datasets and citation of Incident Map and Register not decided (fields empty); no snapshots yet | M8.5 **[OWNER]** |
| Staff security | 2FA optional; 4 of 7 roles; no session list/revoke; audit log not tamper-evident; TOTP shares the report key | M1.3, M1.13, M6.6 |
| Global search | omits Register and Incident Map; computed on the fly | M2.12 |
| Ask aipolicy | Law DB only; "published" not "verified"; labelled "in build" | M5.8 |
| Research Lab lifecycle | 6 statuses + phase; no ethics/translation/second-review gates; no R/Stata/SPSS exports | M7.1, M7.2 |
| Advisory | lifecycle shorter than the brief; "Certify" step; firewall by name, not entity | M7.4 |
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
| Admin demo build with invented data | `admin/src/backend-demo.js`, `demo-*.js` (incl. `demo-sources.js`: sample sources named "(demo)", sample counts), `npm run build:demo` | demo build only; never deploy as the real panel |
| Site demonstration mode | `api/scripts/seed-demo.mts` + `PUBLIC_DEMO=1` | every page carries the demonstration notice; script refuses non-local DBs |
| Registry sample shapes, research specimen previews | site content | labelled "sample shapes, not live data" / "Specimen" (CLAUDE.md rule 5) |
| Registry pulse sample card | `RegistryPulse.jsx` until a live snapshot exists | labelled "Sample" |

## 4. New to be developed

| Item | Milestones |
|---|---|
| Canonical entities, aliases, identifiers, entity resolution | M1.7, M4.9 |
| Documents/passages/claims shared model | M1.8 |
| Verification dimensions | M1.9, M1.10 |
| Record versions and publication states across datasets | M1.11 |
| Unified review queue and workspace | M1.12, M6.2 |
| Tamper-evident audit log | M1.13 |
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
| Mandatory 2FA for staff | owner | M1.3 |
| Public labels of verification dimensions; all other [COPY] items | owner | see `migration-plan.md` §10 |
| Audit-log and other retention periods | owner + legal | M1.13, security §6 |
| Verification of the 23 held and 312 not-primary-verified Law records | editors | M2.6 |
| Publication of Incident Map cases in production (all imported cases start in review) | editors/analysts | ongoing |
| Indicator methodology for the Governance Observatory | researchers | M3.25 |
| Ethics approval for Lab studies; launch of the two prepared studies (Module 2 has no hypotheses yet) | owner, ethics body | M7.1 |
| Advisory method wording ("Certify") and independence decisions | owner | M7.4 |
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
