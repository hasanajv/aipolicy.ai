# Frontier AI & Model Intelligence Observatory — tracker codebook

**Codebook version 1.0.0** · written 2026-12-01 from the code · observatory key `frontier-ai` · catalogue id `frontier-ai-observatory` (status `in_development`, not yet listed in the public catalogue) · stage `active`.

Machine-readable: [`json/observatory-frontier-ai.json`](json/observatory-frontier-ai.json). Source of truth: `api/src/modules/observatories/trackers/` (`registry.ts`, `safety-geopolitics.ts`, `risk-socioeconomic.ts`, `types.ts`, `query.ts`). Shared conventions: [COMMON.md](COMMON.md).

## 1. Purpose and scope

DRAFT — Which models are released, by whom, with what they are stated to do — and the compute behind them.

An observatory is a monitoring service with its own sources and trackers ("what is changing, what does it mean"); it is not a database. Under the dividing rule (owner decision of 1 Dec 2026), a legal or official governance instrument lives in a database once; an observatory shows it only as a view that links back. A tracker is **defined, not programmed**: it reads one record type of the shared scaffold (or, for a database view, an SQL view), with a written scope rule, fields with codebooks, filters, sorts, charts and notes. No AI is used anywhere in a tracker; ordering is never a ranking (`trackers/types.ts`).

Datasets this observatory shows (Target Registry): [`ai-models`](ai-models.md), [`observatory-developments`](observatory-developments.md).

## 2. Trackers

