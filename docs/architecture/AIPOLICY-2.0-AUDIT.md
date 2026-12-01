# aipolicy 2.0 — Phase 1a system audit

**Date:** 30 November 2026 · **Scope:** Part II of "AIPOLICY 2.0 — MASTER IMPLEMENTATION PROMPT" with the owner's
amendments of 30 Nov 2026 (five public arms; operational AI cap **US$40/month**; Ask aipolicy for paying subscribers only;
AI stays off until the owner says exactly "switch AI on"). **Method:** read-only inspection of the repository
(`site/`, `api/`, `admin/`, `deploy/`, `docs/`, `netlify.toml`). No code, data or settings were changed. Every "works" or
"partial" claim below cites the file and line that was opened.

**Limits of this audit (read first).**

- **No live database was available.** There is no production server yet (`README.md`, "Nothing in this repository has
  run on a production server yet") and no development database in the project. The live schema is therefore read from
  the 133 migration files in `api/migrations/`, and record numbers are taken only from the owner decisions in
  `docs/architecture/DECISIONS.md` (24 Nov 2026). Per Part II, **no record count may be hard-coded**: every count in a
  2.0 screen must be read from the database at run time (`GET /v1/datasets` already does this).
- **Phase 1b is being built in parallel** by another engineer: migrations `274_ai_cost_ledgers.sql`,
  `275_entitlements.sql`, `276_model_catalogue.sql`, `277_ai_limits_platform_costs.sql`, `278_finance_administrator.sql`,
  and `api/src/ai/limits.ts`, `api/src/ai/errors.ts` appeared during this audit. They are **work in progress and are not
  audited here**; this document describes the platform as it stood before them (the gateway `api/src/ai/llm.ts` still
  dated 24 Nov 2026) and says where Phase 1b is expected to close a gap. Line numbers refer to that state.

---

## 0. For the owner, in plain words

1. **Most of what 2.0 asks for in the databases already exists and should be extended, not rebuilt.** The ten databases,
   a shared record scaffold for six of them, canonical entities, typed relationships between records, one search index,
   record versions, verification dimensions, a duplicate-finder, a central source register, a job queue with retries,
   review queues and your item-by-item monthly approvals are all built.
2. **There is one AI gateway and no code can reach an AI company without it.** Only one file holds the OpenAI and
   Anthropic software (`api/src/ai/llm.ts`). Every AI call passes the switch, your pause, the price check, a daily
   ceiling (US$1.50) and a monthly ceiling (US$45) for all AI together. AI is paused today.
3. **But the gateway does not yet reserve money before a call.** It looks at what was already spent, then calls. Several
   calls at the same moment can therefore go slightly past a ceiling. Phase 1b replaces this with reservations.
4. **The monthly ceiling is US$45, not your US$40**, and the AI Policy News area has its own default limit of US$60 a
   month, which is larger than the whole budget. These numbers must be lowered and turned into shares of the US$40.
5. **Two "ask a question" features are open to everyone, free, today:** "Ask Intelligence Hub" (`/intelligence-hub/ask/`)
   and the AI answer of the research assistant. Both are only stopped because AI is paused. "Ask Intelligence Hub" is
   even switched on in the AI task list. **Before AI is switched on, both must require a paid subscription** — this
   is the most important fix found.
6. **Every search typed on the Hub's search box would also make a small paid AI call** (an "embedding") once AI is on.
   It must be switched off or limited.
7. **News already works the way 2.0 wants** (five a day, no repeats, sources and checks, editor decides), but its AI
   runs every 20 minutes instead of once a day. A separate "Daily Briefing" is also written by AI every evening; 2.0
   allows only the five articles daily.
8. **Your "Run monthly update" exists and is good, but it never runs AI steps and never starts by itself.** Meanwhile the
   Hub's AI reading of documents would run every 5 minutes, all month, once AI is on. 2.0 wants the opposite: one
   monthly cycle that includes the AI steps, then stops. This is the main automation change.
9. **There are no payments, no subscriptions and no paid plans** in the code today. Reader accounts exist (free, sign-in
   by e-mail link or WhatsApp code). Stripe has to be added in Phase 6.
10. **The US$70 ceiling and the US$40 AI cap do not fit together with the current hosting plan.** The launch checklist
    lists Hetzner (about €5–8), Supabase Pro (US$25), a mailbox and a domain: roughly US$35–40 a month before any AI
    and before your Claude subscription. With US$40 of AI the total is about US$75–80. You need to decide one of: keep
    Supabase on the free plan until there is revenue, run the database on the Hetzner server (already supported), or
    lower the AI share. Your Claude subscription amount is also not recorded anywhere yet.
11. **Naming clash:** three of today's databases are called "…Observatory" (Evaluation & Audit, Accountability &
    Remedy, Governance Implementation). 2.0 adds a new arm called "Observatories" with six different observatories. The
    wording needs your decision before anything is published.
12. **No public address has to disappear.** The five arms can be added as new landing pages; only two addresses need a
    permanent redirect (`/research-assistant/` and `/intelligence-hub/ask/` → the one Ask aipolicy page in Research).

---

## 1. Summary table: requirement → status → evidence → planned phase

Status words are the eight of Part II: **works · partial · missing · needs improvement · reusable · must be developed ·
requires migration · could create expenditure** (several may apply).

### 1.1 Pillars (owner's five-arm structure: Arm 1 = P1, Arm 2 = P2, Arm 3 = P4, Arm 4 = P5, Arm 5 = P6; P3 = search and links; P7 = pricing, account, admin)

| Requirement | Status | Evidence | Phase |
|---|---|---|---|
| P1 Ten databases exist, public, versioned | **works · reusable** | `api/migrations/042_datasets.sql:57` (dataset catalogue `ds_datasets`), shared observatory scaffold `066_observatory_scaffold.sql:33` (`obs_records`), `017_intelligence_hub.sql` (`intel_records`), `035_incident_map.sql:7` (`im_cases`), `034_algorithm_register.sql:59` (`algo_systems`), `145_governance_implementation.sql` (`gov_*`), Bias Registry `013_registry.sql` (encrypted reports, aggregates only) | keep |
| P1 Common record fields (id, title, country, institution, dates, source URL/type, verification, confidence, related, history, last verified, provenance) | **partial · requires migration** | present per family, with different column names (see §7 table); no single view or API exposes them uniformly | 2 |
| P1 Comparisons, timelines, indicators | **partial · reusable** | `api/src/intel/stats.ts:156` `compareCountries`, `:211` `compareProfiles`, `:255` `compareRegions`, `:272` `convergence`, `:303` `trends`, `:342` `calendar`, `:353` `implementationTracker`; routes `api/src/routes/intel.ts:821,895-897`; indicator codebook `145_governance_implementation.sql:3-21` | 3 |
| P1 Governance maturity assessment / benchmark | **missing (framework reusable)** | `gov_scoring_methodologies` exists but is disabled "records only, no scores" (`145_governance_implementation.sql:12`) | 3 (owner decision) |
| P2 Six intelligence observatories | **missing · must be developed** | no tables, pages or collectors; seed sources and data listed in §8 | 3 |
| P3 Source registry | **works · reusable** | `043_source_registry.sql:15` `src_sources`, connector guard refusing paid sources `api/src/modules/connectors/registry.ts:6-9` | 2 |
| P3 Ingestion, extraction | **works (AI part paused)** | crawler and job queue `api/src/intel/runner.ts:25-41`, generic connectors `api/src/modules/connectors/registry.ts`, AI extraction `api/src/intel/process.ts:257` | 4 |
| P3 Entity recognition / resolution | **partial · reusable** | `046_entities.sql:15` (`ent_entities` types CTRY…PUB incl. `MOD`, `SYS`), never auto-merges (`046_entities.sql:5-8`); no public API reads it (`046_entities.sql:13`) | 2 |
| P3 Duplicate detection | **works · reusable** | `095_dedup.sql:1-16` (explained scores, a person decides); news repeats `api/src/news/stages.ts:121-124` | 2 |
| P3 Provenance, temporal data | **works · reusable** | `047_evidence.sql` (`doc_documents`, `doc_versions`, `ev_claims`), `049_record_versions.sql:16` (`rec_versions`, `pub_events`) | 2 |
| P3 Knowledge graph, cross-database links | **partial · reusable** | `175_relationships.sql:1-31` (`rel_types`, `rel_relationships`, unified view `rel_all`), related records `api/src/modules/intelligence/related.ts:50`, Hub graph `api/src/routes/intel.ts:897` | 2 |
| P3 Global search | **partial · reusable · could create expenditure** | one index `061_search_documents.sql:135`; Hub search adds a paid embedding call per query `api/src/intel/search.ts:90-92` | 2 |
| P3 Data quality monitoring | **works** | `054_data_quality.sql:11` (`qa_runs`, `qa_issues`), job `quality-report` `api/src/worker.ts` (JOBS) | keep |
| P3 Evidence classes of Part VIII (verified / official-unverified / secondary / research / AI interpretation / unverified submission) | **partial · requires migration** | verification dimensions `048_verification_dimensions.sql:11-24`; AI outputs kept apart `192_ai_task_registry.sql:10-14`; no single field carrying the six classes | 2 |
| P4 Signals | **partial** | development significance 1–3 (`017_intelligence_hub.sql:444`), news significance scoring (`api/src/news/config.ts:6-11`); no "Signal" object with evidence trail | 3 |
| P4 Early warning, effectiveness, policy–technology gap | **missing** | — | 3 |
| P4 Dashboards, charts, timelines | **partial** | Hub dashboard/map/trends routes `api/src/routes/intel.ts:323,375,895-897`; site `/intelligence-hub/atlas/`, `/compare/`, `/profiles/trends/` | 3 |
| P5 Research Assistant (Ask aipolicy) | **partial · could create expenditure** | guided mode + AI answer built, task off: `api/src/modules/research-assistant/answer.ts:1-12,66-82`; **no sign-in or subscription check on `/answer`** `api/src/routes/research-assistant.ts:158-176` | 1b / 5 |
| P5 Research Lab | **works** | `015_lab.sql`, `051_lab_lifecycle_ethics.sql`, admin `admin/src/pages/lab/*` | keep |
| P5 Scenario Laboratory, decision-support tools | **missing** | report builder (no AI) is the only seed: `api/src/intel/assist.ts:112` `buildReport`, `/v1/intel/reports` `api/src/routes/intel.ts:939` | 5 |
| P6.1 Daily news, five a day | **works · needs improvement** | target 5, max 8 `api/src/news/config.ts:25`; 7-day repeat filter and checks `docs/ARCHITECTURE.md` §4; editor decides; AI cycle every ≤20 min, not daily `api/src/news/jobs.ts:1-9` | 4 |
| P6.2 Monthly newsletter | **works · needs improvement** | template draft after each monthly run, AI path when AI on `api/src/weekly/monthly.ts:1-13`; no automatic sending (owner 25 Nov) | 4 |
| P6.3 Briefings, thematic/annual reports | **partial** | Hub AI briefings `api/src/intel/assist.ts:97`; research library `027_research_library.sql`; no annual report product | 4 |
| P7 Accounts | **partial** | free reader accounts `026_reader_accounts.sql:1-18`, sign-in `api/src/routes/account.ts:78,109,196` | 6 |
| P7 Subscriptions, payments, entitlements, CRM, revenue | **missing** | no payment code anywhere (search for stripe/billing/entitlement found none); minimal tables being added by Phase 1b (`275_entitlements.sql`) | 1b / 6 |
| P7 API access management | **partial · reusable** | `170_api_keys_usage.sql:12-60` (keys, per-key limits, usage per day) | 6 |

