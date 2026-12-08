# AI Socioeconomic Indicators — codebook

**Codebook version 1.0.0** · written 2026-12-01 from the code · dataset id `socioeconomic-indicators` · record id `SX-` followed by 8–12 hexadecimal characters · public API `/v1/socioeconomic-indicators` · catalogue status `in_development`, not yet listed in the public catalogue (the owner lists it when its wording is approved) · public wording of the rules: **DRAFT**.

Machine-readable data dictionary: [`json/socioeconomic-indicators.json`](json/socioeconomic-indicators.json). Shared conventions (record states, sources, verification, dates, licence): [COMMON.md](COMMON.md).

Sources of truth: `api/src/modules/datasets/socioeconomic/definition.ts` (fields, vocabularies, checks), `api/src/modules/targets/registry.ts` (upkeep), the migrations listed in §12 (column types and database rules), and the catalogue row in `ds_datasets`.

## 1. Purpose and scope

DRAFT — wording for the owner's approval. Official statistics on AI adoption, stored as the producer publishes them (values, unit, flags, release date, licence) and shown as charts per country. Shown on the AI Socioeconomic Impact Observatory page; not a database of its own.

Coverage, as the catalogue states it: DRAFT — Series of free official statistics with open licences, read from the producers' own APIs.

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

- `published` — DRAFT — Values, units, flags and labels are the producer's own, read from its official API; nothing is estimated, filled, adjusted or combined.
- `release` — DRAFT — Each release of the producer is a new item; the page shows, per series, the latest release a person approved.

Inclusion criteria of the tracker **Official indicators** (ai-socioeconomic observatory; `trackers/*.ts` `inclusion`):

- DRAFT — Free official statistics with an open licence, read from the producer's own API: Eurostat's enterprises using AI (10 or more persons employed) and individuals using generative AI tools, in total and for work.
- DRAFT — Every geography Eurostat publishes for these series, except the euro-area aggregates (the EU-27 aggregate is kept). A series with no published value is left out.

Scope of that tracker, in words: The latest approved release of each series of AI Socioeconomic Indicators (Eurostat isoc_eb_ai and isoc_ai_iaiu). (SQL: `NOT EXISTS (SELECT 1 FROM sei_series t2 JOIN obs_records o2 ON o2.id = t2.id WHERE t2.series_key = t.series_key AND t2.release_date > t.release_date
  AND (o2.state = 'published' OR (o.state <> 'published' AND o2.state IN ('candidate','in_review'))))`)

Keyword rule for collected items (`keywords`; a registered source may override it in `obs_dataset_sources.keywords`): "artificial intelligence", "enterprises", "generative AI".

A collected item that matches the rule becomes a **candidate** only; a person decides inclusion (see §6).

### Out of scope, and what the dataset does not claim

- DRAFT — Definitions, coverage and breaks in series are the producer's: read its metadata through the link.

## 2. Unit of observation

