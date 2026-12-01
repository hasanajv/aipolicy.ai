# Field Developments — codebook

**Codebook version 1.0.0** · written 2026-12-01 from the code · dataset id `observatory-developments` · record id `OD-` followed by 8–12 hexadecimal characters · public API `/v1/observatory-developments` · catalogue status `in_development`, not yet listed in the public catalogue (the owner lists it when its wording is approved) · public wording of the rules: **DRAFT**.

Machine-readable data dictionary: [`json/observatory-developments.json`](json/observatory-developments.json). Shared conventions (record states, sources, verification, dates, licence): [COMMON.md](COMMON.md).

Sources of truth: `api/src/modules/datasets/observatory-developments/definition.ts` (fields, vocabularies, checks), `api/src/modules/targets/registry.ts` (upkeep), the migrations listed in §12 (column types and database rules), and the catalogue row in `ds_datasets`.

## 1. Purpose and scope

DRAFT — wording for the owner's approval. Dated developments in the fields the six observatories follow (compute and infrastructure announcements, conferences, frameworks, strategies …), each with the source that reports it and the source's own words. Shown on the observatory pages; not a database of its own.

Coverage, as the catalogue states it: DRAFT — Developments found through the observatories' registered sources by written rules. Not a complete record of a field.

Under the dividing rule (owner decision of 1 Dec 2026, `docs/architecture/DECISIONS.md`), this dataset is an **observatory record type** — observatories "watch AI itself and its effects". Anything that is a legal or official governance instrument lives in a database, once; an observatory may show it only as a view that links back.

**Note.** This dataset is the generic dated "development" of every observatory (its `observatory` field says which); despite its name it is a record type, not an observatory codebook. The observatories' own codebooks are the `observatory-<key>.md` files.

### Rules stated in the definition file (verbatim code comment)

```text
Field Developments (dataset 'observatory-developments'; owner decision of 1 Dec 2026: observatories are products, not databases; docs/OBSERVATORIES.md
 §0–§2; migration 310). The generic item of every observatory: a DATED DEVELOPMENT in its field — what happened, when,
 who did it, the source that reports it and the source's own words. It feeds "What's new this month" and the event
 trackers of the tracker registry (modules/observatories/trackers). Built on the shared scaffold, so a development has
 sources, claims, versions, verification dimensions, review before publication, the monthly gate and search like any
 record. This file is configuration.

 THE RULES (also enforced by the database, migration 310):
   * Every development carries its source address and the source's EXACT words (obd_quoted); nothing is paraphrased
     into the quote, and our own title never ranks or praises (obd_never_ranks).
   * The evidence status says how the source knows (announced by the actor itself, an official record, reported by a
     third party, scheduled by its organiser). An announcement is not a verified fact.
   * Collectors create CANDIDATES only; a person publishes (obs_published_by_a_person). Public wording is DRAFT.
```

### Inclusion criteria (verbatim from code)

Methodology rules served with the dataset (`methodology.rules`):

- `quoted` — DRAFT — Every development carries the source that reports it and the source's own words, unchanged. Our title is neutral and never ranks.
- `evidence` — DRAFT — The evidence status says how the source knows: announced by the actor itself, an official record, reported by a third party, or scheduled by its organiser. An announcement is not independently verified.
- `rules` — DRAFT — Candidates are found by written rules over registered free sources (no AI); a person checks each one against its source before it is published.

Inclusion criteria of the tracker **Compute & infrastructure** (frontier-ai observatory; `trackers/*.ts` `inclusion`):

