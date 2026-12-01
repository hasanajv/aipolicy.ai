# Strategic Measures — codebook

**Codebook version 1.0.0** · written 2026-12-01 from the code · dataset id `strategic-measures` · record id `GM-` followed by 8–12 hexadecimal characters · public API `/v1/strategic-measures` · catalogue status `in_development`, not yet listed in the public catalogue (the owner lists it when its wording is approved) · public wording of the rules: **DRAFT**.

Machine-readable data dictionary: [`json/strategic-measures.json`](json/strategic-measures.json). Shared conventions (record states, sources, verification, dates, licence): [COMMON.md](COMMON.md).

Sources of truth: `api/src/modules/datasets/strategic-measures/definition.ts` (fields, vocabularies, checks), `api/src/modules/targets/registry.ts` (upkeep), the migrations listed in §12 (column types and database rules), and the catalogue row in `ds_datasets`.

## 1. Purpose and scope

DRAFT — wording for the owner's approval. Dated public measures of states on AI: legal thresholds that trigger obligations, export controls and chip policy, and government-announced AI investments, each with the official source and its words. Shown on the AI Geopolitics observatory page; not a database of its own.

Coverage, as the catalogue states it: DRAFT — Measures found in the registered official sources (the Federal Register for US export-control rules; official pages of the curated list). National strategies and agreements are in the Global AI Law & Standards Database.

Under the dividing rule (owner decision of 1 Dec 2026, `docs/architecture/DECISIONS.md`), this dataset is an **observatory record type** — observatories "watch AI itself and its effects". Anything that is a legal or official governance instrument lives in a database, once; an observatory may show it only as a view that links back.

**Note.** Since migration `355_governance_instruments_to_law_and_standards.sql` (the dividing rule, 1 Dec 2026), this dataset holds **public AI investments only**: the database refuses any other track (constraint trigger `ogm_investments_only`). Compute thresholds in law moved to the AI Law Provision Matrix (`lpm_threshold_values`) and export controls and chip measures to Law & Standards records (subtypes `export_control`, `chip_policy`); the moved items were archived here, never deleted (`state_reason` says where they went; copies in `ogm_measures_backup_355`, moves listed in `lsg_moves`). The definition file below still describes the three original tracks and keeps their fields and codes, which now apply only to archived items.

### Rules stated in the definition file (verbatim code comment)

```text
Strategic Measures (dataset 'strategic-measures'; migration 313; docs/OBSERVATORIES.md §26). The AI Geopolitics &
 Strategic Intelligence observatory's item: ONE dated public measure of a state or union on one of three tracks — a legal
 THRESHOLD that triggers obligations, an EXPORT CONTROL or chip-policy measure, a public AI INVESTMENT (amount and
 currency as stated: never converted, never summed across currencies). National strategies and agreements are records
 of the Global AI Law & Standards Database and are only LINKED (ls_record_id), never copied. Configuration only.
```

### Inclusion criteria (verbatim from code)

Methodology rules served with the dataset (`methodology.rules`):

- `quoted` — DRAFT — Every measure carries its official source and the source's own words; thresholds with their article; amounts as stated.
- `currencies` — DRAFT — Amounts are never converted and never added up across currencies.
- `no_repetition` — DRAFT — National strategies, action plans and agreements are records of the Global AI Law & Standards Database; a measure links to the record of its instrument and copies nothing.

Keyword rule for collected items (`keywords`; a registered source may override it in `obs_dataset_sources.keywords`): "export control", "advanced computing", "entity list", "FLOP", "investment".

A collected item that matches the rule becomes a **candidate** only; a person decides inclusion (see §6).

### Out of scope, and what the dataset does not claim

- DRAFT — Not a complete record of any country's measures: it holds what the registered official sources show and the written rules select.

## 2. Unit of observation