One row = one **series** (catalogue `record_unit`), stored as one row of `obs_records` (the shared columns) joined 1:1 to one row of `sei_series` (the dataset's own columns) on `id`. The id is permanent: it is derived from the record's origin key (`obs_records.key`) and never changes. Each record carries its own ordered list of sources and, where the dataset defines event types, dated events (§4).

## 3. Fields

"Required" means required for publication (the server checklist blocks publication while it is empty). "Conditional" rules are quoted from the code. "Public" = served by the public API and the exports; internal fields never are. The **type** is the field kind of the definition and, in brackets, the PostgreSQL column type. Enumerated fields are exported as their **label**, not their code (CSV/Excel); the API returns the code and `<field>_label`.

| Field | Label | Type | Required | Public | Values | Meaning (from code) |
|---|---|---|---|---|---|---|
| `title` | Title (indicator — country) | text (text), max 400 chars | yes | yes |  |  |
| `country` | Country | country code (text) | no | yes |  | (schema note: ISO 3166-1 alpha-2, EU or INT) |
| `date_key` | Main date | partial date (text) | no | yes |  | (schema note: the record's main date (YYYY, YYYY-MM, YYYY-MM-DD)) |
| `producer` | Producer | text (text), max 200 chars | yes | yes |  | (schema note: e.g. Eurostat) |
| `dataset_code` | Producer's dataset code | text (text), max 80 chars | yes | yes |  | (schema note: the producer's dataset code (isoc_eb_ai)) |
| `series_key` | Series (dataset and dimension codes) | text (text), max 300 chars | yes | yes |  | (schema note: dataset + dimension codes (stable across releases)) |
| `indicator_label` | Indicator (as the producer labels it) | text (text), max 600 chars | yes | yes |  | (schema note: as the producer labels it) |
| `unit` | Unit (as the producer labels it) | text (text), max 300 chars | yes | yes |  | (schema note: as the producer labels it) |
| `geo_code` | Geography code | text (text), max 40 chars | yes | yes |  | (schema note: the producer's geography code) |
| `geo_label` | Geography (as the producer labels it) | text (text), max 300 chars | yes | yes |  | (schema note: as the producer labels it) |
| `periods` | Periods | list of text values (text[]) | yes | yes |  |  |
| `obs_values` | Values (as published) | list of text values (text[]) | yes | yes |  | (schema note: as published, one per period) |
| `obs_flags` | Flags (as published: period and the producer's flag, e.g. 2023:b) | list of text values (text[]) | no | yes |  | (schema note: the producer's flags as "<period>:<flag>" (e.g. "2023:b"), only for flagged periods) |
| `release_date` | Release (the producer's update date) | partial date (text) | yes | yes |  |  |
| `source_url` | Read from (API address) | web address (text) | yes | yes |  | (schema note: the API address the values were read from) |
| `table_url` | The producer's table | web address (text) | no | yes |  | (schema note: the producer's own table page) |
| `licence_stated` | Licence | text (text), max 200 chars | no | yes |  |  |
| `selection_basis` | Selection basis (internal) | text (text) | no | no (internal) |  |  |

Columns added by every export (CSV, Excel, JSON) of the dataset (`api/src/modules/observatory/public.ts` `exportRows`): `id`, `title`, `summary`, `country`, `date` (= `date_key`, where public), `sources_count` (number of sources), `official_source_url` (the first source whose type is an official type, §4), `licence` (licence of aipolicy's work), `source_licence` (licence of the source content, from the source registry), `published_at` (date first published), `updated_at` (date of the last public update), `url` (record page). A column with too few filled values in published records is left out of downloads by the completeness rule (`modules/publishing/field-visibility.ts`).

### 3.1 Allowed values

No enumerated fields.

### 3.2 Date fields: precision and basis

Every date field of this dataset is stored as **text** holding a partial date: `YYYY`, `YYYY-MM` or `YYYY-MM-DD` (checked as a real calendar date on save). **Precision is the length of the value** (year, month or day); there is no separate precision column. A date is entered with the precision its source gives, never completed.

| Field | Label | What the date is (from code) | Basis recorded in |
|---|---|---|---|
| `date_key` | Main date |  | not stored |
| `release_date` | Release (the producer's update date) |  | not stored |

How the main date `date_key` and other derived values are set (applied before every write; `normalise` in the definition):

```ts
normalise: (r) => (r.release_date ? { date_key: String(r.release_date).slice(0, 10) } : {})
```

Date shapes enforced by the database:

- `sei_series_release_date_check`: `CHECK (((release_date IS NULL) OR (release_date ~ '^\d{4}-\d{2}-\d{2}'::text)))`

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

Official source types (at least one source of these types is required to publish): `statistical_api`, `official_table`.

This dataset defines no event types.

Links to records of other datasets (`obs_links`) are proposed by a rule or a person and shown only once a person has confirmed them (COMMON.md §5).

## 5. Status vocabulary

Editorial state of every record (shared; COMMON.md §2): `candidate`, `in_review`, `published`, `unpublished`, `rejected`, `archived`. Only `published` records are public.

The dataset's own status field is **`release_date`** (Release (the producer's update date)): a change of it is listed publicly as "status changed". Its values are in §3.1.

## 6. Verification and approval

Shared rule (COMMON.md §6): nothing is public unless it was approved and published under a recorded approval basis; collectors, seed steps and AI create candidates only. The server computes a checklist before approval; **blocking** items stop publication, **warnings** do not.

Shared checklist items (`modules/observatory/store.ts` `checklist`): `required` (every required field filled — blocking), `source` (at least one source — blocking), `official_source` (at least one official source, §4 — blocking), `reachable` (a source known to open — warning), `summary` (15–160 words — warning), `title` (at most 140 characters — warning), plus a short-quotation check for every field with a quotation limit.

Checklist items of this dataset (from the definition; texts as the admin shows them, passing / failing where both exist):

| Check | Kind | Text |
|---|---|---|
| `aligned` | blocking | One published value per period |
| `as_published` | warning | Values are the producer's strings, unchanged (a missing value stays as the producer marks it). Compare one value with the producer's table before publishing. |

Rules enforced by the database on `sei_series` (CHECK constraints, verbatim):

- `sei_aligned`: `CHECK ((cardinality(periods) = cardinality(obs_values)))`
- `sei_flags_form`: `CHECK ((array_to_string(obs_flags, '|'::text) ~ '^([^:|]+:[^|]+(\|[^:|]+:[^|]+)*)?$'::text))`
- `sei_series_release_date_check`: `CHECK (((release_date IS NULL) OR (release_date ~ '^\d{4}-\d{2}-\d{2}'::text)))`

Database triggers on `sei_series`: `sei_published_values` (`sei_published_values`).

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
| A published record is "outdated" when its last check is older than | 400 days (`staleAfterDays`) |

Update policy, as the catalogue states it: DRAFT — Read from the producer's API once a month inside the monthly update; a new release becomes a candidate and a person checks it before publication.

Upkeep of the tracker **Official indicators** (ai-socioeconomic):

| Upkeep | Value |
|---|---|
| Path | monthly_collector |
| Sources (registry ids) | eu-eurostat-isoc-eb-ai |
| Expected review load | none most months; about 107 series once a year when Eurostat publishes a new release (June), approved as a batch; about 30 minutes a month |
| When a source breaks | If Eurostat's API fails or changes, the run records the error and the admin's source health shows it; the page keeps the last approved release and states its release date. |
| Maintained by | An analyst of the observatories (admin: AI Socioeconomic Impact observatory → Approvals; AI Socioeconomic Indicators → Records). New series are added to EUROSTAT_SERIES in socioeconomic/curated.ts. |

## 8. Licence

aipolicy's own work in this dataset is licensed **Creative Commons Attribution 4.0 International (CC-BY-4.0)**, https://creativecommons.org/licenses/by/4.0/. Catalogue wording: "aipolicy's own work (selection, classification, structure). Quoted words and published values remain their authors' and keep their own terms; see each source."

Third-party text (quotations, source titles, abstracts, the source's own words) stays under its own terms and is quoted, not relicensed. Each export row states the source licence in `source_licence`.

## 9. Known limitations and coverage

- DRAFT — Definitions, coverage and breaks in series are the producer's: read its metadata through the link.
- DRAFT — Values are the producer's, unchanged; aipolicy does not estimate, fill, combine or rank them. Definitions and coverage are the producer's.

Open findings of the record-contract report (`docs/architecture/RECORD-CONTRACT-STATUS.md`, 1 Dec 2026, warn mode):

- sei_series.release_date: missing release_date_precision, release_date_basis
- sei_series: no BEFORE DELETE guard
- sei_series: history written by application code, not by a shared trigger
- obs_records.date_key: missing date_key_precision, date_key_basis

## 10. Citation

Template (`ds_datasets.citation`; `{edition}` is "version …, data as of …" or "data as of …", `{accessed}` the day of access):

> AIPolicy ({year}). AI Socioeconomic Indicators, {edition}. https://aipolicy.ai/observatories/ai-socioeconomic/ (accessed {accessed}).

Example: AIPolicy (2026). AI Socioeconomic Indicators, data as of 2026-12-01. https://aipolicy.ai/observatories/ai-socioeconomic/ (accessed 2026-12-01).

Cite this codebook as: AIPolicy (2026). AI Socioeconomic Indicators — codebook, version 1.0.0. docs/codebooks/socioeconomic-indicators.md.

## 11. Trackers that read this dataset

- **Official indicators** (ai-socioeconomic observatory, view `table`) — codebook: [observatory-ai-socioeconomic.md](observatory-ai-socioeconomic.md#tracker-indicators)


## 12. Version and changelog

| Version | Date | Change |
|---|---|---|
| 1.0.0 | 2026-12-01 | First published codebook, written from the definition, the migrations and the Target Registry as they stand on this date. |

A change of a field, a vocabulary or a rule in the code is a new codebook version (minor for additions, major for a change of meaning). Data-model history — migrations that create or change this dataset's tables:

- `319_socioeconomic_indicators_opinion.sql` — AI Socioeconomic Impact Observatory, trackers 2 and 3 (docs/OBSERVATORIES.md §30).
- `362_record_contract_warn.sql` — The record contract, WARN MODE (technical backbone review of 1 Dec 2026, §1 "Record contract" and §7 item 11: start in