- DRAFT — An announcement by the company itself, on its own newsroom, of chips, accelerators, data centres, supercomputers or compute capacity (the post's title matches the written compute rule; a person decides).
- DRAFT — Not included: explainers, opinion pieces, letters, sustainability features and customer stories.

Scope of that tracker, in words: Developments of the Frontier AI observatory of the kind "compute & infrastructure". (SQL: `t.observatory = 'frontier-ai' AND t.kind = 'compute_infrastructure'`)

Inclusion criteria of the tracker **Conference calendar** (ai-research observatory; `trackers/*.ts` `inclusion`):

- DRAFT — A curated list of major AI and AI-policy conferences (conferences.ts); a conference is listed when its official page states its dates.

Scope of that tracker, in words: Developments of the AI Research observatory of the kind "conference" (the curated list). (SQL: `t.observatory = 'ai-research' AND t.kind = 'conference'`)

Keyword rule for collected items (`keywords`; a registered source may override it in `obs_dataset_sources.keywords`): "data center", "datacenter", "supercomputer", "GPU", "compute", "infrastructure", "conference".

A collected item that matches the rule becomes a **candidate** only; a person decides inclusion (see §6).

### Out of scope, and what the dataset does not claim

- DRAFT — Not included: explainers, opinion pieces, letters, sustainability features and customer stories.
- DRAFT — Not a complete record of a field: it holds what the registered sources report and the written rules select.

## 2. Unit of observation

One row = one **development** (catalogue `record_unit`), stored as one row of `obs_records` (the shared columns) joined 1:1 to one row of `obd_developments` (the dataset's own columns) on `id`. The id is permanent: it is derived from the record's origin key (`obs_records.key`) and never changes. Each record carries its own ordered list of sources and, where the dataset defines event types, dated events (§4).

## 3. Fields

"Required" means required for publication (the server checklist blocks publication while it is empty). "Conditional" rules are quoted from the code. "Public" = served by the public API and the exports; internal fields never are. The **type** is the field kind of the definition and, in brackets, the PostgreSQL column type. Enumerated fields are exported as their **label**, not their code (CSV/Excel); the API returns the code and `<field>_label`.

| Field | Label | Type | Required | Public | Values | Meaning (from code) |
|---|---|---|---|---|---|---|
| `title` | Title (our neutral words) | text (text), max 300 chars | yes | yes |  | What happened, neutrally, e.g. "NVIDIA — compute and infrastructure announcement (2026-11-18)". Never a ranking or praise; the source's words go in the quote. |
| `summary` | Summary (our words, optional) | long text (text), max 1500 chars | no | yes |  |  |
| `country` | Country | country code (text) | no | yes |  | (schema note: ISO 3166-1 alpha-2, EU or INT) |
| `date_key` | Main date | partial date (text) | no | yes |  | Set from the event date. (schema note: the record's main date (YYYY, YYYY-MM, YYYY-MM-DD)) |
| `observatory` | Observatory | code (one value) (text) | yes | yes | see §3.1 `observatory` |  |
| `kind` | Kind of development | code (one value) (text) | yes | yes | see §3.1 `kind` |  |
| `actors` | Actors (as the source names them) | list of text values (text[]) | no | yes |  | (schema note: as the source names them) |
| `actor_entity_id` | Main actor (entity) | entity id (text) | no | yes |  | Link to the aipolicy entity register (role `actor`, entity types CO, ORG, RINST, INST, IO, GOV, AUTH); the name as the source gives it is in `actors`. |
| `event_date` | Date of the event | partial date (text) | yes | yes |  | YYYY, YYYY-MM or YYYY-MM-DD, as the source gives it (for an announcement: the date of the post). |
| `end_date` | End date (a conference) | partial date (text) | no | yes |  |  |
| `location` | Place (as stated) | text (text), max 300 chars | no | yes |  | (schema note: a conference's city as its organiser states it) |
| `source_url` | Source | web address (text) | yes | yes |  |  |
| `source_publisher` | Publisher of the source | text (text), max 300 chars | no | yes |  |  |
| `source_quote` | The source's own words | long text (text), max 1200 chars | yes | yes |  | Exactly as the source writes it: a title, a sentence, a dates line. Never rewritten. (schema note: the source's own words (a title, a sentence, the dates line), never rewritten) |
| `evidence_status` | Evidence status | code (one value) (text) | yes | yes | see §3.1 `evidence_status` |  |
| `official_url` | Official page | web address (text) | no | yes |  | (schema note: a conference's or programme's official page) |
| `selection_basis` | Selection basis (internal) | text (text) | no | no (internal) |  | (schema note: internal: the written rule or list that created a candidate) |

Columns added by every export (CSV, Excel, JSON) of the dataset (`api/src/modules/observatory/public.ts` `exportRows`): `id`, `title`, `summary`, `country`, `date` (= `date_key`, where public), `sources_count` (number of sources), `official_source_url` (the first source whose type is an official type, §4), `licence` (licence of aipolicy's work), `source_licence` (licence of the source content, from the source registry), `published_at` (date first published), `updated_at` (date of the last public update), `url` (record page). A column with too few filled values in published records is left out of downloads by the completeness rule (`modules/publishing/field-visibility.ts`).

### 3.1 Allowed values

**`observatory`** — Observatory

| Code | Label | Definition |
|---|---|---|
| `frontier-ai` | Frontier AI & Models |  |
| `ai-safety` | AI Safety & Alignment |  |
| `ai-risk` | AI Risk Intelligence |  |
| `ai-geopolitics` | AI Geopolitics & Strategy |  |
| `ai-socioeconomic` | AI Socioeconomic Impact |  |
| `ai-research` | AI Research Intelligence |  |

**`kind`** — Kind of development

| Code | Label | Definition |
|---|---|---|
| `model_release` | Model release | A developer announces or publishes an AI model or a new version of one. |
| `compute_infrastructure` | Compute & infrastructure | An announcement about chips, accelerators, data centres, supercomputers, compute capacity or the energy for them. |
| `research_milestone` | Research milestone | A publication or result its authors present as a new method or finding (as they state it). |
| `conference` | Conference | A scheduled scientific or policy conference, with the dates and place its organiser states. |
| `framework_or_policy` | Framework or policy | A safety framework, policy, guideline or commitment published by a developer or a public body. |
| `evaluation` | Evaluation | A published evaluation or test of an AI system (by its developer or a third party). |
| `strategy_or_investment` | Strategy or investment | A national strategy, a public programme or a stated investment. |
| `incident` | Incident | A reported harm or failure involving an AI system (as its source reports it). |
| `statistic` | Statistic | A new official statistic or survey result. |
| `other` | Other |  |

**`evidence_status`** — Evidence status

| Code | Label | Definition |
|---|---|---|
| `announced_by_actor` | Announced by the actor | The organisation that did it says so itself (its newsroom, blog or official account). Not independently verified. |
| `official_record` | Official record | A public body's own record (a register, a gazette, an official decision). |
| `reported_by_third_party` | Reported by a third party | Reported by a source other than the actor (press, research, an evaluator). |
| `scheduled_by_organiser` | Scheduled by its organiser | An upcoming event as its organiser's official page states it; dates can change. |

### 3.2 Date fields: precision and basis

Every date field of this dataset is stored as **text** holding a partial date: `YYYY`, `YYYY-MM` or `YYYY-MM-DD` (checked as a real calendar date on save). **Precision is the length of the value** (year, month or day); there is no separate precision column. A date is entered with the precision its source gives, never completed.

| Field | Label | What the date is (from code) | Basis recorded in |
|---|---|---|---|
| `date_key` | Main date | Set from the event date. | not stored |
| `event_date` | Date of the event | YYYY, YYYY-MM or YYYY-MM-DD, as the source gives it (for an announcement: the date of the post). | not stored |
| `end_date` | End date (a conference) |  | not stored |

How the main date `date_key` and other derived values are set (applied before every write; `normalise` in the definition):

```ts
function normalise(r: Record<string, any>): Record<string, any> {
  return r.event_date ? { date_key: r.event_date } : {};
}
```

Date shapes enforced by the database:

- `obd_developments_end_date_check`: `CHECK (((end_date IS NULL) OR (end_date ~ '^\d{4}(-\d{2}(-\d{2})?)?$'::text)))`
- `obd_developments_event_date_check`: `CHECK (((event_date IS NULL) OR (event_date ~ '^\d{4}(-\d{2}(-\d{2})?)?$'::text)))`

## 4. Sources, events and links of a record

Each record has an ordered list of sources (`obs_sources`; columns in [COMMON.md §3](COMMON.md#3-sources-of-a-record-obs_sources)). The **source type** uses this dataset's vocabulary:

| Code | Label | Definition |
|---|---|---|
| `actor_announcement` | Announcement by the actor (newsroom, blog) |  |
| `official_page` | Official page of the organiser or body |  |
| `official_record` | Official record (register, gazette, decision) |  |
| `press` | Press |  |
| `research` | Research publication |  |
| `other` | Other |  |

Official source types (at least one source of these types is required to publish): `actor_announcement`, `official_page`, `official_record`.

This dataset defines no event types.

Links to records of other datasets (`obs_links`) are proposed by a rule or a person and shown only once a person has confirmed them (COMMON.md §5).

## 5. Status vocabulary

Editorial state of every record (shared; COMMON.md §2): `candidate`, `in_review`, `published`, `unpublished`, `rejected`, `archived`. Only `published` records are public.

The dataset's own status field is **`evidence_status`** (Evidence status): a change of it is listed publicly as "status changed". Its values are in §3.1.

## 6. Verification and approval

Shared rule (COMMON.md §6): nothing is public unless it was approved and published under a recorded approval basis; collectors, seed steps and AI create candidates only. The server computes a checklist before approval; **blocking** items stop publication, **warnings** do not.

Shared checklist items (`modules/observatory/store.ts` `checklist`): `required` (every required field filled — blocking), `source` (at least one source — blocking), `official_source` (at least one official source, §4 — blocking), `reachable` (a source known to open — warning), `summary` (15–160 words — warning), `title` (at most 140 characters — warning), plus a short-quotation check for every field with a quotation limit.

Checklist items of this dataset (from the definition; texts as the admin shows them, passing / failing where both exist):

| Check | Kind | Text |
|---|---|---|
| `quote` | blocking | The development has its source address and the source's own words |
| `date_form` | blocking | The date reads YYYY, YYYY-MM or YYYY-MM-DD, as the source gives it |
| `kind_known` | blocking | The kind uses the codebook |
| `quote_checked` | warning | Open the source and check that the quoted words are there, unchanged |
| `announced` | note | Shown publicly as "announced by the actor; not independently verified". |
| `conference_dates` | note | Dates and place as the organiser's official page states them; dates can change. |

Rules enforced by the database on `obd_developments` (CHECK constraints, verbatim):

- `obd_dates_ordered`: `CHECK (((end_date IS NULL) OR (event_date IS NULL) OR (end_date >= event_date)))`
- `obd_developments_end_date_check`: `CHECK (((end_date IS NULL) OR (end_date ~ '^\d{4}(-\d{2}(-\d{2})?)?$'::text)))`
- `obd_developments_event_date_check`: `CHECK (((event_date IS NULL) OR (event_date ~ '^\d{4}(-\d{2}(-\d{2})?)?$'::text)))`
- `obd_developments_evidence_status_check`: `CHECK ((evidence_status = ANY (ARRAY['announced_by_actor'::text, 'official_record'::text, 'reported_by_third_party'::text, 'scheduled_by_organiser'::text])))`
- `obd_developments_kind_check`: `CHECK ((kind = ANY (ARRAY['model_release'::text, 'compute_infrastructure'::text, 'research_milestone'::text, 'conference'::text, 'framework_or_policy'::text, 'evaluation'::text, 'strategy_or_investment'::text, 'incident'::text, 'statistic'::text, 'other'::text])))`
- `obd_developments_observatory_check`: `CHECK ((observatory = ANY (ARRAY['frontier-ai'::text, 'ai-safety'::text, 'ai-risk'::text, 'ai-geopolitics'::text, 'ai-socioeconomic'::text, 'ai-research'::text])))`
- `obd_quote_length`: `CHECK (((source_quote IS NULL) OR ((length(btrim(source_quote)) >= 3) AND (length(btrim(source_quote)) <= 1200))))`

Database triggers on `obd_developments`: `obd_quoted` (`obd_quoted`).

**First release.** By the owner decision of 1 Dec 2026 ("First-release approval delegated to the lead engineer"), the first release of the observatory trackers may be approved under the dedicated account "aipolicy first release — AI-checked" (approval basis `first_release_ai_checked`), only for items that passed an independent AI check against the official source (source fetched, quotation found word for word, date and facts confirmed). Items that fail stay in review for a person. Every monthly update after the first release is approved by a person; the database refuses an AI approval for a run item, an already-published item, or after `first_release_open` is false (record contract rule 5).

Every published record also carries eight separate verification dimensions and a derived evidence class (COMMON.md §7). They are never combined into a score.

## 7. Update frequency and upkeep

| Setting (Target Registry) | Value |
|---|---|
| Kind | tracker |
| How items arrive | collector jobs `observatory_developments_collect_source` worked by the monthly-run step `observatory-datasets-collect` |
| Default frequency | monthly |
| Monthly run can be started (`run`) | yes |
| Run items wait for the owner's approval of the run (`gated`) | yes |
| Stale after (frequency + grace) | 10 days of grace |
| Minimum precision of a verification campaign | 0.95 |
| First release still open (`firstReleaseOpen`, seed value) | yes |
| Catalogue update frequency (`ds_datasets.update_frequency`) | monthly |
| A published record is "outdated" when its last check is older than | 365 days (`staleAfterDays`) |

Update policy, as the catalogue states it: DRAFT — Collected once a month inside the monthly update; every candidate is checked by a person against its source before publication.

Upkeep of the tracker **Compute & infrastructure** (frontier-ai):

| Upkeep | Value |
|---|---|
| Path | monthly_collector |
| Sources (registry ids) | nvidia, openai, anthropic, google-deepmind, google-ai, microsoft-ai, meta-ai, aws-ml, ibm, mistral, apple-ml |
| Expected review load | about 5–15 candidates a month; about 30 minutes a month |
| When a source breaks | A newsroom that fails is shown in the admin's source health; the page states the date of the last successful collection. A missed announcement is added by hand from the company's page. |
| Maintained by | Frontier AI reviewer — admin: Observatories › Frontier AI & Models › Trackers (Compute & infrastructure) |

Upkeep of the tracker **Conference calendar** (ai-research):

| Upkeep | Value |
|---|---|
| Path | collector_and_manual |
| Sources (registry ids) | int-observatory-conference-pages (each conference's official page) |
| Expected review load | about 1–3 a month; about 15 minutes a month |
| When a source breaks | When the dates line is no longer on the official page word for word, the collection notes it and a person updates the entry (conferences.ts); nothing is guessed. |
| Maintained by | AI Research reviewer — the curated list in the code (conferences.ts), approvals in the admin |

## 8. Licence

aipolicy's own work in this dataset is licensed **Creative Commons Attribution 4.0 International (CC-BY-4.0)**, https://creativecommons.org/licenses/by/4.0/. Catalogue wording: "aipolicy's own work (selection, classification, structure). Quoted words remain their authors' and keep their own terms; see each source."

Third-party text (quotations, source titles, abstracts, the source's own words) stays under its own terms and is quoted, not relicensed. Each export row states the source licence in `source_licence`.

## 9. Known limitations and coverage

- DRAFT — Not a complete record of a field: it holds what the registered sources report and the written rules select.
- DRAFT — A development is what its source reports, quoted; it is not verified beyond that source unless a person says so.

Open findings of the record-contract report (`docs/architecture/RECORD-CONTRACT-STATUS.md`, 1 Dec 2026, warn mode):

- obd_developments.end_date: missing end_date_precision, end_date_basis
- obd_developments.event_date: missing event_date_precision, event_date_basis
- obd_developments: no BEFORE DELETE guard
- obd_developments: history written by application code, not by a shared trigger
- obs_records.date_key: missing date_key_precision, date_key_basis

## 10. Citation

Template (`ds_datasets.citation`; `{edition}` is "version …, data as of …" or "data as of …", `{accessed}` the day of access):

> aipolicy ({year}). Field Developments, {edition}. https://aipolicy.ai/observatories/ (accessed {accessed}).

Example: aipolicy (2026). Field Developments, data as of 2026-12-01. https://aipolicy.ai/observatories/ (accessed 2026-12-01).

Cite this codebook as: aipolicy (2026). Field Developments — codebook, version 1.0.0. docs/codebooks/observatory-developments.md.

## 11. Trackers that read this dataset

- **Compute & infrastructure** (frontier-ai observatory, view `table`) — codebook: [observatory-frontier-ai.md](observatory-frontier-ai.md#tracker-compute)

- **Conference calendar** (ai-research observatory, view `calendar`) — codebook: [observatory-ai-research.md](observatory-ai-research.md#tracker-conferences)


## 12. Version and changelog

| Version | Date | Change |
|---|---|---|
| 1.0.0 | 2026-12-01 | First published codebook, written from the definition, the migrations and the Target Registry as they stand on this date. |

A change of a field, a vocabulary or a rule in the code is a new codebook version (minor for additions, major for a change of meaning). Data-model history — migrations that create or change this dataset's tables:

- `310_observatory_developments.sql` — Observatories are products, not databases (owner decision of 1 Dec 2026; docs/OBSERVATORIES.md §0). An observatory
- `362_record_contract_warn.sql` — The record contract, WARN MODE (technical backbone review of 1 Dec 2026, §1 "Record contract" and §7 item 11: start in
