# Public Opinion on AI — codebook

**Codebook version 1.0.0** · written 2026-12-01 from the code · dataset id `public-opinion-ai` · record id `PO-` followed by 8–12 hexadecimal characters · public API `/v1/public-opinion-ai` · catalogue status `in_development`, not yet listed in the public catalogue (the owner lists it when its wording is approved) · public wording of the rules: **DRAFT**.

Machine-readable data dictionary: [`json/public-opinion-ai.json`](json/public-opinion-ai.json). Shared conventions (record states, sources, verification, dates, licence): [COMMON.md](COMMON.md).

Sources of truth: `api/src/modules/datasets/socioeconomic/definition.ts` (fields, vocabularies, checks), `api/src/modules/targets/registry.ts` (upkeep), the migrations listed in §12 (column types and database rules), and the catalogue row in `ds_datasets`.

## 1. Purpose and scope

DRAFT — wording for the owner's approval. Results of major public surveys on AI recorded exactly as published: question wording, answer, country, fieldwork dates, sample and result, with the source. Shown on the AI Socioeconomic Impact Observatory page; not a database of its own.

Coverage, as the catalogue states it: DRAFT — Results from a curated list of survey publications, each re-checked against its source every month; new surveys are added by a person.

Under the dividing rule (owner decision of 1 Dec 2026, `docs/architecture/DECISIONS.md`), this dataset is an **observatory record type** — observatories "watch AI itself and its effects". Anything that is a legal or official governance instrument lives in a database, once; an observatory may show it only as a view that links back.

### Rules stated in the definition file (verbatim code comment)

```text
The record types of the AI Socioeconomic Impact Observatory's trackers (docs/OBSERVATORIES.md §30; migrations 318–319):
   * AI Socioeconomic Evidence (socioeconomic-evidence, SE-…): the evidence CODING of an empirical study — the study
     itself is its Research Publications record (never repeated here);
   * AI Socioeconomic Indicators (socioeconomic-indicators, SX-…): an official statistical series, one release, as published;
   * Public Opinion on AI (public-opinion-ai, PO-…): one published survey result, exactly as published.
 On the shared observatory scaffold. Collectors create CANDIDATES; a person publishes. No AI. Public wording is DRAFT.
```

### Inclusion criteria (verbatim from code)

Methodology rules served with the dataset (`methodology.rules`):

- `published` — DRAFT — Every result is recorded exactly as the survey organisation published it: question wording, answer option, country, fieldwork, sample and result.
- `no_comparison` — DRAFT — Results are compared across countries only within the same survey question; results of different surveys are never set against each other.

Inclusion criteria of the tracker **Public opinion** (ai-socioeconomic observatory; `trackers/*.ts` `inclusion`):

- DRAFT — Major multi-country or national public surveys on AI by recognised survey organisations or official bodies, with a published topline or report that states the question wording, the country and the result.
- DRAFT — A result is proposed only when the published table reads cleanly (each country label paired with its row of values); the row is kept as the source's words.

Scope of that tracker, in words: Every Public Opinion on AI item: results of the curated survey toplines, read table by table.

Keyword rule for collected items (`keywords`; a registered source may override it in `obs_dataset_sources.keywords`): "survey", "public opinion", "artificial intelligence".

A collected item that matches the rule becomes a **candidate** only; a person decides inclusion (see §6).

### Out of scope, and what the dataset does not claim

- DRAFT — A curated list of major surveys, not every survey on AI.

## 2. Unit of observation

