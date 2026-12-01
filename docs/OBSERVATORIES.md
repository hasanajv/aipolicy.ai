# The six intelligence observatories (aipolicy 2.0, Phase 3: WP3.1 + WP3.2)

**Date:** 30 November 2026 · **Spec:** aipolicy 2.0 Pillar 2 (2.1–2.6), Part VIII (scientific credibility), Phase 3 ("each
observatory uses the shared Knowledge Engine and does not create disconnected databases"). **Audit:**
`docs/architecture/AIPOLICY-2.0-AUDIT.md` §8, R10, §12 (WP3.1, WP3.2). **Builds on:** `docs/KNOWLEDGE-ENGINE.md` (Phase 2)
and `docs/OBSERVATORY-SCAFFOLD.md`.

**No AI anywhere.** Every topic, draw, risk classification and output is a written rule over stored data, or a person's
decision. The summaries that need prose are monthly AI tasks registered **switched off** and never run. **All public
wording is DRAFT** for the owner's approval (§11). "Observatory" is reserved for these six (owner, 30 Nov 2026); the
three databases formerly called "… Observatory" are renamed "… Database" (migration 293).

---

## 1. What was built, in plain words

1. **Six observatories as views, not databases.** Each observatory is a definition (scope, inclusion rules, topic
   taxonomy, the records it draws from the existing databases, its outputs) over the common record layer of the
   Knowledge Engine (`ke_records`). It holds no records of its own and publishes nothing: a record is public in an
   observatory exactly when it is public in its own database.
2. **Two new record types, on the existing observatory scaffold** (so they inherit sources, claims, versions,
   verification dimensions, review before publication, search, duplicates and relationships):
   **AI Models** (`ai-models`, ids `MD-…`) and **Research Publications** (`research-publications`, ids `RP-…`).
   Both are `in_development` and **not listed publicly** until the owner approves.
3. **Collectors for the two record types**, registered as job types that run **only inside the monthly cycle** (Phase 4
   wires them; §7). They create **candidates only**; a person publishes, and items of a monthly run wait for the owner's
   approval (both datasets are in `GATED_DATASETS`).
4. **Free sources per observatory** registered in the source registry (`code-sources.ts`) or linked from it (§6).
5. **Public API** `GET /v1/observatories…` (published records only; §9) and an **admin workspace** per observatory in
   the per-database workspace pattern (§10).

## 2. The two record types (migration 290)

### 2.1 AI Models — `aim_models` (`api/src/modules/datasets/ai-models/`)
Fields: model name, version as stated, developer (name and canonical entity), announcement date, modalities (codebook),
weights (open / closed / not stated), licence as stated, parameters as stated, **capabilities as stated**, **benchmark
results as stated** ("benchmark — setting — result"), who states them (developer / third party), **risks stated by a
source** (risk categories of §4.3) with the source's words, model card, announcement, status as of.

Rules, enforced by the database and the checklist:
- `aim_stated_with_source`: modalities, weights, capabilities, benchmark results and risks only together with the source
  that states them; a risk also needs the source's words.
- Checklist (blocking): benchmark results, capabilities and risks each need a claim with the **exact quotation**; codes
  must be in the codebooks. Developer-stated results are shown with "stated by the developer; not independently verified".
- `aim_never_ranks` (trigger): our own title and summary never rank or praise a model ("best", "state of the art",
  "outperforms" …). Results are never normalised, combined into a score or ranked.

### 2.2 Research Publications — `rp_publications` (`api/src/modules/datasets/research-publications/`)
Bibliographic metadata **as published**: title, authors in the published order, affiliations as given (and the canonical
entities of those with a ROR identifier), venue, type (preprint, journal article, conference paper, report, working
paper, book/chapter, other), date, DOI, arXiv id, OpenAlex id, landing address, the **abstract as published only where
its licence allows reuse** (CC BY, CC BY-SA, CC0, public domain; arXiv metadata is CC0) with its source and licence, the
source's own subject categories, the observatories' topics with their basis (source category / keyword rule / person),
open access, language.

Rules: `rp_identified` (a deferred constraint trigger: a DOI, an arXiv or OpenAlex id, or the address), unique DOI /
arXiv / OpenAlex id, `rp_abstract_with_source`, `rp_topics_with_basis`. A preprint is shown as "not peer-reviewed as such".
Evidence class (Knowledge Engine): a publication record is a **research finding** unless a person verified it.

## 3. Topic taxonomy (`api/src/modules/observatories/taxonomy.ts`, version 1)

One code per topic across the six observatories, each with a definition and **written keyword rules** (whole words,
accent- and case-insensitive; short capitals such as LLM must match in capitals). Topics without keywords are assigned
only by a person (e.g. "emerging academic topics").

| Observatory | Topics (codes) |
|---|---|
| 2.1 Frontier AI & Models | frontier_models, model_releases, capabilities, benchmarks, open_weight_models, multimodal, ai_infrastructure, compute, technical_advances |
| 2.2 AI Safety & Alignment | alignment, safety_research, interpretability, robustness, evaluation_methods, control_oversight, human_supervision, agentic_risks, model_evaluations, evaluations_and_audits, safety_frameworks, responsible_ai |
| 2.3 AI Risk Intelligence | systemic_risk, cyber_risk, bio_chem_misuse, autonomous_systems_risk, misinformation_manipulation, algorithmic_discrimination, power_concentration, critical_infrastructure, incidents_failures (= the risk categories) |
| 2.4 AI Geopolitics & Strategy | us_china_competition, european_strategy, other_major_economies, ai_diplomacy, export_controls, semiconductors_compute_policy, industrial_policy, strategic_investment, international_cooperation, national_strategies |
| 2.5 AI Socioeconomic Impact | employment, productivity, inequality, education, welfare_state, public_administration, labour_markets, economic_growth, public_services, social_protection, political_societal |
| 2.6 AI Research Intelligence | academic_publications, working_papers, research_reports, scientific_conferences, institutional_research, research_methods, research_debates, emerging_topics |

Fixed mappings from existing codebooks: Incident Map harm "discrimination" → algorithmic_discrimination (every case is
also incidents_failures); Algorithm Register policy areas **stated by the register or confirmed by a person** (never the
keyword-rule codes) → socioeconomic topics; Incident Map sectors → socioeconomic topics. Changing a rule is a code change
with a line in §12.

## 4. The six observatories (`api/src/modules/observatories/definitions.ts`, `draws.ts`)

Each draw is SQL over `ke_records` and the databases' own tables; its `rule` says the same in words and is served by the
API. "Own new records" = AI Models / Research Publications.

### 4.1 Frontier AI & Model Intelligence (`frontier-ai`)
Draws: every AI model (topics from its own fields: releases; open-weight; multimodal; benchmarks; capabilities) ·
publications with a frontier topic · Evaluations whose kind of system is "AI model" · AI Policy News, Technology.
Outputs: **model comparison table** (as stated, alphabetical, never ranked), **developer profiles**, timeline, trends,
topic counts, cross-country comparison; *technical development summary* = AI task `observatories.frontier_ai.summary` (off).

### 4.2 AI Safety & Alignment (`ai-safety`)
Draws: publications with a safety topic · every Evaluation (evaluations and audits; model evaluations for AI models and
systems) · every Standards Implementation record (safety frameworks) · Law & Standards records matching the keyword rules
of safety frameworks, safety research, evaluation methods, model evaluations · News, Safety & Ethics.
Outputs: research records, **evaluation comparison** (by evaluator and kind of system, what each report states; never a
score), timeline, trends, topics, countries; *briefing* = `observatories.ai_safety.summary` (off).

### 4.3 AI Risk Intelligence (`ai-risk`) — documented events, potential risks, speculative scenarios
The **kind of evidence is a field of every record** (`risk_evidence`), set by a written rule per database or by a
person (`obsv_risk_decisions`, migration 291: staff account and reason required, earlier decisions kept), **never by AI**:

| Draw | Kind of evidence (rule) | Categories |
|---|---|---|
| every Incident Map case | documented event (a harm its sources document) | incidents_failures; algorithmic_discrimination where coded |
| every Enforcement record | documented event (a legal action was taken — not a finding unless a body decided) | keyword rules of the risk taxonomy |
| AI models with a risk stated by a source | potential risk | the categories the source states |
| bias and fairness Evaluations | potential risk (a test result under test conditions) | algorithmic_discrimination |
| publications with a risk topic | **not classified** until a person decides | their risk topics |

"Speculative scenario" is only ever a person's decision. Outputs: **risk classifications** (record, categories, kind of
evidence, basis), **risk indicators** (counts per category × kind × year: records held, not frequency of risk), timeline,
trends; *early-warning signals* are WP3.3's (Analysis engine) and not produced here; *emerging-risk summary* =
`observatories.ai_risk.summary` (off).

