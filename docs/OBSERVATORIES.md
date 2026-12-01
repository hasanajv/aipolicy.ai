# The six intelligence observatories (aipolicy 2.0, Phase 3: WP3.1 + WP3.2)

**Date:** 30 November 2026 · **Spec:** aipolicy 2.0 Pillar 2 (2.1–2.6), Part VIII (scientific credibility), Phase 3 ("each
observatory uses the shared Knowledge Engine and does not create disconnected databases"). **Audit:**
`docs/architecture/AIPOLICY-2.0-AUDIT.md` §8, R10, §12 (WP3.1, WP3.2). **Builds on:** `docs/KNOWLEDGE-ENGINE.md` (Phase 2)
and `docs/OBSERVATORY-SCAFFOLD.md`.

**No AI anywhere.** Every topic, draw, risk classification and output is a written rule over stored data, or a person's
decision. The summaries that need prose are monthly AI tasks registered **switched off** and never run. **All public
wording is DRAFT** for the owner's approval (§11). "Observatory" is reserved for these six (owner, 30 Nov 2026); the
three databases formerly called "… Observatory" are renamed "… Database" (migration 293).

## 0. Observatories are products, not databases (owner decision of 1 Dec 2026 — binding)

> "I really do not want observatories to be the remake of datasets. I want datasets to be a separate thing.
> Observatories need to be different products." — the owner, 1 Dec 2026

| | A **database** | An **observatory** |
|---|---|---|
| What it is | an archive: verified records of one kind | a monitoring service for one field |
| Answers | "what exists?" | "what is happening, and what does it mean?" |
| Holds | its records | its **own** items (models, papers, developments) found by its **own** sources and shown in its **own** trackers |
| Database records | — | **never re-listed**; at most a small "Related in our databases" box with links and counts |

Every observatory page has the same parts, in this order: **At a glance** (headline figures with their rule, the lead
chart, the latest developments) · **1 What's new this month** · **2 Trackers** · **3 Indicators & timelines** · **4 Monthly
briefing** (AI-written; switched off: an honest DRAFT placeholder "Briefings start when AI is switched on", never fake
prose) · **5 Sources & method** · **6 Related in our databases** (links and counts only).

What changed on 1 Dec 2026 (step 1 of 2; this document's §1–§13 below describe the first build of 30 Nov 2026 and are
superseded where they call the observatories "views": see §14–§24):
- the database **draws** are gone from the public pages and API (`/v1/observatories/{key}/records` and `/outputs/…`
  removed before the API was announced; API 1.15.0). The draw rules stay **internal** only: they count the "Related in our
  databases" box (`/related` serves counts of each related database's published records, never its records) and keep the
  AI Risk "kind of evidence" decisions of the admin;
- a **tracker framework** on the shared record system (§15) and a generic **development** item (§16);
- **stage 1, complete**: Frontier AI & Models and AI Research Intelligence (§17); the other four show their scope and
  "trackers in build" until step 2;
- the owner's **review preview** (§21) to judge the format with real collected candidates before approving anything.

---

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

## 9. Public API (OpenAPI 1.11.0 — superseded on 1 Dec 2026 by §19: `/records` and `/outputs` removed)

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

## 10. Admin (superseded on 1 Dec 2026 by §20)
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


---

# Part B — the observatories as products (1 Dec 2026)

## 14. Where it lives

| Part | Files |
|---|---|
| Tracker framework: types, registry (the six products), queries, sources & method, overview | `api/src/modules/observatories/trackers/{types,registry,query,method,overview}.ts` |
| The development item (record type "Field Developments") | `api/src/modules/datasets/observatory-developments/{definition,sources,conferences,collect,index}.ts`, migration `310_observatory_developments.sql` |
| Listing-date rule shared by the newsroom collectors | `api/src/modules/observatory/listing-title.ts` |
| Public API | `api/src/routes/observatories.ts` (OpenAPI 1.15.0, `docs/API.md`) |
| Admin API | `api/src/admin/intel-observatories.ts` (trackers, runs, review rows), `api/src/admin/database-approvals.ts` (the lens branch lists and decides tracker items), `api/src/admin/database-workspace.ts` (counts, downloads) |
| Admin UI | `admin/src/pages/observatory/Intel.jsx` (#/intel-observatory/<key>, the workspace's "Trackers" tab) |
| Review preview export | `api/src/jobs/observatories-preview-export.ts` (`npm run observatories:preview-export -- --out <file>`) |
| Site | `site/src/pages/observatories.astro`, `observatories/[slug].astro`, `site/src/components/arms/Observatories.jsx`, `components/arms/obs/{data.js,Charts.jsx,Trackers.jsx}`, `site/src/styles/observatories.css`, `site/src/lib/obs-review-preview.js`; wording `site/src/content/arms/observatories.json` (DRAFT) |
| Tests | `api/test/observatory-trackers.test.ts` (new), `api/test/observatories.test.ts` (updated) |

## 15. The tracker framework

A **tracker** is a definition (`TrackerDef`, `trackers/types.ts`), not code: the observatory, a key, the record type of the
shared scaffold it reads (`dataset` + its table: `ai-models`/`aim_models`, `research-publications`/`rp_publications`,
`observatory-developments`/`obd_developments` — every item is an `obs_records` row with sources, claims, versions,
verification dimensions, review, the monthly gate and search: nothing is a disconnected database), a written **scope**
(SQL + the same in words), the **view** (`table`, `calendar`, `profiles`), the item's title and date, the **fields** (SQL
over `o`/`t`, kind, **codebook** — a map, a registered scaffold field `[dataset, field]` read at run time, or the topic
taxonomy — and the note shown beside the value, e.g. "as stated by the developer; not independently verified"), the
**columns**, **filters** (`enum`, `enum_list`, `values`), search expressions, **sorts** (date, name, title — never a count,
benchmark or score; a test checks it), notes, badges (e.g. "Preprint — not peer-reviewed as such"), an optional **feed**
projection (its items appear in What's new), an optional reader **comparison** (≤ 4), an optional **profile** grouping
(canonical entity, or the name where none). A product (`ObservatoryProduct`, `trackers/registry.ts`) adds its stage, its
headline figures (`HeadlineSpec`: count, share, distinct, top, next — each with its rule in words), its lead chart, its
charts (`ChartSpec`: columns, stacked, multiples, dots, bars — each with its rule), its feed kinds and its related
databases.

**Visibility** (`query.ts`): `public` = `o.state = 'published'` (a person approved and published it:
`obs_published_by_a_person`) and the record type's dataset `in_development`; `review` = candidates and items in review (the
admin list); `preview` = both (the owner's review preview; never served by the public API). **Owner decision to confirm:**
an approved tracker item appears on its observatory page although its record type is not listed as a database in
`/v1/datasets` (the record types are the observatories' own; they are never listed as databases).

The **evidence class** of every item is the Knowledge Engine's rule (`aip_ke_evidence_class`, migration 286, with the
inputs of the observatory branch of `ke_records`) and is shown on every row, card and drawer.

## 16. The development item ("Field Developments", migration 310)

`obd_developments` (dataset `observatory-developments`, ids `OD-…`; named "Field Developments" because "Observatory" is
reserved for the six): observatory, **kind** (model release, compute & infrastructure, research milestone, conference,
framework or policy, evaluation, strategy or investment, incident, statistic, other), actors as the source names them (and
the main actor's canonical entity), event date (and end date), place, **source address and the source's exact words**
(`obd_quoted`, a deferred constraint trigger), **evidence status** (announced by the actor · official record · reported by a
third party · scheduled by its organiser), official page, selection basis (internal). `obd_never_ranks`: our title never
ranks or praises. In `GATED_DATASETS` and `RUN_DATASETS` (items of a monthly update wait for the owner). Not listed as a
database (`public = false`; dictionary `UNLISTED_BY_DESIGN`). Rollback: in the migration header (archive, never delete).

## 17. Stage 1: what each page now shows

**Frontier AI & Models** (`frontier-ai`)
- At a glance: models tracked · with open weights (x of n, meter) · developers · compute & infrastructure announcements;
  lead chart **capability timeline** (each model a dot at its date on its developer's row, coloured by weights; hover/focus
  gives the model); latest developments.
- What's new: model releases (from the model tracker) and compute & infrastructure developments, each with the source's
  words and evidence status; month chips.
- Trackers: **Model tracker** (developer, date — the announcement date, or the first source's date until a reviewer sets it
  —, weights, modalities, licence, benchmark results "benchmark — setting — result" as stated; filters developer / weights /
  modality; search; sort date / developer / model; **compare ≤ 4 side by side, "as stated"**); **Compute & infrastructure**
  (the company's own words, date, evidence status); **Developer profiles** (canonical entity with its Hugging Face
  organisation, models over time).
- Indicators: models by developer and weights (bars) · models by month and weights (stacked columns) · compute
  announcements by month (columns).

**AI Research Intelligence** (`ai-research`)
- At a glance: papers tracked · preprints (x of n) · institutions (distinct ROR identifiers) · most frequent topic · next
  conference; lead chart **papers by topic** (bars, preprints vs other publications); latest developments.
- What's new: conferences added to the calendar (and research milestones when published).
- Trackers: **Paper tracker** (title, authors, venue, date, type, open access, topics by written rules; badge "Preprint —
  not peer-reviewed as such"; abstract in the drawer only where its licence allows reuse); **Institution profiles** (ROR
  entities only, never name similarity); **Conference calendar** (upcoming / past; dates and place "as the official page
  states them", the dates line quoted).
- Indicators: topic trends (small multiples, one shared scale, the 12 topics with most papers, the rest in the table) ·
  institutions with the most papers in the tracker (bars; a count of what our queries found, not a measure of output or
  quality) · papers per month, preprints vs other (stacked columns).

**The other four**: their scope, "Trackers in build" with the planned trackers, honest empty states in every part, the
DRAFT briefing placeholder, their sources and the related databases.

## 18. Collectors (monthly cycle only)

The existing stage `observatory-datasets-collect` of `jobs/monthly-update.ts` (Phase 4) runs every collector of the
trackers: `ai_models_collect_source`, `research_publications_collect_source` and the new
`observatory_developments_collect_source`, queued once per run by `scheduleObservatoryCollection`. Nothing is on a timer;
`worker.ts` is unchanged (the job types register when `modules/datasets/index.ts` is imported).
- **Compute & infrastructure**: the newsrooms of NVIDIA, OpenAI, Anthropic, Google DeepMind, Google, Microsoft, Meta, AWS,
  IBM, Mistral and Apple (already in the registry); a post is a candidate only when its **title** matches `COMPUTE_RULE`,
  within 45 days.
- **Conference calendar**: one registered source `int-observatory-conference-pages` (code-sources) reads the official page
  of each conference of the curated list (`conferences.ts`); a conference is a candidate only when its page still shows the
  dates line we checked, **word for word**. Checked on 1 Dec 2026 by fetching each official page (robots.txt allows each):
  NeurIPS 2026, AAAI-27, CPDP 2027, ICLR 2027, CVPR 2027, ICML 2027, IJCAI-27, ACL 2027. Left out: FAccT 2027 (no dates on
  its official page), AIES 2027 (no 2027 page).
- Improvements to the existing collectors: **OpenAlex** — a 429 is answered by waiting (Retry-After, ≤ 30 s) and asking
  once more; if still refused, the works of the queries already answered are kept (the first collection had lost all
  ten queries to one 429). **Newsroom listings** — `listing-title.ts`: where a listing prints the post's date in the link
  text ("… Sep 30, 2026 7 min read", "Product Jul 29, 2026 …"), that date is used and removed from the title (the
  first run had dated September posts "1 December" and let them into the 45-day window).

## 19. Public API (1.15.0)

| Endpoint | Answer |
|---|---|
| `GET /v1/observatories` | the six: `key, name, stage, tagline, trackers[{key,label,view,items}], planned, published_items, latest_activity` |
| `GET /v1/observatories/{key}` | texts, monitors, `trackers` (public definitions: columns, fields with codebooks, filters, sorts with direction, notes, badges, compare, profile), `charts`, `lead_chart`, `briefing`, `collection`, `sections` |
| `GET …/{key}/summary` | headline figures, each with `basis` (its rule) |
| `GET …/{key}/feed?month=YYYY-MM` | `items` of the month, `recent`, `months` |
| `GET …/{key}/trackers/{tracker}` | tables and calendars: `items` (values, codebook labels, evidence class, badges), `facets`, paging; profiles: one per entity with its items |
| `GET …/{key}/trackers/{tracker}/compare?ids=` | ≤ 4 items side by side |
| `GET …/{key}/indicators` | chart series by written rules |
| `GET …/{key}/briefing` | `not_generated` (AI off), `text: null` |
| `GET …/{key}/method` | sources (collected monthly / read by a person / not collected and why), rules, tracker scopes, chart rules, evidence classes, licence, citation |
| `GET …/{key}/related` | `items[{dataset,label,href,published_records}]` — counts and links only |

## 20. Admin

The observatory's workspace (`#/db/<id>`): Overview counts per tracker; **Approvals** lists each tracker item waiting for a
person (kind `review`, or `update` for items of a monthly update, `held` for the source check) with its tracker and record
type, and **decides it here** (`POST /admin/api/workspaces/<observatory id>/approvals/decide` with each item's `dataset`):
approve = the record type's own submit + publish with its checklist and the monthly gate; reject = with a reason (≥ 3
characters), kept with the record; an item of another observatory's trackers is refused. **Trackers** tab
(`#/intel-observatory/<key>`): per tracker the items by state, the review list with batch approve / reject, the collection
runs (jobs and the last requests), the sources; AI Risk keeps its internal records list with the "Decide" dialog. The
**Update Approval Centre** still reads each observatory (`observatories` with its waiting count and the record types that
decide) and lists every item under its record type's database (Field Developments has its own workspace in the menu
group Observatories). Downloads tab: the public JSON of the feed, each tracker and the indicators.

## 21. The owner's review preview (never production)

Production pages show **only published items**. To judge the format before approving anything:
```
cd api && npm run observatories:preview-export -- --out /path/preview.json        # candidates, in the public API's shapes
cd site && PUBLIC_OBS_REVIEW_PREVIEW=1 OBS_REVIEW_PREVIEW_FILE=/path/preview.json npx astro build --outDir /scratch/site-preview
```
The build bakes the snapshot into the observatory pages (index counts, every part of each page; filters, search, sort,
paging and CSV work locally from the snapshot) under a prominent striped red banner **"Review preview — collected, not yet
reviewed or published"**; every item carries its review state (Collected / In review / Published); the pages are noindex.
`PUBLIC_OBS_REVIEW_PREVIEW` is never set for production builds (the default is off; with it off nothing is read). Only
real collected candidates are used: nothing is invented.

## 22. The visual pattern (reuse it for Safety, Risk, Geopolitics, Socioeconomic)

Colours are the site's own: teal `#00707B` (open / other / single series), red `#B23B2E` (closed / preprint), neutral
`#8C8577` ("not stated" only), on white chart cards over the paper `#F6F3EC`; ink `#161A22`. Checked with the dataviz
validator against white and paper: worst adjacent CVD ΔE 10.8, normal-vision ΔE 17.5, contrast ≥ 3:1 (the brand teal
is below the validator's chroma floor: an aesthetic warning, kept because it is the brand colour; legends, labels and
tables carry identity). Figures in Space Grotesk; the sources' own words in Source Serif 4 italic.
- **Status strip**: stage pill (Trackers running / in build), published (or collected) items, latest activity, last collection.
- **At a glance**: a row of **headline tiles** (`HeadlineSpec`; big number, "x of n" with a thin meter for shares, the rule
  under each figure) · the **lead chart** in an ink-bordered card · a dark **Latest developments** panel (kind tag, date, the
  source's words) linking to What's new.
- **What's new**: month chips with counts; items with date + kind tag on the left, title, actors, the source's words
  (quote block, "In the source's words"), source link, evidence status; 8 shown, "Show all".
- **Trackers**: tabs; description + notes box; a control row (search, one select per filter with counts, sort, Clear
  filters, Copy link to this view, Download CSV); a table on desktop that becomes cards under 760 px; a **detail drawer**
  (right side panel; a bottom sheet on a phone) with the source's words, the abstract where licensed, every field with its
  note, the source link; reader comparison (≤ 4) as a side-by-side table; profiles as cards with items over time;
  calendar as date blocks (upcoming / past). The view is in the address (`?t=<tracker>&q=…&<filter>=…&sort=…&page=…`).
- **Charts** (`ChartSpec.kind`): `columns` (one series per month), `stacked` (enum series per month), `multiples` (one small
  column chart per value, one shared scale, ≤ 12 panels), `dots` (timeline: one dot per item, rows by group, colour by
  series; drawn at the container's width), `bars` (horizontal, HTML so they reflow on a phone; optional stacked series;
  top N + "Other"). Every chart: title, its rule in words, legend for ≥ 2 series, hover/focus details, "Show the table",
  leading empty months trimmed (≥ 6 kept; the table keeps all), 2 px gaps between stacked parts, 4 px rounded ends square at
  the baseline, hairline grid.
- **Empty states**: a dashed panel with a pulsing teal dot and what happens next ("Nothing published yet … collection runs
  once a month; a person checks every item"). In-build observatories show what they are designed to follow.
- **Briefing**: dashed DRAFT panel "Briefings start when AI is switched on" and what it will be.
- **Sources & method**: sources grouped by how they are read (collected monthly / read by a person / not collected and
  why), rules, tracker scopes, chart rules, evidence classes, licence, citation.
- **Related in our databases**: link cards with published-record counts.

## 23. Adding a tracker in step 2 (recipe)

1. **Item type.** Reuse an existing record type (a development kind of `obd_developments`, AI Models, Research
   Publications) or, if the field needs its own columns, add one on the scaffold (`docs/OBSERVATORY-SCAFFOLD.md` §2) in a
   migration of your range — and add it to `GATED_DATASETS`, `RUN_DATASETS`, the automation `DATABASE_IDS` and the
   observatory's `datasets` in `automation/targets.ts`.
2. **Definition.** In `trackers/registry.ts`, write the `TrackerDef` (scope rule + words, fields with codebooks and notes,
   columns, filters, sorts by date/name/title only, notes) and add it to the observatory's `ObservatoryProduct`: `stage:
   'active'`, `headlines`, `leadChart`, `charts` (each with its rule), `feedKinds`. The public API, the admin review list,
   the Approval Centre, the preview export and the page pick it up with no other code.
3. **Collector.** Sources in `code-sources.ts` or linked from the registry (free only; robots and licence checked), a
   collector that creates **candidates only** through `createRecord` with the source and the source's words, a job type
   (`defineJob`, queue `collect`), and one line in `scheduleObservatoryCollection` + `OBS_COLLECT_TYPES`.
4. **Wording.** New public strings DRAFT, listed in `docs/WORDING-PACK-OBSERVATORIES.md`.
5. **Tests.** Extend `observatory-trackers.test.ts` (the definition check runs over every tracker automatically).

## 24. Figures of the stage-1 collection (1 Dec 2026, scratch copy of `pg-final-v4`)

Real requests through the session proxy (robots.txt, connectors, document storage); nothing published; no seed data.
- **AI Models: 29 candidates** — Hugging Face official organisations 20 (72 listed, 52 outside the 45-day window);
  newsrooms: OpenAI 3, AWS 2, Cohere 2, Mistral 1, xAI 1 (listing dates now read from the link text).
- **Research Publications: 299 candidates** — OpenAlex 239 of 242 works (ten queries; 3 without a topic match), arXiv
  listings 60 kept of 409 (271 no admitting topic, 78 over the cap); **235 candidate research-institution entities** by ROR id.
- **Field Developments: 22 candidates** — compute & infrastructure 14 (NVIDIA 7, AWS 4, OpenAI 3), conferences 8 (every
  dates line found on its official page).
- Published: 0. Production pages therefore show the honest empty states; the review preview shows the candidates.

Changelog of rules: v2 (1 Dec 2026) — observatories as products; trackers, developments, compute rule, conference list,
listing-date rule, OpenAlex retry.

---

# Part C — step 2: AI Safety & Alignment and AI Geopolitics & Strategic Intelligence (1 Dec 2026)

Owner rules applied: products, not databases (§0); **no repetition** (never a second record of something the platform holds);
**maintainable** (every tracker states how it stays current); **no garbage** (written inclusion criteria and a relevance
threshold; noise is never queued); **organise and analyse** (3–5 key questions per observatory, answered by charts computed by
written rules). No AI anywhere. All public wording DRAFT (`docs/WORDING-PACK-OBSERVATORIES.md` §5).

## 25. AI Safety & Alignment (`ai-safety`, stage active)

| Part | Files |
|---|---|
| Record types | `safety-commitments` (`osc_commitments`, ids `SC-…`, migration 311) · `safety-frameworks` (`osf_frameworks`, `SF-…`, migration 312) |
| Curated lists, collectors | `api/src/modules/datasets/safety-commitments/{instruments,definition,collect,index}.ts`, `…/safety-frameworks/{frameworks,definition,collect,index}.ts` |
| Quote rule, source links | `api/src/modules/observatories/quoted.ts`, `…/observatories/link-sources.ts` |
| Tracker definitions | `api/src/modules/observatories/trackers/safety-geopolitics.ts` (registry.ts points `ai-safety` and `ai-geopolitics` at it) |

**Trackers**
1. **Commitments vs delivery** — one item per developer × instrument promise: the promise in the instrument's words, the words
   naming the developer, the date, the due date (Seoul: the Paris summit, 10 February 2025, quoted from elysee.fr), and the
   evidence of delivery (done · done after the stated date · partial · no public evidence found · not yet due · not yet
   assessed) with the evidence's own words. Hard rules: `osc_quoted`, `osc_delivery_evidenced`, `osc_never_ranks`.
   *Delivery rule (Seoul only, the one instrument with a dated public deliverable):* the developer's framework version in
   force on the due date in the Safety frameworks tracker → done; none, but one after it → done after the stated date; a
   version dated only to the due month → not yet assessed with a note. "No public evidence found", "partial" and "not yet due"
   are a person's decisions only.
   *Inclusion:* instruments whose official page lists who committed (Seoul 2024, US 2023 July and September, EU GPAI Code of
   Practice 2025); a name counts only between the page's own list-opening and list-closing words; EU Code signatories only
   when also named by another instrument here or present in the frameworks tracker (relevance threshold).
2. **Safety frameworks** — one item per dated version: name and version as stated, the date the document (or the
   developer's own page) states, risk domains (codebook `cbrn, cyber, autonomy, ai_rnd, loss_of_control, manipulation`)
   coded by **written keyword rules over the document's quoted words** (`DOMAIN_RULES`), threshold excerpts verbatim.
   Undated documents are not queued (listed in `frameworks.ts`).
3. **Safety research** — a **view** of Research Publications (no copy): a safety topic by the taxonomy **and** a safety term
   in the paper's own title (`SAFETY_TITLE_RULE`).
4. **Evaluations: no tracker here (no repetition).** Evaluations of named models by UK AISI and NIST CAISSI are collected by
   the AI System Evaluation & Audit Database (`gb-aisi-evaluations`, `us-nist-caissi-evaluations`); the observatory links to it.

**Key questions** (`questions` in the product): Q1 which developers' commitments have public evidence of delivery (lead chart:
the state matrix developer × instrument; figure: Seoul signatories with a framework by the Paris summit; chart: commitments by
instrument and status) · Q2 which risk domains the current frameworks cover (coverage grid, latest version per developer) ·
Q3 how often frameworks are revised (dots, first version vs revisions, 48 months). Indicator: risk domains across every version.

## 26. AI Geopolitics & Strategic Intelligence (`ai-geopolitics`, stage active)

Record type `strategic-measures` (`ogm_measures`, ids `GM-…`, migration 313), one table with three tracks; files
`api/src/modules/datasets/strategic-measures/{curated,definition,collect,index}.ts`.
1. **Compute & capability thresholds in law** (track `threshold`): value as written, `threshold_log10` (a power of ten, so
   every threshold fits one scale — the scaffold's numbers stop at 10^15), unit (`training_operations`,
   `operations_per_second`, `business_users`, `revenue`, `other`), what it triggers, article, status with the status's own
   source (revoked/rescinded quoted), link to the Law & Standards record of the instrument (`ls_record_id`, link only).
2. **Export controls & chip policy** (track `export_control`): US rules from the **Federal Register API** by a written rule
   (BIS, type RULE, two term queries; kept when the title or abstract names advanced computing, AI, semiconductors,
   integrated circuits, supercomputers, data centres or model weights; procedural notices and missile/nuclear controls
   excluded by title; entity listings only when their own abstract names a chip term; quote = the abstract's first two
   sentences; one item per document number). Other jurisdictions from their official pages (curated).
3. **Public AI investments** (track `investment`): amount and currency as stated, never converted, never summed across
   currencies; "to mobilise" (public and private) kept apart by its type. Point-in-time, kept by hand (stale after 90 days).
4. **National strategies, action plans, agreements: no tracker here (no repetition).** They are Law & Standards records
   (65 published strategies/plans and 28 agreements in the scratch copy); "Related in our databases" links to
   `/intelligence-hub/policies/` and `/intelligence-hub/international/` with counts narrowed by `related[].where`.

**Key questions:** Q1 where legal compute thresholds sit and which still apply (lead chart: scale per unit; matrix
jurisdiction × status) · Q2 which jurisdictions added export controls or chip measures, and when (dots by jurisdiction,
coloured by type; figure: measures this year) · Q3 what governments state they will invest (one panel per currency). Indicator:
measures by type and jurisdiction.

## 27. Framework additions of step 2 (shared, small)

- `types.ts`: `TrackerDef.inclusion`, `TrackerDef.upkeep` (`TrackerUpkeep`: path, sources, monthly load, on-break, maintainer,
  `pointInTime`), `ObservatoryProduct.questions` (`KeyQuestion`), `related[].where`; `ChartSpec` kinds `matrix` (+ `column`,
  `latest`, `where`, `series`: cells split by an enum), `scale` and `amounts` (+ `value`).
- `query.ts`: matrix `where`/`latest`/`series`; `scale` and `amounts` series; the feed takes a tracker's own `quote` and
  `evidence_status` fields. `method.ts`: narrowed Law & Standards counts. `admin/intel-observatories.ts`: `trackerHealth`
  (last successful and failed collection of the tracker's sources; **stale** when a point-in-time list is past its date, no
  success for 45 days, or the last attempt failed) shown in the admin's Trackers table with the upkeep.
- Site: `site/src/components/observatories/{Step2Charts.jsx, step2-palette.js, step2-charts.css}` — state matrix, coverage
  grid, threshold scale (numbered marks + key, collision-free at any width), amounts per currency; hooked into the shared
  chart card in two lines. Palette validated with the dataviz validator (status: adjacent CVD ΔE ≥ 10.5, normal ΔE ≥ 15.1;
  the light teal is below 3:1, so every state also carries its text label and the table view). "Not yet assessed" is a quiet
  outline so the evidenced states carry the weight.

**The quote rule** (`quoted.ts`): page text (HTML markup removed; PDF text layer) and the quote are compared after
whitespace collapse, typographic quotes/dashes read as plain, a PDF line-break hyphen joined, and a flattened exponent read
as `10^n`. Nothing else is tolerated: a changed word → not found → a note for a person, never a guess.

**Upkeep of each tracker** (served in Sources & method and the admin)

| Tracker | Path | Sources | Load / month | When a source breaks | Maintained by |
|---|---|---|---|---|---|
| Commitments vs delivery | collector + manual | `int-obs-safety-commitment-pages` | 0–5 items, ~20 min | run note + admin health; nothing created | analyst; new instruments in `instruments.ts` |
| Safety frameworks | collector + manual | `int-obs-safety-framework-documents` | 1–3 versions, ~30 min | changed document noted (new version likely) | analyst; new versions in `frameworks.ts` |
| Safety research (view) | monthly collector | OpenAlex, arXiv | reviewed in Research Publications | as Research Publications | Research Publications reviewers |
| Thresholds in law | collector + manual | `int-obs-geopolitics-official-pages` | 0–2, ~20 min | run note + admin health | analyst; `curated.ts` |
| Export controls & chip policy | collector + manual | `us-federal-register-bis`, official pages | 1–4, ~30 min | run note + admin health | analyst |
| Public AI investments | manual (point in time) | official pages | 0–3, ~20 min | stale after 90 days in the admin | analyst |

## 28. Figures of the step-2 collection (1 Dec 2026, scratch copy `obs-sg/pg` of `obs-step1/pg`; nothing published)

Real requests through the platform's HTTP client (robots.txt honoured); every quote fetched and found again by the collector.
- **Safety frameworks: 22 versions** of 9 developers (Anthropic 5, Google DeepMind 4, xAI 3, OpenAI 2, Microsoft 2, NAVER 2,
  Amazon 2 [page only], NVIDIA 1, Magic 1). Precision on manual check: 22/22 are developers' own dated framework documents.
- **Commitments: 44 promises** (Seoul 20, US 2023 15, EU Code 9). Proposed delivery (Seoul): done 6 (Amazon, Anthropic,
  Google, Magic, NAVER, OpenAI), done after the stated date 2 (NVIDIA, xAI), not yet assessed 12 (incl. Microsoft: dated only
  "February 2025"). Precision: 44/44 signatories named on the official page.
- **Strategic measures: 29** — Federal Register 17 kept of 33 BIS rules listed (11 without an AI/chip term, 5 procedural or
  unrelated); manual check 17/17 concern AI chips, advanced computing or chip-making equipment. Curated 12/12 (thresholds 6:
  EU 2, US 4; export controls outside the Federal Register 3: Netherlands 2, EU Chips Act; investments 3: Canada, EU, Brazil).
- **Safety research view: 40** of 159 papers with a safety topic (the title rule). Before the rule, a manual check of 25 found
  about a third on AI safety; the 43 kept by the first version of the rule were about 70 % on AI safety; the final rule drops
  "explainable", "safe", "deception" and "steering".
- Not verified, left out: see `frameworks.ts` and `curated.ts` headers (EUR-Lex challenge page; California leginfo and India
  PIB/IndiaAI robots; nysenate 403; METI robots; MOFCOM main site robots, English gazette by script and in Chinese; Meta,
  OpenAI FGF, Cohere, xAI draft undated; G42 503; Anthropic RSP 2.0 unreachable; Amazon PDF robots).

Rollback: migration headers 311–313 (triggers dropped, items archived, datasets retired); `registry.ts` back to the in-build
entries; the two-line hook in `Charts.jsx`.

## 31. Frontier AI & Models and AI Research Intelligence — step 2 refinement (1 Dec 2026)

Owner rules applied: "no repetition", "updated and maintained", "no garbage", "organise and analyse". Everything new is
DRAFT wording (`docs/WORDING-PACK-OBSERVATORIES.md` §6). No AI anywhere.

**Page order** (shared component, every observatory): At a glance (tiles + the lead chart full width + latest developments)
→ **Key questions** (when the product defines `questions`; one answer card per question: the figures computed by their
written rules, the chart that answers it, the method) → What's new → Trackers → Indicators → Briefing → Sources & method →
Related. **No chart twice**: Indicators shows only the charts that are neither the lead chart nor a question's chart; a
headline that answers a question has `tile: false` and is not repeated as a tile (a test checks both). Tables show **12
rows** first, "Show N more" (25, then 50 a page) and paging; the full table and the CSV stay one click away.

**Key questions** (`ObservatoryProduct.questions`, `KeyQuestion` of §27; reusable by Research & Analysis by id):
- Frontier AI: openness over time (`models_by_month`, figures `open_recent` / `open_before`: two 12-month populations via the
  new `HeadlineSpec.scope`); who publishes open weights (`models_by_developer`, `open_developers`); compute build-out
  (`compute_by_month`, `compute_actors`); who discloses what (`disclosure_matrix`, `evals_published`, `external_tested`).
- AI Research: which topics are growing (`topic_trends`, `rising_topics` — new kind `rising`: two counts per topic, in name
  order; **withheld** while the earlier period holds less than a quarter of the later one, "not yet comparable"); which
  institutions publish on which topics (`institutions_by_topic`, matrix, 12 rows × 8 topic columns via `topColumns`); how much is
  peer-reviewed (`preprints_by_month`, `preprints`); when the field meets (`next_conference`, `upcoming_conferences`).

**Framework additions (additive):** `HeadlineSpec.kind 'rising'`, `.scope`, `.tile`, `where` on distinct/top/count;
`ChartSpec.where` (bars) and `.topColumns` (matrix); the `matrix` chart data (rows × codebook columns, counts per cell, never a
total across columns) and its heat-table component (one teal ramp, the count written in the cell, table view);
`TrackerDef.feed.quote 'none'`; feed labels of tracker kinds; `publicTracker` serves `inclusion` and `upkeep`; the method
lists inclusion rules and "How each tracker stays current"; each tracker panel has a collapsible "How this tracker stays
current" (path, load, failure handling, maintainer, last collection). Charts draw at the container's width (labels keep their
size on a phone); dots of one row that would overlap are stacked in lanes; long names are shortened before a parenthesis with
the full name on hover and in the table.

**Model Disclosure tracker** (`frontier-ai/disclosures`, migration **335**): columns on `aim_models` — the disclosure facts
attach to the model record, no parallel list. Items: model or system card (link), training compute, safety evaluation results
(+ domains bio / cyber / autonomy as named), external or government testing, safety framework referenced, licence, legal
regimes named. Each fact with its source and the developer's exact words (`aim_disclosure_with_source`); an item without a
fact reads **"Not found (as of <date>)"** = not found in the developer's published materials we checked, with the materials
read and the ones linked but not read (`disclosure_unread`, e.g. a PDF above the 15 MB collector limit) listed per row. No
score, no ranking, no total. **Upkeep**: every model candidate's review note carries the disclosure checklist
(`disclosure.ts`); the reviewer fills the fields in the AI Models record while approving it (checklist warning "Disclosure
items checked", not blocking); about 5–15 frontier releases a month, ~10 minutes each.

**Inclusion rules ("no garbage")**
- Models — significant-release rule v2 (`ai-models/sources.ts`): a repository of an official organisation counts only when its
  name starts with one of the developer's model families and is not a `MINOR_VARIANT` (base, draft, reranker, embedding,
  dated checkpoint, quantisation, adapter, task fine-tune …); one candidate per release (`releaseKey`, size variants folded);
  a newsroom post only when its title names a family of `MODEL_FAMILY`. Six official organisations added (Moonshot AI,
  Zhipu AI, MiniMax, Baidu, Tencent, AI21 Labs); AWS newsroom developer is "Amazon".
- Titles — `cleanTitle` (`listing-title.ts`): "Read post :", call-to-action and category prefixes, site suffixes and wrapping
  quotes removed; the link text **as fetched** is kept as the source quote (migration 335 applied it once to earlier rows).
- Research — AI-policy relevance rule **v2** (`research-publications/relevance.ts`, same for OpenAlex and arXiv): English,
  an AI term, and a policy term in the title (or ≥ 2 different policy terms in the abstract of a paper whose title names AI);
  words with technical meanings (risk, bias, policy, safety, transparent, explainable) do not count alone. **Taxonomy v2**:
  two AI Research topics, "AI governance and regulation" and "Privacy, data protection and copyright"; the observatory's
  charts count only `POLICY_TOPICS`.
- Measured precision (manual reading of samples, 1 Dec 2026): models — stage-1 candidates 4 genuine releases of 29 (≈14 %);
  after rule v2, 6 kept (4 genuine, 1 an embedding model, 1 not a model: a reviewer rejects them); the 149 backfill entries
  are hand-selected releases (all genuine by construction). Research — v1 kept 299; of a random 60, 19 clearly
  AI-policy-relevant and 9 borderline (32 % strict, 47 % lenient); v2 keeps 95; of a sample of 40 kept, 31 clearly relevant, 6 borderline (technical safety or
  deepfake-detection papers), 3 not relevant → 78 % strict, 92 % counting borderline.

**Verified backfill** (`jobs/observatories-backfill.ts`, `npm run observatories:backfill -- verify | run --confirm | reapply
--staff <email> --confirm`): `ai-models/backfill-data.ts` (149 releases, Dec 2024 – Nov 2026, 23 developers; 96 from the
developer's own announcement page, 53 from the model card of its official Hugging Face organisation), the disclosure facts of 17
flagship releases, and `observatory-developments/compute-backfill-data.ts` (25 compute & infrastructure announcements, Jan –
Nov 2026). Every quote and date was found word for word on the official page in this session; the job fetches each address
again (robots honoured, the shared `quoted.ts` rule; model cards compared as readable text, `observatories/source-text.ts`) and
creates a CANDIDATE only when the words and date are still there; an earlier candidate of the same address or the same release
is completed, never duplicated. `reapply` re-runs the inclusion rules on earlier candidates and rejects what fails **in the name
of a staff account** (the same as the admin's batch reject). One-off: afterwards the monthly collectors keep the trackers current.

**Figures** (scratch copy `obs-step2/pg` of `obs-step1/pg`, nothing published): models 151 open (149 verified + 2 newsroom
candidates for a reviewer to reject), 23 rejected by rule v2 (+1 duplicate); compute 39 (25 backfill + 14 stage 1); research 95
kept, 204 rejected by rule v2, 26 re-topiced by taxonomy v2; disclosure 17.

One name per developer: the written `DEVELOPER_NAME_MAP` (Amazon Web Services → Amazon, Google DeepMind → Google, SpaceX Super
Intelligence → xAI) maps the developer and compute actor in every chart, count, filter and profile; the source's words are
unchanged. The compute chart's November count is real announcement dates: it also holds the first monthly collection (45-day
window); the backfill skips an announcement held under the same address with or without a trailing slash.

Rollback: migration 335 header; `registry.ts` charts/questions; `taxonomy.ts` v1 lists; `relevance.ts` → the v1 admitting topics.

---

# Part D — step 2: AI Risk Intelligence and AI Socioeconomic Impact (1 Dec 2026)

Owner rules applied: products, not databases; **no repetition** (incidents stay in the AI Incident Map, studies stay in
Research Publications, an assessment's words are held once); **maintainable** (every tracker declares its update path, sources,
monthly load, failure handling and admin place, served in Sources & method); **no garbage** (written inclusion rules and a
relevance threshold, measured precision below); **organise and analyse** (3 key questions each, answered by charts and figures
computed by written rules). No AI anywhere; nothing published; all public wording DRAFT (wording pack §6).

| Part | Files |
|---|---|
| Record types | migrations `315_ai_risk_register.sql`, `316_ai_security_incidents.sql`, `317_ai_risk_assessments.sql`, `318_socioeconomic_evidence.sql`, `319_socioeconomic_indicators_opinion.sql`; `api/src/modules/datasets/ai-risk/`, `api/src/modules/datasets/socioeconomic/` |
| Curated lists (compiled from the sources on 1 Dec 2026) | `ai-risk/curated.ts`, `socioeconomic/curated.ts` |
| Quote check (shared helper, new) | `api/src/modules/observatory/quote-check.ts` |
| Tracker definitions | `api/src/modules/observatories/trackers/risk-socioeconomic.ts` (placed by `registry.ts`) |
| Charts of published values (new kinds `lines`, `points`) | `trackers/value-charts.ts` (hook: one line in `query.ts`); site `components/observatories/ValueCharts.jsx` |
| Risk register cards (`TrackerDef.display = 'risk_register'`) | site `components/observatories/RiskRegister.jsx` (hook: one line in `Trackers.jsx`); CSS `value-charts.css` |
| Tests | `api/test/observatory-risk-socio.test.ts` |

## 29. AI Risk Intelligence (`ai-risk`, stage active)

**Key questions** (`questions` of the product; reusable by Research & Analysis by id):
1. `risk-evidence-levels` — Which AI risk categories rest on documented events, and which on potential risks or speculative
   scenarios? → matrix `risk_matrix` (category × evidence level), figures `documented_categories`, `speculative_share`.
2. `risk-misuse` — What misuse of AI systems and attacks on them are documented, by whom, with which techniques? → matrices
   `incidents_tech_actor` (technique × kind of actor), `incidents_by_year` (category × year), figures `incident_reports`, `state_linked`.
3. `risk-assessments` — Which risks do official assessments cover, and how has that changed? → `assessments_timeline` (dots),
   `assessments_coverage` (bars), figure `assessments`.

**29.1 Risk register** (`ai-risk-register`, `arr_statements`, RR-…). One item = one sourced statement about one of 12
categories (the observatories' risk taxonomy reused, plus three categories of the official assessments: fraud and harmful
synthetic content, privacy, labour-market disruption): either the category's **definition** (role `definition`) or what an
official assessment says (role `assessment`) with its **evidence level**. Written rule (decided by the approving person):
*documented events* — the source says it has happened; *potential risk* — it can or could, without real-world occurrence
reported; *speculative scenario* — a hypothesised scenario or experts disagree. A category's level on the cards = the
strongest level among its statements. DB rules: `arr_quoted`, `arr_level_by_role`, neutral titles. **No copy of incidents**:
the field `incident_map` counts published Incident Map cases by the written harm mapping (taxonomy `HARM_TO_RISK` — every case
counts as malfunctions and failures; discrimination → algorithmic discrimination — plus privacy ← privacy or data-protection
violation) and links to `/registry/incident-map/cases/?harm=…`. Page: category cards (definition quote, statements per level,
strongest statement, links to the statements, the Incident Map and the security reports) above the table.

**29.2 Security incidents & attacks** (`ai-security-incidents`, `asi_incidents`, SI-…): kind of source (developer threat report
· government advisory · MITRE ATLAS case study), issuer, dates, actor as stated and its kind, techniques (15 codes), affected
system, categories, status (reported as having happened · alleged · pending), quote. Inclusion: ATLAS case studies of type
"Incident" only (56 exercises/research left out); newsroom posts whose **title** matches `MISUSE_RULE` (GTIG: must also name
AI); a monthly roll-up is dropped when the issuer published case pages that month; a report already referenced by an ATLAS case
study or used as an Incident Map source is never created. ATLAS quotes: the case study's first paragraph with Markdown link
markup removed (link text kept). The release is read by a narrow reader of its own layout (`atlas.ts`), checked against PyYAML
on all 85 case studies of release 2026.11 (0 mismatches) and in the tests.

**29.3 Official risk assessments** (`ai-risk-assessments`, `ara_assessments`, RA-…): issuer, kind of issuer, kind of document,
date, risks covered (= the categories of its register statements), the document's own words, licence.

| Tracker | Update path | Sources | Expected monthly load | When a source breaks | Maintained in the admin |
|---|---|---|---|---|---|
| Risk register | collector + manual (point in time, stale after 120 days) | `int-ai-risk-curated-sources` | 0–6 statements, ~30 min | quote not found / page unreadable → run note + source health; not proposed again until checked | Observatories → AI Risk Register; analyst adds to `ai-risk/curated.ts` |
| Security incidents | collector + manual | `int-mitre-atlas-data`, `openai`, `anthropic`, `microsoft-ai`, `google-gtig-blog`, curated advisories | 3–10 reports, ~45 min | release/feed error → run note + source health with last success | Observatories → AI Security Incidents |
| Official assessments | collector + manual (point in time, stale after 120 days) | `int-ai-risk-curated-sources`, `int-ai-safety-report`, `eu-enisa` | 0–2, ~20 min | as the register | Observatories → AI Risk Assessments |

The first collection of a newsroom reads its feed back to 2024-01-01 (`BACKFILL_FROM`, the documented backfill); afterwards
the 45-day window. The existing AI Risk evidence decisions (migration 291, admin "Decide" dialog) are unchanged.

## 30. AI Socioeconomic Impact (`ai-socioeconomic`, stage active)

**Key questions**: (1) `socio-rigorous-evidence` — What does rigorous evidence (RCTs or quasi-experiments) say about AI and work,
learning and public services — and where is it missing? → `evidence_matrix` (outcome × method), `evidence_by_country`, figures
`studies`, `causal`. (2) `socio-adoption` — How fast are firms and people adopting AI, country by country? → `indicators_lines`.
(3) `socio-attitudes` — How do public attitudes to AI differ across countries? → `opinion_points`.

**30.1 Evidence tracker** (`socioeconomic-evidence`, `sev_studies`, SE-…): the **coding only** — method, outcomes (7 codes),
countries (ISO; XX cross-country), sectors and sample as stated, finding + basis. Every study points to its **Research
Publications** record (`sev_coded`: an RP record, one coding per publication); title, authors, venue and date are read from it.
**Date** (lead decision, 1 Dec 2026): the date shown and used by "What's new" is the study's **first public release** (working
paper or preprint: `first_public_on`, its address and how it is known — NBER or arXiv page, ILO page, or Crossref's
registration date of the SSRN or Federal Reserve DOI); the journal date is shown beside it ("Published (journal or final
version)"). Countries not stated in the abstract are shown "Not stated", never inferred. Finding: the abstract's sentence only where its licence allows reuse (CC BY, CC BY-SA, CC0, public domain); otherwise our
neutral description of the outcome measured, never its result. Collection: (a) the curated key studies are read from OpenAlex
and held through Research Publications' own path (a port set by `modules/datasets/index.ts`, boundary rule R1); a study that
RP's topic rules do not admit is held under the curated list's basis (`topics_basis = person`); (b) every RP record that meets
the **written evidence rules** (`socioeconomic/rules.ts`): names AI, has an abstract, states an empirical method (RCT,
quasi-experiment, administrative data, survey, modelling — first match), an outcome in the title or in a sentence naming AI;
excluded: reviews/commentaries/opinion, studies of attitudes (→ opinion tracker), Zenodo self-deposits; ≤ 40 a month.

**30.2 Official indicators** (`socioeconomic-indicators`, `sei_series`, SX-…): Eurostat `isoc_eb_ai` (enterprises using AI,
10+ persons employed) and `isoc_ai_iaiu` (individuals using generative AI tools: in the last 3 months; for work), every
geography except euro-area aggregates. Values, labels, unit and flags as published (strings; ":" kept; flags "period:flag"),
release date, API address, CC BY 4.0. One candidate per series per **release**; the tracker shows the latest approved release
(scope rule). Source `eu-eurostat-isoc-eb-ai` switched from "read by a person" to collected monthly.

**30.3 Public opinion** (`public-opinion-ai`, `spo_findings`, PO-…): survey, organisation, question key and wording, answer,
country, fieldwork, sample, result as published, the table row as the source's words. The collector reads each question of a
curated topline **table by table** (country labels paired with their rows; a page footer run into a row is dropped; a table that
does not read cleanly is noted, nothing proposed). Countries compared only within one question of one survey.

| Tracker | Update path | Sources | Expected load | When a source breaks | Maintained in the admin |
|---|---|---|---|---|---|
| Evidence | monthly collector | `int-socio-key-studies`, `int-openalex-api` (via Research Publications) | 0–10, ~45 min | no coding that month; run note + source health | Observatories → Socioeconomic Evidence; key studies in `socioeconomic/curated.ts` |
| Official indicators | monthly collector | `eu-eurostat-isoc-eb-ai` | none most months; ~106 series once a year (June release), batch approval ~30 min | API error → run note + source health; page keeps the last approved release | Observatories → Socioeconomic Indicators; series in `EUROSTAT_SERIES` |
| Public opinion | collector + manual (point in time, stale after 240 days) | `int-socio-survey-toplines` | ~75 results per added survey (about twice a year), ~30 min | topline unreadable → run note; nothing proposed | Observatories → Public Opinion on AI; surveys in `SURVEYS` |

**Framework additions (small, additive)**: `ChartSpec.kind` `lines` and `points` + `code` (types.ts; `value-charts.ts`, one line
in `chartData`); `TrackerDef.display` (`'risk_register'`), passed by `publicTracker`; site hooks: one dispatch in `Charts.jsx`
(`isValueChart`), one line in `Trackers.jsx`; a CSS rule that lets a key question answered by a timeline, series or dot plot
take the full width. Colours (validated with the dataviz validator, 1 Dec 2026): #00707B, #B47A12, #3B66B0 — worst adjacent
CVD ΔE 16.1, normal ΔE 23.2, contrast ≥ 3:1 (brand-teal chroma warning as in §22); evidence levels also differ by mark
(solid · outlined · hatched), so a speculative scenario never looks like a documented event.

### 31.x Databases vs observatories (owner decision of 1 Dec 2026; docs/architecture/DECISIONS.md)
- **AI Research never lists papers.** The `papers` tracker is a linked view (`view: 'link'`, `database: RESEARCH_PUBLICATIONS_DB`): `GET /v1/observatories/ai-research/trackers/papers` returns `{ view: 'link', database, total, facets }`, no items. The `institutions` tracker is removed (the institutions × topics matrix stays). Every research chart has `link` (`href`, `param`, `columnParam`, `period`): bars, small multiples and matrix cells open `/research-publications/?topics=…&institution=…&from=…&to=…`. The Safety observatory's research view is a linked view too (`params.topics` = the safety topics). **The Research Publications database page must accept `topics` (comma list), `institution`, `type`, `open_access`, `from`, `to`** — owned by the database pages.
- **Relevance rule v2 is the Research Publications inclusion rule**, stated in that dataset's methodology (`inclusion`).
- **Open data**: every table tracker serves `GET /v1/observatories/<key>/trackers/<tracker>/data?format=json|csv|datapackage` — all rows (published only). The CSV's first line is the column header (each name once); licence and method travel in the `Link` header (`rel="license"`, `rel="describedby"`), the JSON envelope (`licence`, `method`, `citation`, `datapackage`) and a Frictionless Tabular Data Package (`?format=datapackage`: licences, sources, column schema). Cells starting `= + - @` are neutralised. Linked views have none (their records belong to the database).
- **The linking contract is served** (coordinator, 1 Dec 2026): `/v1/research-publications/records|stats|export.*` accept `topics` (any of a comma list), `institution` (entity name), `from`/`to` (YYYY-MM; a year-only date is in no month), through the additive `queryFilters` of `ObservatoryDef` (modules/observatory/public.ts); `open_access` and `publication_type` were already filters. The new DRAFT page `/research-publications/` (dbviz `ObsDatabase`, noindex, outside the navigation; `site/src/components/observatory/ResearchPublicationsExplorer.jsx`) reads them, maps `type` → `publication_type`, shows each as a removable chip; its methodology page reads the rules from the API. `ObsDatabase` gained optional `linkFilters`, `aliases`, `recordHref`, `noSummary` (backward-compatible).
- **Site search** (migration 338): the ten record types of the Safety, Risk, Geopolitics, Socioeconomic and field-development trackers are registered with `aip_search_register` (indexed only once a dataset is listed publicly); a hit on a Research Publications record opens `/research-publications/?q=<id>`, one on another observatory record its observatory's `#trackers`. Labels in `site/src/content/search/ui.json` (`hideWhenEmpty`: a chip only once the type has results).
- **Usability hand-offs**: every dark surface of the observatory pages carries `is-dark` (the wordmark stays visible); empty states link to the page's trackers and related databases (Research Publications added to AI Research's related databases).
- **Fable re-check follow-ups**: licences quoted from the page (`licenceQuote`, verified word for word like the weights statement) for the 6 of the 13 new open-weights rows whose page states one (Mistral Small 3, Devstral 2, Mistral Medium 3.5, QwQ-32B, Jamba Reasoning 3B, Jamba2); the DeepSeek (3) and Cohere (4) pages state none, so the licence stays empty. GitHub README date sources: a refused `github.com/<owner>/<repo>` page falls back to `raw.githubusercontent.com/<owner>/<repo>/HEAD/README.md`. Migration 337 adds `aim_models.needs_person` (internal): Falcon-H1R, Granite 3.2 (keep/drop under rule 1), ERNIE 5.5 Flash Preview, GLM-4.5 (date), Command A+ and Kolibri 1.1 (model card) carry the verifier's note and show as a checklist warning; nothing is decided by the backfill.

## 31. Figures of the step-2 collection, Risk and Socioeconomic (1 Dec 2026, scratch copy `obs-step2rs/pg` of `obs-step1/pg`)

Real requests through the platform's HTTP client (robots.txt honoured); every quote and value read by the collectors from the
source that day. Nothing published.
- **Risk register: 44 statements** — 12 definitions (NIST AI 600-1 ×6, International AI Safety Report 2026 ×2 and 2025 ×3, UK
  DSIT 2023 ×1) and 32 assessment statements (documented events 11, potential risk 14, speculative scenario 7) from 10
  assessments; 6 of 12 categories rest on documented events; every quote found again on its page (exact or letter for letter).
- **Security incidents: 65 reports** — MITRE ATLAS 29 (of 85 case studies; 56 exercises/research left out), OpenAI 33 (1,433
  feed items: 1,107 titles not matching, 289 outside the backfill window, 4 roll-ups of months with case pages), Google Threat
  Intelligence Group 1 (20 items; 1 already covered by ATLAS), FBI IC3 advisories 2; Anthropic (24 listing items) and Microsoft
  (10) matched nothing. Precision on manual check: 65/65 are reports of misuse of or attacks on AI systems.
- **Official assessments: 10** (IASR 2026, 2025, Key Update Oct 2025; NIST AI 600-1; UK DSIT 2023; NCSC 2024, 2025; Bletchley
  Declaration; Canada NCTA 2025-26; ENISA Threat Landscape 2025).
- **Evidence: 16 studies** (RCT 8, quasi-experiment 3, survey 2, modelling 3), all new to
  Research Publications (5 held through RP's own topic rules, 11 under the curated basis); finding quoted from the abstract for
  3 (open licence), outcome described for 13. Evidence rules: of 515 publications screened (315 RP records + 200 OpenAlex works
  of RP's socio-labour query), 3 admitted, 3/3 meet the criteria on manual check (a first, looser version admitted 4 with 2
  off-topic; tightened: outcome must sit in a sentence naming AI, attitude studies and Zenodo excluded).
- **Official indicators: 106 series** (enterprises 34, individuals 36, for work 36; release 15 and 5 June 2026); spot-check
  Germany and France against an independent API query: identical.
- **Public opinion: 75 results** (Pew Spring 2025 Global Attitudes Survey, 25 countries × heard a lot / more concerned than
  excited / more excited than concerned); 9 values spot-checked against the topline's layout text: 9/9.
- **Not verified, left out**: EU AI Act on EUR-Lex (HTTP 202 challenge page; systemic-risk definition taken from the IASR
  instead); IASR Second Key Update (no statement naming one category); Anthropic's 2025 threat reports (not in the listing the
  connector reads; GTG-1002 is held as ATLAS AML.CS0069); CISA (robots.txt refused); Eurobarometer (a script application, no
  readable result table); Ipsos AI Monitor (404 at the expected address); "Canaries in the Coal Mine" (Brynjolfsson et al. 2025;
  not found in OpenAlex); Humlum & Vestergaard on SSRN (no abstract; the NBER successor w33777 is used); OECD, ILO and World Bank
  series (not added in this step); per-country Pew sample sizes (not on the methodology page; the overall samples are stated);
  countries of 10 studies (not stated in their abstracts: a person adds them). ATLAS study pages (`atlas.mitre.org/studies/…`)
  answer 404 to an automated request (a script application); the words are verified from the release data.

- **Follow-up (lead review)**: first public release verified for 13 of 16 studies (NBER 4, arXiv 2, SSRN via Crossref 4, OSF,
  World Bank, ILO); not verified, journal date kept: Bastani et al. (PNAS 2025), Kestin et al. (Sci. Rep. 2025), Humlum &
  Vestergaard (PNAS 2024). "What's new" looks back three months at most; time axes of matrices (`years: true`) show every year;
  matrix row labels wrap instead of an ellipsis.

- **After the independent fact-check (lead decisions)**: dates kept at the source's precision with a `date_basis` (shared
  rules in `trackers/dates.ts`: ATLAS start-date granularity; OpenAI case pages → the report's month; the OpenAlex 1-January
  rule only where no precision is stored); "state-linked" only on explicit attribution (`STATE_ATTRIBUTION`), a country,
  language or place → "not stated (origin: …)", ATLAS "Unknown" → not stated; ATLAS techniques by a written crosswalk that keeps
  "Impersonation" and "Financial Harm" as their own codes and adds no category beyond cybersecurity; Bletchley statements →
  potential risk; Canada NCTA dated by the page's "Date modified" (flagged); NIST AI 600-1 shown as defining 6 categories
  (assessments: `risks_defined`; chart "define and assess"); three study first releases added (one flagged). 23 incident items
  still lack a technique or a category: they stay in review (blocking check). Growth list: ENISA Threat Landscape 2026
  (`ai-risk/curated.ts` `TO_ADD`). Changes for re-verification: `scratchpad/obs-step2rs/fable-corrections.json` (174 field changes).

Rollback: the headers of migrations 315–319 (triggers dropped, items archived, datasets retired); `registry.ts` back to the
in-build entries; the hooks in `query.ts`, `Charts.jsx`, `Trackers.jsx`; the source rows (`eu-eurostat-isoc-eb-ai` back to
"read by a person").

### 28a. Lead review of 1 Dec 2026 (applied)
- **Key questions: one full-width card per question** on every observatory page (`.obs-questions` is one column), so no
  half-width card leaves an empty area beside it.
- **Public AI investments are not public** until the tracker holds **at least 10 items from at least 6 jurisdictions**
  (`INVESTMENTS_PUBLIC_RULE` in `trackers/safety-geopolitics.ts`). The record type, the collector and the Strategic Measures
  workspace in the admin keep them; at the threshold a person adds `INVESTMENTS`, `INVESTMENTS_CHART` and its question back to
  `geopoliticsProduct()`. Geopolitics Q3 is now "Which export-control and chip measures were added in the last 12 months,
  and of what kind?" (stacked columns by type over 12 months; figure: measures of the last 12 months).
- **Amounts** are shown as a normalised figure in their own currency ("R$ 23 billion"); the source's own words (e.g. "até R$ 23
  bilhões em quatro anos") appear only in the drawer, as "Amount in the source's words".
- **Thresholds coverage note** beside the scale chart (`ChartSpec.note`, served with the chart): EU and US only so far;
  California, New York and South Korea need a person to read sources that block automated access.
- Owner decisions 1–4 of §5.4 of the wording pack: approved as proposed (no evaluation tracker; no strategy or agreement
  trackers; "Not yet assessed" with only the Seoul promise rule-proposed; EU Code relevance threshold, 9 of 24).

### 28b. Corrections after the independent fact-check (Fable 5.2, 1 Dec 2026)
Changed items, old → new with their sources: `scratchpad/obs-sg/fable-corrections.json` (26 items).
- **Date meaning and precision.** A date is stored as precisely as its source gives it (YYYY, YYYY-MM or YYYY-MM-DD), never
  with a made-up day, and with how it is known: Safety frameworks `date_basis` (stated in the document · on the developer's
  page · from the PDF's metadata, kept to the month · from the file name) and `date_evidence`; commitments `made_on_basis`
  (what the date is), `signed_on` (only when a source states a signature date) and `signed_on_note`, `delivery_on_basis`.
  A date from metadata or a file name sets `needs_person` (internal; a warning in the admin checklist and the review note).
- **EU Code of Practice (9 items):** the date is the Code's publication (10 July 2025), labelled "Date of the instrument";
  signature date: "not stated by the Commission".
- **NVIDIA:** "Applicable from August 2025" is applicability, not publication; the month is February 2025 from the PDF's own
  CreationDate (2025-02-11). Its Seoul delivery is now "not yet assessed" by the rule (dated only to the due month), flagged
  for a person. **xAI:** the February 2025 "Risk Management Framework (Draft)" is added (date from its file name, 2025.02.20,
  flagged); xAI's Seoul delivery is "done after the stated date" on that draft, flagged "needs a person".
- **Completeness:** Anthropic RSP 2.0, 3.2, 3.3 and 3.4 added from anthropic.com/responsible-scaling-policy (27 versions in
  all). "Latest" and "first" are now "in the tracker" everywhere; the frameworks tracker states its coverage. Meta, Cohere,
  OpenAI (Frontier Governance Framework) and G42 remain out (undated documents or HTTP 503).
- **Federal Register:** the quote is the abstract's first two sentences by an abbreviation-aware splitter (U.S., Inc., No.,
  e.g. …; `firstSentences`); procedural notices whose own text says "This document/notification extends … / corrects …" are
  excluded (`FR_PROCEDURAL`); a rule that also extends a comment period is kept. Result: 15 rules (2022-26662 and 2023-27588
  dropped; 6 quotes re-cut).

**Corrections after the independent check (1 Dec 2026, migration 336; `scratchpad/obs-step2/fable-corrections.json`).**
- **Date rule.** A release date is the developer's first public announcement (newsroom, blog, release notes, the model card's
  own release date): `aim_models.announced_basis = 'announcement'`, the date string checked on its source (`dateSource`).
  The official repository's creation time is only a fallback, `'repository_created'`, shown as "(repository created)" with
  a note. 143 of the 146 releases are dated by announcement; 3 by repository (GLM-4.5, ERNIE 4.5, ERNIE 5.5 Flash Preview:
  no dated announcement could be fetched).
- **Significant-release rule v3** (`ai-models/sources.ts`, the tracker's inclusion text): not releases — fine-tunes and
  derivatives of another developer's or the developer's own earlier model (as the card or post says); size or format
  variants of a release already tracked; weights re-published for a model released before the window; availability,
  pricing or API changes; dated checkpoints, quantisations, adapters, drafts, rerankers, embeddings. Previews count only as
  the first announcement of a new version with no later release of that version tracked (one entry, earliest date);
  modality or task variants only when announced as a distinct new model in their own launch post. Applied: 8 entries
  dropped (o1 API availability, MAI Thinking 1 duplicate, DeepSeek-V3.2 merged into its V3.2-Exp entry, Phi-4-reasoning,
  Phi-4-reasoning-vision, Llama-3.3-Nemotron-Super, OLMo 2 32B, Grok 2 weights); o1 recorded at 5 Dec 2024; "Seven MAI
  models" replaced by MAI Thinking 1, MAI Code 1 Flash, MAI Image 2.5, MAI Transcribe-1.5, MAI Voice 2; Claude Mythos 5 not
  added (the page: "the same model as Fable 5, but with the safeguards lifted"); every borderline decision recorded.
- **Weights**: 13 announcements' own words that the weights are published added. **Disclosure**: the Claude Opus 5 system
  card read (one-off 80 MB limit; framework, legal regimes, UK AISI testing), the Gemini 4 Carbon report read (the earlier
  link was Argon's), Mistral Large 4 card + training hardware recorded as "Partly stated" (`compute_detail
  'hardware_only'`, never counted as compute disclosed), Granite 4.1 safety benchmark scores; capability benchmark rows are
  no longer read as safety evaluation results (DeepSeek-V4.1-Flash, Kimi K3.1 Pro, GLM-5.3). **Compute**: 3 items dropped by
  the inclusion rule (an engineering explainer, a policy post, supply-chain purchasing) → 22. `DEVELOPER_NAME_MAP` also maps
  "SpaceXSI" to xAI.
- Scratch copy rebuilt (the earlier copy would no longer open in PGlite after an interrupted write; kept as
  `obs-step2/pg-broken-0736`): models 148 open (146 verified + 2 newsroom posts for a reviewer to reject), compute 36.

## 29. The dividing rule applied (owner decision of 1 Dec 2026; migration 355)

"Databases are the record of how AI is governed. Observatories watch how AI itself, and its effects, are changing."
(`docs/architecture/DECISIONS.md`, "Databases vs observatories: the dividing rule".) What moved, and where it lives now:

| Was (AI Geopolitics observatory, Strategic Measures) | Now (Global AI Law & Standards Database) | Reviewed in the admin |
|---|---|---|
| 6 compute thresholds in law (`ogm_measures`, track threshold) | **threshold values of the AI Law Provision Matrix** (`lpm_threshold_values`, provision `systemic_risk_threshold`): attached to the instrument's Law & Standards record (EU AI Act 2, EO 14110 3) or to its Law & Standards candidate (AI Diffusion rule 1) | Law & Standards → Provision Matrix → Threshold values (approve once the instrument is a record) |
| 18 export controls & chip measures (track export_control) | **Law & Standards records** of the new subtypes `export_control` and `chip_policy` (kind legal; `intel/taxonomy.ts`): 17 candidates through the normal intake (`intel_proposals`, pending) and 1 linked to its existing record (BIS 2026-00789) | Law & Standards → Verification queue (`#/hub/verify/<id>`), like every new record |
| Public AI investments (track investment) | **stay in the observatory** (not governance instruments); hidden until ≥ 10 items from ≥ 6 jurisdictions | Strategic Measures workspace |

- **No data loss.** Backups before the change: `ogm_measures_backup_355`, `obs_records_backup_355` (and, for the scratch copy, a
  compressed copy of the whole database, `scratchpad/obs-sg/pg-backup-before-355.tgz`). Nothing is deleted: the moved
  observatory items are `archived` with a reason; `lsg_moves` lists every move (old id → record / candidate / threshold value).
  Verification carried across: each value and candidate carries the fact-check verdict (`verification`, `checks`).
- **Views, not copies.** The Geopolitics trackers "Compute & capability thresholds in law" and "Export controls & chip policy"
  are view trackers (`TrackerDef.fromView`; `obsv_ls_thresholds`, `obsv_ls_export_controls`): their key questions and charts are
  unchanged, every row links to its Law & Standards record, and a row is public only when the database published it.
- **Collectors moved, rules kept.** `strategic-measures/governance-feed.ts` (job `law_standards_governance_feed`, dataset
  law-and-standards): the Federal Register BIS rules (inclusion rule, abbreviation-aware quote, procedural-notice exclusion)
  and the official pages of the curated thresholds and chip measures now create Law & Standards candidates and threshold
  values — never twice (same Federal Register number, official address, or value/unit/article). Still queued by the monthly
  cycle (`scheduleObservatoryCollection`, step `observatory-datasets-collect`); each source's own `frequency_hours` (30 days)
  decides when it is due — configurable in the source registry.
- **Guard.** `ogm_investments_only`: Strategic Measures accepts only investments from now on.
- **Tests.** `observatory-safety-geopolitics.test.ts`: the observatory refuses governance items; the feed proposes a Federal
  Register rule once; "no duplication: a governance instrument appears in exactly one store".

## 32. First-release approval of the trackers (lead decisions of 1 Dec 2026)

Owner decision of 1 Dec 2026 (docs/architecture/DECISIONS.md, "First-release approval delegated to the lead engineer"):
the first release of each tracker may be approved under the AI-checked basis for items the independent check confirmed;
every later item is approved by a person. Job: `npm run first-release:approve -- --target <dataset> [--confirm]`
(`api/src/jobs/first-release-approve.ts`), replayed by the data release (`npm run data:release`, manifest
`api/data/releases/2026-12-01.json`).

- **Summary not asked of tracker record types.** A tracker row shows the coded fields and the source's own words, never a
  summary, so the checklist item "summary length" is left out for the eleven tracker record types
  (`ObservatoryDef.publicSummary = false`: AI Models, Field Developments, Safety Commitments, Safety Frameworks, Strategic
  Measures, AI Risk Register, AI Security Incidents, AI Risk Assessments, Socioeconomic Evidence, Socioeconomic Indicators,
  Public Opinion on AI). Every other checklist item stays, warnings included ("Disclosure items checked" remains a
  person's task). Research Publications and the databases keep the summary item.
- **Release gate on the FINAL verdicts** (`api/src/modules/verification/release-gate.ts`): a first-release campaign must
  reach the target's minimum precision (0.95) on the checker's final verdicts, after its corrections and re-check; "needs a
  person" is not decided, and those items stay in review. With fewer than 20 decided verdicts (AI Risk Assessments,
  Strategic Measures) only items individually confirmed in the re-check are released and the target is flagged
  ("Small verification sample" in System health).
- **First-pass precision is a rule-quality metric**, not a gate: the share of collected values the checker confirmed at
  its first pass. Below 0.95 it raises "Rule review needed: <target>" in System health (today: Safety Frameworks, AI Risk
  Register, AI Security Incidents, AI Risk Assessments, Socioeconomic Evidence); the collection rules are reviewed before
  the next monthly update.
- **The same item that was checked**: verdicts are matched by stable keys (an item's id is md5 of dataset and origin key;
  Frontier entries by model name and source address); the verdict's source address must be among the item's sources and
  the value the checker saw must still be in the item, so anything that changed at the source stays in review.
- **Research Publications** has no independent check yet: everything stays in review until a verification campaign is run.
- After a target's first approval run its first release is closed (`aip_targets.first_release_open = false`); items still
  in review that were collected outside a monthly run are adopted into a run by a person (fail-closed gate, migration 358).
- **News digest** (`npm run news:first-release`, `api/src/jobs/news-first-release.ts`): one day only — a program check of
  every item (page fetched, publisher headline found, date inside the 36-hour window, source not refused by robots.txt)
  is recorded as verdicts (target `news`); the day is approved under the AI-checked basis only when every item passes,
  otherwise it waits for the owner. The news first release is then closed: every later day is the owner's one-click
  approval.

## 33. Figure rules after the methodology audit (1 Dec 2026; docs/METHODOLOGY-CODE-GAPS.md, tests in `api/test/methodology-audit-fixes.test.ts`)

One page of rules that every tracker figure and chart now follows (`trackers/dates.ts`, `trackers/query.ts`):

- **Dates of different precision** (`onOrAfterSql`, `inLastMonthsSql`, `inMonthsBeforeSql`, `fromTodaySql`): a date is
  compared at its own precision. Against a boundary day, a month-precision date counts when its month is the boundary's
  month or later, a year-precision date when its year is the boundary's year or later; "before" is the exact opposite. Used
  by the Frontier figures "open weights, last 12 months / the 12 months before" (on the release date the tracker shows:
  announcement, else first source), Geopolitics "measures of the last 12 months" and Research "conferences from today".
  A registry headline never types `>= to_char(now() …)` itself.
- **Monthly charts** serve three counts apart: `outside_window` (a month outside the window), `year_only` (dated to the
  year only — not "undated") and `undated` (no usable date).
- **Caps** (`DRAW_CAP` 400 marks; `VALUE_CAP` 2,000 value series; `FEED_CAP` 400 items of one month): the newest items are
  drawn, and every capped chart serves `items_total`, `drawn`, `not_drawn`, `draw_cap` and a note when anything is left
  out. The feed counts its months in SQL over every item and serves `not_listed`.
- **Bars and matrices**: for a list field an item counts once per value (`multi_value`, `counting_note`); `other.total`
  counts ITEMS once (`other.value_counts` is the sum of the hidden bars).
- **Shares** (`sharePercent`): two counts and one whole per cent, half up, "<1" / ">99" at the ends, none without a
  denominator; `rounding_rule` is served with the headlines.
- **No dated sentence in a rule**: a chart with `coverage: true` serves the months its items cover, computed.
- **Served statuses** (`SERVED_STATUS_SQL`): every catalogue status except `planned` and `retired`.
- **Vocabulary**: a target is "stale", a record "possibly outdated", a point-in-time tracker "due for re-compilation"
  (`upkeep.pointInTime.reviewAfterDays`; `targets/registry.ts` `FRESHNESS_VOCABULARY`).
- **Targets**: a view tracker names its own target (`TrackerDef.target`); `trackerTargets(key)` must equal the registry's
  list for the observatory (test).
- **Rule 3 of Sources & method** states the three approval bases (first release: independent AI check or a person;
  monthly updates: a person and the owner's approval). No served text says "checked by a person" where that is untrue.