One row = one **survey result** (catalogue `record_unit`), stored as one row of `obs_records` (the shared columns) joined 1:1 to one row of `spo_findings` (the dataset's own columns) on `id`. The id is permanent: it is derived from the record's origin key (`obs_records.key`) and never changes. Each record carries its own ordered list of sources and, where the dataset defines event types, dated events (§4).

## 3. Fields

"Required" means required for publication (the server checklist blocks publication while it is empty). "Conditional" rules are quoted from the code. "Public" = served by the public API and the exports; internal fields never are. The **type** is the field kind of the definition and, in brackets, the PostgreSQL column type. Enumerated fields are exported as their **label**, not their code (CSV/Excel); the API returns the code and `<field>_label`.

| Field | Label | Type | Required | Public | Values | Meaning (from code) |
|---|---|---|---|---|---|---|
| `title` | Title (survey — country — answer) | text (text), max 400 chars | yes | yes |  |  |
| `country` | Country | country code (text) | no | yes |  | (schema note: ISO 3166-1 alpha-2, EU or INT) |
| `date_key` | Main date | partial date (text) | no | yes |  | (schema note: the record's main date (YYYY, YYYY-MM, YYYY-MM-DD)) |
| `survey` | Survey (its own name) | text (text), max 300 chars | yes | yes |  | (schema note: the survey's own name) |
| `organisation` | Organisation | text (text), max 300 chars | yes | yes |  | (schema note: who ran or published it) |
| `question_key` | Question (key) | text (text), max 120 chars | yes | yes |  | (schema note: groups the same question across countries (curated list key)) |
| `question_wording` | Question (exactly as published) | long text (text), max 1500 chars | yes | yes |  | (schema note: exactly as published) |
| `answer` | Answer (as published) | text (text), max 300 chars | yes | yes |  | (schema note: the answer option(s) the result counts, as published) |
| `field_start` | Fieldwork from | partial date (text) | no | yes |  |  |
| `field_end` | Fieldwork to | partial date (text) | no | yes |  |  |
| `published_on` | Published | partial date (text) | yes | yes |  |  |
| `sample_stated` | Sample (as stated) | text (text), max 400 chars | no | yes |  |  |
| `result_value` | Result (number) | number (numeric) | no | yes |  |  |
| `result_text` | Result (as published) | text (text), max 120 chars | yes | yes |  | (schema note: the result as published ("34%")) |
| `source_url` | Source | web address (text) | yes | yes |  |  |
| `source_quote` | The table row as published | long text (text), max 1500 chars | no | yes |  |  |
| `selection_basis` | Selection basis (internal) | text (text) | no | no (internal) |  |  |

Columns added by every export (CSV, Excel, JSON) of the dataset (`api/src/modules/observatory/public.ts` `exportRows`): `id`, `title`, `summary`, `country`, `date` (= `date_key`, where public), `sources_count` (number of sources), `official_source_url` (the first source whose type is an official type, §4), `licence` (licence of aipolicy's work), `source_licence` (licence of the source content, from the source registry), `published_at` (date first published), `updated_at` (date of the last public update), `url` (record page). A column with too few filled values in published records is left out of downloads by the completeness rule (`modules/publishing/field-visibility.ts`).

### 3.1 Allowed values

No enumerated fields.

### 3.2 Date fields: precision and basis

Every date field of this dataset is stored as **text** holding a partial date: `YYYY`, `YYYY-MM` or `YYYY-MM-DD` (checked as a real calendar date on save). **Precision is the length of the value** (year, month or day); there is no separate precision column. A date is entered with the precision its source gives, never completed.

| Field | Label | What the date is (from code) | Basis recorded in |
|---|---|---|---|
| `date_key` | Main date |  | not stored |
| `field_start` | Fieldwork from |  | not stored |
| `field_end` | Fieldwork to |  | not stored |
| `published_on` | Published |  | not stored |

How the main date `date_key` and other derived values are set (applied before every write; `normalise` in the definition):

```ts
normalise: (r) => (r.published_on ? { date_key: r.published_on } : {})
```

Date shapes enforced by the database:

- `spo_findings_field_end_check`: `CHECK (((field_end IS NULL) OR (field_end ~ '^\d{4}(-\d{2}(-\d{2})?)?$'::text)))`
- `spo_findings_field_start_check`: `CHECK (((field_start IS NULL) OR (field_start ~ '^\d{4}(-\d{2}(-\d{2})?)?$'::text)))`
- `spo_findings_published_on_check`: `CHECK (((published_on IS NULL) OR (published_on ~ '^\d{4}(-\d{2}(-\d{2})?)?$'::text)))`

## 4. Sources, events and links of a record

Each record has an ordered list of sources (`obs_sources`; columns in [COMMON.md §3](COMMON.md#3-sources-of-a-record-obs_sources)). The **source type** uses this dataset's vocabulary:

| Code | Label | Definition |
|---|---|---|
| `research_record` | Research Publications record |  |
| `bibliographic_index` | Bibliographic index (OpenAlex) |  |
| `statistical_api` | Official statistical API |  |
| `official_table` | Official statistical table |  |
| `survey_report` | Survey report or topline |  |
| `other` | Other |  |

Official source types (at least one source of these types is required to publish): `survey_report`.

This dataset defines no event types.

Links to records of other datasets (`obs_links`) are proposed by a rule or a person and shown only once a person has confirmed them (COMMON.md §5).

## 5. Status vocabulary

Editorial state of every record (shared; COMMON.md §2): `candidate`, `in_review`, `published`, `unpublished`, `rejected`, `archived`. Only `published` records are public.

The dataset's own status field is **`result_text`** (Result (as published)): a change of it is listed publicly as "status changed". Its values are in §3.1.

## 6. Verification and approval

Shared rule (COMMON.md §6): nothing is public unless it was approved and published under a recorded approval basis; collectors, seed steps and AI create candidates only. The server computes a checklist before approval; **blocking** items stop publication, **warnings** do not.

Shared checklist items (`modules/observatory/store.ts` `checklist`): `required` (every required field filled — blocking), `source` (at least one source — blocking), `official_source` (at least one official source, §4 — blocking), `reachable` (a source known to open — warning), `summary` (15–160 words — warning), `title` (at most 140 characters — warning), plus a short-quotation check for every field with a quotation limit.

Checklist items of this dataset (from the definition; texts as the admin shows them, passing / failing where both exist):

| Check | Kind | Text |
|---|---|---|
| `as_published` | blocking | Question wording, answer and result exactly as published |
| `dates` | blocking | Dates read YYYY, YYYY-MM or YYYY-MM-DD |
| `no_comparison` | warning | Results of different surveys are not compared: wording, samples and fieldwork differ. |

Rules enforced by the database on `spo_findings` (CHECK constraints, verbatim):

- `spo_findings_field_end_check`: `CHECK (((field_end IS NULL) OR (field_end ~ '^\d{4}(-\d{2}(-\d{2})?)?$'::text)))`
- `spo_findings_field_start_check`: `CHECK (((field_start IS NULL) OR (field_start ~ '^\d{4}(-\d{2}(-\d{2})?)?$'::text)))`
- `spo_findings_published_on_check`: `CHECK (((published_on IS NULL) OR (published_on ~ '^\d{4}(-\d{2}(-\d{2})?)?$'::text)))`
- `spo_findings_result_value_check`: `CHECK (((result_value IS NULL) OR ((result_value >= (0)::numeric) AND (result_value <= (100)::numeric))))`
- `spo_quote_length`: `CHECK (((source_quote IS NULL) OR ((length(btrim(source_quote)) >= 2) AND (length(btrim(source_quote)) <= 1500))))`

Database triggers on `spo_findings`: `spo_as_published` (`spo_as_published`).

**First release.** By the owner decision of 1 Dec 2026 ("First-release approval delegated to the lead engineer"), the first release of the observatory trackers may be approved under the dedicated account "aipolicy first release — AI-checked" (approval basis `first_release_ai_checked`), only for items that passed an independent AI check against the official source (source fetched, quotation found word for word, date and facts confirmed). Items that fail stay in review for a person. Every monthly update after the first release is approved by a person; the database refuses an AI approval for a run item, an already-published item, or after `first_release_open` is false (record contract rule 5).

Every published record also carries eight separate verification dimensions and a derived evidence class (COMMON.md §7). They are never combined into a score.

## 7. Update frequency and upkeep

| Setting (Target Registry) | Value |
|---|---|
| Kind | tracker |
| How items arrive | collector jobs `socioeconomic_collect_source` worked by the monthly-run step `observatory-datasets-collect` |
| Default frequency | monthly |
| Monthly run can be started (`run`) | yes |
| Run items wait for the owner's approval of the run (`gated`) | yes |
| Stale after (frequency + grace) | 10 days of grace |
| Minimum precision of a verification campaign | 0.95 |
| First release still open (`firstReleaseOpen`, seed value) | yes |
| Catalogue update frequency (`ds_datasets.update_frequency`) | monthly |
| A published record is "outdated" when its last check is older than | 730 days (`staleAfterDays`) |

Update policy, as the catalogue states it: DRAFT — The collector of the monthly update re-checks every result on its source; a person adds new survey results in the admin and checks every item before publication.

Upkeep of the tracker **Public opinion** (ai-socioeconomic):

| Upkeep | Value |
|---|---|
| Path | collector_and_manual |
| Sources (registry ids) | int-socio-survey-toplines |
| Expected review load | about 75 results when a survey is added (about twice a year); none otherwise; about 30 minutes a month |
| When a source breaks | A topline that cannot be read, or whose table no longer reads cleanly, is noted in the collection run and the admin's source health; nothing is proposed from it. |
| Maintained by | An analyst of the observatories (admin: AI Socioeconomic Impact observatory → Approvals; Public Opinion on AI → Records), who adds new surveys to socioeconomic/curated.ts. |
| Point-in-time collection | compiled 2026-12-01; stale after 240 days |

## 8. Licence

aipolicy's own work in this dataset is licensed **Creative Commons Attribution 4.0 International (CC-BY-4.0)**, https://creativecommons.org/licenses/by/4.0/. Catalogue wording: "aipolicy's own work (selection, classification, structure). Quoted words and published values remain their authors' and keep their own terms; see each source."

Third-party text (quotations, source titles, abstracts, the source's own words) stays under its own terms and is quoted, not relicensed. Each export row states the source licence in `source_licence`.

## 9. Known limitations and coverage

- DRAFT — A curated list of major surveys, not every survey on AI.
- DRAFT — Results are the survey organisation's, unchanged; question wording, samples and fieldwork differ between surveys, so results of different surveys are not compared with each other.

Open findings of the record-contract report (`docs/architecture/RECORD-CONTRACT-STATUS.md`, 1 Dec 2026, warn mode):

- spo_findings.published_on: missing published_on_precision, published_on_basis
- spo_findings: no BEFORE DELETE guard
- spo_findings: history written by application code, not by a shared trigger
- obs_records.date_key: missing date_key_precision, date_key_basis

## 10. Citation

Template (`ds_datasets.citation`; `{edition}` is "version …, data as of …" or "data as of …", `{accessed}` the day of access):

> AIPolicy ({year}). Public Opinion on AI, {edition}. https://aipolicy.ai/observatories/ai-socioeconomic/ (accessed {accessed}).

Example: AIPolicy (2026). Public Opinion on AI, data as of 2026-12-01. https://aipolicy.ai/observatories/ai-socioeconomic/ (accessed 2026-12-01).

Cite this codebook as: AIPolicy (2026). Public Opinion on AI — codebook, version 1.0.0. docs/codebooks/public-opinion-ai.md.

## 11. Trackers that read this dataset

- **Public opinion** (ai-socioeconomic observatory, view `table`) — codebook: [observatory-ai-socioeconomic.md](observatory-ai-socioeconomic.md#tracker-opinion)


## 12. Version and changelog

| Version | Date | Change |
|---|---|---|
| 1.0.0 | 2026-12-01 | First published codebook, written from the definition, the migrations and the Target Registry as they stand on this date. |

A change of a field, a vocabulary or a rule in the code is a new codebook version (minor for additions, major for a change of meaning). Data-model history — migrations that create or change this dataset's tables:

- `319_socioeconomic_indicators_opinion.sql` — AI Socioeconomic Impact Observatory, trackers 2 and 3 (docs/OBSERVATORIES.md §30).
- `362_record_contract_warn.sql` — The record contract, WARN MODE (technical backbone review of 1 Dec 2026, §1 "Record contract" and §7 item 11: start in