### 4.4 AI Geopolitics & Strategic Intelligence (`ai-geopolitics`)
Draws: Law & Standards national AI strategies and action plans (national strategies; European strategy for the EU and
member states; other major economies for the other G20) · Law & Standards agreements (international cooperation;
declarations also diplomacy) · Law & Standards records matching export controls, semiconductor/compute policy, industrial
policy, US–China competition · publications · News, Global AI Politics.
Outputs: **country profiles** (`?country=`), cross-country comparison (≤ 6 countries; country order, never a ranking),
timeline, trends, topics; *summary* = `observatories.ai_geopolitics.summary` (off).

### 4.5 AI Socioeconomic Impact (`ai-socioeconomic`)
Draws: Algorithm Register entries with a **stated** policy area in the mapping · every Impact Assessment and Governance
Implementation value (public administration) · Incident Map cases in social sectors · publications · News, Society and
Business. Outputs: research database, cross-country comparison, trends, timeline, topics; *summary* (off).

### 4.6 AI Research Intelligence (`ai-research`)
Draws: every publication (topics by publication type plus its research topics) · News, AI Research.
Outputs: **research database and bibliographic information**, **institutional profiles** (affiliations as given,
alphabetical), topic classification, trends, timeline, countries; *research summary* (off).

## 5. Monthly AI tasks (migration 292)
`observatories.{frontier_ai,ai_safety,ai_risk,ai_geopolitics,ai_socioeconomic,ai_research}.summary` — area
observatories, mode **B**, ledger operational, workflow monthly_update, agent intelligence_analysis, pillar 2,
**enabled = false** (history row written). When AI is switched on by the owner and a task by an administrator, a task may
only summarise the month's published records of its observatory with citations, and a person reviews the draft. The
output endpoint answers `status: not_generated` meanwhile.

