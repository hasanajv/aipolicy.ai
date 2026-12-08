# AI Models — codebook

**Codebook version 1.0.0** · written 2026-12-01 from the code · dataset id `ai-models` · record id `MD-` followed by 8–12 hexadecimal characters · public API `/v1/ai-models` · catalogue status `in_development`, not yet listed in the public catalogue (the owner lists it when its wording is approved) · public wording of the rules: **DRAFT**.

Machine-readable data dictionary: [`json/ai-models.json`](json/ai-models.json). Shared conventions (record states, sources, verification, dates, licence): [COMMON.md](COMMON.md).

Sources of truth: `api/src/modules/datasets/ai-models/definition.ts` (fields, vocabularies, checks), `api/src/modules/targets/registry.ts` (upkeep), the migrations listed in §12 (column types and database rules), and the catalogue row in `ds_datasets`.

## 1. Purpose and scope

DRAFT — wording for the owner's approval. AI models as their developers and other sources state them: developer, announcement date, modalities, open or closed weights, and stated capabilities, benchmark results and risks, each with the source that states it.

Coverage, as the catalogue states it: DRAFT — Models announced by the developers whose official newsrooms and model repositories are registered sources. Not a complete list.

Under the dividing rule (owner decision of 1 Dec 2026, `docs/architecture/DECISIONS.md`), this dataset is an **observatory record type** — observatories "watch AI itself and its effects". Anything that is a legal or official governance instrument lives in a database, once; an observatory may show it only as a view that links back.

### Rules stated in the definition file (verbatim code comment)

```text
AI Models (aipolicy 2.0, Phase 3, WP3.1; docs/OBSERVATORIES.md §2.1; migration 290) — one of the two record types the
 intelligence observatories need that no database held. Built on the shared scaffold (src/modules/observatory), so a
 model record has sources, claims, versions, verification dimensions, review before publication and search like any
 observatory record. This file is configuration.

 THE RULES (also enforced by the database, migration 290):
   * Capabilities, benchmark results, risks, modalities and openness are recorded only as a SOURCE states them, each
     with that source (aim_stated_with_source). "Stated by the developer" is not independent verification.
   * Benchmark results are kept as stated ("benchmark — setting — result"); never normalised, combined into a score or
     ranked; our own words never praise or rank a model (aim_never_ranks).
   * A risk is linked to a model only where a source states it (graph relation RISK_STATED); never inferred.
 Public wording is DRAFT until the owner approves it.
```

### Inclusion criteria (verbatim from code)

Methodology rules served with the dataset (`methodology.rules`):

- `stated` — DRAFT — Capabilities, benchmark results, risks, modalities and whether the weights are published are recorded only as a source states them, each with that source. A statement by the developer is not independent verification.
- `never_ranked` — DRAFT — Benchmark results are shown exactly as stated, with their setting and source. They are never combined into a score, normalised or ranked; results under different settings are not comparable.
- `risk` — DRAFT — A risk is linked to a model only where a source states it.
- `review` — DRAFT — Every record is checked by a person against its sources before it is published. Nothing is published automatically, and no AI publishes anything.

Inclusion criteria of the tracker **Model tracker** (frontier-ai observatory; `trackers/*.ts` `inclusion`):

- DRAFT — A significant release: a new model, or a new version number, announced by its developer on its own newsroom, blog, release notes or model card, or published in its official Hugging Face organisation (a written list of accounts).
- DRAFT — Not separate releases: fine-tunes and derivatives of another developer's or the developer's own earlier model (as the card or post says); size or format variants of a release already tracked; weights re-published for a model released before the window; availability, price or API changes; dated checkpoints, quantisations, adapters, drafts, rerankers and embedding models.
- DRAFT — A preview or experimental version counts only as the first announcement of a new version with no later release of that version tracked (one entry, earliest date). A variant (Vision, Reasoning, Translate, Omni, Flash …) counts only when announced as a distinct new model in its own launch post.
- DRAFT — The date is the developer's first public announcement; the creation date of the official repository is used only when no dated announcement exists, and is marked "repository created".
- DRAFT — A newsroom post qualifies only when its title names a model family of the written list; a person decides and rejects anything else.