### 1.2 Parts IV–VII and IX

| Requirement | Status | Evidence | Phase |
|---|---|---|---|
| IV Mode A daily news | **partial** | job `news` every 10 min `api/src/worker.ts:163-170` | 4 |
| IV Mode B one coordinated monthly cycle | **partial** | owner's run `api/src/jobs/monthly-update.ts:1-17`, never starts itself (`api/src/worker.ts:339-342`), AI steps never run (`monthly-update.ts:484-485`); a second, older monthly concept `hub-monthly` `api/src/intel/monthly.ts:1-21` | 4 |
| IV Mode C on-demand assistant, paid only | **partial · could create expenditure** | see P5 row; plus free public `/v1/intel/ask` `api/src/routes/intel.ts:908-925` | 1b / 5 |
| IV Stage 10 shutdown (nothing continuous) | **missing** | Hub queue job `hub` works AI extraction every 5 min whenever documents wait `api/src/worker.ts:183-186`, not gated by the monthly switch (`COLLECTOR_JOBS` `api/src/worker.ts:415`) | 4 |
| V.1 Shared agent framework, one gateway, one set of keys | **works · reusable** | single provider entry `api/src/ai/llm.ts:129-308`; task registry `192_ai_task_registry.sql:18-33`; prompts versioned `api/src/ai/prompts.ts` | 1b / 4 |
| V.2 Activation defaults (only news + monthly active) | **needs improvement · requires migration** | every seeded task `enabled = true` except `ask_aipolicy` (`192_ai_task_registry.sql:22,101-119`; `221_ai_task_ask_aipolicy.sql:6-9`) | 1b / 4 |
| V.3 Configurable frequency per database/observatory/source/agent with cost approval | **missing** | schedules are code (`api/src/worker.ts:146-160`), except `intel.monthly` and `newsletter.schedule` settings | 4 |
| V.4 Durable queue, idempotency, bounded retries, concurrency limits, logs | **works · reusable** | `055_job_queue.sql`, `defineJob` with `maxAttempts`, `concurrencyKey` `api/src/worker.ts:419-431`; locks `api/src/job-lock.ts`; `job_runs` | keep |
| VI.2 Operational cap US$40 with reservation | **partial · requires migration** | ceilings checked before each call from spent sums, no reservation `api/src/ai/llm.ts:188-200`, `api/src/ai/control.ts:64-70`; default US$45 `control.ts:20` | 1b |
| VI.2 Thresholds 50/70/85/95/100 % | **missing** | — | 1b |
| VI.3 Daily news ceiling | **works · needs improvement** | `budgetGate` `api/src/news/config.ts:69-81`, defaults US$3/day, US$60/month `config.ts:30` (above the cap) | 1b / 4 |
| VI.4 Ask ledger, US$3 per paying user, revenue-backed | **missing** | — (Phase 1b `274`, `275`) | 1b |
| VI.5 Model catalogue, cheapest suitable model, no automatic escalation | **partial** | price table `settings 'ai.prices'` `021_news_v2.sql:271`, start-up list prices hard-coded `api/src/ai/llm.ts:93-96`; per-task model `192_ai_task_registry.sql:24`; provider fallback to Anthropic (default `claude-opus-5-5`, effort `high`) `llm.ts:146-158,276-304` | 1b |
| VI.6 Gateway: entitlement, reservation, reconciliation | **partial** | gate `llm.ts:188-200`; usage log `ai_runs` `006_intelligence.sql:4-16` + `021_news_v2.sql:8-12`; no provider reconciliation | 1b |
| VI.7 Token and request limits configurable | **partial** | per-task output cap `192_ai_task_registry.sql:25`; news generation limits `api/src/news/config.ts:29`; hard-coded elsewhere | 1b |
| VI.8 Abuse prevention | **partial** | rate limits `api/src/ratelimit.ts` (`hit`), Ask 20/visitor/hour + 300/day all visitors `api/src/routes/intel.ts:911-917`; no account-level, idempotency keys only in the job queue | 1b / 5 |
| VI.9 External paid data budget | **works (by refusal) · missing (budget)** | connector refuses non-free sources `api/src/modules/connectors/registry.ts:6-9` | 1b |
| VI.10 Provider-side limits documented | **partial** | `docs/LAUNCH-CHECKLIST.md:311` ("Set a hard monthly limit in your OpenAI account") | 1b |
| VII.1 Global dashboard | **partial** | Today `api/src/admin/today.ts:24`, Platform map, System health (`admin/src/sections.jsx:34-47,193`) | 4 |
| VII.2–7.7 module, database, source, agent, automation, approval centres | **partial** | see §9 | 4 |
| VII.8 Cost Control Centre | **partial** | news costs `api/src/admin/news.ts:629-640`, `admin/src/pages/news/Costs.jsx:9-23`; AI control `admin/src/pages/Automation.jsx:107-141` | 1b |
| VII.9 Granular roles | **partial** | 7 staff roles in a code table `api/src/admin/permissions.ts:1-40`, `090_seven_roles.sql`; no customer roles | 1b / 6 |
| IX Frontend / backend / DB / API layer | **works** | Astro + Preact, Hono, PostgreSQL 17 (`README.md`) | keep |
| IX Authentication | **works** | staff: Argon2id + TOTP + audit (`docs/ARCHITECTURE.md` §10, `044_staff_two_step.sql`); readers: magic link / WhatsApp code, bearer session `api/src/account/downloads.ts:32-44` | keep |
| IX Job scheduler, task queues | **works** | `api/src/worker.ts:504-517` (`tick`), `055_job_queue.sql` | 4 |
| IX Logging, monitoring, audit | **works** | `job_runs`, `ai_runs`, hash-chained audit `045_audit_chain.sql`, `system-health` job, `101_system_health.sql` | keep |
| IX Backup and recovery | **partial** | nightly `pg_dump` on the same server `deploy/docker-compose.yml:47-66`; never restored (`deploy/README.md:167`) | 7 |
| IX Tenant isolation (enterprise) | **missing** | no organisation accounts | 6 |
| IX Payments security | **missing** | no payment provider | 6 |

---

## 2. Every AI provider call

### 2.1 How a call reaches a provider today

- **One file holds the provider SDKs.** `import OpenAI from 'openai'` and `import Anthropic from '@anthropic-ai/sdk'` occur
  only in `api/src/ai/llm.ts:18-19` (search over `api/src`, `api/scripts`, `site/src`, `site/scripts`, `admin/src`). No
  front-end file calls a provider; the site and the admin only call our API.
- **Four entry points**, all behind the same gate (`llm.ts:188-200`): `json()` (`:261`), `raw()` (`:233`), `image()`
  (`:215`), `embed()` (`:203`). The gate checks, in order: `AI_ENABLED` (`:189`), the owner's pause (`:190-191`), the
  model has a price (`:192-193`), the daily ceiling for all AI (`:194`), the monthly ceiling for all AI (`:195`), then the
  task's row in `ai_tasks` (switched off, daily/monthly/call limits) (`:196-198`, `api/src/ai/tasks.ts:126-135`).
- **Clients are created in five places**, all with `createAi()` (so all gated): API `api/src/server.ts:18`, preview
  `api/src/preview.ts:25`, worker `api/src/worker.ts:530`, Hub monthly CLI `api/src/intel/monthly.ts:581`, verification
  CLI `api/src/intel/verify.ts:734`, Lab benchmark CLI `api/src/experiments/arm2-cli.ts:16`.