One row = one **measure** (catalogue `record_unit`), stored as one row of `obs_records` (the shared columns) joined 1:1 to one row of `ogm_measures` (the dataset's own columns) on `id`. The id is permanent: it is derived from the record's origin key (`obs_records.key`) and never changes. Each record carries its own ordered list of sources and, where the dataset defines event types, dated events (§4).

## 3. Fields

"Required" means required for publication (the server checklist blocks publication while it is empty). "Conditional" rules are quoted from the code. "Public" = served by the public API and the exports; internal fields never are. The **type** is the field kind of the definition and, in brackets, the PostgreSQL column type. Enumerated fields are exported as their **label**, not their code (CSV/Excel); the API returns the code and `<field>_label`.

| Field | Label | Type | Required | Public | Values | Meaning (from code) |
|---|---|---|---|---|---|---|
| `title` | Title (our neutral words) | text (text), max 300 chars | yes | yes |  |  |
| `summary` | Summary (our words, optional) | long text (text), max 1500 chars | no | yes |  |  |
| `country` | Country | country code (text) | no | yes |  | (schema note: ISO 3166-1 alpha-2, EU or INT) |
| `date_key` | Main date | partial date (text) | no | yes |  | (schema note: the record's main date (YYYY, YYYY-MM, YYYY-MM-DD)) |
| `track` | Track | code (one value) (text) | yes | yes | see §3.1 `track` |  |
| `jurisdiction` | Jurisdiction | text (text), max 8 chars | yes | yes |  | ISO 3166 alpha-2 code, or EU. (schema note: ISO 3166 alpha-2, or EU) |
| `measure_type` | Type of measure | code (one value) (text) | no | yes | see §3.1 `measure_type` |  |
| `instrument_title` | Instrument (as named) | text (text), max 500 chars | no | yes |  | (schema note: as the source names it) |
| `issuing_body` | Issuing body | text (text), max 300 chars | no | yes |  |  |
| `event_date` | Date | partial date (text) | no | yes |  |  |
| `effective_date` | Takes effect | partial date (text) | no | yes |  |  |
| `status` | Status | code (one value) (text) | no | yes | see §3.1 `status` | `revoked` and `rescinded` are not distinguished by a definition (GAPS.md #5). |
| `status_quote` | Words stating the status | long text (text), max 800 chars | no | yes |  |  |
| `status_url` | Source of the status | web address (text) | no | yes |  |  |
| `threshold_text` | Threshold (as written) | text (text), max 400 chars | no | yes |  | (schema note: the value as the source writes it ("10^25 floating-point operations")) |
| `threshold_log10` | Threshold (power of ten) | number (double precision) | no | yes |  | log10 of the value: 10^25 → 25; 10,000 → 4. (schema note: log10 of the value (10^25 FLOP → 25), so every threshold fits one log scale) |
| `threshold_unit` | Unit | code (one value) (text) | no | yes | see §3.1 `threshold_unit` |  |
| `threshold_triggers` | What it triggers | long text (text), max 800 chars | no | yes |  | (schema note: what the threshold triggers, in the source's words where possible) |
| `article` | Article | text (text), max 200 chars | no | yes |  | (schema note: the citation as the source gives it ("Article 51(2) AI Act")) |
| `amount_text` | Amount (as stated) | text (text), max 200 chars | no | yes |  | (schema note: as stated ("R$ 23 bilhões")) |
| `amount_value` | Amount (number, in its own currency) | number (numeric) | no | yes |  |  |
| `currency` | Currency | text (text), max 3 chars | no | yes |  |  |
| `purpose` | Purpose (as stated) | long text (text), max 800 chars | no | yes |  |  |
| `ls_record_id` | Law & Standards record (link only) | text (text), max 64 chars | no | yes |  | (schema note: the Law & Standards record of the instrument (a link only)) |
| `source_url` | Source | web address (text) | yes | yes |  |  |
| `source_publisher` | Publisher of the source | text (text), max 300 chars | no | yes |  |  |
| `source_quote` | The source's own words | long text (text), max 1600 chars | yes | yes |  |  |
| `evidence_status` | Evidence status | code (one value) (text) | yes | yes | see §3.1 `evidence_status` |  |
| `fr_document_number` | Federal Register document | text (text), max 40 chars | no | yes |  | (schema note: the Federal Register's document number (export-control rules)) |
| `selection_basis` | Selection basis (internal) | text (text) | no | no (internal) |  | No schema note in its migration (GAPS.md #4). |

Columns added by every export (CSV, Excel, JSON) of the dataset (`api/src/modules/observatory/public.ts` `exportRows`): `id`, `title`, `summary`, `country`, `date` (= `date_key`, where public), `sources_count` (number of sources), `official_source_url` (the first source whose type is an official type, §4), `licence` (licence of aipolicy's work), `source_licence` (licence of the source content, from the source registry), `published_at` (date first published), `updated_at` (date of the last public update), `url` (record page). A column with too few filled values in published records is left out of downloads by the completeness rule (`modules/publishing/field-visibility.ts`).

### 3.1 Allowed values

**`track`** — Track

| Code | Label | Definition |
|---|---|---|
| `threshold` | Threshold in law | A number written in a law, regulation, executive order or official guidance that triggers obligations or a legal presumption. |
| `export_control` | Export control & chip policy | An export-control rule, an entity listing affecting AI chips, a chip subsidy or industrial-policy measure. |
| `investment` | Public AI investment | A government-announced AI investment, with its amount and currency as stated. |

**`measure_type`** — Type of measure

| Code | Label | Definition |
|---|---|---|
| `compute_threshold` | Compute threshold |  |
| `other_threshold` | Other threshold (users, revenue …) |  |
| `export_rule` | Export-control rule |  |
| `entity_listing` | Entity listing |  |
| `licence_policy` | Licensing policy |  |
| `equipment_control` | Control on chip-making equipment |  |
| `subsidy_industrial` | Chip subsidy or industrial policy |  |
| `public_investment` | Public investment |  |
| `public_private_mobilisation` | Investment to mobilise (public and private) |  |

**`status`** — Status

| Code | Label | Definition |
|---|---|---|
| `in_force` | In force |  |
| `applies_from` | Applies from the stated date |  |
| `adopted` | Adopted |  |
| `announced` | Announced |  |
| `guidance` | Guidance (not binding) |  |
| `revoked` | Revoked |  |
| `rescinded` | Rescinded |  |

**`threshold_unit`** — Unit

| Code | Label | Definition |
|---|---|---|
| `training_operations` | Operations used for training (FLOP) | Integer or floating-point operations used to train a model. |
| `operations_per_second` | Computing capacity (operations per second) | Theoretical maximum operations per second of a computing cluster. |
| `business_users` | Registered business users |  |
| `revenue` | Revenue |  |
| `other` | Other |  |

**`evidence_status`** — Evidence status

| Code | Label | Definition |
|---|---|---|
| `official_record` | Official record | The body's own legal text, gazette or official page. |
| `announced_by_actor` | Announced by the government | The government says so itself; amounts and plans as announced, not audited. |
| `reported_by_third_party` | Reported by a third party |  |
| `scheduled_by_organiser` | Scheduled by its organiser |  |

### 3.2 Date fields: precision and basis

Every date field of this dataset is stored as **text** holding a partial date: `YYYY`, `YYYY-MM` or `YYYY-MM-DD` (checked as a real calendar date on save). **Precision is the length of the value** (year, month or day); there is no separate precision column. A date is entered with the precision its source gives, never completed.

| Field | Label | What the date is (from code) | Basis recorded in |
|---|---|---|---|
| `date_key` | Main date |  | not stored |
| `event_date` | Date |  | not stored |
| `effective_date` | Takes effect |  | not stored |

How the main date `date_key` and other derived values are set (applied before every write; `normalise` in the definition):

```ts
normalise: (r) => (r.event_date ? { date_key: r.event_date } : r.effective_date ? { date_key: r.effective_date } : {})
```

Date shapes enforced by the database:

- `ogm_measures_effective_date_check`: `CHECK (((effective_date IS NULL) OR (effective_date ~ '^\d{4}(-\d{2}(-\d{2})?)?$'::text)))`
- `ogm_measures_event_date_check`: `CHECK (((event_date IS NULL) OR (event_date ~ '^\d{4}(-\d{2}(-\d{2})?)?$'::text)))`

## 4. Sources, events and links of a record

Each record has an ordered list of sources (`obs_sources`; columns in [COMMON.md §3](COMMON.md#3-sources-of-a-record-obs_sources)). The **source type** uses this dataset's vocabulary:

| Code | Label | Definition |
|---|---|---|
| `official_record` | Official record (gazette, register, legal text) |  |
| `official_page` | Official page of the government or body |  |
| `other` | Other |  |

Official source types (at least one source of these types is required to publish): `official_record`, `official_page`.

This dataset defines no event types.

Links to records of other datasets (`obs_links`) are proposed by a rule or a person and shown only once a person has confirmed them (COMMON.md §5).

## 5. Status vocabulary

Editorial state of every record (shared; COMMON.md §2): `candidate`, `in_review`, `published`, `unpublished`, `rejected`, `archived`. Only `published` records are public.

The dataset's own status field is **`status`** (Status): a change of it is listed publicly as "status changed". Its values are in §3.1.

## 6. Verification and approval

Shared rule (COMMON.md §6): nothing is public unless it was approved and published under a recorded approval basis; collectors, seed steps and AI create candidates only. The server computes a checklist before approval; **blocking** items stop publication, **warnings** do not.

Shared checklist items (`modules/observatory/store.ts` `checklist`): `required` (every required field filled — blocking), `source` (at least one source — blocking), `official_source` (at least one official source, §4 — blocking), `reachable` (a source known to open — warning), `summary` (15–160 words — warning), `title` (at most 140 characters — warning), plus a short-quotation check for every field with a quotation limit.

Checklist items of this dataset (from the definition; texts as the admin shows them, passing / failing where both exist):

| Check | Kind | Text |
|---|---|---|
| `quote` | blocking | The measure has its source address and the source's own words |
| `dates` | blocking | Dates read YYYY, YYYY-MM or YYYY-MM-DD, as the source gives them |
| `threshold` | blocking | A threshold has its value, unit and article |
| `investment` | blocking | An investment has its amount as stated and its currency (never converted) |
| `status` | blocking | A revoked or rescinded measure has the words and source that say so |
| `quote_checked` | warning | Open the source and check that the quoted words are there, unchanged |

Rules enforced by the database on `ogm_measures` (CHECK constraints, verbatim):

- `ogm_measures_currency_check`: `CHECK (((currency IS NULL) OR (currency ~ '^[A-Z]{3}$'::text)))`
- `ogm_measures_effective_date_check`: `CHECK (((effective_date IS NULL) OR (effective_date ~ '^\d{4}(-\d{2}(-\d{2})?)?$'::text)))`
- `ogm_measures_event_date_check`: `CHECK (((event_date IS NULL) OR (event_date ~ '^\d{4}(-\d{2}(-\d{2})?)?$'::text)))`
- `ogm_measures_evidence_status_check`: `CHECK ((evidence_status = ANY (ARRAY['announced_by_actor'::text, 'official_record'::text, 'reported_by_third_party'::text, 'scheduled_by_organiser'::text])))`
- `ogm_measures_measure_type_check`: `CHECK (((measure_type IS NULL) OR (measure_type = ANY (ARRAY['compute_threshold'::text, 'other_threshold'::text, 'export_rule'::text, 'entity_listing'::text, 'licence_policy'::text, 'equipment_control'::text, 'subsidy_industrial'::text, 'public_investment'::text, 'public_private_mobilisation'::text]))))`
- `ogm_measures_status_check`: `CHECK (((status IS NULL) OR (status = ANY (ARRAY['in_force'::text, 'applies_from'::text, 'adopted'::text, 'announced'::text, 'guidance'::text, 'revoked'::text, 'rescinded'::text]))))`
- `ogm_measures_threshold_unit_check`: `CHECK (((threshold_unit IS NULL) OR (threshold_unit = ANY (ARRAY['training_operations'::text, 'operations_per_second'::text, 'business_users'::text, 'revenue'::text, 'other'::text]))))`
- `ogm_measures_track_check`: `CHECK ((track = ANY (ARRAY['threshold'::text, 'export_control'::text, 'investment'::text])))`
- `ogm_quote_length`: `CHECK (((source_quote IS NULL) OR ((length(btrim(source_quote)) >= 3) AND (length(btrim(source_quote)) <= 1600))))`

Database triggers on `ogm_measures`: `ogm_investments_only` (`ogm_investments_only`), `ogm_quoted` (`ogm_quoted`).

**First release.** By the owner decision of 1 Dec 2026 ("First-release approval delegated to the lead engineer"), the first release of the observatory trackers may be approved under the dedicated account "aipolicy first release — AI-checked" (approval basis `first_release_ai_checked`), only for items that passed an independent AI check against the official source (source fetched, quotation found word for word, date and facts confirmed). Items that fail stay in review for a person. Every monthly update after the first release is approved by a person; the database refuses an AI approval for a run item, an already-published item, or after `first_release_open` is false (record contract rule 5).

Every published record also carries eight separate verification dimensions and a derived evidence class (COMMON.md §7). They are never combined into a score.

## 7. Update frequency and upkeep

| Setting (Target Registry) | Value |
|---|---|
| Kind | tracker |
| How items arrive | collector jobs `strategic_measures_collect_source` worked by the monthly-run step `observatory-datasets-collect` |
| Default frequency | monthly |
| Monthly run can be started (`run`) | yes |
| Run items wait for the owner's approval of the run (`gated`) | yes |
| Stale after (frequency + grace) | 10 days of grace |
| Minimum precision of a verification campaign | 0.95 |
| First release still open (`firstReleaseOpen`, seed value) | yes |
| Catalogue update frequency (`ds_datasets.update_frequency`) | monthly |
| A published record is "outdated" when its last check is older than | 365 days (`staleAfterDays`) |

Update policy, as the catalogue states it: DRAFT — Collected once a month inside the monthly update; every candidate is checked by a person against its source before publication.

## 8. Licence

aipolicy's own work in this dataset is licensed **Creative Commons Attribution 4.0 International (CC-BY-4.0)**, https://creativecommons.org/licenses/by/4.0/. Catalogue wording: "aipolicy's own work (selection, classification, structure). Quoted words remain their authors' and keep their own terms; see each source."

Third-party text (quotations, source titles, abstracts, the source's own words) stays under its own terms and is quoted, not relicensed. Each export row states the source licence in `source_licence`.

## 9. Known limitations and coverage

- DRAFT — Not a complete record of any country's measures: it holds what the registered official sources show and the written rules select.
- DRAFT — Amounts are shown as stated, in their own currency: never converted, never added up across currencies. Not a complete record of any country's measures.

Open findings of the record-contract report (`docs/architecture/RECORD-CONTRACT-STATUS.md`, 1 Dec 2026, warn mode):

- ogm_measures.effective_date: missing effective_date_precision, effective_date_basis
- ogm_measures.event_date: missing event_date_precision, event_date_basis
- ogm_measures: no BEFORE DELETE guard
- ogm_measures (observatory type) has legal columns: article
- ogm_measures: history written by application code, not by a shared trigger
- obs_records.date_key: missing date_key_precision, date_key_basis

## 10. Citation

Template (`ds_datasets.citation`; `{edition}` is "version …, data as of …" or "data as of …", `{accessed}` the day of access):

> aipolicy ({year}). Strategic Measures, {edition}. https://aipolicy.ai/observatories/ai-geopolitics/ (accessed {accessed}).

Example: aipolicy (2026). Strategic Measures, data as of 2026-12-01. https://aipolicy.ai/observatories/ai-geopolitics/ (accessed 2026-12-01).

Cite this codebook as: aipolicy (2026). Strategic Measures — codebook, version 1.0.0. docs/codebooks/strategic-measures.md.

## 11. Trackers that read this dataset

No observatory tracker reads this dataset directly.

## 12. Version and changelog

| Version | Date | Change |
|---|---|---|
| 1.0.0 | 2026-12-01 | First published codebook, written from the definition, the migrations and the Target Registry as they stand on this date. |

A change of a field, a vocabulary or a rule in the code is a new codebook version (minor for additions, major for a change of meaning). Data-model history — migrations that create or change this dataset's tables:

- `313_strategic_measures.sql` — AI Geopolitics & Strategic Intelligence Observatory, step 2 (docs/OBSERVATORIES.md §0, §26). A STRATEGIC MEASURE is one
- `355_governance_instruments_to_law_and_standards.sql` — Databases vs observatories: the dividing rule (owner decision of 1 Dec 2026, docs/architecture/DECISIONS.md): "anything that
- `356_archive_schema.sql` — Backups and move ledgers of data migrations live in their own schema, `archive`, not in `public` (technical backbone
- `362_record_contract_warn.sql` — The record contract, WARN MODE (technical backbone review of 1 Dec 2026, §1 "Record contract" and §7 item 11: start in