| Tracker | Reads | View | Scope (in words) |
|---|---|---|---|
| [Model tracker](#tracker-models) | `ai-models` / `aim_models` | table | Every AI Models record: models announced in the developers' official newsrooms or published in their official Hugging Face organisations. |
| [Model disclosure](#tracker-disclosures) | `ai-models` / `aim_models` | table | AI Models items whose disclosure a person (or the verified backfill) has checked in the developer's own materials. |
| [Compute & infrastructure](#tracker-compute) | `observatory-developments` / `obd_developments` | table | Developments of the Frontier AI observatory of the kind "compute & infrastructure". |
| [Developer profiles](#tracker-developers) | `ai-models` / `aim_models` | profiles | Every AI Models record: models announced in the developers' official newsrooms or published in their official Hugging Face organisations. |

<a id="tracker-models"></a>
### Tracker: Model tracker (`models`)

DRAFT — AI models as their developers announce and publish them: developer, date, open or closed weights, modalities, licence, and the capabilities and benchmark results the developer states. Never ranked.

**Unit of observation:** one item = one record of `ai-models` (one model), read from `aim_models`. Field-level codebook of the underlying records: [ai-models.md](ai-models.md).

**Scope rule.** Every AI Models record: models announced in the developers' official newsrooms or published in their official Hugging Face organisations.

**Inclusion criteria (verbatim from code):**

- DRAFT — A significant release: a new model, or a new version number, announced by its developer on its own newsroom, blog, release notes or model card, or published in its official Hugging Face organisation (a written list of accounts).
- DRAFT — Not separate releases: fine-tunes and derivatives of another developer's or the developer's own earlier model (as the card or post says); size or format variants of a release already tracked; weights re-published for a model released before the window; availability, price or API changes; dated checkpoints, quantisations, adapters, drafts, rerankers and embedding models.
- DRAFT — A preview or experimental version counts only as the first announcement of a new version with no later release of that version tracked (one entry, earliest date). A variant (Vision, Reasoning, Translate, Omni, Flash …) counts only when announced as a distinct new model in its own launch post.
- DRAFT — The date is the developer's first public announcement; the creation date of the official repository is used only when no dated announcement exists, and is marked "repository created".
- DRAFT — A newsroom post qualifies only when its title names a model family of the written list; a person decides and rejects anything else.

**Item title:** `coalesce(t.model_name, o.title)` · **Item date:** `coalesce(t.announced_on, (SELECT x.date::text FROM obs_sources x WHERE x.record_id = o.id AND x.date IS NOT NULL ORDER BY x.position LIMIT 1))` · **date basis:** `CASE WHEN t.announced_on IS NOT NULL THEN coalesce(t.announced_basis, 'announcement') WHEN (SELECT x.date::text FROM obs_sources x WHERE x.record_id = o.id AND x.date IS NOT NULL ORDER BY x.position LIMIT 1) IS NOT NULL THEN 'first_source' END`

The item date is a partial date (`YYYY`, `YYYY-MM` or `YYYY-MM-DD`); its precision is its length (COMMON.md §7).

**Fields** (SQL expressions are constants over `o` = `obs_records` and `t` = the item table; "codebook" names the list of allowed values):

| Key | Label | Kind | Codebook | Note shown with the value | Value (SQL) |
|---|---|---|---|---|---|
| `model` | Model | text |  |  | `coalesce(t.model_name, o.title)` |
| `developer` | Developer | text |  |  | `CASE t.developer_name WHEN 'Amazon Web Services' THEN 'Amazon' WHEN 'AWS' THEN 'Amazon' WHEN 'Google DeepMind' THEN 'Google' WHEN 'SpaceX Super Intelligence' TH…` |
| `date` | Date | date |  | The developer's first public announcement; where none could be found, the creation date of its official repository, marked "repository created". | `coalesce(t.announced_on, (SELECT x.date::text FROM obs_sources x WHERE x.record_id = o.id AND x.date IS NOT NULL ORDER BY x.position LIMIT 1))` |
| `weights` | Weights | enum | `ai-models`.`weights_access` |  | `t.weights_access` |
| `modalities` | Modalities | enum_list | own list | As stated by the developer or its official repository; not independently verified by aipolicy. | `t.modalities` |
| `licence` | Licence | text |  | As the developer names it. | `t.licence_stated` |
| `parameters` | Parameters | text |  | As stated by the developer or its official repository; not independently verified by aipolicy. | `t.parameters_stated` |
| `capabilities` | Stated capabilities | text |  | As stated by the developer or its official repository; not independently verified by aipolicy. | `t.capabilities_stated` |
| `benchmarks` | Benchmark results | list |  | Benchmark — setting — result, exactly as stated; results under different settings are not comparable. Never combined into a score or ranked. | `t.benchmark_results` |
| `benchmarks_by` | Results stated by | enum | `ai-models`.`benchmarks_stated_by` |  | `t.benchmarks_stated_by` |
| `model_card` | Model card | url |  |  | `t.model_card_url` |
| `source_url` | Source | url |  |  | `(SELECT x.url FROM obs_sources x WHERE x.record_id = o.id ORDER BY (x.role = 'establishes_status') DESC, x.position LIMIT 1)` |
| `source_title` | Source title | text |  |  | `(SELECT x.title FROM obs_sources x WHERE x.record_id = o.id AND coalesce(x.source_type, '') <> 'model_repository' ORDER BY x.position LIMIT 1)` |
| `quote` | In the developer's words | text |  | Quoted from the developer's own page or model card, word for word. | `(SELECT coalesce(x.quote, x.title) FROM obs_sources x WHERE x.record_id = o.id AND (x.quote IS NOT NULL OR coalesce(x.source_type, '') <> 'model_repository') OR…` |

Allowed values of **`weights`** (Weights):

| Code | Label | Definition |
|---|---|---|
| `open_weights` | Open weights | The developer publishes the model weights for download (under the licence it states; access may require accepting the licence). |
| `closed_weights` | Closed weights | The developer states that the model is available only through its products or API; the weights are not published. |
| `not_stated` | Not stated | The sources consulted do not state whether the weights are published. |

Allowed values of **`modalities`** (Modalities):

| Code | Label | Definition |
|---|---|---|
| `text` | Text |  |
| `code` | Code |  |
| `image` | Images |  |
| `audio` | Audio |  |
| `speech` | Speech |  |
| `video` | Video |  |
| `3d` | 3D |  |
| `robotics_action` | Robot actions |  |
| `embedding` | Embeddings |  |
| `other` | Other |  |

Allowed values of **`benchmarks_by`** (Results stated by):

| Code | Label | Definition |
|---|---|---|
| `developer` | Stated by the developer | The developer reports the result itself (model card, technical report, announcement). Not independently verified. |
| `third_party` | Stated by a third party | An evaluator other than the developer reports the result; independence only as that source states it. |

Columns shown: `model`, `developer`, `date`, `weights`, `licence`. Filters: `developer` (values), `weights` (enum), `modalities` (enum_list). Sorts: Date (newest first); Developer (A–Z); Model (A–Z) (default `date`). Sorts are by date, name or title — never by a benchmark, a count or a score.

**Notes shown beside the tracker:**

- DRAFT — Capabilities and benchmark results are shown as the developer states them, with the source; aipolicy does not test models.
- DRAFT — Never ranked: the order is by date, developer or name. Results measured under different settings are not comparable.

**Compare:** up to 4 items side by side on developer, date, weights, modalities, licence, parameters, capabilities, benchmarks, benchmarks_by, model_card. DRAFT — Side by side as each developer states it. The table does not say which model is better: results under different settings are not comparable.

**Evidence class:** computed for every item by the Knowledge Engine rule (COMMON.md §6.5).

**Upkeep:**

| Upkeep | Value |
|---|---|
| Path | monthly_collector |
| Sources | int-huggingface-hub-models, openai, anthropic, google-deepmind, google-ai, meta-ai, microsoft-ai, mistral, qwen, deepseek, xai, cohere, aleph-alpha, nvidia, apple-ml, ibm, aws-ml |
| Expected review load | about 10–25 candidates a month after the significant-release rule; about 60 minutes a month |
| When a source breaks | A source that fails is shown in the admin's source health and in the collection runs of the Trackers tab; the page states the date of the last successful collection. Releases missed while a source is down are found by the next run (45-day window) or added by hand. |
| Maintained by | Frontier AI reviewer — admin: Observatories › Frontier AI & Models › Trackers (review list) and Approvals |

<a id="tracker-disclosures"></a>
### Tracker: Model disclosure (`disclosures`)

DRAFT — For each major model release, what its developer published and where: a model or system card, the training compute, safety evaluation results, external or government testing, the safety framework it refers to, the licence and the legal regimes it names. Facts with their sources — no score, no ranking.

**Unit of observation:** one item = one record of `ai-models` (one model), read from `aim_models`. Field-level codebook of the underlying records: [ai-models.md](ai-models.md).

**Scope rule.** AI Models items whose disclosure a person (or the verified backfill) has checked in the developer's own materials.

SQL (over `o` = `obs_records`, `t` = the item table): `t.disclosure_checked_on IS NOT NULL`

**Inclusion criteria (verbatim from code):**

- DRAFT — Major model releases of the model tracker whose disclosure has been checked (first release: by an independent AI check against the developer's official materials; later additions: by a person): at least the latest flagship release of each developer in the tracker; more as they are checked.

**Item title:** `coalesce(t.model_name, o.title)` · **Item date:** `coalesce(t.announced_on, (SELECT x.date::text FROM obs_sources x WHERE x.record_id = o.id AND x.date IS NOT NULL ORDER BY x.position LIMIT 1))`

The item date is a partial date (`YYYY`, `YYYY-MM` or `YYYY-MM-DD`); its precision is its length (COMMON.md §7).

**Fields** (SQL expressions are constants over `o` = `obs_records` and `t` = the item table; "codebook" names the list of allowed values):

| Key | Label | Kind | Codebook | Note shown with the value | Value (SQL) |
|---|---|---|---|---|---|
| `model` | Model | text |  |  | `coalesce(t.model_name, o.title)` |
| `developer` | Developer | text |  |  | `CASE t.developer_name WHEN 'Amazon Web Services' THEN 'Amazon' WHEN 'AWS' THEN 'Amazon' WHEN 'Google DeepMind' THEN 'Google' WHEN 'SpaceX Super Intelligence' TH…` |
| `date` | Released | date |  |  | `coalesce(t.announced_on, (SELECT x.date::text FROM obs_sources x WHERE x.record_id = o.id AND x.date IS NOT NULL ORDER BY x.position LIMIT 1))` |
| `card` | Model or system card | enum | own list |  | `CASE WHEN t.model_card_url IS NOT NULL THEN 'stated' WHEN t.disclosure_checked_on IS NOT NULL THEN 'not_found' END` |
| `card_url` | Model or system card (link) | url |  |  | `t.model_card_url` |
| `compute` | Training compute | enum | own list |  | `CASE WHEN t.compute_stated IS NOT NULL AND t.compute_detail = 'hardware_only' THEN 'partial' WHEN t.compute_stated IS NOT NULL THEN 'stated' WHEN t.disclosure_c…` |
| `compute_text` | Training compute (as stated) | text |  | The developer's words, quoted. | `t.compute_stated` |
| `compute_url` | Source of the training compute | url |  |  | `t.compute_source_url` |
| `evals` | Safety evaluation results | enum | own list |  | `CASE WHEN t.evals_stated IS NOT NULL THEN 'stated' WHEN t.disclosure_checked_on IS NOT NULL THEN 'not_found' END` |
| `eval_domains` | Evaluation domains (as stated) | enum_list | own list |  | `t.evals_domains` |
| `evals_text` | Safety evaluation results (as stated) | text |  | The developer's words, quoted; results as the developer reports them, not independently verified. | `t.evals_stated` |
| `evals_url` | Source of the evaluation results | url |  |  | `t.evals_source_url` |
| `external` | External or government testing | enum | own list |  | `CASE WHEN t.external_testing_stated IS NOT NULL THEN 'stated' WHEN t.disclosure_checked_on IS NOT NULL THEN 'not_found' END` |
| `external_text` | External or government testing (as stated) | text |  | As the developer states it. | `t.external_testing_stated` |
| `external_url` | Source of the external testing | url |  |  | `t.external_testing_source_url` |
| `framework` | Safety framework referenced | enum | own list |  | `CASE WHEN t.framework_stated IS NOT NULL THEN 'stated' WHEN t.disclosure_checked_on IS NOT NULL THEN 'not_found' END` |
| `framework_text` | Safety framework (as stated) | text |  |  | `t.framework_stated` |
| `framework_url` | Source of the framework reference | url |  |  | `t.framework_source_url` |
| `licence` | Licence | text |  | As the developer names it. | `t.licence_stated` |
| `legal` | Legal regimes named | enum | own list |  | `CASE WHEN t.legal_regimes_stated IS NOT NULL THEN 'stated' WHEN t.disclosure_checked_on IS NOT NULL THEN 'not_found' END` |
| `legal_text` | Legal regimes (as stated) | text |  | As the developer states it; not a legal assessment by aipolicy. | `t.legal_regimes_stated` |
| `legal_url` | Source of the legal regimes | url |  |  | `t.legal_regimes_source_url` |
| `checked` | Checked on | date |  | "Not found" means not found in the developer's published materials we checked, as of this date. | `t.disclosure_checked_on` |
| `materials` | Materials checked | list |  |  | `t.disclosure_materials` |
| `unread` | Linked but not read | list |  | For example a PDF larger than the collector's size limit: an item may be stated there. | `t.disclosure_unread` |
| `disclosed` | Items published | enum_list | own list |  | `array_remove(ARRAY[CASE WHEN t.model_card_url IS NOT NULL THEN 'model_card' END, CASE WHEN t.compute_stated IS NOT NULL AND coalesce(t.compute_detail, 'training…` |
| `source_url` | Source | url |  |  | `(SELECT x.url FROM obs_sources x WHERE x.record_id = o.id ORDER BY (x.role = 'establishes_status') DESC, x.position LIMIT 1)` |

Allowed values of **`card`** (Model or system card):

| Code | Label | Definition |
|---|---|---|
| `stated` | Published | Found in the developer's published materials, with the source's words. |
| `partial` | Partly stated | The developer states the hardware used (e.g. a number of GPUs) but not the training compute (FLOP or GPU-hours). |
| `not_found` | Not found | Not found in the developer's published materials we checked, as of the date of the check (the materials are listed). |

Allowed values of **`compute`** (Training compute):

| Code | Label | Definition |
|---|---|---|
| `stated` | Published | Found in the developer's published materials, with the source's words. |
| `partial` | Partly stated | The developer states the hardware used (e.g. a number of GPUs) but not the training compute (FLOP or GPU-hours). |
| `not_found` | Not found | Not found in the developer's published materials we checked, as of the date of the check (the materials are listed). |

Allowed values of **`evals`** (Safety evaluation results):

| Code | Label | Definition |
|---|---|---|
| `stated` | Published | Found in the developer's published materials, with the source's words. |
| `partial` | Partly stated | The developer states the hardware used (e.g. a number of GPUs) but not the training compute (FLOP or GPU-hours). |
| `not_found` | Not found | Not found in the developer's published materials we checked, as of the date of the check (the materials are listed). |

Allowed values of **`eval_domains`** (Evaluation domains (as stated)):

| Code | Label | Definition |
|---|---|---|
| `bio` | Biology and chemistry |  |
| `cyber` | Cybersecurity |  |
| `autonomy` | Autonomy and self-improvement |  |
| `other` | Other |  |

Allowed values of **`external`** (External or government testing):

| Code | Label | Definition |
|---|---|---|
| `stated` | Published | Found in the developer's published materials, with the source's words. |
| `partial` | Partly stated | The developer states the hardware used (e.g. a number of GPUs) but not the training compute (FLOP or GPU-hours). |
| `not_found` | Not found | Not found in the developer's published materials we checked, as of the date of the check (the materials are listed). |

Allowed values of **`framework`** (Safety framework referenced):

| Code | Label | Definition |
|---|---|---|
| `stated` | Published | Found in the developer's published materials, with the source's words. |
| `partial` | Partly stated | The developer states the hardware used (e.g. a number of GPUs) but not the training compute (FLOP or GPU-hours). |
| `not_found` | Not found | Not found in the developer's published materials we checked, as of the date of the check (the materials are listed). |

Allowed values of **`legal`** (Legal regimes named):

| Code | Label | Definition |
|---|---|---|
| `stated` | Published | Found in the developer's published materials, with the source's words. |
| `partial` | Partly stated | The developer states the hardware used (e.g. a number of GPUs) but not the training compute (FLOP or GPU-hours). |
| `not_found` | Not found | Not found in the developer's published materials we checked, as of the date of the check (the materials are listed). |

Allowed values of **`disclosed`** (Items published):

| Code | Label | Definition |
|---|---|---|
| `model_card` | Model or system card | The developer published a model card, system card or safety report for the model (link). |
| `training_compute` | Training compute | The developer states the compute used to train the model (as stated, e.g. in FLOP or GPU-hours). |
| `safety_evaluations` | Safety evaluation results | The developer publishes results of safety or dangerous-capability evaluations (biology, cybersecurity, autonomy …), as stated. |
| `external_testing` | External or government testing | The developer states that external evaluators or a government body tested the model before deployment. |
| `safety_framework` | Safety framework referenced | The developer refers to its own safety framework (e.g. a responsible scaling policy or preparedness framework) for this model. |
| `legal_regimes` | Legal regimes named | The developer names the legal regimes it says apply (e.g. the EU AI Act, its Code of Practice), as stated. |

Columns shown: `model`, `developer`, `card`, `compute`, `evals`, `external`, `framework`, `licence`, `legal`. Filters: `developer` (values), `disclosed` (enum_list). Sorts: Released (newest first); Developer (A–Z); Model (A–Z) (default `date`). Sorts are by date, name or title — never by a benchmark, a count or a score.

**Notes shown beside the tracker:**

- DRAFT — Facts, each with its source and the developer's own words. No score, no ranking and no total: publishing an item says nothing about its quality.
- DRAFT — "Not found" means not found in the developer's published materials we checked, as of the date shown; the materials read are listed in each row's details.

**Evidence class:** computed for every item by the Knowledge Engine rule (COMMON.md §6.5).

**Upkeep:**

| Upkeep | Value |
|---|---|
| Path | collector_and_manual |
| Sources | the model tracker's sources (each new model candidate carries the disclosure checklist), the developers' model cards, system cards and safety reports |
| Expected review load | about 5–15 frontier releases a month; about 120 minutes a month |
| When a source breaks | Nothing is collected for this tracker by itself: a model approved without the check simply does not appear here. The admin lists approved models whose disclosure is not yet checked (checklist item "Disclosure items checked"). |
| Maintained by | Frontier AI reviewer — admin: AI Models record › Disclosure fields, filled while approving the model |

<a id="tracker-compute"></a>
### Tracker: Compute & infrastructure (`compute`)

DRAFT — Announcements about chips, accelerators, data centres, supercomputers and compute capacity, from the companies' own newsrooms, each with the announcement's own words.

**Unit of observation:** one item = one record of `observatory-developments` (one development), read from `obd_developments`. Field-level codebook of the underlying records: [observatory-developments.md](observatory-developments.md).

**Scope rule.** Developments of the Frontier AI observatory of the kind "compute & infrastructure".

SQL (over `o` = `obs_records`, `t` = the item table): `t.observatory = 'frontier-ai' AND t.kind = 'compute_infrastructure'`

**Inclusion criteria (verbatim from code):**

- DRAFT — An announcement by the company itself, on its own newsroom, of chips, accelerators, data centres, supercomputers or compute capacity (the post's title matches the written compute rule; a person decides).
- DRAFT — Not included: explainers, opinion pieces, letters, sustainability features and customer stories.

**Item title:** `o.title` · **Item date:** `t.event_date`

The item date is a partial date (`YYYY`, `YYYY-MM` or `YYYY-MM-DD`); its precision is its length (COMMON.md §7).

**Fields** (SQL expressions are constants over `o` = `obs_records` and `t` = the item table; "codebook" names the list of allowed values):

| Key | Label | Kind | Codebook | Note shown with the value | Value (SQL) |
|---|---|---|---|---|---|
| `actor` | Company | text |  |  | `array_to_string(ARRAY(SELECT CASE a WHEN 'Amazon Web Services' THEN 'Amazon' WHEN 'AWS' THEN 'Amazon' WHEN 'Google DeepMind' THEN 'Google' WHEN 'SpaceX Super In…` |
| `quote` | In the company's words | text |  | Quoted from the announcement. | `t.source_quote` |
| `date` | Date | date |  |  | `t.event_date` |
| `evidence_status` | Evidence status | enum | `observatory-developments`.`evidence_status` |  | `t.evidence_status` |
| `source_url` | Source | url |  |  | `t.source_url` |
| `publisher` | Publisher | text |  |  | `t.source_publisher` |

Allowed values of **`evidence_status`** (Evidence status):

| Code | Label | Definition |
|---|---|---|
| `announced_by_actor` | Announced by the actor | The organisation that did it says so itself (its newsroom, blog or official account). Not independently verified. |
| `official_record` | Official record | A public body's own record (a register, a gazette, an official decision). |
| `reported_by_third_party` | Reported by a third party | Reported by a source other than the actor (press, research, an evaluator). |
| `scheduled_by_organiser` | Scheduled by its organiser | An upcoming event as its organiser's official page states it; dates can change. |

Columns shown: `quote`, `actor`, `date`, `evidence_status`. Filters: `actor` (values), `evidence_status` (enum). Sorts: Date (newest first); Company (A–Z) (default `date`). Sorts are by date, name or title — never by a benchmark, a count or a score.

**Notes shown beside the tracker:**

- DRAFT — An announcement by the company itself: what it says it builds or buys, not independently verified.

**Evidence class:** computed for every item by the Knowledge Engine rule (COMMON.md §6.5).

**Upkeep:**

| Upkeep | Value |
|---|---|
| Path | monthly_collector |
| Sources | nvidia, openai, anthropic, google-deepmind, google-ai, microsoft-ai, meta-ai, aws-ml, ibm, mistral, apple-ml |
| Expected review load | about 5–15 candidates a month; about 30 minutes a month |
| When a source breaks | A newsroom that fails is shown in the admin's source health; the page states the date of the last successful collection. A missed announcement is added by hand from the company's page. |
| Maintained by | Frontier AI reviewer — admin: Observatories › Frontier AI & Models › Trackers (Compute & infrastructure) |

<a id="tracker-developers"></a>
### Tracker: Developer profiles (`developers`)

DRAFT — One profile per developer (its canonical entity in the aipolicy knowledge graph): its models in the tracker over time, with open or closed weights as stated. In alphabetical order.

**Unit of observation:** one item = one record of `ai-models` (one model), read from `aim_models`. Field-level codebook of the underlying records: [ai-models.md](ai-models.md).

**Scope rule.** Every AI Models record: models announced in the developers' official newsrooms or published in their official Hugging Face organisations.

**Inclusion criteria (verbatim from code):**

- DRAFT — A significant release: a new model, or a new version number, announced by its developer on its own newsroom, blog, release notes or model card, or published in its official Hugging Face organisation (a written list of accounts).
- DRAFT — Not separate releases: fine-tunes and derivatives of another developer's or the developer's own earlier model (as the card or post says); size or format variants of a release already tracked; weights re-published for a model released before the window; availability, price or API changes; dated checkpoints, quantisations, adapters, drafts, rerankers and embedding models.
- DRAFT — A preview or experimental version counts only as the first announcement of a new version with no later release of that version tracked (one entry, earliest date). A variant (Vision, Reasoning, Translate, Omni, Flash …) counts only when announced as a distinct new model in its own launch post.
- DRAFT — The date is the developer's first public announcement; the creation date of the official repository is used only when no dated announcement exists, and is marked "repository created".
- DRAFT — A newsroom post qualifies only when its title names a model family of the written list; a person decides and rejects anything else.

**Item title:** `coalesce(t.model_name, o.title)` · **Item date:** `coalesce(t.announced_on, (SELECT x.date::text FROM obs_sources x WHERE x.record_id = o.id AND x.date IS NOT NULL ORDER BY x.position LIMIT 1))` · **date basis:** `CASE WHEN t.announced_on IS NOT NULL THEN coalesce(t.announced_basis, 'announcement') WHEN (SELECT x.date::text FROM obs_sources x WHERE x.record_id = o.id AND x.date IS NOT NULL ORDER BY x.position LIMIT 1) IS NOT NULL THEN 'first_source' END`

The item date is a partial date (`YYYY`, `YYYY-MM` or `YYYY-MM-DD`); its precision is its length (COMMON.md §7).

**Fields** (SQL expressions are constants over `o` = `obs_records` and `t` = the item table; "codebook" names the list of allowed values):

| Key | Label | Kind | Codebook | Note shown with the value | Value (SQL) |
|---|---|---|---|---|---|
| `model` | Model | text |  |  | `coalesce(t.model_name, o.title)` |
| `developer` | Developer | text |  |  | `CASE t.developer_name WHEN 'Amazon Web Services' THEN 'Amazon' WHEN 'AWS' THEN 'Amazon' WHEN 'Google DeepMind' THEN 'Google' WHEN 'SpaceX Super Intelligence' TH…` |
| `date` | Date | date |  | The developer's first public announcement; where none could be found, the creation date of its official repository, marked "repository created". | `coalesce(t.announced_on, (SELECT x.date::text FROM obs_sources x WHERE x.record_id = o.id AND x.date IS NOT NULL ORDER BY x.position LIMIT 1))` |
| `weights` | Weights | enum | `ai-models`.`weights_access` |  | `t.weights_access` |
| `modalities` | Modalities | enum_list | own list | As stated by the developer or its official repository; not independently verified by aipolicy. | `t.modalities` |
| `licence` | Licence | text |  | As the developer names it. | `t.licence_stated` |
| `parameters` | Parameters | text |  | As stated by the developer or its official repository; not independently verified by aipolicy. | `t.parameters_stated` |
| `capabilities` | Stated capabilities | text |  | As stated by the developer or its official repository; not independently verified by aipolicy. | `t.capabilities_stated` |
| `benchmarks` | Benchmark results | list |  | Benchmark — setting — result, exactly as stated; results under different settings are not comparable. Never combined into a score or ranked. | `t.benchmark_results` |
| `benchmarks_by` | Results stated by | enum | `ai-models`.`benchmarks_stated_by` |  | `t.benchmarks_stated_by` |
| `model_card` | Model card | url |  |  | `t.model_card_url` |
| `source_url` | Source | url |  |  | `(SELECT x.url FROM obs_sources x WHERE x.record_id = o.id ORDER BY (x.role = 'establishes_status') DESC, x.position LIMIT 1)` |
| `source_title` | Source title | text |  |  | `(SELECT x.title FROM obs_sources x WHERE x.record_id = o.id AND coalesce(x.source_type, '') <> 'model_repository' ORDER BY x.position LIMIT 1)` |
| `quote` | In the developer's words | text |  | Quoted from the developer's own page or model card, word for word. | `(SELECT coalesce(x.quote, x.title) FROM obs_sources x WHERE x.record_id = o.id AND (x.quote IS NOT NULL OR coalesce(x.source_type, '') <> 'model_repository') OR…` |

Allowed values of **`weights`** (Weights):

| Code | Label | Definition |
|---|---|---|
| `open_weights` | Open weights | The developer publishes the model weights for download (under the licence it states; access may require accepting the licence). |
| `closed_weights` | Closed weights | The developer states that the model is available only through its products or API; the weights are not published. |
| `not_stated` | Not stated | The sources consulted do not state whether the weights are published. |

Allowed values of **`modalities`** (Modalities):

| Code | Label | Definition |
|---|---|---|
| `text` | Text |  |
| `code` | Code |  |
| `image` | Images |  |
| `audio` | Audio |  |
| `speech` | Speech |  |
| `video` | Video |  |
| `3d` | 3D |  |
| `robotics_action` | Robot actions |  |
| `embedding` | Embeddings |  |
| `other` | Other |  |

Allowed values of **`benchmarks_by`** (Results stated by):

| Code | Label | Definition |
|---|---|---|
| `developer` | Stated by the developer | The developer reports the result itself (model card, technical report, announcement). Not independently verified. |
| `third_party` | Stated by a third party | An evaluator other than the developer reports the result; independence only as that source states it. |

Columns shown: `model`, `date`, `weights`, `modalities`. Filters: none. Sorts: Developer (A–Z) (default `name`). Sorts are by date, name or title — never by a benchmark, a count or a score.

**Notes shown beside the tracker:**

- DRAFT — Developers in alphabetical order; never ranked by the number of models.

**Profiles:** one profile per entity (`coalesce(t.developer_entity_id, 'name:' || lower(CASE t.developer_name WHEN 'Amazon Web Services' THEN 'Amazon' WHEN 'AWS' THEN 'Amazon' WHEN 'Google DeepMind' THEN 'Google' WHEN 'SpaceX Super Intelligence' THEN 'xAI' WHEN 'SpaceXSI' THEN 'xAI' WHEN 'SpaceX Super Intelligence LLC' THEN 'xAI' ELSE t.developer_name END))`), items listed as "models". DRAFT — A profile lists what the tracker holds for the developer; it is not an assessment of the developer.

**Evidence class:** computed for every item by the Knowledge Engine rule (COMMON.md §6.5).

**Upkeep:**

| Upkeep | Value |
|---|---|
| Path | monthly_collector |
| Sources | int-huggingface-hub-models, openai, anthropic, google-deepmind, google-ai, meta-ai, microsoft-ai, mistral, qwen, deepseek, xai, cohere, aleph-alpha, nvidia, apple-ml, ibm, aws-ml |
| Expected review load | about 10–25 candidates a month after the significant-release rule; about 60 minutes a month |
| When a source breaks | A source that fails is shown in the admin's source health and in the collection runs of the Trackers tab; the page states the date of the last successful collection. Releases missed while a source is down are found by the next run (45-day window) or added by hand. |
| Maintained by | Frontier AI reviewer — admin: Observatories › Frontier AI & Models › Trackers (review list) and Approvals |

## 3. Key questions, charts and headline figures

Each observatory answers a few key questions with charts and figures computed by written rules — no AI, no scores, no rankings. Rules and methods are DRAFT wording.

**DRAFT — How has openness changed over time?** (`openness_over_time`)

Method: DRAFT — Releases per month split by whether the developer publishes the weights, as stated. Counts of the releases tracked (the written inclusion rule), not of every model released. Charts: `models_by_month`; figures: `open_recent`, `open_before`.

**DRAFT — Which developers publish open weights, and which do not state it?** (`openness_by_developer`)

Method: DRAFT — Releases per developer, split by weights as stated. "Not stated" is not "closed": no source we hold states that the weights are published. Charts: `models_by_developer`; figures: `open_developers`.

**DRAFT — Who is announcing compute and infrastructure, and when?** (`compute_buildout`)

Method: DRAFT — Announcements of the companies' own newsrooms per month. What a company says it builds or buys, not independently verified. Charts: `compute_by_month`; figures: `compute_actors`.

**DRAFT — Which developers disclose what about their models?** (`who_discloses_what`)

Method: DRAFT — For the releases checked, each disclosure item as a fact with its source; the matrix counts per item and developer. No score, no ranking; "not found" is as of the date of the check. Charts: `disclosure_matrix`; figures: `evals_published`, `external_tested`.

### Charts

| Chart | Label | Kind | Tracker | Rule |
|---|---|---|---|---|
| `capability_timeline` | Model releases over time, by developer | dots | models | DRAFT — Each model release is one dot at its date (the developer's announcement, or the date of its official repository), on the row of its developer, coloured by whether the weights are published as stated. Open a dot for the model. Not a ranking. |
| `models_by_month` | Openness over time: model releases per month, by weights | stacked | models | DRAFT — Number of model releases in the tracker per month of their date, split by whether the developer publishes the weights (as stated in the announcement or by the official repository). "Not stated" means no source we hold states that the weights are published. A count of what the tracker holds, not of all models released. |
| `models_by_developer` | Model releases by developer and weights | bars | models | DRAFT — Number of model releases the tracker holds for each developer, split by whether the weights are published as stated. A count of what the registered sources announced — not a measure of a developer's importance and not a ranking of models. |
| `disclosure_matrix` | What developers disclose: items published, by developer | matrix | disclosures | DRAFT — For each developer, how many of its checked model releases have each item published (model card, training compute, safety evaluation results, external testing, safety framework, legal regimes), out of its releases checked. Counts per item — never added up into a score, never ranked. |
| `eval_domains` | Safety evaluation results: the domains developers name | bars | disclosures | DRAFT — Number of checked model releases whose published safety evaluation results name each domain (biology and chemistry, cybersecurity, autonomy), as the developer states it. A release can name several domains. |
| `open_licences` | Licences of the releases with open weights | bars | models | DRAFT — Number of model releases with published weights under each licence, as the developer or its repository names it (identifiers as written; "other" is the repository's own word for a custom licence). |
| `compute_by_month` | Compute & infrastructure announcements, by month | columns | compute | DRAFT — Number of compute and infrastructure announcements in the tracker per month of the announcement. The verified backfill covers January to November 2026; November also holds the first monthly collection (its 45-day window), which a person still filters. |

### Headline figures

| Figure | Label | Kind | Tracker | Rule (basis) |
|---|---|---|---|---|
| `models` | Model releases tracked | count | models | DRAFT — Significant releases announced on a developer's own newsroom or published in its official Hugging Face organisation (the written inclusion rule). |
| `developers` | Developers | distinct | models | DRAFT — Distinct developers among the releases tracked. |
| `disclosures` | Releases with disclosure checked | count | disclosures | DRAFT — Releases whose developer's published materials have been checked for the disclosure items. The releases of the first release were checked by an independent AI check against the developer's official materials, not read one by one by a person; later additions are checked by a person. |
| `compute` | Compute & infrastructure announcements | count | compute | DRAFT — Announcements of the companies' own newsrooms (the written compute rule). |
| `open` | With open weights | share | models | DRAFT — Releases whose weights are published, as the developer's repository or announcement states. |
| `open_recent` | Open weights, releases of the last 12 months | share | models | DRAFT — Of the releases dated in the last 12 months, those whose weights are published as stated. |
| `open_before` | Open weights, releases of the 12 months before | share | models | DRAFT — Of the releases dated 13 to 24 months ago, those whose weights are published as stated. |
| `open_developers` | Developers with at least one open-weight release | distinct | models | DRAFT — Distinct developers with at least one release whose weights are published, out of all developers tracked. |
| `evals_published` | Checked releases with safety evaluation results published | share | disclosures | DRAFT — Of the releases checked, those whose developer published safety or dangerous-capability evaluation results (as stated). |
| `external_tested` | Checked releases with external or government testing stated | share | disclosures | DRAFT — Of the releases checked, those whose developer states external or government testing before deployment. |
| `compute_actors` | Companies announcing compute & infrastructure | distinct | compute | DRAFT — Distinct companies among the announcements tracked. |

Related databases (links and counts only, never their records): AI System Evaluation & Audit Database (`evaluations`).

## 4. Status, verification and approval

Items are records of the datasets named above; their states, checklist and approval follow those datasets' codebooks and COMMON.md §6. The observatory publishes nothing of its own. The first release of the observatory trackers may be approved under the "aipolicy first release — AI-checked" account only for items that passed an independent AI check against the official source; every monthly update afterwards is approved by a person.

## 5. Update frequency

The observatory view itself has no collector (Target Registry kind `observatory_view`, collector derived from ai-models, observatory-developments); its figures are recomputed from the published items. Catalogue update frequency: `monthly`. Each tracker's upkeep is given above.

## 6. Licence

CC BY 4.0 for aipolicy's own work (tracker definitions, codes, counts and charts). Catalogue wording: "aipolicy's own work (selection rules, classifications, tables). Sources keep their own terms." Quoted words of developers, governments and publishers stay under their own terms (COMMON.md §8).

## 7. Known limitations and coverage

- DRAFT — Capabilities and benchmark results are shown as their sources state them; they are not verified by aipolicy and never ranked.
- DRAFT — Never ranked: the order is by date, developer or name. Results measured under different settings are not comparable.
- DRAFT — An announcement by the company itself: what it says it builds or buys, not independently verified.
- DRAFT — Developers in alphabetical order; never ranked by the number of models.

## 8. Citation

Template: aipolicy ({year}). Frontier AI & Model Intelligence Observatory, {edition}. https://aipolicy.ai/observatories/frontier-ai/ (accessed {accessed}).

Example: aipolicy (2026). Frontier AI & Model Intelligence Observatory, data as of 2026-12-01. https://aipolicy.ai/observatories/frontier-ai/ (accessed 2026-12-01).

Cite this codebook as: aipolicy (2026). Frontier AI & Model Intelligence Observatory — tracker codebook, version 1.0.0. docs/codebooks/observatory-frontier-ai.md.

## 9. Version and changelog

| Version | Date | Change |
|---|---|---|
| 1.0.0 | 2026-12-01 | First published tracker codebook, written from the tracker registry as it stands on this date. |