- **State today:** `AI_START_PAUSED=1` (`api/.env.example`), stored at first start in `settings 'ai.control'`
  (`api/src/ai/control.ts:45-50`). Defaults: daily US$1.50, monthly US$45 (`control.ts:19-20`). Nothing has been spent.

**Conclusion: no path reaches a provider without passing the central gate.** But the gate is not yet the gateway Part
VI asks for:

| Gap in the gate | Evidence | Risk |
|---|---|---|
| Check-then-call, no reservation; spent is summed from `ai_runs` **after** calls finish | `llm.ts:194-195`, `control.ts:64-70` | concurrent calls (worker jobs start in parallel, `worker.ts:511-513`; queue may run on several workers `worker.ts:348`) overshoot the ceilings |
| Control cached 15 s, prices 60 s per process | `control.ts:29`, `llm.ts:169` | a pause takes up to 15 s to bite in each process |
| SDK retries (`maxRetries: 2`) and a 120 s timeout; a timed-out call is logged with 0 tokens / cost null | `llm.ts:141,244,302` | billed-but-unrecorded spend; needs reconciliation with the provider's usage |
| Provider fallback to Anthropic with `claude-opus-5-5`, `effort: 'high'`, `max_tokens` 16 000 default, for any task that does not restrict `providers` | `llm.ts:146-158,266` | an expensive model used automatically after a cheaper one fails — forbidden by Part VI 6.5. Today it is blocked only because no Anthropic key and no price for that model are set (`llm.ts:268-272`); the cost estimate puts it at ~40× the Hub's reading cost (`reports/AI-COST-ESTIMATE-2026-11.md` §4.4, kept outside the repo) |
| Task-level model override applies to OpenAI only; output cap only if set | `llm.ts:264-265` | Anthropic calls ignore the task's model |
| No entitlement check, no per-user allowance, no idempotency key | `llm.ts:188-200` | Ask cannot be restricted at the gateway |
| Start-up list prices hard-coded (dated 18 Nov 2026) | `llm.ts:93-101` | Part VI 6.5 "do not hard-code prices": Phase 1b `276_model_catalogue.sql` moves prices to a table |
| `ai_runs` deleted after 13 months | `api/src/worker.ts:367` | the cost history is also the financial record; see §11 R14 |

### 2.2 Inventory of AI tasks (each `task` id is written to `ai_runs`)

Area gate = a second, area-specific limit applied before the call in addition to the central gate.

| # | Task id | Call site | Triggered by | Schedule today | Model (default) | Token limit | Area gate | Fallback to Anthropic? | Task row / state |
|---|---|---|---|---|---|---|---|---|---|
| 1 | `news.assess` | `api/src/news/assess.ts:76` | worker `news` → queue `news_cycle`; editor "re-assess" `api/src/admin/news.ts:333` | cycle at most every 20 min, job every 10 min (`api/src/news/jobs.ts:1-9`, `worker.ts:163-170`) | `news.models.assess` = `gpt-5-mini` (`news/config.ts:28`) | `1200 + 450 × batch` (batch ≤ 15; ≤ 45 per cycle) (`assess.ts:77`, `config.ts:27`) | `budgetGate` US$3/day, US$60/month, 400 calls/day (`config.ts:30,69-81`) | only if `models.fallback` (default false) | `192:101` enabled · paused |
| 2 | `news.write` | `api/src/news/write.ts:124` | queue `news_write` after selection; editor redraft | per selected story (≤ 5–8 a day, `config.ts:25`) | `gpt-5-mini`; `escalate` null (`write.ts:118`) | `generation.maxOutputTokens` 6000; input cap 12 000 (`config.ts:29`) | `budgetGate` (`write.ts:120`) | same | `192:103` enabled · paused |
| 3 | `news.verify` | `api/src/news/write.ts:151` | after a risky draft (`aiReview: 'risky'`) | per draft | `gpt-5-mini` | 2500 | `budgetGate` (`write.ts:150`) | same | `192:104` enabled · paused |
| 4 | `news.daily` | `api/src/news/daily.ts:22` | worker `news-daily`; admin button `admin/news.ts:128-129` | **daily 19:40 UTC** (`worker.ts:175-178`) | `gpt-5-mini` | 2500 | `budgetGate` (`daily.ts:21`) | same | `192:102` enabled · paused |
| 5 | `news.embed` | `api/src/news/stages.ts:107` | every `news_cycle` (normalise stage) | ≤ every 20 min | `text-embedding-3-small` (`config.ts:157`) | 200 headlines per batch | none | no | `192:106` enabled · paused |
| 6 | `news.image` | `api/src/admin/news.ts:554` | editor request only (`api/src/news/images.ts:9`) | manual | `gpt-image-2` | n/a (US$0.042 per image, `llm.ts:95`) | none | no | `192:105` enabled · paused |
| 7 | `intel.extract` | `api/src/intel/process.ts:257` | queue `process_document`, worked by worker `hub` | **every 5 min whenever documents wait** (`worker.ts:183-186`) | `OPENAI_MODEL` = `gpt-6-luna` (`config.ts:60`) | 12 000 out; input sliced to `MAX_INPUT` | count only: 300 extractions/day (`process.ts:242-250`) | **yes** (no `providers`) | `192:107` enabled · paused |
| 8 | `intel.verify` | `api/src/intel/verify.ts:554` | worker `hub-verify` (admin-started rechecks); Hub monthly run step | every 5 min if a recheck waits | `HUB_VERIFY_MODEL` = `gpt-5-mini` (`verify.ts:40`) | 4000 | US$5 per verification run (`verify.ts:512`) — the Hub monthly run makes one run per country | no (`providers: ['openai']`) | `192:108` enabled · paused |
| 9 | `intel.embed.*` | `api/src/intel/search.ts:30` | queue `embed` after document processing | with `hub` | `text-embedding-3-small` | 6 chunks per record | none | no | `192:112` enabled · paused |
| 10 | `intel.search` | `api/src/intel/search.ts:92` | **any anonymous visitor**: `GET /v1/intel/search` `api/src/routes/intel.ts:899-906` | per search (> 3 characters), cached 60 s | `text-embedding-3-small` | 2000 chars | IP rate limit 120 per 10 min (`intel.ts:902`) | no | `192:109` enabled · paused |
| 11 | `intel.ask` (+ embed `intel.ask`) | `api/src/intel/assist.ts:47`, `search.ts:140` | **any anonymous visitor**: `POST /v1/intel/ask` `api/src/routes/intel.ts:908-925`; site page `/intelligence-hub/ask/` (`site/src/components/hub/Tools.jsx:93`) | per question | `gpt-6-luna` | 3000 | 20 per visitor per hour, 300/day all visitors (`intel.ts:911-917`) | no | **`192:110` enabled** · paused |
| 12 | `intel.briefing.*` | `api/src/intel/assist.ts:97` | queue `briefing` (admin "AI briefings" page) | manual | `gpt-6-luna` | 5000 | none | **yes** | `192:111` enabled · paused |
| 13 | `weekly.select` | `api/src/weekly/select.ts:41` | newsletter draft after a monthly run (AI path only when AI is on) `api/src/weekly/monthly.ts:7-9` | monthly | `newsletter.models.select` = `gpt-5-mini` (`weekly/settings.ts:24`) | `800 + 140 × pool` | `weeklyGate` US$2/edition, US$10/month, 6 calls/edition (`settings.ts:25,47-53`) | if `models.fallback` | `192:113` enabled · paused |
| 14 | `weekly.write` | `api/src/weekly/generate.ts:105` | same | monthly | `gpt-5-mini` | 14 000 (`settings.ts:24`) | `weeklyGate` | same | `192:115` enabled · paused |
| 15 | `weekly.section` | `api/src/weekly/generate.ts:120` | editor "rewrite section" (`api/src/weekly/run.ts:46-47`) | manual | `gpt-5-mini` | 6000 | `weeklyGate` | same | `192:114` enabled · paused |
| 16 | `ask_aipolicy` | `api/src/modules/research-assistant/answer.ts:72` | **any anonymous visitor**: `POST /v1/research-assistant/answer` (`api/src/routes/research-assistant.ts:158-176`) — no sign-in, no subscription | per question | `gpt-6-luna` | 2500 | 10 per visitor per hour (`research-assistant.ts:161`) | **yes** | **`221:6-9` disabled** · paused |
| 17 | `experiments.summary` | `api/src/admin/experiments.ts:724` | staff opening results (admin) | manual | `gpt-6-luna` | 800 | none | **yes** | `192:116` enabled · paused |
| 18 | `experiments.arm2` | `api/src/experiments/arm2.ts:48` (raw) | staff on a study page; CLI `arm2-cli.ts` | manual | models chosen per study (any provider) | 600 + 4000 reasoning headroom (`llm.ts:118,244`) | 432 calls/run; **no money limit** (`maxUsdPerRun: null`, `arm2.ts:17,40-45`) | n/a (raw, one named provider) | `192:117` enabled · paused |
| — | `incidents.draft`, `register.suggest` | not built (no call site) | — | — | — | — | — | — | `192:118-119` enabled, no code |

**Paths that bypass the central gate:** none. **Paths that would let free, anonymous users spend operational money once
AI is switched on:** #10, #11 and #16 (#16 is additionally held by its task row). These must be closed before "switch AI
on" (§11 R1).

**Paths outside Part IV's operating model:** #1–#3 and #5 run all day (Mode A should be one daily run), #4 is a second
daily AI publication, #7–#9 run continuously whenever documents wait (should run only inside Mode B), #12 and #17 can
fall back to an expensive model.

