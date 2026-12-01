# AI Socioeconomic Evidence — codebook

**Codebook version 1.0.0** · written 2026-12-01 from the code · dataset id `socioeconomic-evidence` · record id `SE-` followed by 8–12 hexadecimal characters · public API `/v1/socioeconomic-evidence` · catalogue status `in_development`, not yet listed in the public catalogue (the owner lists it when its wording is approved) · public wording of the rules: **DRAFT**.

Machine-readable data dictionary: [`json/socioeconomic-evidence.json`](json/socioeconomic-evidence.json). Shared conventions (record states, sources, verification, dates, licence): [COMMON.md](COMMON.md).

Sources of truth: `api/src/modules/datasets/socioeconomic/definition.ts` (fields, vocabularies, checks), `api/src/modules/targets/registry.ts` (upkeep), the migrations listed in §12 (column types and database rules), and the catalogue row in `ds_datasets`.

## 1. Purpose and scope

DRAFT — wording for the owner's approval. The evidence coding of empirical studies on AI and employment, productivity, wages, inequality, education, public services and welfare: method, outcomes, countries, sectors, sample and the finding as the abstract states it. The publications themselves are Research Publications records. Shown on the AI Socioeconomic Impact Observatory page; not a database of its own.

Coverage, as the catalogue states it: DRAFT — Empirical studies found by the Research Publications collector and written method rules, and a curated list of key studies. Not a systematic review.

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

- `reuse` — DRAFT — A study is coded once and points to its Research Publications record; the bibliographic details are never repeated.
- `empirical` — DRAFT — Only empirical studies whose abstract states a method by the written rules (RCT, quasi-experiment, survey, administrative data, modelling); reviews, commentaries and opinion pieces are left out.
- `finding` — DRAFT — A finding is quoted from the abstract only where its licence allows reuse; otherwise it is a neutral description of the outcome measured. Results are never combined, scored or ranked.

Inclusion criteria of the tracker **Evidence tracker** (ai-socioeconomic observatory; `trackers/*.ts` `inclusion`):

- DRAFT — An empirical study of AI's effects on employment, productivity, wages, inequality, education, public services or welfare, held as a Research Publications record.
- DRAFT — Admitted by the written rules only when its title or abstract names AI, its abstract states an empirical method (RCT, quasi-experiment, administrative data, survey, modelling) and an outcome appears in the title or in a sentence that names AI.
- DRAFT — Left out: reviews, commentaries and opinion pieces; studies of attitudes or perceptions (they belong to the public-opinion tracker); records without an abstract; self-deposited records without screening (Zenodo). At most 40 rule-coded candidates a month.
- DRAFT — Measured on 1 Dec 2026: of 515 publications screened by the rules (the Research Publications records and a sample of 200 OpenAlex works), 3 were admitted, and all 3 met the criteria on a manual check.

Scope of that tracker, in words: Every AI Socioeconomic Evidence item: curated key studies and Research Publications records that meet the written evidence rules (an empirical method stated in the abstract, a socioeconomic outcome, AI named).

Keyword rule for collected items (`keywords`; a registered source may override it in `obs_dataset_sources.keywords`): "randomized", "difference-in-differences", "employment", "productivity".

A collected item that matches the rule becomes a **candidate** only; a person decides inclusion (see §6).

### Out of scope, and what the dataset does not claim

- DRAFT — Not a systematic review: it holds what the written queries and rules found, and the evidence in the abstracts as stated.

## 2. Unit of observation