## 6. Sources (WP3.2) — free and official/primary only

Defined in `api/src/modules/sources/code-sources.ts` (section "The six intelligence observatories"; addresses and
robots.txt checked with one request each on 30 Nov 2026) or already in the registry and linked by
`api/src/modules/observatories/sources.ts` (`obs_dataset_sources` with the observatory's id, `collect = false`).
The free-source guard (`connectors/registry.ts`) refuses every `not_collected_*` source before any request.

| Source | Feeds | Status |
|---|---|---|
| OpenAlex API (`int-openalex-api`) | research-publications; all six | **collected monthly**: 10 written queries (`OPENALEX_QUERIES`), works since the last collection, newest first, ≤ 12 requests a run. Answered without a key on 30 Nov 2026; requests count against a free daily allowance (no payment). Metadata CC0 |
| arXiv listing feeds (`int-arxiv-rss`, cs.AI, cs.CL, cs.LG, cs.CY) | research-publications | **collected monthly**: kept only when an admitting topic rule matches; ≤ 60 a run. Metadata CC0 |
| arXiv API (`int-arxiv-api`) | — | **not collected**: robots.txt disallows `export.arxiv.org` and `arxiv.org/api` (30 Nov 2026) |
| Hugging Face Hub API (`int-huggingface-hub-models`) | ai-models | **collected monthly**: the newest repositories of a written list of developers' official organisations (`DEVELOPER_ORGS`), quantised copies and adapters skipped, 45-day window |
| 16 developers' newsrooms already in the registry (OpenAI, Anthropic, Google DeepMind, Google, Meta, Microsoft, Mistral, Qwen, DeepSeek, xAI, Cohere, Aleph Alpha, NVIDIA, Apple, IBM, AWS) | ai-models | **collected monthly**: a post becomes a candidate only when its title matches the written announcement rule, within 45 days; our title is neutral ("Possible model announcement: <developer>, <date>") |
| UK AISI, NIST CAISSI evaluations | frontier, safety | already collected by Evaluations |
| European AI Office, Japan AISI (existing), Canadian AISI, NIST AI RMF, International AI Safety Report | safety | read by a person |
| AI Incident Database, OECD AI Incidents Monitor (existing), MITRE ATLAS, ENISA | risk | leads / read by a person |
| CISA (`us-cisa-ai`), Federal Register API for BIS (`us-federal-register-bis`), UN Global Digital Compact, SSRN | risk, geopolitics, research | **not collected**: robots.txt or the site refused automated access (403, 30 Nov 2026) |
| BIS, EU Chips Act, OECD.AI / STIP (existing), CSET | geopolitics | read by a person / already collected for Law & Standards |
| Eurostat `isoc_eb_ai` (JSON-stat), ILO | socioeconomic | read by a person (an official statistic becomes a value only through an indicator a researcher approves) |
| Crossref, dblp | research | read by a person (DOI checks, conference papers) |
| Semantic Scholar API | research | **not collected**: licence agreement not accepted |
| Epoch AI data | frontier | listed only: a compilation is a lead, never the source of a record |
| Commercial model trackers, commercial citation indexes | — | **not collected: paid access** |

## 7. How the monthly collection fills them (hand-over to Phase 4)

`api/worker.ts` and `jobs/monthly-update.ts` are not touched. Phase 4 adds **one stage** to the monthly cycle:

```ts
import { prepareObservatories, scheduleObservatoryCollection } from './observatories-collect.js';
await prepareObservatories(db);                              // links sources (idempotent)
await scheduleObservatoryCollection(db, { runId: run.id });  // one job per collected source:
                                                             // ai_models_collect_source, research_publications_collect_source
```
and adds `'ai-models'` and `'research-publications'` to `RUN_DATASETS` (they are already in `GATED_DATASETS`, so their
run items wait for the owner's approval of that run). The job types are registered when `modules/datasets/index.ts` is
imported (the worker does). Afterwards the cycle's existing stages (entities, evidence, verification, versions, search,
quality, the Knowledge Engine sync) pick the candidates up. Until then: **empty observatories say honestly that
collection starts with the first monthly update** (`collection.note` in `GET /v1/observatories/{key}`).

Engineer's CLI (never scheduled): `npm run observatories:collect -- prepare | status | run --confirm [--source <id>]`.

## 8. Knowledge Engine (graph rules version 2)
- `ke_records` / `ke_nodes` re-created with the same columns (migration 290): a model's developer is its organisation;
  a publication's affiliations its institution; categories `ai_models` and `publications`.
- New stated edges: **DEVELOPED_BY** (model → developer entity; mention rule), **AFFILIATION** (publication → research
  institution, matched by **ROR identifier only**; a candidate RINST entity is created per new ROR id), **RISK_STATED**
  (model → risk entity, only where a source states it; vocabulary `obsv.risk_category` added to the knowledge sync).
- Shared fix: the scaffold's entity-id check accepted only 2–4-letter types; it now accepts the 2–6-letter types of
  migration 287 (RINST).

## 9. Public API (OpenAPI 1.11.0; for the site engineer)

| Endpoint | Answer |
|---|---|
| `GET /v1/observatories` | `{ items: [{ id: <key>, key, dataset_id, name, short_name, position, status, wording: "draft", description, api, records, latest_record_date, own_published }] }` |
| `GET /v1/observatories/{key}` | the item above plus `coverage, update_policy, limitations, licence, citation, monitors, inclusion, topics, draws, outputs, monthly_ai_task, own_record_types, collection { last_successful, schedule, note }, by_dataset, items` (latest 20 published records: `title, date, url, source_name, dataset, topics, …`); `evidence_kinds` for ai-risk |
| `GET /v1/observatories/{key}/records` | published records, newest first; `topic, dataset, country, year_from, year_to, q, page, pageSize ≤ 100`; ai-risk also `evidence, category` |
| `GET /v1/observatories/{key}/outputs/{output}` | the outputs of §4; summary outputs answer `not_generated` |
| `/v1/ai-models/…`, `/v1/research-publications/…` | the scaffold's routes (meta, records, methodology, changes, exports behind the reader gate) |

`key` = `frontier-ai, ai-safety, ai-risk, ai-geopolitics, ai-socioeconomic, ai-research` — the keys the site's
`Observatories.jsx` calls; the counts are `records` and the list `items` it reads. 404 only when an observatory is
withdrawn (its `ds_datasets.status` is not `in_development`). Public = the Knowledge Engine's public filter, so records
of AI Models / Research Publications appear only when a person published them **and** the owner listed the dataset.

## 10. Admin
Menu group **Observatories**: the six (workspace kind `lens`: Overview · Approvals · Updates · Rejected · Records ·
Sources · Texts & settings · Downloads; no "Fields" — they have no fields of their own) and AI Models, Research
Publications (standard observatory workspaces). Records tab: `#/intel-observatory/<key>` (`pages/observatory/Intel.jsx`):
draws with their rules and counts, every drawn record with its state, filters, sources; in AI Risk the "Decide" dialog for
the kind of evidence. Approvals of an observatory list its new candidates and point to their own database (deciding there;
`POST …/approvals/decide` on an observatory answers 400). Admin API `/admin/api/intel-observatories` (area
observatories; advisors 403). The admin dataset registry lists databases in `items` and the six apart in `observatories`.
Demo build: sample figures in `admin/src/demo-intel-observatories.js`; no sample records for the two new datasets.

## 11. Wording for the owner's approval (all DRAFT)
- Names, short names, descriptions, coverage, update policy, limitations, citations of the 8 new `ds_datasets` rows
  (migration 290; editable in each workspace's Texts & settings).
- `definitions.ts`: `monitors`, `inclusion`, draw `rule`s, output `description`s; `taxonomy.ts`: topic labels and
  definitions, the three evidence kinds; the methodology rules of both datasets (`definition.ts`, `wording: 'draft'`).
- Migration 293 (applied; owner's naming decision): the three databases renamed "… Database" in name and citation.
  Left as they are (methodology texts a researcher controls, or internal comments): the Governance Implementation
  codebook sentences naming "AI Accountability & Remedy Observatory" (`codebook.ts`, `derive.ts` source labels) and the
  Excel creator line in `governance-implementation/export.ts` — to be changed with the next indicator version.

## 12. Figures of the first collection (30 Nov 2026, on a copy of `pg-final-v4`; the copy was deleted afterwards)
Real requests through the session proxy (the platform's own path: robots.txt, connectors, document storage), no seed
data: **Research Publications 301 candidates** (OpenAlex 241 of 244 works; arXiv listings 60 kept of 795 items, 563 no
admitting topic, 172 over the cap) and **AI Models 33 candidates** (Hugging Face 21 repositories of 72 listed, 51 outside
the window; newsrooms: Cohere 6, OpenAI 3, AWS 2, Mistral 1 — the other 12 matched nothing in the window; xAI's feed has
no address). 220 candidate research-institution entities by ROR id; graph: 257 AFFILIATION and 21 DEVELOPED_BY edges.
Nothing published. Existing data drawn (public / all): Safety 72/81 + 170 candidate publications; Risk 259/320; Geopolitics
108/136; Socioeconomic 4,299/4,437. Frontier AI and Research hold only candidates: **collection of public records starts
with the owner's first approval in the monthly cycle.**

Changelog of rules: v1 (30 Nov 2026) — first version.

## 13. Rollback
Each migration header lists its rollback (290: trigger, views of 286/288, the two tables, the 8 dataset rows, two relation
types; 291: the decisions table; 292: the six tasks; 293: names swapped back, history in `ds_text_changes`).