---

## 3. Every external paid or metered service

| Service | Used for | Where configured | Cost basis (from repo docs) | Budget / cap in code | State |
|---|---|---|---|---|---|
| OpenAI API | text, embeddings, images | `OPENAI_*` `api/src/config.ts:157` | per token | central gate + area gates (§2) | key not set; AI paused |
| Anthropic API | fallback model; benchmark | `ANTHROPIC_*` `config.ts:158` | per token | central gate; model unpriced → refused (`llm.ts:268-272`) | key not set |
| Hetzner server | API, worker, Caddy, backup | `deploy/setup.sh`, `deploy/docker-compose.yml` | ~€5–8/month (`docs/LAUNCH-CHECKLIST.md:308`) | none (fixed) | not provisioned |
| Supabase (PostgreSQL) | database | `DATABASE_URL`, `deploy/README.md:1-26` | free, or US$25/month Pro (`LAUNCH-CHECKLIST.md:309`) | none | not provisioned |
| Netlify | website hosting and builds | `netlify.toml`; rebuild hook `SITE_REBUILD_HOOK` `api/src/modules/publishing/rebuild.ts:2,27` | free, 300 build minutes/month, ~5 min per build (`LAUNCH-CHECKLIST.md:310`) | rebuild at most every 6 h (`worker.ts:355`) → up to ~120 builds ≈ 600 min/month | **could create expenditure / builds blocked** (§11 R12) |
| E-mail sending (SMTP) | sign-in links, newsletter, alerts, notices | `SMTP_URL`, `MAIL_FROM` `config.ts:133`; worker jobs `weekly`, `invite`, `reader-alerts` (hourly), `system-health` | "free tier at first … grows with subscribers" (`LAUNCH-CHECKLIST.md:313`) | none (no send cap) | not set: mail is logged, not sent (DECISIONS 18 Nov) |
| Mailbox info@aipolicy.ai | contact | owner | "a few euros a month" (`LAUNCH-CHECKLIST.md:315`) | — | working (DECISIONS 25 Nov) |
| WhatsApp Cloud API (Meta) | reader sign-in codes | `WHATSAPP_*` `config.ts:30,135-140`; `api/src/account/whatsapp.ts` | per message (`LAUNCH-CHECKLIST.md:314`) | rate limits only | off unless `WHATSAPP_ENABLED=1` |
| Cloudflare Turnstile | form CAPTCHA | `CAPTCHA_PROVIDER`, `config.ts:105-111` | free | — | off (`none`) |
| Domain | aipolicy.ai | registrar | yearly | — | active |
| GDELT, OECD.AI / STIP Compass, EUR-Lex, Federal Register, congress.gov, Openverse, IndexNow | data, images, indexing | `api/news-sources.json`, `api/src/intel/oecd.ts`, `api/src/news/images.ts:7` | free public APIs | connector guard: free/public sources only (`connectors/registry.ts:6-9`) | collectors held by "collectors only via monthly update" (default on, `api/src/modules/config/registry.ts:97`) |
| CourtListener, OpenAlex | data | `code-sources.ts:89-90,176-177` | free with account/key | "owner creates key"; not collected | not configured |
| Commercial databases (`int-commercial-*`) | listed for reference | `api/src/modules/datasets/*/sources.ts` | paid | never collected (access `not_collected_paid`) | — |
| Claude subscription (owner) | development | not recorded | owner's plan | Phase 1b `platform_costs` (`277_…sql:4-8`) | **amount unknown** |
| Payments (Stripe) | — | — | per transaction | — | **does not exist** |

Local, no external cost: PDF rendering (Chromium, `PDF_CHROMIUM_PATH`), headless browser for verification
(`worker.ts:198-199`), image processing (`sharp`), web push keys (`VAPID_*`, push not built).

**Budgets that exist for non-AI services: none.** Only AI has ceilings. Part VI 6.9 requires a separate configurable
budget for paid external data; today the connector guard simply refuses every paid source, which is the correct default
and should stay.

---

## 4. Scheduled jobs and the proposed mapping to Modes A / B / C

Source: `JOBS` in `api/src/worker.ts:162-370`; collectors held by the switch "Run collectors only through the monthly
update" (`COLLECTOR_JOBS`, `worker.ts:415-416`, default on). "AI" = can call the gateway.