One row = one **study** (catalogue `record_unit`), stored as one row of `obs_records` (the shared columns) joined 1:1 to one row of `sev_studies` (the dataset's own columns) on `id`. The id is permanent: it is derived from the record's origin key (`obs_records.key`) and never changes. Each record carries its own ordered list of sources and, where the dataset defines event types, dated events (§4).

## 3. Fields

"Required" means required for publication (the server checklist blocks publication while it is empty). "Conditional" rules are quoted from the code. "Public" = served by the public API and the exports; internal fields never are. The **type** is the field kind of the definition and, in brackets, the PostgreSQL column type. Enumerated fields are exported as their **label**, not their code (CSV/Excel); the API returns the code and `<field>_label`.

| Field | Label | Type | Required | Public | Values | Meaning (from code) |
|---|---|---|---|---|---|---|
| `title` | Title (the publication's title) | text (text), max 600 chars | yes | yes |  |  |
| `country` | Main country of the study | country code (text) | no | yes |  | (schema note: ISO 3166-1 alpha-2, EU or INT) |
| `date_key` | Main date | partial date (text) | no | yes |  | (schema note: the record's main date (YYYY, YYYY-MM, YYYY-MM-DD)) No rule sets this date for evidence records (GAPS.md #2). |
| `publication_id` | Research Publications record (RP-…) | text (text), max 40 chars | yes | yes |  | Every study is a Research Publications record; its bibliographic details live there and are never repeated here. |
| `method` | Method | code (one value) (text) | yes | yes | see §3.1 `method` |  |
| `outcomes` | Outcomes measured | list of text values (text[]) | yes | yes | codes, see §3.1 `outcomes` |  |
| `study_countries` | Countries studied (ISO codes; XX = cross-country) | list of text values (text[]) | no | yes |  | (schema note: ISO 3166-1 alpha-2, or 'XX' for a cross-country or global study) |
| `sectors` | Sectors or settings (as stated) | list of text values (text[]) | no | yes |  | (schema note: as the study names them) |
| `sample_stated` | Sample (as stated) | text (text), max 400 chars | no | yes |  | (schema note: as stated (e.g. "5,179 customer-support agents")) |
| `finding` | Finding | long text (text), max 1500 chars | yes | yes |  | Quoted from the abstract only where its licence allows reuse; otherwise a short neutral description of the outcome measured, never of its direction or size. |
| `finding_basis` | Basis of the finding | code (one value) (text) | yes | yes | see §3.1 `finding_basis` |  |
| `finding_source_url` | Where the finding is read | web address (text) | no | yes |  |  |
| `first_public_on` | First public release (working paper or preprint) | partial date (text) | no | yes |  | The date the study first became public (a working paper, a preprint), not the journal date. YYYY, YYYY-MM or YYYY-MM-DD as the source gives it. (schema note: the FIRST public release (working paper, preprint)) |
| `first_public_url` | Address of the first public release | web address (text) | no | yes |  | (schema note: where that first release is) |
| `first_public_basis` | How the first-release date is known | text (text), max 400 chars | no | yes |  | (schema note: how the date is known (e.g. "NBER Working Paper 31161, issue date April 2023")) |
| `selection_basis` | Selection basis (internal) | text (text) | no | no (internal) |  |  |

Columns added by every export (CSV, Excel, JSON) of the dataset (`api/src/modules/observatory/public.ts` `exportRows`): `id`, `title`, `summary`, `country`, `date` (= `date_key`, where public), `sources_count` (number of sources), `official_source_url` (the first source whose type is an official type, §4), `licence` (licence of aipolicy's work), `source_licence` (licence of the source content, from the source registry), `published_at` (date first published), `updated_at` (date of the last public update), `url` (record page). A column with too few filled values in published records is left out of downloads by the completeness rule (`modules/publishing/field-visibility.ts`).

### 3.1 Allowed values

**`method`** — Method

| Code | Label | Definition |
|---|---|---|
| `rct` | Randomised controlled trial | Participants are randomly assigned to use AI or not (including field and online experiments). |
| `quasi_experiment` | Quasi-experiment | A natural experiment or a design such as difference-in-differences, regression discontinuity, an event study or a staggered introduction. |
| `survey` | Survey | Results of a survey (of workers, firms or the public), possibly linked to other data, without a causal design. |
| `administrative_data` | Administrative data | Records kept by governments or firms (registers, payroll, platform data), without a causal design. |
| `modelling` | Modelling | Estimates from a model or exposure measure (e.g. task-based or macroeconomic models), not observed outcomes. |

**`finding_basis`** — Basis of the finding

| Code | Label | Definition |
|---|---|---|
| `abstract_quote` | Quoted from the abstract | The abstract's own words; quoted because its licence allows reuse (CC BY, CC BY-SA, CC0, public domain). |
| `outcome_description` | Outcome measured (our description) | The abstract's licence does not allow reuse: a short neutral description of what the study measures, never of its result. Read the study through its link. |

**`outcomes`** — Outcomes measured (list; each value is a code of `OUTCOMES`)

| Code | Label | Definition |
|---|---|---|
| `employment` | Employment | Jobs, hours, hiring, unemployment, demand for work. |
| `productivity` | Productivity | Output, speed, quality or performance at work; firm performance; productivity growth. |
| `wages` | Wages and earnings |  |
| `inequality` | Inequality | Differences between groups of workers, firms or countries. |
| `education` | Education and skills | Learning outcomes, skills, students and teachers. |
| `public_services` | Public services | Public administration and public service delivery. |
| `welfare` | Welfare and social protection |  |

### 3.2 Date fields: precision and basis

Every date field of this dataset is stored as **text** holding a partial date: `YYYY`, `YYYY-MM` or `YYYY-MM-DD` (checked as a real calendar date on save). **Precision is the length of the value** (year, month or day); there is no separate precision column. A date is entered with the precision its source gives, never completed.

| Field | Label | What the date is (from code) | Basis recorded in |
|---|---|---|---|
| `date_key` | Main date |  | not stored |
| `first_public_on` | First public release (working paper or preprint) | The date the study first became public (a working paper, a preprint), not the journal date. YYYY, YYYY-MM or YYYY-MM-DD as the source gives it. | `first_public_basis` |

How the main date `date_key` and other derived values are set (applied before every write; `normalise` in the definition):

```ts
normalise: () => ({})
```

Date shapes enforced by the database:

- `sev_studies_first_public_on_check`: `CHECK (((first_public_on IS NULL) OR (first_public_on ~ '^\d{4}(-\d{2}(-\d{2})?)?$'::text)))`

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

Official source types (at least one source of these types is required to publish): `research_record`.

This dataset defines no event types.

Links to records of other datasets (`obs_links`) are proposed by a rule or a person and shown only once a person has confirmed them (COMMON.md §5).

## 5. Status vocabulary

Editorial state of every record (shared; COMMON.md §2): `candidate`, `in_review`, `published`, `unpublished`, `rejected`, `archived`. Only `published` records are public.

The dataset's own status field is **`method`** (Method): a change of it is listed publicly as "status changed". Its values are in §3.1.

## 6. Verification and approval

Shared rule (COMMON.md §6): nothing is public unless it was approved and published under a recorded approval basis; collectors, seed steps and AI create candidates only. The server computes a checklist before approval; **blocking** items stop publication, **warnings** do not.

Shared checklist items (`modules/observatory/store.ts` `checklist`): `required` (every required field filled — blocking), `source` (at least one source — blocking), `official_source` (at least one official source, §4 — blocking), `reachable` (a source known to open — warning), `summary` (15–160 words — warning), `title` (at most 140 characters — warning), plus a short-quotation check for every field with a quotation limit.

Checklist items of this dataset (from the definition; texts as the admin shows them, passing / failing where both exist):

| Check | Kind | Text |
|---|---|---|
| `publication` | blocking | The study points to its Research Publications record |
| `outcomes_known` | blocking | At least one outcome, from the codebook |
| `countries_form` | blocking | Countries are ISO codes (XX for a cross-country study) |
| `empirical` | warning | Only empirical studies: reject a review, a commentary, an opinion piece or a study whose method is not stated. |
| `finding_rule` | warning | A quoted finding only where the abstract's licence allows reuse; otherwise describe the outcome measured, never its direction or size. |

Rules enforced by the database on `sev_studies` (CHECK constraints, verbatim):

- `sev_countries_form`: `CHECK ((array_to_string(study_countries, ','::text) ~ '^([A-Z]{2}(,[A-Z]{2})*)?$'::text))`
- `sev_finding_length`: `CHECK (((finding IS NULL) OR ((length(btrim(finding)) >= 10) AND (length(btrim(finding)) <= 1500))))`
- `sev_outcomes_known`: `CHECK ((outcomes <@ ARRAY['employment'::text, 'productivity'::text, 'wages'::text, 'inequality'::text, 'education'::text, 'public_services'::text, 'welfare'::text]))`
- `sev_studies_finding_basis_check`: `CHECK ((finding_basis = ANY (ARRAY['abstract_quote'::text, 'outcome_description'::text])))`
- `sev_studies_first_public_on_check`: `CHECK (((first_public_on IS NULL) OR (first_public_on ~ '^\d{4}(-\d{2}(-\d{2})?)?$'::text)))`
- `sev_studies_method_check`: `CHECK ((method = ANY (ARRAY['rct'::text, 'quasi_experiment'::text, 'survey'::text, 'administrative_data'::text, 'modelling'::text])))`

Database triggers on `sev_studies`: `sev_coded` (`sev_coded`).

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

Update policy, as the catalogue states it: DRAFT — The collector of the monthly update codes new Research Publications that meet the written criteria as candidates; a person checks every coding against the paper before publication.

Upkeep of the tracker **Evidence tracker** (ai-socioeconomic):

| Upkeep | Value |
|---|---|
| Path | monthly_collector |
| Sources (registry ids) | int-socio-key-studies, int-openalex-api |
| Expected review load | 0–10 candidates a month (rule-coded from the Research Publications collected that month; cap 40); about 45 minutes a month |
| When a source breaks | If OpenAlex or the Research Publications collection fails, no study is coded that month; the run and the source health in the admin show it, and the page states the last collection. |
| Maintained by | An analyst of the observatories (admin: AI Socioeconomic Impact observatory → Approvals; AI Socioeconomic Evidence → Records), who checks the coding against the paper and adds key studies to socioeconomic/curated.ts. |

## 8. Licence

aipolicy's own work in this dataset is licensed **Creative Commons Attribution 4.0 International (CC-BY-4.0)**, https://creativecommons.org/licenses/by/4.0/. Catalogue wording: "aipolicy's own work (selection, classification, structure). Quoted words and published values remain their authors' and keep their own terms; see each source."

Third-party text (quotations, source titles, abstracts, the source's own words) stays under its own terms and is quoted, not relicensed. Each export row states the source licence in `source_licence`.

## 9. Known limitations and coverage

- DRAFT — Not a systematic review: it holds what the written queries and rules found, and the evidence in the abstracts as stated.
- DRAFT — A finding is quoted from the study's abstract where its licence allows, or described by the outcome it measures; aipolicy does not grade studies, combine their results or say which is right.

Open findings of the record-contract report (`docs/architecture/RECORD-CONTRACT-STATUS.md`, 1 Dec 2026, warn mode):

- sev_studies.first_public_on: missing first_public_on_precision, first_public_on_basis
- sev_studies: no BEFORE DELETE guard
- sev_studies.finding_basis: text, not aip_date_basis
- sev_studies.first_public_basis: text, not aip_date_basis
- sev_studies: history written by application code, not by a shared trigger
- obs_records.date_key: missing date_key_precision, date_key_basis

## 10. Citation

Template (`ds_datasets.citation`; `{edition}` is "version …, data as of …" or "data as of …", `{accessed}` the day of access):

> aipolicy ({year}). AI Socioeconomic Evidence, {edition}. https://aipolicy.ai/observatories/ai-socioeconomic/ (accessed {accessed}).

Example: aipolicy (2026). AI Socioeconomic Evidence, data as of 2026-12-01. https://aipolicy.ai/observatories/ai-socioeconomic/ (accessed 2026-12-01).

Cite this codebook as: aipolicy (2026). AI Socioeconomic Evidence — codebook, version 1.0.0. docs/codebooks/socioeconomic-evidence.md.

## 11. Trackers that read this dataset

- **Evidence tracker** (ai-socioeconomic observatory, view `table`) — codebook: [observatory-ai-socioeconomic.md](observatory-ai-socioeconomic.md#tracker-evidence)


## 12. Version and changelog

| Version | Date | Change |
|---|---|---|
| 1.0.0 | 2026-12-01 | First published codebook, written from the definition, the migrations and the Target Registry as they stand on this date. |

A change of a field, a vocabulary or a rule in the code is a new codebook version (minor for additions, major for a change of meaning). Data-model history — migrations that create or change this dataset's tables:

- `318_socioeconomic_evidence.sql` — AI Socioeconomic Impact Observatory, tracker 1: the EVIDENCE TRACKER (docs/OBSERVATORIES.md §30). Empirical studies of
- `362_record_contract_warn.sql` — The record contract, WARN MODE (technical backbone review of 1 Dec 2026, §1 "Record contract" and §7 item 11: start in