Scope of that tracker, in words: Every AI Models record: models announced in the developers' official newsrooms or published in their official Hugging Face organisations.

Inclusion criteria of the tracker **Model disclosure** (frontier-ai observatory; `trackers/*.ts` `inclusion`):

- DRAFT — Major model releases of the model tracker whose disclosure has been checked (first release: by an independent AI check against the developer's official materials; later additions: by a person): at least the latest flagship release of each developer in the tracker; more as they are checked.

Scope of that tracker, in words: AI Models items whose disclosure a person (or the verified backfill) has checked in the developer's own materials. (SQL: `t.disclosure_checked_on IS NOT NULL`)

Inclusion criteria of the tracker **Developer profiles** (frontier-ai observatory; `trackers/*.ts` `inclusion`):

- DRAFT — A significant release: a new model, or a new version number, announced by its developer on its own newsroom, blog, release notes or model card, or published in its official Hugging Face organisation (a written list of accounts).
- DRAFT — Not separate releases: fine-tunes and derivatives of another developer's or the developer's own earlier model (as the card or post says); size or format variants of a release already tracked; weights re-published for a model released before the window; availability, price or API changes; dated checkpoints, quantisations, adapters, drafts, rerankers and embedding models.
- DRAFT — A preview or experimental version counts only as the first announcement of a new version with no later release of that version tracked (one entry, earliest date). A variant (Vision, Reasoning, Translate, Omni, Flash …) counts only when announced as a distinct new model in its own launch post.
- DRAFT — The date is the developer's first public announcement; the creation date of the official repository is used only when no dated announcement exists, and is marked "repository created".
- DRAFT — A newsroom post qualifies only when its title names a model family of the written list; a person decides and rejects anything else.

Scope of that tracker, in words: Every AI Models record: models announced in the developers' official newsrooms or published in their official Hugging Face organisations.

Keyword rule for collected items (`keywords`; a registered source may override it in `obs_dataset_sources.keywords`): "introducing", "announcing", "release", "releasing", "launch", "launching", "now available", "model card", "system card", "open-weight", "open weights", "model", "models".

A collected item that matches the rule becomes a **candidate** only; a person decides inclusion (see §6).

### Out of scope, and what the dataset does not claim

- DRAFT — Not separate releases: fine-tunes and derivatives of another developer's or the developer's own earlier model (as the card or post says); size or format variants of a release already tracked; weights re-published for a model released before the window; availability, price or API changes; dated checkpoints, quantisations, adapters, drafts, rerankers and embedding models.
- DRAFT — Not separate releases: fine-tunes and derivatives of another developer's or the developer's own earlier model (as the card or post says); size or format variants of a release already tracked; weights re-published for a model released before the window; availability, price or API changes; dated checkpoints, quantisations, adapters, drafts, rerankers and embedding models.
- DRAFT — Not a complete list of models: it holds models announced through the registered sources (developers' newsrooms and official model repositories).

## 2. Unit of observation

One row = one **model** (catalogue `record_unit`), stored as one row of `obs_records` (the shared columns) joined 1:1 to one row of `aim_models` (the dataset's own columns) on `id`. The id is permanent: it is derived from the record's origin key (`obs_records.key`) and never changes. Each record carries its own ordered list of sources and, where the dataset defines event types, dated events (§4).

## 3. Fields

"Required" means required for publication (the server checklist blocks publication while it is empty). "Conditional" rules are quoted from the code. "Public" = served by the public API and the exports; internal fields never are. The **type** is the field kind of the definition and, in brackets, the PostgreSQL column type. Enumerated fields are exported as their **label**, not their code (CSV/Excel); the API returns the code and `<field>_label`.

| Field | Label | Type | Required | Public | Values | Meaning (from code) |
|---|---|---|---|---|---|---|
| `title` | Title | text (text), max 300 chars | yes | yes |  | The model as its developer names it, e.g. "Mistral Large 4 (Mistral AI)". Never a ranking or praise. |
| `summary` | Summary | long text (text), max 3000 chars | no | yes |  | Our own neutral words; what a source claims is quoted in the stated fields. |
| `country` | Country of the developer | country code (text) | no | yes |  | (schema note: ISO 3166-1 alpha-2, EU or INT) |
| `date_key` | Main date | partial date (text) | no | yes |  | Set from the announcement date. (schema note: the record's main date (YYYY, YYYY-MM, YYYY-MM-DD)) |
| `model_name` | Model name | text (text), max 300 chars | yes | yes |  | (schema note: as the developer names it) |
| `version_label` | Version or size (as stated) | text (text), max 120 chars | no | yes |  | (schema note: version or size as stated (e.g. "8B", "2025-06")) |
| `developer_name` | Developer | text (text), max 300 chars | yes | yes |  | (schema note: as the source names it) |
| `developer_entity_id` | Developer (entity) | entity id (text) | no | yes |  | Link to the aipolicy entity register (role `developer`, entity types CO, ORG, RINST, INST); the name as the source gives it is in `developer_name`. |
| `announced_on` | Announced | partial date (text) | yes | yes |  | The date of the developer's first public announcement (newsroom, blog, release notes, the model card's release date), as the source gives it. (schema note: YYYY, YYYY-MM or YYYY-MM-DD: the date of the developer's announcement or model card) |
| `announced_basis` | Basis of the date | code (one value) (text) | no | yes | see §3.1 `announced_basis` | Announcement whenever a dated announcement exists; the repository's creation time only as a fallback (migration 336). |
| `modalities` | Modalities (as stated) | list of text values (text[]) | no | yes | codes, see §3.1 `modalities` | Codes: text, code, image, audio, speech, video, 3d, robotics_action, embedding, other. (schema note: codes below, as the source states them) |
| `modalities_source_url` | Source of the modalities | web address (text) | no | yes |  |  |
| `weights_access` | Weights | code (one value) (text) | yes | yes | see §3.1 `weights_access` |  |
| `weights_source_url` | Source of the weights statement | web address (text) | no | yes |  |  |
| `licence_stated` | Licence (as stated) | text (text), max 300 chars | no | yes |  | (schema note: the licence as the source names it (open weights)) |
| `parameters_stated` | Parameters (as stated) | text (text), max 120 chars | no | yes |  | Only where a source states it; never estimated. (schema note: as stated, never estimated) |
| `capabilities_stated` | Capabilities (as stated) | long text (text), max 3000 chars | no | yes |  | Quoted from the source; add a claim with the exact quotation. (schema note: what a source states the model can do, quoted) |
| `capabilities_source_url` | Source of the capabilities | web address (text) | no | yes |  |  |
| `benchmark_results` | Benchmark results (as stated) | list of text values (text[]) | no | yes |  | One per line: "benchmark — setting — result", exactly as the source states it. (schema note: "benchmark — setting — result", each exactly as stated) |
| `benchmarks_source_url` | Source of the benchmark results | web address (text) | no | yes |  |  |
| `benchmarks_stated_by` | Benchmark results stated by | code (one value) (text) | no | yes | see §3.1 `benchmarks_stated_by` |  |
| `risks_stated` | Risks stated by a source | list of text values (text[]) | no | yes | codes, see §3.1 `risks_stated` | Risk categories: systemic_risk, cyber_risk, bio_chem_misuse, autonomous_systems_risk, misinformation_manipulation, algorithmic_discrimination, power_concentration, critical_infrastructure, incidents_failures — only where a source states the risk. (schema note: risk categories of the AI Risk Intelligence Observatory, only where a source states them) |
| `risks_text` | Risks (the source's words) | long text (text), max 3000 chars | no | yes |  | (schema note: the source's words, quoted) |
| `risks_source_url` | Source of the risks | web address (text) | no | yes |  |  |
| `model_card_url` | Model card | web address (text) | no | yes |  |  |
| `announcement_url` | Announcement | web address (text) | no | yes |  |  |
| `status_as_of` | Status as of | partial date (text) | yes | yes |  | The code does not define which status this date confirms (GAPS.md #1). |
| `selection_basis` | Selection basis (internal) | text (text) | no | no (internal) |  | (schema note: internal: which rule created a candidate) |
| `disclosure_checked_on` | Disclosure checked on | partial date (text) | no | yes |  | The day you read the developer's materials for the disclosure items. An item left empty then reads "not found in the materials checked, as of this date". |
| `disclosure_materials` | Disclosure: materials read | list of text values (text[]) | no | yes |  | One address per line: the announcement, the model or system card, the safety report you read. |
| `disclosure_unread` | Disclosure: materials linked but not read | list of text values (text[]) | no | yes |  | One address per line (e.g. a PDF too large to fetch); shown so the public sees what "not found" rests on. |
| `compute_stated` | Training compute (as stated) | text (text), max 1000 chars | no | yes |  | The developer's exact words, e.g. "FLOPS: 6.4e23". |
| `compute_source_url` | Source of the training compute | web address (text) | no | yes |  |  |
| `needs_person` | Needs a person (internal) | text (text), max 1200 chars | no | no (internal) |  |  |
| `compute_detail` | Training compute: what is stated | code (one value) (text) | no | yes | see §3.1 `compute_detail` |  |
| `evals_stated` | Safety evaluation results (as stated) | long text (text), max 2000 chars | no | yes |  | The developer's exact words about its safety or dangerous-capability evaluation results. |
| `evals_domains` | Evaluation domains (as stated) | list of text values (text[]) | no | yes | codes, see §3.1 `evals_domains` | Codes: bio, cyber, autonomy, other — only the domains the developer names. |
| `evals_source_url` | Source of the evaluation results | web address (text) | no | yes |  |  |
| `external_testing_stated` | External or government testing (as stated) | long text (text), max 2000 chars | no | yes |  |  |
| `external_testing_source_url` | Source of the external testing | web address (text) | no | yes |  |  |
| `framework_stated` | Safety framework referred to (as stated) | long text (text), max 2000 chars | no | yes |  |  |
| `framework_source_url` | Source of the framework reference | web address (text) | no | yes |  |  |
| `legal_regimes_stated` | Legal regimes the developer names (as stated) | long text (text), max 2000 chars | no | yes |  |  |
| `legal_regimes_source_url` | Source of the legal regimes | web address (text) | no | yes |  |  |

Columns added by every export (CSV, Excel, JSON) of the dataset (`api/src/modules/observatory/public.ts` `exportRows`): `id`, `title`, `summary`, `country`, `date` (= `date_key`, where public), `sources_count` (number of sources), `official_source_url` (the first source whose type is an official type, §4), `licence` (licence of aipolicy's work), `source_licence` (licence of the source content, from the source registry), `published_at` (date first published), `updated_at` (date of the last public update), `url` (record page). A column with too few filled values in published records is left out of downloads by the completeness rule (`modules/publishing/field-visibility.ts`).

### 3.1 Allowed values

**`announced_basis`** — Basis of the date

| Code | Label | Definition |
|---|---|---|
| `announcement` | Announcement |  |
| `repository_created` | Repository created (no dated announcement found) |  |

**`weights_access`** — Weights

| Code | Label | Definition |
|---|---|---|
| `open_weights` | Open weights | The developer publishes the model weights for download (under the licence it states; access may require accepting the licence). |
| `closed_weights` | Closed weights | The developer states that the model is available only through its products or API; the weights are not published. |
| `not_stated` | Not stated | The sources consulted do not state whether the weights are published. |

**`benchmarks_stated_by`** — Benchmark results stated by

| Code | Label | Definition |
|---|---|---|
| `developer` | Stated by the developer | The developer reports the result itself (model card, technical report, announcement). Not independently verified. |
| `third_party` | Stated by a third party | An evaluator other than the developer reports the result; independence only as that source states it. |

**`compute_detail`** — Training compute: what is stated

| Code | Label | Definition |
|---|---|---|
| `training_compute` | The compute (FLOP, GPU-hours) |  |
| `hardware_only` | Hardware only (partly stated) |  |

**`modalities`** — Modalities (as stated) (list; each value is a code of `MODALITIES`)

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

**`risks_stated`** — Risks stated by a source (list; each value is a code of `RISKS`)

| Code | Label | Definition |
|---|---|---|
| `systemic_risk` | AI-related systemic risks |  |
| `cyber_risk` | Cybersecurity risks |  |
| `bio_chem_misuse` | Biological and chemical misuse risks |  |
| `autonomous_systems_risk` | Autonomous system risks |  |
| `misinformation_manipulation` | Misinformation and manipulation |  |
| `algorithmic_discrimination` | Algorithmic discrimination |  |
| `power_concentration` | Concentration of AI power |  |
| `critical_infrastructure` | Critical infrastructure risks |  |
| `incidents_failures` | AI incidents and failures |  |

**`evals_domains`** — Evaluation domains (as stated): codes `bio`, `cyber`, `autonomy`, `other` (checked by the publication checklist).

### 3.2 Date fields: precision and basis

Every date field of this dataset is stored as **text** holding a partial date: `YYYY`, `YYYY-MM` or `YYYY-MM-DD` (checked as a real calendar date on save). **Precision is the length of the value** (year, month or day); there is no separate precision column. A date is entered with the precision its source gives, never completed.

| Field | Label | What the date is (from code) | Basis recorded in |
|---|---|---|---|
| `date_key` | Main date | Set from the announcement date. | not stored |
| `announced_on` | Announced | The date of the developer's first public announcement (newsroom, blog, release notes, the model card's release date), as the source gives it. | `announced_basis` |
| `status_as_of` | Status as of |  | not stored |
| `disclosure_checked_on` | Disclosure checked on | The day you read the developer's materials for the disclosure items. An item left empty then reads "not found in the materials checked, as of this date". | not stored |

How the main date `date_key` and other derived values are set (applied before every write; `normalise` in the definition):

```ts
function normalise(r: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  if (r.announced_on) out.date_key = r.announced_on;
  return out;
}
```

Date shapes enforced by the database:

- `aim_models_disclosure_checked_on_check`: `CHECK (((disclosure_checked_on IS NULL) OR (disclosure_checked_on ~ '^\d{4}-\d{2}-\d{2}$'::text)))`

## 4. Sources, events and links of a record

Each record has an ordered list of sources (`obs_sources`; columns in [COMMON.md §3](COMMON.md#3-sources-of-a-record-obs_sources)). The **source type** uses this dataset's vocabulary:

| Code | Label | Definition |
|---|---|---|
| `model_card` | Model card or system card (developer) |  |
| `developer_announcement` | Announcement by the developer |  |
| `technical_report` | Technical report (developer) |  |
| `model_repository` | Model repository of the developer (e.g. its official Hugging Face organisation) |  |
| `official_evaluation` | Evaluation by a public body (e.g. an AI safety institute) |  |
| `research` | Research publication |  |
| `press` | Press |  |
| `other` | Other |  |

Official source types (at least one source of these types is required to publish): `model_card`, `developer_announcement`, `technical_report`, `model_repository`, `official_evaluation`.

This dataset defines no event types.

Links to records of other datasets (`obs_links`) are proposed by a rule or a person and shown only once a person has confirmed them (COMMON.md §5).

## 5. Status vocabulary

Editorial state of every record (shared; COMMON.md §2): `candidate`, `in_review`, `published`, `unpublished`, `rejected`, `archived`. Only `published` records are public.

The dataset's own status field is **`weights_access`** (Weights): a change of it is listed publicly as "status changed". Its values are in §3.1.

## 6. Verification and approval

Shared rule (COMMON.md §6): nothing is public unless it was approved and published under a recorded approval basis; collectors, seed steps and AI create candidates only. The server computes a checklist before approval; **blocking** items stop publication, **warnings** do not.

Shared checklist items (`modules/observatory/store.ts` `checklist`): `required` (every required field filled — blocking), `source` (at least one source — blocking), `official_source` (at least one official source, §4 — blocking), `reachable` (a source known to open — warning), `summary` (15–160 words — warning), `title` (at most 140 characters — warning), plus a short-quotation check for every field with a quotation limit.

Checklist items of this dataset (from the definition; texts as the admin shows them, passing / failing where both exist):

| Check | Kind | Text |
|---|---|---|
| `modalities_known` | blocking | Modalities use the codebook codes |
| `risks_known` | blocking | Stated risks use the risk categories |
| `benchmark_form` | blocking | Each benchmark result reads "benchmark \u2014 setting \u2014 result" as stated |
| `eval_domains_known` | blocking | Evaluation domains use the codes bio, cyber, autonomy, other |
| `needs_person` | warning | Needs a person: … |
| `disclosure_checked` | warning | Disclosure items checked from the developer's materials (Model Disclosure tracker; not blocking) |
| `benchmark_quote` | blocking | The benchmark results have a claim with the exact quotation from their source |
| `capabilities_quote` | blocking | The stated capabilities have a claim with the exact quotation from their source |
| `risks_quote` | blocking | The stated risks have a claim with the exact quotation from their source |
| `self_reported` | note | Shown publicly with the note: "Results stated by the developer; not independently verified." |

Rules enforced by the database on `aim_models` (CHECK constraints, verbatim):

- `aim_compute_detail_with_fact`: `CHECK (((compute_detail IS NULL) OR (compute_stated IS NOT NULL)))`
- `aim_disclosure_with_source`: `CHECK ((((compute_stated IS NULL) OR (compute_source_url IS NOT NULL)) AND ((evals_stated IS NULL) OR (evals_source_url IS NOT NULL)) AND ((cardinality(evals_domains) = 0) OR (evals_stated IS NOT NULL)) AND ((external_testing_stated IS NULL) OR (external_testing_source_url IS NOT NULL)) AND ((framework_stated IS NULL) OR (framework_source_url IS NOT NULL)) AND ((legal_regimes_stated IS NULL) OR (legal_regimes_source_url IS NOT NULL))))`
- `aim_eval_domains_known`: `CHECK ((evals_domains <@ ARRAY['bio'::text, 'cyber'::text, 'autonomy'::text, 'other'::text]))`
- `aim_modalities_known`: `CHECK ((modalities <@ ARRAY['text'::text, 'code'::text, 'image'::text, 'audio'::text, 'speech'::text, 'video'::text, '3d'::text, 'robotics_action'::text, 'embedding'::text, 'other'::text]))`
- `aim_models_announced_basis_check`: `CHECK (((announced_basis IS NULL) OR (announced_basis = ANY (ARRAY['announcement'::text, 'repository_created'::text]))))`
- `aim_models_benchmarks_stated_by_check`: `CHECK ((benchmarks_stated_by = ANY (ARRAY['developer'::text, 'third_party'::text])))`
- `aim_models_compute_detail_check`: `CHECK (((compute_detail IS NULL) OR (compute_detail = ANY (ARRAY['training_compute'::text, 'hardware_only'::text]))))`
- `aim_models_disclosure_checked_on_check`: `CHECK (((disclosure_checked_on IS NULL) OR (disclosure_checked_on ~ '^\d{4}-\d{2}-\d{2}$'::text)))`
- `aim_models_needs_person_check`: `CHECK (((needs_person IS NULL) OR (length(needs_person) <= 1200)))`
- `aim_models_weights_access_check`: `CHECK ((weights_access = ANY (ARRAY['open_weights'::text, 'closed_weights'::text, 'not_stated'::text])))`
- `aim_risks_known`: `CHECK ((risks_stated <@ ARRAY['systemic_risk'::text, 'cyber_risk'::text, 'bio_chem_misuse'::text, 'autonomous_systems_risk'::text, 'misinformation_manipulation'::text, 'algorithmic_discrimination'::text, 'power_concentration'::text, 'critical_infrastructure'::text, 'incidents_failures'::text]))`
- `aim_stated_with_source`: `CHECK ((((cardinality(modalities) = 0) OR (modalities_source_url IS NOT NULL)) AND ((weights_access = 'not_stated'::text) OR (weights_source_url IS NOT NULL)) AND ((capabilities_stated IS NULL) OR (capabilities_source_url IS NOT NULL)) AND ((cardinality(benchmark_results) = 0) OR ((benchmarks_source_url IS NOT NULL) AND (benchmarks_stated_by IS NOT NULL))) AND ((cardinality(risks_stated) = 0) OR ((risks_source_url IS NOT NULL) AND (risks_text IS NOT NULL))) AND ((risks_text IS NULL) OR (risks_source_url IS NOT NULL))))`

**First release.** By the owner decision of 1 Dec 2026 ("First-release approval delegated to the lead engineer"), the first release of the observatory trackers may be approved under the dedicated account "aipolicy first release — AI-checked" (approval basis `first_release_ai_checked`), only for items that passed an independent AI check against the official source (source fetched, quotation found word for word, date and facts confirmed). Items that fail stay in review for a person. Every monthly update after the first release is approved by a person; the database refuses an AI approval for a run item, an already-published item, or after `first_release_open` is false (record contract rule 5).

Every published record also carries eight separate verification dimensions and a derived evidence class (COMMON.md §7). They are never combined into a score.

## 7. Update frequency and upkeep

| Setting (Target Registry) | Value |
|---|---|
| Kind | tracker |
| How items arrive | collector jobs `ai_models_collect_source` worked by the monthly-run step `observatory-datasets-collect` |
| Default frequency | monthly |
| Monthly run can be started (`run`) | yes |
| Run items wait for the owner's approval of the run (`gated`) | yes |
| Stale after (frequency + grace) | 10 days of grace |
| Minimum precision of a verification campaign | 0.95 |
| First release still open (`firstReleaseOpen`, seed value) | yes |
| Catalogue update frequency (`ds_datasets.update_frequency`) | monthly |
| A published record is "outdated" when its last check is older than | 183 days (`staleAfterDays`) |

Update policy, as the catalogue states it: DRAFT — Collected once a month inside the monthly update; every candidate is checked by a person against its sources before publication.

Upkeep of the tracker **Model tracker** (frontier-ai):

| Upkeep | Value |
|---|---|
| Path | monthly_collector |
| Sources (registry ids) | int-huggingface-hub-models, openai, anthropic, google-deepmind, google-ai, meta-ai, microsoft-ai, mistral, qwen, deepseek, xai, cohere, aleph-alpha, nvidia, apple-ml, ibm, aws-ml |
| Expected review load | about 10–25 candidates a month after the significant-release rule; about 60 minutes a month |
| When a source breaks | A source that fails is shown in the admin's source health and in the collection runs of the Trackers tab; the page states the date of the last successful collection. Releases missed while a source is down are found by the next run (45-day window) or added by hand. |
| Maintained by | Frontier AI reviewer — admin: Observatories › Frontier AI & Models › Trackers (review list) and Approvals |

Upkeep of the tracker **Model disclosure** (frontier-ai):

| Upkeep | Value |
|---|---|
| Path | collector_and_manual |
| Sources (registry ids) | the model tracker's sources (each new model candidate carries the disclosure checklist), the developers' model cards, system cards and safety reports |
| Expected review load | about 5–15 frontier releases a month; about 120 minutes a month |
| When a source breaks | Nothing is collected for this tracker by itself: a model approved without the check simply does not appear here. The admin lists approved models whose disclosure is not yet checked (checklist item "Disclosure items checked"). |
| Maintained by | Frontier AI reviewer — admin: AI Models record › Disclosure fields, filled while approving the model |

Upkeep of the tracker **Developer profiles** (frontier-ai):

| Upkeep | Value |
|---|---|
| Path | monthly_collector |
| Sources (registry ids) | int-huggingface-hub-models, openai, anthropic, google-deepmind, google-ai, meta-ai, microsoft-ai, mistral, qwen, deepseek, xai, cohere, aleph-alpha, nvidia, apple-ml, ibm, aws-ml |
| Expected review load | about 10–25 candidates a month after the significant-release rule; about 60 minutes a month |
| When a source breaks | A source that fails is shown in the admin's source health and in the collection runs of the Trackers tab; the page states the date of the last successful collection. Releases missed while a source is down are found by the next run (45-day window) or added by hand. |
| Maintained by | Frontier AI reviewer — admin: Observatories › Frontier AI & Models › Trackers (review list) and Approvals |

## 8. Licence

aipolicy's own work in this dataset is licensed **Creative Commons Attribution 4.0 International (CC-BY-4.0)**, https://creativecommons.org/licenses/by/4.0/. Catalogue wording: "aipolicy's own work in this dataset (structure, classifications and codebook) is available under CC BY 4.0. Model cards, announcements and benchmark reports remain their authors' and keep their own terms; see Sources."

Third-party text (quotations, source titles, abstracts, the source's own words) stays under its own terms and is quoted, not relicensed. Each export row states the source licence in `source_licence`.

## 9. Known limitations and coverage

- DRAFT — Not a complete list of models: it holds models announced through the registered sources (developers' newsrooms and official model repositories).
- DRAFT — Capabilities and benchmark results are stated by their sources (most often the developer) and are not independently verified by aipolicy.
- DRAFT — Results are shown as stated; they are not comparable across different settings and are never combined into a score or a ranking.

Open findings of the record-contract report (`docs/architecture/RECORD-CONTRACT-STATUS.md`, 1 Dec 2026, warn mode):

- aim_models.announced_on: missing announced_on_precision, announced_on_basis
- aim_models.disclosure_checked_on: missing disclosure_checked_on_precision, disclosure_checked_on_basis
- aim_models: no BEFORE DELETE guard
- aim_models (observatory type) has legal columns: legal_regimes_source_url, legal_regimes_stated
- aim_models.announced_basis: text, not aip_date_basis
- aim_models: history written by application code, not by a shared trigger
- obs_records.date_key: missing date_key_precision, date_key_basis

## 10. Citation

Template (`ds_datasets.citation`; `{edition}` is "version …, data as of …" or "data as of …", `{accessed}` the day of access):

> AIPolicy ({year}). AI Models, {edition}. https://aipolicy.ai/observatories/ (accessed {accessed}).

Example: AIPolicy (2026). AI Models, data as of 2026-12-01. https://aipolicy.ai/observatories/ (accessed 2026-12-01).

Cite this codebook as: AIPolicy (2026). AI Models — codebook, version 1.0.0. docs/codebooks/ai-models.md.

## 11. Trackers that read this dataset

- **Model tracker** (frontier-ai observatory, view `table`) — codebook: [observatory-frontier-ai.md](observatory-frontier-ai.md#tracker-models)

- **Model disclosure** (frontier-ai observatory, view `table`) — codebook: [observatory-frontier-ai.md](observatory-frontier-ai.md#tracker-disclosures)

- **Developer profiles** (frontier-ai observatory, view `profiles`) — codebook: [observatory-frontier-ai.md](observatory-frontier-ai.md#tracker-developers)


## 12. Version and changelog

| Version | Date | Change |
|---|---|---|
| 1.0.0 | 2026-12-01 | First published codebook, written from the definition, the migrations and the Target Registry as they stand on this date. |

A change of a field, a vocabulary or a rule in the code is a new codebook version (minor for additions, major for a change of meaning). Data-model history — migrations that create or change this dataset's tables:

- `290_observatory_records.sql` — aipolicy 2.0, Phase 3, WP3.1 — the two record types the six intelligence observatories need that no database holds
- `335_model_disclosures.sql` — Model Disclosure tracker (Frontier AI & Models observatory, step 2, 1 Dec 2026; docs/OBSERVATORIES.md §31).
- `336_model_date_basis.sql` — Frontier AI & Models, corrections of 1 Dec 2026 (docs/OBSERVATORIES.md §31): the BASIS of a model's date, and the detail
- `337_model_needs_person.sql` — Frontier AI & Models, Fable re-check of 1 Dec 2026 (docs/OBSERVATORIES.md §31): a question a person must decide about a
- `362_record_contract_warn.sql` — The record contract, WARN MODE (technical backbone review of 1 Dec 2026, §1 "Record contract" and §7 item 11: start in