| Job | Schedule today | AI | Held by monthly switch | Fits 2.0? | Proposed mode |
|---|---|---|---|---|---|
| `news` | every 10 min; cycle ≤ every 20 min | **yes** (#1–3, #5) | no | crawl yes; AI no (continuous) | **A**: crawl stays frequent (free); AI assess/select/write once a day in one "daily edition" window with a daily reservation |
| `news-publish` | every minute | no | no | yes | A (housekeeping) |
| `news-daily` | daily 19:40 | **yes** (#4) | no | no (a second daily AI product) | **manual / inactive by default** (Part III 6.3) or a share of the Mode A budget if the owner keeps it |
| `news-discover` | daily 04:20 | no | no | yes | A |
| `hub` | every 5 min | **yes** (#7, #9) | **no** | **no** | **B**: work `process_document`/`embed` only while a Mode B run is open (or a manual, budget-approved run); crawl jobs may still be worked |
| `hub-schedule`, `hub-recheck`, `hub-oecd`, `hub-discovery`, `law-monitor`, `collect-sources`, `source-discovery`, `enforcement-collect`, `impact-assessments-collect`, `evaluations-collect`, `standards-collect` | 30 min … weekly | no | **yes** | yes (held) | **B** collection stage; keep the switch, later replaced by per-source schedules (WP4.1) |
| `hub-verify` | every 5 min | **yes** (#8) | no | partly (only admin-started) | **B** verification stage, or manual with reservation |
| `hub-monthly` | every minute; starts on `intel.monthly` day | **yes** (verify) | scheduled start yes | duplicates the owner's run | **retire as a separate cycle**; fold its per-country verify into Mode B |
| `register-monthly`, `incidents-monthly` | every minute; on the monthly day | no | scheduled start yes | yes | **B** (already steps of `monthly-update`) |
| `monthly-update` | every minute (advances a run a person started) | **no** (AI steps never run, `monthly-update.ts:484-485`) | — | partly | **B core**: scheduler-started, budget check, AI stages, newsletter, report, shutdown |
| `weekly` (aipolicy Monthly) | every minute | **yes** (#13–15, only with AI on) | no | yes | **B** stage 8 (already triggered by a finished run, `weekly/monthly.ts:3-6`) |
| `invite`, `reader-alerts` (hourly), `pulse` (fortnightly) | as listed | no | no | yes (e-mail cost, see §3) | housekeeping (H) |
| `sources-sync` (hourly), `entities-sync`, `evidence-sync`, `verification-sync`, `versions-sync`, `legal-status-brief`, `search-sync`, `dedup`, `relationships`, `coverage`, `quality-report`, `hub-coverage` (daily), `review-sync` (10 min) | as listed | no | no | yes (no AI, no network) | H; Mode B stage 6–7 also calls them |
| `audit-anchor`, `retention`, `system-health` (15 min), `queue` (1 min), `seo-rebuild` (15 min / hook ≤ 6 h), `indexnow` (30 min) | as listed | no | no | yes; `seo-rebuild` cost risk | H |
| Lab benchmark (`experiments.arm2`), Lab summaries, Hub briefings, news illustrations | manual | **yes** | — | yes if reserved | **manual, operational ledger, needs reservation and (for the benchmark) a money limit** |
| Ask aipolicy / Ask Intelligence Hub / Hub semantic search | per request | **yes** | — | only for paying users | **C** (Ask ledger); Hub semantic search: off for anonymous users |

**Principle for the mapping:** non-AI housekeeping (H) is not "agent activity" and costs only server time on a fixed-price
server; it can keep its schedule. Every job that can call the gateway is assigned to exactly one of A, B, C or manual,
and the gateway refuses a call whose task's mode is not currently open (e.g. a `intel.extract` call outside an open
Mode B run). This needs a `mode` per AI task (migration, WP1-close) and a "cycle open" flag the gateway can read.

---

## 5. Existing budgets, usage logs, switches and ceilings (extend, do not rebuild)

| Control | Where | Value today | Extend how |
|---|---|---|---|
| Server switch `AI_ENABLED` | `config.ts:150`, `llm.ts:189` | on (but paused) | keep |
| Owner pause | `settings 'ai.control'.paused`; `control.ts:28-39`; admin PUT `/admin/api/automation/ai-control` `api/src/admin/automation.ts:62-73` | **paused** (`AI_START_PAUSED=1`) | require Super Administrator + the exact phrase "switch AI on" recorded in the audit log; today any Administrator (`automation:edit`, `permissions.ts:127`) can unpause |
| Daily ceiling, all AI | `ai.control.dailyUsd`, default 1.50 (`control.ts:19`) | 1.50 | becomes a derived "daily pace" of the operational ledger |
| Monthly ceiling, all AI | `ai.control.monthlyUsd`, default 45 (`control.ts:20`) | **45** | **40** for the operational ledger only (Phase 1b); data migration of the stored row; Ask excluded |
| Per-task limits | `ai_tasks` (`192_ai_task_registry.sql:18-33`), history `ai_task_history`, admin `api/src/admin/ai-tasks.ts:46` | none set | add `mode`, ledger, default-off for new agents |
| News budget | `settings 'news.budget'` (`news/config.ts:30`) | 3/day, **60/month**, 400 calls | turn into a share of the 40 (proposal: ~US$20/month, ~0.70/day) |
| Newsletter budget | `settings 'newsletter.budget'` (`weekly/settings.ts:25`) | 2/edition, 10/month | share of the 40 (proposal: US$1/edition) |
| Hub extraction count | `settings 'intel.limits'.extractionsPerDay` (`process.ts:242-243`) | 300/day | becomes a per-cycle document limit in Mode B |
| Hub verification money | `HUB_VERIFY_AI_BUDGET_USD` (`verify.ts:512`) | 5 per run (per country in the Hub monthly run) | one Mode B reservation for the verification stage |
| Ask per day | `ai.control.askPerDay` / `INTEL_ASK_DAILY_MAX` (`intel.ts:916`) | 300 | replaced by entitlement + US$3/user + revenue allocation |
| Lab benchmark | `arm2Settings` (`arm2.ts:17-20`) | 432 calls, no money limit | add a money limit and a reservation |
| Prices | `settings 'ai.prices'` (`021_news_v2.sql:271`), `ensureAiPrices` (`llm.ts:97-101`) | Aug 2025 list + two 18 Nov 2026 prices | model catalogue (Phase 1b `276`) |
| Usage log | `ai_runs` (task, provider, model, ok, error, tokens, cached, cost, ref, prompt version) `006`/`021` | — | add ledger, reservation id, cycle id, user (Ask) |
| AI outputs kept apart | `ai_operations` (`192_ai_task_registry.sql:47-66`), append-only guards | — | output history of each agent (VII 7.5) |
| Cost views | news costs `admin/news.ts:629-640`; automation "spent today/month" `automation.ts:56-58`; Hub monthly run AI summary `intel/monthly.ts:334-391` | — | Cost Control Centre (Phase 1b) reads the ledgers |
| Job pause | `settings 'jobs.paused'` (`worker.ts:480-482`), admin `automation.ts:76-` | none paused | keep |
| Collectors only via monthly update | `automation.collectors_only_via_monthly_update` (`config/registry.ts:97`) | **on** | keep until per-source schedules exist |

Two independent sub-gates (news `budgetGate`, newsletter `weeklyGate`) and one count-gate (Hub extraction) sit in front of
the central gate. They should become **allocations inside the operational ledger** (one reservation call), not separate
spend calculations, so that the totals can never disagree.

---

## 6. Accounts, roles, entitlements, subscriptions, payments

**What exists**

- **Reader accounts (free):** `reader_users` with keyed e-mail hash and encrypted address (`026_reader_accounts.sql:9-18`),
  optional phone (`040_reader_phone.sql`), sign-in by e-mail link or WhatsApp code (`api/src/routes/account.ts:78,109,196,205`),
  bearer sessions (`api/src/account/downloads.ts:32-44`), saved items, follows and alert e-mails, downloads, saved
  research sessions (`220_research_assistant.sql:23-31`). Account deletion cascades every row (`026:1-7`).
- **Staff:** 7 roles in a code table (`api/src/admin/permissions.ts:24-40`, `090_seven_roles.sql`), deny-by-default route
  guard (`permissions.ts:6-11`), 2FA, audit chain. Phase 1b adds `finance_admin` (`278_finance_administrator.sql`).
- **Public API keys:** issued by staff, hashed, per-key limits, revocation, daily usage by route (`170_api_keys_usage.sql`).
- **Newsletter subscriptions:** double opt-in, one-click unsubscribe (`api/src/routes/subscriptions.ts`) — these are e-mail
  subscriptions, not paid ones.

**What is missing for paid-only Ask aipolicy and commercialisation**

| Needed | Status |
|---|---|
| Plans/products, prices, subscription lifecycle (trial, upgrade, downgrade, renewal, cancel, expiry, past-due, refund, suspension, reactivation) | missing; Phase 1b adds minimal `account_subscriptions`, `subscription_payments` (`275_entitlements.sql:12,28`) |
| Server-side entitlement check on every Ask route | missing (`research-assistant.ts:158-176` and `intel.ts:908-925` accept anonymous calls) |
| Payment provider (Stripe Checkout/Billing, webhooks with signature verification and idempotency, invoices, receipts, refunds) | missing |
| Institutional/enterprise accounts (organisation, seats, invoice payment, tenant isolation) | missing |
| Customer roles (Professional Subscriber, Researcher, Institutional/Enterprise Administrator, Public User) | missing — these belong to reader accounts and organisations, not to `staff_users` |
| Account-sharing controls (concurrent sessions per paid account) | missing (sessions are unlimited) |
| Retention of billing records after account deletion | **conflict**: `ON DELETE CASCADE` on reader data; billing records need a separate, non-cascading ledger keyed by a pseudonymous customer id |
| Revenue analytics (MRR, ARR, churn; actual vs contracted vs invoiced vs projected) | missing |
| Data licensing terms per customer | missing; dataset licence exists (`065_dataset_licence.sql`, CC BY 4.0 decision of 18 Nov) |
| Pricing, subscribe, account-billing pages | missing (no `/pricing/` page; `site/src/pages/account.astro` has no billing) |

Standing rule to respect: CLAUDE.md rule 4 still says Hub **real-time alerts** "must not be sold as part of a
subscription". The product catalogue must exclude them until the owner changes that rule.

---

## 7. The ten databases against the Pillar 1 common record

Record counts are **not** given here (no live database; Part II forbids hard-coding). The published sets of 24 Nov 2026
are recorded in `DECISIONS.md` ("Initial collections published"); read live counts from `GET /v1/datasets`.

| # | Database (`ds_datasets.id`) | Storage | Public id | Shared layers it already uses |
|---|---|---|---|---|
| 1 | AI Incident Map (`incident-map`) | `im_cases` + `im_sources`, `im_history`, `im_timeline`, `im_corrections` | `IM-` + 6 hex (`035:7`) | versions, verification dims, search, relationships, dedup |
| 2 | Bias Registry (`bias-registry`) | `reports` (encrypted), aggregates only | reference id, never public | **must stay outside** the graph, search and Ask (privacy; `061:13-16`) |
| 3 | Law & Standards (`law-and-standards`) | `intel_records`, `intel_institutions`, `intel_evidence`, `intel_documents`, `intel_relationships`, `intel_record_versions`, `intel_developments` | uuid + `public_key` (`240_seo_public_keys.sql:10-11`) | all |
| 4 | Algorithm Register (`algorithm-register`) | `algo_systems` (+ snapshots, canonical systems) | `AR-` + 10 hex, stable across snapshots (`034:59`) | versions, verification dims, search, relationships (SAME_SYSTEM), dedup |
| 5 | Impact Assessments (`impact-assessments`) | `obs_records` + `ia_assessments` | `IA-…` | obs scaffold (sources, events, links, history, public changes) |
| 7 | Evaluation & Audit (`evaluations`) | `obs_records` + `evo_evaluations` | `EV-…` | obs scaffold |
| 8 | Enforcement & Litigation (`enforcement`) | `obs_records` + `enf_actions` | `EN-…` | obs scaffold |
| 9 | Accountability & Remedy (`accountability`) | `obs_records` + `acc_mechanisms` | `AM-…` | obs scaffold |
| 10 | Governance Implementation (`governance-implementation`) | `gov_indicators`, `gov_observations` (+ versions, approvals) | indicator/observation ids | own codebook; public view `gov_public_observations` (`145:13`) |
| 11 | Standards Implementation (`standards-implementation`) | `obs_records` + `std_standards`, `std_adoptions` | `ST-…` | obs scaffold |

(Number 6 was the Procurement database, retired and dropped: `256_procurement_removed.sql`, `273_procurement_tables_dropped.sql`.)

**Common fields — where each family keeps them today**

| Pillar 1 field | `intel_records` (`017`) | `im_cases` (`035`) | `algo_systems` (`034`, `193`) | `obs_records` (`066:33-87`) | Gap |
|---|---|---|---|---|---|
| Unique id | `id`, `public_key` | `id`, `key` | `id` | `id`, `key` | none — keep all ids |
| Title, description | `title`, `original_title`, `summary` | `title`, `summary` | `name_en`, `name_original`, `description_original` | `title`, `summary` | naming only |
| Country, jurisdiction | `country` (+ EU groups) | `country`, `other_countries`, `place` | `jurisdiction`, `subnational_unit` | `country`, `other_countries`, `jurisdiction` | register uses `jurisdiction` for the country |
| Responsible institution | `institution_id` → `intel_institutions` | `deployer` (text) | `public_body` (text) | dataset table (text) | link to `ent_entities` (AUTH/INST) |
| Relevant organisation | `regulated_entities` (text), `ent_mentions` | `developer`, `deployer` | `developer` | dataset table | via `ent_mentions` |
| Publication date | `published_on` | `date_start`/`date_key` | `start_date` | `date_key` | semantics differ per database |
| Adoption / implementation date | `adopted_on`, `in_force_on`, `applicable_on` | — | `start_date` | dataset table | partial |
| Source URL | `official_url`, `intel_evidence.url` | `status_source_url`, `im_sources` | `entry_url` | `obs_sources.url` | ok |
| Source type | `intel_documents.doc_class`, grade | `im_sources` | `src_category` | `obs_sources.source_type`, `role` | no shared vocabulary → map to `src_sources.category` + authority tier |
| Verification status | `state`, `verification` | `legal_status`, review state | `src_status` (as published by register) | `state`, `approval_checklist` | `ev_verification` dims for intel/im/algo (`048:11-24`); obs types added by `066` |
| Confidence / evidence quality | `confidence`, `evidence_grade` | `evidence_grade`, `collector_confidence` | — | per dataset | missing for the Register; no Part VIII evidence class |
| Related records | `intel_relationships` | `related`, `obs_links` | `dd_links` | `obs_links` | unified in `rel_all` (`175:23-31`) |
| Historical changes | `intel_record_versions` | `im_history`, `im_changes` | `algo_changes` | `obs_history`, `obs_changes` | unified in `rec_versions` (`049:16`) |
| Last verification date | `last_verified_at` | `status_as_of` | `last_seen`, `retrieved_at` | `last_checked_at`, `next_review_at` | naming only |
| Provenance | `origin`, `intel_evidence`, documents | `collector`, `im_sources` | `source_id`, `source_record_id`, `content_hash` | `origin`, `origin_ref`, `created_by_kind` | unified documents/claims in `047` |

**Reuse for the shared metadata layer and knowledge graph (Phase 2):**

- A read-only SQL view `ke_records` over the five families, exposing the common fields with one vocabulary (no copy of
  data, no change to the authoritative tables) — the same pattern already used by `search_source` (`061`), `rel_all`
  (`175`) and `pub_states` (`049`).
- `ent_entities` already has types for countries, jurisdictions, authorities, departments, institutions, organisations,
  companies, AI systems, AI **models** (`MOD`), laws, standards, cases and publications (`046:16`). The graph needs
  added types for **risks, technologies, researchers/persons and policies** (CHECK list → table, like `rel_types`).
- `rel_types` is a table on purpose ("a later type is one INSERT", `175:9-10`): add `DEVELOPED_BY`, `RELEASED`,
  `EVALUATED_BY`, `ADDRESSES_RISK`, `CITES`, `IMPLEMENTS`.
- `search_documents` (`061`) already indexes the public records of every family; add news, newsletter editions and the
  new observatory items where not yet present, and expose entity/relationship facets.
- Firewall/privacy constraints carry over: no Bias Registry content, no internal notes (`061:13-16`), and Advisory never
  appears in research-side graph views.

---

## 8. Observatories (Pillar 2): what can seed each of the six

All six should be **topic lenses over the shared Knowledge Engine**, not new silos: their content is (a) existing
records, news and entities tagged with the observatory's topics, plus (b) two record types no database holds today —
**AI models** and **research publications** — stored on the existing `obs_records` scaffold as two new datasets (so they
inherit provenance, review-before-publication, versions, search, dedup and relationships).

| Observatory | Existing data that seeds it | Sources already in the registry (free/official) | Missing |
|---|---|---|---|
| 2.1 Frontier AI & models | news category `technology` (`021_news_v2.sql:26`); entities `MOD`, `SYS`, `CO`; Evaluations records (AISI, NIST) | 18 AI-company newsrooms incl. OpenAI, Anthropic, Google DeepMind, Meta, Microsoft, NVIDIA, Mistral, Aleph Alpha, Qwen, DeepSeek, Hugging Face (`api/news-sources.json`, category `company`); Epoch AI (`research`) | a model record type (developer, release date, modality, openness, documented benchmarks with source); benchmark sources to be licence-checked before use |
| 2.2 Safety & alignment | news category `safety` (`021:30`); Evaluations dataset (`gb-aisi-evaluations`, `us-nist-caissi-evaluations`, `sg-aiverify-foundation`, `api/src/modules/datasets/evaluations/sources.ts`); Standards Implementation (`us-nist-ai-rmf`) | research/civil-society feeds: GovAI, FLI, CSET, Partnership on AI, Stanford HAI, Ada Lovelace (`news-sources.json`); arXiv API (CC0 metadata, registered as manual `code-sources.ts:172-173`) | research-publication records; safety-framework records |
| 2.3 Risk intelligence | **Incident Map** (`im_cases`), Enforcement, Accountability, Bias Registry aggregates only; news `safety` | AI Incident Database feed (`aiid`, civil society), regulators (25) and DPAs | a risk taxonomy (documented event / potential risk / speculative scenario — Part III 2.3); cyber and bio sources (none today) |
| 2.4 Geopolitics & strategy | Law & Standards `policy` kind (national strategies), `agreement` kind, institutions, developments, OECD.AI/STIP import (`api/src/intel/oecd.ts`); news `politics` (`021:25`) | 30 government, 8 multilateral, 2 parliament sources (`news-sources.json`); Federal Register and congress.gov searches; EUR-Lex | export-control and compute-policy sources; investment data (no free official source chosen yet) |
| 2.5 Socioeconomic impact | Algorithm Register (public-sector and welfare uses), Impact Assessments, Governance Implementation indicators; news `society`, `business` (`021:28-29`) | Brookings, Data & Society, Research ICT Africa, OECD (`news-sources.json`) | labour/productivity statistics sources (official statistics offices: to be added as free sources) |
| 2.6 Research intelligence | Research library outputs (`027_research_library.sql`, `161_research_output_links.sql`); entity type `PUB`; news `research` (`021:27`) | arXiv API (manual), OpenAlex API (free key needed, `code-sources.ts:176-177`), 9 research-institute feeds | publication records with bibliographic metadata (DOI, authors, venue), institution profiles |

All sources above are the registry's own entries; any new source must go through the existing suggestion → review
→ registration flow (`085_source_suggestions.sql`, `source-discovery` job) and the free-source guard.

---

## 9. Admin panel mapped to Part VII

Menu: `admin/src/sections.jsx:1-15` (Today, Everything to review, Platform map; arms; Settings).

| Part VII area | Existing pages / API | Status | Gap |
|---|---|---|---|
| 7.1 Global dashboard | Today (`api/src/admin/today.ts:24`), Platform map, System health (`admin/src/pages/core/Health.jsx`), Dashboard | partial | pillar statuses, last/next full update, ledgers, revenue, provider status in one screen |
| 7.2 Module management | Configuration centre (`091_config_centre.sql`, `admin/src/pages/Config.jsx`), page switches (e.g. `research_assistant.page`, `220:39`), per-database "Fields & visibility" | partial | module on/off per pillar, module costs, dependencies |
| 7.3 Database management | Database workspace with the same tabs for every database (Overview · Approvals · Updates · Rejected · Records · Sources · Fields · Texts · Downloads) `admin/src/pages/core/DatabaseWorkspace.jsx`, record info, versions, duplicates, entities, evidence, snapshots | **works** | schema inspection, bulk import with dry run |
| 7.4 Source management | Sources, Source health, Suggestions (`admin/src/pages/core/Sources.jsx`, `SourceHealth.jsx`, `Suggestions.jsx`), news sources | works | per-source schedule, next collection, cost |
| 7.5 Agent management | AI tasks (`api/src/admin/ai-tasks.ts`), prompt versions (`api/src/ai/prompts.ts`, `admin/src/pages/news/Prompts.jsx`), AI operations (`api/src/ai/operations.ts`) | partial | purpose, module, mode, schedule, success rate, output history per agent; new agents default off |
| 7.6 Automation Centre | AI & automation (`admin/src/pages/Automation.jsx`), Jobs / queue / dead letter (`admin/src/pages/core/Jobs.jsx`), Monthly update (`admin/src/pages/core/MonthlyUpdate.jsx`) | partial | Mode A/B/C view, cost estimates per run, budget checks, schedule configuration with approval |
| 7.7 Update Approval Centre | Approvals per run and database / item (`258_monthly_dataset_approvals.sql`, `264_owner_item_approvals.sql`), Everything to review (`053_review_tasks.sql`), held list | partial | batch view with sources, confidence summary, warnings, estimated vs actual cost, re-run failed tasks |
| 7.8 Cost Control Centre | AI control (`Automation.jsx:107-141`), News costs (`admin/src/pages/news/Costs.jsx`), prices | partial | three ledgers (operational, Ask, platform), thresholds, forecasts, CSV — Phase 1b |
| 7.9 Users and permissions | Team & roles (`permissions.ts`, `admin/src/pages/Team.jsx`), Reader accounts (`admin/src/pages/Readers.jsx`) | partial | customer roles, organisations, Finance Administrator (Phase 1b `278`) |

---

## 10. Public site mapped to the five arms; URL moves and redirects

Today: top menu Home · aipolicy (four arms: Bias Registry, Research, Intelligence Hub, Advisory) · About · Contact, plus
"AI Policy News" button (`site/src/content/navigation.json`); app tabs Home · AI Bias · AI News · AI Hub · More
(`site/src/content/app.json`, `site/src/components/AppTabBar.astro:28-52`). 126 pages under `site/src/pages/`.

**Recommendation: add arm landing pages; move as few addresses as possible.** Record pages are built statically with
SEO redirects from live query addresses (`site/scripts/seo-redirects.mjs:7-15`), indexed in `search_documents.url_path`,
linked from newsletter archives and saved by readers; moving them gains nothing.

| Arm | Landing page | Existing pages it groups (unchanged addresses) |
|---|---|---|
| 1 Databases | **new `/databases/`** (two groups) | AI Bias group: `/registry/` (stays the AI Bias group page), `/registry/incident-map/…`, `/evaluations/…`, `/accountability/…`, Bias Registry and "Report AI bias" (`/report-bias/`). Intelligence Hub group: `/intelligence-hub/` (stays the Hub group page), `/intelligence-hub/law-and-standards/`, `/intelligence-hub/algorithm-register/…`, `/enforcement/…`, `/impact-assessments/…`, `/standards-implementation/…`, `/governance-implementation/…` |
| 2 Observatories | **new `/observatories/`** + six `/observatories/<slug>/` | none today |
| 3 Analysis | **new `/analysis/`** | `/intelligence-hub/compare/`, `/intelligence-hub/profiles/compare/`, `/intelligence-hub/profiles/trends/`, `/intelligence-hub/atlas/`, `/intelligence-hub/coverage/`, `/intelligence-hub/implementation/`, `/intelligence-hub/calendar/` (linked, not moved) |
| 4 Research | `/research/` (exists) | Ask aipolicy at **new `/research/ask/`**; `/experiments/` (Research Lab), `/research/library/` |
| 5 News & Publications | **new `/publications/`** (or the owner's chosen address) | `/news/` (daily), `/newsletter/` (Monthly, archive, sign-up), `/research/library/`, `/intelligence-hub/reports/` |
| outside the arms | — | `/advisory/` (aipolicy menu + footer), `/services/` (becomes the five-arm overview; content change needs approval), `/search/` (Pillar 3), pricing/account (Pillar 7) |

**Addresses that move (301, one hop, added to `SHORT_ADDRESSES` in `site/scripts/seo-redirects.mjs:27-39`):**

| From | To | Why |
|---|---|---|
| `/research-assistant/` | `/research/ask/` | Ask aipolicy lives in Research (owner, 30 Nov) |
| `/intelligence-hub/ask/` | `/research/ask/` | one paid chat; the free Hub Ask is retired |

Optional, only if the owner wants Analysis pages under `/analysis/…`: the seven Hub analysis addresses above, each one
301 hop. Existing redirects (`/ai-bias/`, `/ai-regulation/`, `/ai-incidents/`, `/countries/*`, `/procurement/*`,
`/newsroom/`, `/intelligence-hub/sectors/`) stay and must not be chained (`seo-check.mjs` fails on chains).

**API:** `POST /v1/intel/ask` should answer `403 subscription_required` (documented in OpenAPI) rather than silently
redirecting; `/v1/research-assistant/answer` becomes the one Ask endpoint.

**App tabs (proposal for the owner):** Home · Databases · News (centre) · Research · More (Observatories, Analysis,
Advisory, account).

All new menu labels and page texts are **collected for the owner's approval** (CLAUDE.md working rule; DECISIONS 30 Nov).

---

## 11. Risks and contradictions, with a recommendation each

| # | Risk / contradiction | Recommendation |
|---|---|---|
| R1 | **Free, anonymous AI paths**: `/v1/intel/ask` (task `intel.ask` enabled, `192:110`), `/v1/research-assistant/answer` (no sign-in, `research-assistant.ts:158-176`), `/v1/intel/search` embeddings (`search.ts:90-92`). Violates "Ask paid only" the moment AI is switched on | Before "switch AI on": disable `intel.ask` and `intel.search` task rows (migration 268), require reader session + entitlement + Ask-ledger reservation on `/answer`, make `/v1/intel/ask` return 403. Keyword search stays free |
| R2 | Gate is check-then-call; concurrency overshoot | Phase 1b atomic reservations (`274`); test on real PostgreSQL (`npm run test:pg`) with parallel requests |
| R3 | Automatic provider fallback to an expensive model | Remove fallback for every task (Part VI 6.5): record failure, deterministic alternative, bounded retry, admin review |
| R4 | Monthly ceiling 45 vs owner's 40; news 60/month and newsletter 10/month sub-budgets exceed or ignore the cap | One operational ledger of US$40; area budgets become allocations inside it (proposal: news 20, monthly cycle 14, newsletter 1, manual/Lab 3, reserve 2) — owner to confirm |
| R5 | **US$70 base ceiling cannot hold**: Hetzner ~€5–8 + Supabase Pro US$25 + mailbox + domain ≈ US$35–40, + US$40 AI = US$75–80, + Claude subscription (unknown) | Owner decision: (a) Supabase free plan until revenue (keep own nightly backup, add an off-server copy), (b) database on the Hetzner server (`deploy/README.md:217-219`), or (c) lower the AI share. Record the Claude subscription allocation in `platform_costs` |
| R6 | Owner says "Claude token usage"; the code's primary provider is OpenAI (`gpt-6-luna`, `gpt-5-mini`), Anthropic only a fallback | Ask the owner which provider he expects; the model catalogue allows either; prices must be entered from the provider's page, not from memory |
| R7 | Hub AI extraction runs every 5 min all month once AI is on; monthly run never runs AI | Mode B: AI stages only inside an open cycle; `hub` job works AI types only with an open cycle reservation |
| R8 | Two monthly concepts (`hub-monthly` and `monthly-update`) | Retire `hub-monthly`'s scheduled start; keep its archive/workbook code as a stage of `monthly-update` |
| R9 | Spec: "automated publication for approved low-risk content", "newsletter auto-publish if enabled", "insert or update valid information in existing databases" vs standing rule "people decide" (ARCHITECTURE.md ground rule; DECISIONS 24–25 Nov: owner approves each database per run; no automatic sending) | Keep the owner's decisions: news `autopublish.enabled` stays false (`news/config.ts:31`), newsletter never sent without approval, monthly items need the owner's approval (`258`, `264`). Any change only by an explicit owner decision recorded in DECISIONS.md |
| R10 | Naming clash: three Pillar 1 databases are called "Observatory"; Pillar 2 introduces "Observatories" | Owner decision on wording; internally keep `obs_*` names (not public) and call the new layer "intelligence observatories" in code (`ke_lenses` / `observatory2`) to avoid confusion |
| R11 | "Country rankings where justified" (Part III 4.6) vs the platform's "never rankings" (`api/src/routes/research-assistant.ts:5-6`; `145:3` "NOT a ranking") and Part VIII "avoid unsupported rankings" | Benchmark as transparent profiles and dimension scores only after a researcher approves a methodology in `gov_scoring_methodologies`; no league table without owner approval |
| R12 | Netlify rebuild every ≤ 6 h may exceed 300 free build minutes | Cap rebuilds at one a day plus one after each monthly cycle (setting), or measure build time first |
| R13 | E-mail and WhatsApp have no budget or send cap | Add them to the platform cost ledger with a monthly message cap; keep WhatsApp off by default |
| R14 | `ai_runs` deleted after 13 months (`worker.ts:367`); reader deletion cascades | Keep cost and revenue ledgers in separate tables with their own retention (bookkeeping rules commonly require multi-year retention — confirm the period with the accountant); pseudonymous customer id survives account deletion |
| R15 | CLAUDE.md rule 4: Hub real-time alerts may not be sold in a subscription | Exclude alerts from every plan until the owner changes the rule |
| R16 | Documentation drift: `docs/ARCHITECTURE.md` §4 says an illustration is generated automatically (code: never, `news/images.ts:9`); `routes/research-assistant.ts:2` and `220:2` say "never part of a subscription"; `192:110` labels `intel.ask` "Ask aipolicy (in build)"; `LAUNCH-CHECKLIST.md:142,311` show the US$60 news budget | Correct in the Phase 1b/5 changes (docs only, no site copy) |
| R17 | Any Administrator can unpause AI (`permissions.ts:127`) while the owner requires his own explicit "switch AI on" | Super Administrator only, typed confirmation, audit entry; Phase 1b |
| R18 | Lab benchmark has no money limit (`arm2.ts:17`) | Default money limit and a reservation per run |
| R19 | Backups stay on the same server; restore never rehearsed (`deploy/README.md:167`) | Off-server copy and a restore rehearsal before any migration of Phase 2+ on production data |
| R20 | Parallel work on shared files (`api/src/worker.ts`, `api/src/app.ts`, `api/src/config.ts`, `api/src/admin/permissions.ts`, `admin/src/sections.jsx`, `admin/src/main.jsx`, `api/src/modules/sources/code-sources.ts`, `site/src/content/navigation.json`, `docs/architecture/DECISIONS.md`) | One owner per shared file per phase (§12); others hand over a small patch |

---

## 12. Build plan for Phases 2–7

### 12.1 Migration-number reservations

Migrations are applied in file-name order, any not yet applied (`api/src/migrate.ts:28-38`), so a gap number may be used
only by a migration that does **not** depend on a later-numbered one.

| Numbers | Owner | Use |
|---|---|---|
| 274–278 | Phase 1b (already in the tree) | ledgers, entitlements, model catalogue, limits/platform costs, Finance Administrator |
| 279–285 | **reserved for Phase 1b follow-ups** | thresholds, reconciliation, Ask reservations, anything Phase 1b still needs |
| 268 | WP1-close | `ai_tasks.mode` column (A/B/C/manual) + switch off `intel.ask`, `intel.search`, `news.daily`, `incidents.draft`, `register.suggest`; depends only on `192`, `221` |
| 270 | WP2.3 | search index: extra document types (news, editions, observatory items); depends on `061`, `066` |
| 271 | WP4.3 | news settings rows: daily window, allocation inside the US$40; depends on `021` |
| 272 | WP4.2 | settings `automation.monthly_cycle` (day, hour, enabled) |
| 286–289 | Phase 2 | knowledge view and evidence classes (286), entity/relationship types (287), graph read API support (288), dedup/provenance extensions (289) |
| 290–294 | Phase 3 | observatory lenses + topics (290), AI-model dataset (291), research-publication dataset (292), signals and early-warning tables (293), benchmark methodology activation fields (294) |
| 295–298 | Phase 4 | automation schedules + change approvals (295), cycle runs/reservations link (296), agent fields (297), update-approval batches (298) |
| 299–300 | Phase 5 | Ask conversations (subscriber-owned, deletable) (299), Ask usage per user (300) |
| 301–306 | Phase 6 | products/prices (301), Stripe customers and webhook events (302), invoices/refunds (303), organisations/seats (304), licences (305), revenue snapshots (306) |
| 307–309 | Phase 7 / spare | test fixtures, release flags |

### 12.2 Work packages

Four lanes, so that 3–4 engineers work in parallel: **A** data & knowledge, **B** automation & commerce backend,
**C** admin & site, **D** news, Ask & analysis. "Owns" means only that lane edits those paths in that phase.

**Phase 1 close-out (before "switch AI on"; with or after Phase 1b)**

| WP | Owns | Work | Depends | Tests |
|---|---|---|---|---|
| WP1-close | `api/migrations/268_*`, `api/src/routes/research-assistant.ts`, the `/ask` and `/search` handlers in `api/src/routes/intel.ts` | close R1; AI task modes; admin unpause = Super Administrator + phrase | Phase 1b gateway (`api/src/ai/**`) | API tests: anonymous/free/expired/paid against `/answer`, `/v1/intel/ask`, `/v1/intel/search` make zero provider calls (fake AI counts calls) |

**Phase 2 — Knowledge Engine**

| WP | Lane | Owns | Work | Depends | Tests |
|---|---|---|---|---|---|
| WP2.1 Common record view | A | `api/migrations/286_*`, new `api/src/modules/knowledge/**`, new `api/src/routes/records.ts` | `ke_records` view with Pillar 1 fields; Part VIII evidence class per record; `GET /v1/records/:dataset/:id/meta` | — | reconciliation test: view rows = public rows per dataset; no Bias Registry row |
| WP2.2 Entities and graph | B | `api/migrations/287_*`, `288_*`, `api/src/modules/entities/**`, `api/src/modules/relationships/**`, new `api/src/routes/graph.ts` | new entity and relation types; public graph read (confirmed links only) | WP2.1 | person-confirmation constraint tests; graph never returns proposed links |
| WP2.3 Global search | C | `api/migrations/270_*`, `api/src/modules/search/**`, `api/src/routes/search.ts`, `site/src/components/search/**`, `site/src/pages/search.astro` | one search over all public types with facets; no AI | — | search reconciliation (`search-sync`), site build checks |
| WP2.4 Provenance & dedup | D | `api/migrations/289_*`, `api/src/modules/evidence/**`, `api/src/modules/dedup/**` | evidence classes in `ev_claims`; dedup across new types | WP2.1 | dedup never merges automatically |

**Phase 3 — Pillars and observatories**

| WP | Lane | Owns | Work | Depends | Tests |
|---|---|---|---|---|---|
| WP3.1 Observatory layer | A | `api/migrations/290_*`–`292_*`, new `api/src/modules/lenses/**`, new `api/src/routes/observatories.ts` | six lenses (topic rules over records/news/entities), AI-model and research-publication datasets on `obs_records` | WP2.1, WP2.2 | publication-by-a-person constraint on new datasets; lens counts reconcile |
| WP3.2 Sources for the observatories | B | `api/src/modules/sources/code-sources.ts` (sole owner this phase), `api/src/modules/datasets/*/sources.ts` | add free/official sources, disabled, monthly; licence notes | WP3.1 | connector guard tests (paid refused) |
| WP3.3 Analysis engine | D | `api/migrations/293_*`, `294_*`, new `api/src/modules/analysis/**`, new `api/src/routes/analysis.ts` | Signals with evidence trail, rule-based early warning, policy–technology gap view, benchmark only via an approved methodology | WP2.1, WP3.1 | reproducibility: same data → same output; every signal has ≥ 1 source |
| WP3.4 Five arms (site) | C | `site/src/content/navigation.json`, `site/src/content/app.json`, new `site/src/pages/{databases,observatories,analysis,publications}/**`, `site/src/pages/research/ask.astro`, `site/scripts/seo-redirects.mjs` | landing pages, redirects, app tabs; **wording pack for the owner** | WP3.1 (data), owner approval before deploy | `seo-check` (no chains, targets exist), `check-no-internal`, app build |

**Phase 4 — Automation and monthly cycle**

| WP | Lane | Owns | Work | Depends | Tests |
|---|---|---|---|---|---|
| WP4.1 Modes & schedules | B | `api/src/worker.ts` (sole owner), `api/migrations/295_*`, new `api/src/modules/automation/**` | mode per job and task; per database/observatory/source/agent schedule; change approval with cost estimate, blocked when over budget | Phase 1b ledgers | scheduler tests: frequency increase needs confirmation; unaffordable change refused |
| WP4.2 Mode B cycle | A | `api/src/jobs/monthly-update*.ts`, `api/src/intel/monthly.ts`, `api/src/intel/runner.ts`, `api/src/weekly/monthly.ts`, `api/migrations/272_*`, `296_*` | scheduler start, budget pre-check, AI stages with one cycle reservation, knowledge and analysis refresh, newsletter, cost report, shutdown and release | WP4.1, Phase 1b | full cycle on PGlite with fake AI: AI calls only while open, none after; reservations released |
| WP4.3 Mode A daily news | D | `api/src/news/**`, `api/migrations/271_*`, `admin/src/pages/news/**` | one daily AI window; fewer-than-five recorded with reason; `news-daily` off by default | WP4.1 | budget exhaustion → fewer articles, never more spend; no duplicate story across days |
| WP4.4 Agent and approval centres | C | new `api/src/admin/agents.ts`, new `api/src/admin/update-approvals.ts`, `api/migrations/297_*`, `298_*`, new `admin/src/pages/agents/**`, `admin/src/pages/approvals/**`, `admin/src/sections.jsx` (sole owner), `api/src/admin/permissions.ts` route rows | agent pages (status, model, prompt version, cost, success rate, outputs); batch approval view | WP4.1, WP4.2 | `admin-routes.test.ts` route inventory; admin click-through on demo build |

**Phase 5 — Ask aipolicy (paid)**

| WP | Lane | Owns | Work | Depends | Tests |
|---|---|---|---|---|---|
| WP5.1 One paid chat | D | `api/src/modules/research-assistant/**`, `api/src/routes/research-assistant.ts`, `api/src/intel/assist.ts`, `api/migrations/299_*`, `300_*`, `site/src/components/research-assistant/**`, `site/src/pages/research/ask.astro` | merge Hub Ask into it; entitlement + per-user US$3 + revenue allocation via Phase 1b gateway; idempotency key; fix the open faults (year filter, field questions, regions — DECISIONS 25 Nov) | Phase 1b, WP1-close | Part XII D: free/unpaid/expired refused; parallel requests cannot pass US$3; plan change does not reset |
| WP5.2 Ask reporting | C | Cost Control Centre Ask tab (after Phase 1b hand-over) | per-user cost, margin, users at limit | WP5.1, WP6.3 | figures reconcile with ledger |

**Phase 6 — Commercialisation**

| WP | Lane | Owns | Work | Depends | Tests |
|---|---|---|---|---|---|
| WP6.1 Stripe | B | new `api/src/commerce/**`, new `api/src/routes/billing.ts`, `api/migrations/301_*`–`303_*`, `api/src/config.ts` (Stripe keys only) | hosted Checkout and portal, webhooks (signature, idempotent, replay-safe), invoices, refunds, failed payments, manual institutional invoices; **test mode until the owner provides keys** | Phase 1b `275` | webhook replay, out-of-order events, refund removes entitlement |
| WP6.2 Entitlements & licences | A | `api/src/account/entitlements.ts` (after Phase 1b), `api/src/routes/public-api.ts` key ↔ customer, `api/migrations/305_*` | premium downloads, API plans, licence terms | WP6.1 | entitlement matrix tests |
| WP6.3 CRM & revenue | C | new `api/src/admin/commerce.ts`, new `admin/src/pages/commerce/**`, `api/migrations/304_*`, `306_*` | customers, organisations, seats, renewals, MRR/ARR with actual/contracted/invoiced/projected | WP6.1 | revenue figures from fixtures |
| WP6.4 Pricing & account pages | D | new `site/src/pages/pricing.astro`, `site/src/pages/account.astro`, `site/src/components/account/**` | pricing, subscribe, manage subscription; **wording for owner approval** | WP6.1 | site build checks |

**Phase 7 — Testing and controlled release**

| WP | Lane | Owns | Work |
|---|---|---|---|
| WP7.1 Acceptance suite | A | new `api/test/acceptance-2.0/**` | one test file per Part XII group A–G, on PGlite and on real PostgreSQL |
| WP7.2 Backup & performance | B | `deploy/**`, `docs/OPERATIONS.md` | off-server backup, restore rehearsal, load test (`api/scripts/load-test.mjs`) |
| WP7.3 Security | C | review only | entitlement bypass, webhook forgery, rate limits, secret scan |
| WP7.4 Release & switch-on protocol | D | `docs/LAUNCH-CHECKLIST.md` | staged activation: provider-side limit and prepaid balance first, then owner's "switch AI on", then Mode A, then first Mode B cycle |

### 12.3 Rules for parallel work

- Shared files have **one owner per phase** (named above); route mounting in `api/src/app.ts` and capability rows in
  `api/src/admin/permissions.ts` are added by the lane that owns them in that phase, in one commit.
- Each lane writes its own `docs/*.md`; `docs/architecture/DECISIONS.md` entries are appended only by the lead.
- No site copy is published without the owner's approval; wording goes into an approval pack first.
- AI stays paused in every environment until the owner says "switch AI on"; tests use the fake AI and assert call counts.
