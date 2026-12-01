# Safety Commitments — codebook

**Codebook version 1.0.0** · written 2026-12-01 from the code · dataset id `safety-commitments` · record id `SC-` followed by 8–12 hexadecimal characters · public API `/v1/safety-commitments` · catalogue status `in_development`, not yet listed in the public catalogue (the owner lists it when its wording is approved) · public wording of the rules: **DRAFT**.

Machine-readable data dictionary: [`json/safety-commitments.json`](json/safety-commitments.json). Shared conventions (record states, sources, verification, dates, licence): [COMMON.md](COMMON.md).

Sources of truth: `api/src/modules/datasets/safety-commitments/definition.ts` (fields, vocabularies, checks), `api/src/modules/targets/registry.ts` (upkeep), the migrations listed in §12 (column types and database rules), and the catalogue row in `ds_datasets`.

## 1. Purpose and scope

DRAFT — wording for the owner's approval. Public safety commitments of AI developers, split into individual promises, each with the instrument's own words and the public evidence of delivery as its source states it. Shown on the AI Safety & Alignment observatory page; not a database of its own.

Coverage, as the catalogue states it: DRAFT — Promises of the instruments in the curated list (summit frontier AI safety commitments, government voluntary commitments, the EU General-Purpose AI Code of Practice). Not every promise of every developer.

Under the dividing rule (owner decision of 1 Dec 2026, `docs/architecture/DECISIONS.md`), this dataset is an **observatory record type** — observatories "watch AI itself and its effects". Anything that is a legal or official governance instrument lives in a database, once; an observatory may show it only as a view that links back.

### Rules stated in the definition file (verbatim code comment)

```text
Safety Commitments (dataset 'safety-commitments'; migration 311; docs/OBSERVATORIES.md §25). The AI Safety & Alignment
 observatory's commitments-vs-delivery item: ONE public promise of ONE AI developer — the instrument's own words, the words
 that name the developer, the date, the due date where the instrument sets one, and the evidence of delivery as a public
 source states it, with that source's words. On the shared scaffold (sources, claims, versions, verification, review, the
 monthly gate). Configuration only.

 THE RULES (also enforced by the database, migration 311): every promise carries the instrument's address and words and
 the words naming the developer (osc_quoted); done / done after the stated date / partial need the evidence's address and
 words (osc_delivery_evidenced); our title never ranks or passes a verdict (osc_never_ranks). "No public evidence found"
 means none was found where we looked. Collectors create CANDIDATES only; a person publishes. Public wording is DRAFT.
```

### Inclusion criteria (verbatim from code)

Methodology rules served with the dataset (`methodology.rules`):

- `quoted` — DRAFT — Every promise is quoted from its instrument, with the words that name the developer. Our title is neutral and never passes a verdict.
- `delivery` — DRAFT — The evidence of delivery is what a public source shows, quoted. For the Seoul commitments a written rule proposes it from the developer's published safety frameworks (date of the first version against the summit date); a person decides.
- `rules` — DRAFT — Candidates come from the instruments' official pages by written rules (no AI); a person checks each one before it is published.

Inclusion criteria of the tracker **Commitments vs delivery** (ai-safety observatory; `trackers/*.ts` `inclusion`):

- DRAFT — An instrument is included when it is a public safety commitment of AI developers with an official page that lists who committed.
- DRAFT — One item per developer and instrument, for the promise with a public deliverable (Seoul: publish a safety framework by the summit in France; US 2023: security testing before release; EU Code: sign and adhere).
- DRAFT — EU Code signatories are included only when they are also named by another instrument here or have a framework in the Safety frameworks tracker (relevance threshold: developers of frontier models by our written lists).
- DRAFT — A candidate is created only when the promise's words and the developer's name are still on the official page.

Scope of that tracker, in words: Every Safety Commitments item: the promises of the curated instruments (Frontier AI Safety Commitments, Seoul 2024; US voluntary commitments, 2023; EU General-Purpose AI Code of Practice, 2025).

Keyword rule for collected items (`keywords`; a registered source may override it in `obs_dataset_sources.keywords`): "commitment", "safety framework", "code of practice".

A collected item that matches the rule becomes a **candidate** only; a person decides inclusion (see §6).

### Out of scope, and what the dataset does not claim

- DRAFT — "No public evidence found" means none was found where we looked; it does not mean nothing was done. Not an assessment of any developer.

## 2. Unit of observation

One row = one **commitment** (catalogue `record_unit`), stored as one row of `obs_records` (the shared columns) joined 1:1 to one row of `osc_commitments` (the dataset's own columns) on `id`. The id is permanent: it is derived from the record's origin key (`obs_records.key`) and never changes. Each record carries its own ordered list of sources and, where the dataset defines event types, dated events (§4).

## 3. Fields

"Required" means required for publication (the server checklist blocks publication while it is empty). "Conditional" rules are quoted from the code. "Public" = served by the public API and the exports; internal fields never are. The **type** is the field kind of the definition and, in brackets, the PostgreSQL column type. Enumerated fields are exported as their **label**, not their code (CSV/Excel); the API returns the code and `<field>_label`.

| Field | Label | Type | Required | Public | Values | Meaning (from code) |
|---|---|---|---|---|---|---|
| `title` | Title (our neutral words) | text (text), max 300 chars | yes | yes |  | e.g. "Anthropic — Frontier AI Safety Commitments (Seoul, 2024): publish a safety framework". Never a verdict or a ranking. |
| `summary` | Summary (our words, optional) | long text (text), max 1500 chars | no | yes |  |  |
| `country` | Country of the developer | country code (text) | no | yes |  | (schema note: ISO 3166-1 alpha-2, EU or INT) |
| `date_key` | Main date | partial date (text) | no | yes |  | Set from the date the promise was made. (schema note: the record's main date (YYYY, YYYY-MM, YYYY-MM-DD)) |
| `developer_name` | Developer (as the instrument names it) | text (text), max 200 chars | yes | yes |  | (schema note: as the instrument names it) |
| `developer_entity_id` | Developer (entity) | entity id (text) | no | yes |  | Link to the aipolicy entity register (role `developer`, entity types CO, ORG); the name as the source gives it is in `developer_name`. |
| `instrument` | Instrument | code (one value) (text) | yes | yes | see §3.1 `instrument` |  |
| `instrument_title` | Instrument (as titled) | text (text), max 400 chars | no | yes |  |  |
| `promise_quote` | The promise, in the instrument's words | long text (text), max 2000 chars | yes | yes |  | (schema note: the promise in the instrument's own words) |
| `promise_url` | Instrument (address) | web address (text) | yes | yes |  |  |
| `named_quote` | Words naming the developer | long text (text), max 1200 chars | yes | yes |  | (schema note: the words of the source that name the developer as a signatory) |
| `made_on` | Date of the instrument | partial date (text) | yes | yes |  | The date the instrument was published or the list updated — NOT a signature date unless the source states one. |
| `made_on_basis` | What this date is | text (text), max 300 chars | no | yes |  | (schema note: what the date is (e.g. "the date the Code was published"; never a signature date unless stated)) |
| `signed_on` | Signature date (only when a source states it) | partial date (text) | no | yes |  | (schema note: only when a source states the developer's own signature date) |
| `signed_on_note` | Signature date note | text (text), max 300 chars | no | yes |  | (schema note: e.g. "Signature date: not stated by the Commission") |
| `due_on` | Due by (as the instrument sets it) | partial date (text) | no | yes |  |  |
| `due_quote` | Words that set the due date | long text (text), max 600 chars | no | yes |  | (schema note: the words that set the date (e.g. the summit's dates)) |
| `due_url` | Source of the due date | web address (text) | no | yes |  |  |
| `delivery_status` | Evidence of delivery | code (one value) (text) | yes | yes | see §3.1 `delivery_status` |  |
| `delivery_url` | Evidence (address) | web address (text) | no | yes |  |  |
| `delivery_quote` | Evidence, in its source's words | long text (text), max 1200 chars | no | yes |  |  |
| `delivery_on` | Date of the evidence | partial date (text) | no | yes |  |  |
| `delivery_checked_on` | Delivery last checked | partial date (date) | no | yes |  |  |
| `delivery_on_basis` | How the evidence's date is known | text (text), max 300 chars | no | yes |  | (schema note: how the evidence's date is known (stated in the document, the developer's page, document metadata, file name)) |
| `needs_person` | Needs a person (internal) | text (text), max 600 chars | no | no (internal) |  | (schema note: internal: why a person must decide the status (e.g. a date known only from a file name)) |
| `delivery_basis` | How the status was set (internal) | text (text) | no | no (internal) |  | (schema note: internal: the written rule or the person's note that set the status) |
| `selection_basis` | Selection basis (internal) | text (text) | no | no (internal) |  | No schema note in its migration (GAPS.md #4). |

Columns added by every export (CSV, Excel, JSON) of the dataset (`api/src/modules/observatory/public.ts` `exportRows`): `id`, `title`, `summary`, `country`, `date` (= `date_key`, where public), `sources_count` (number of sources), `official_source_url` (the first source whose type is an official type, §4), `licence` (licence of aipolicy's work), `source_licence` (licence of the source content, from the source registry), `published_at` (date first published), `updated_at` (date of the last public update), `url` (record page). A column with too few filled values in published records is left out of downloads by the completeness rule (`modules/publishing/field-visibility.ts`).

### 3.1 Allowed values

**`instrument`** — Instrument

| Code | Label | Definition |
|---|---|---|
| `seoul_frontier_2024` | Frontier AI Safety Commitments (Seoul, 2024) | The commitments agreed by organisations at the AI Seoul Summit, May 2024, as published by the UK government. |
| `us_voluntary_2023` | US voluntary commitments (2023) | Voluntary commitments of AI companies announced by the White House in July and September 2023. |
| `eu_gpai_code_2025` | EU General-Purpose AI Code of Practice (2025) | The code published by the European Commission in July 2025; signatories as listed on the Commission's page. |
| `developer_framework` | The developer's own framework | A promise a developer makes in its own published safety framework or policy. |
| `other` | Other |  |

**`delivery_status`** — Evidence of delivery

| Code | Label | Definition |
|---|---|---|
| `done` | Done | A public source shows the promised deliverable, on or before the stated date (or no date was set). |
| `done_after_due` | Done after the stated date | A public source shows the promised deliverable, dated after the date the instrument set. |
| `partial` | Partial | A public source shows part of the promised deliverable (a person's decision, with the source's words). |
| `no_public_evidence` | No public evidence found | A person looked in the places named in Sources & method and found none. It does not mean nothing was done. |
| `not_yet_due` | Not yet due | The date the instrument set has not been reached. |
| `not_assessed` | Not yet assessed | Nobody has checked the delivery yet, or the promise has no dated public deliverable. |

### 3.2 Date fields: precision and basis

Every date field of this dataset is stored as **text** holding a partial date: `YYYY`, `YYYY-MM` or `YYYY-MM-DD` (checked as a real calendar date on save). **Precision is the length of the value** (year, month or day); there is no separate precision column. A date is entered with the precision its source gives, never completed.

| Field | Label | What the date is (from code) | Basis recorded in |
|---|---|---|---|
| `date_key` | Main date | Set from the date the promise was made. | not stored |
| `made_on` | Date of the instrument | The date the instrument was published or the list updated — NOT a signature date unless the source states one. | `made_on_basis` |
| `signed_on` | Signature date (only when a source states it) | only when a source states the developer's own signature date | not stored |
| `due_on` | Due by (as the instrument sets it) |  | not stored |
| `delivery_on` | Date of the evidence |  | `delivery_on_basis` |
| `delivery_checked_on` | Delivery last checked |  | not stored |

How the main date `date_key` and other derived values are set (applied before every write; `normalise` in the definition):

```ts
normalise: (r) => (r.made_on ? { date_key: r.made_on } : {})
```

Date shapes enforced by the database:

- `osc_commitments_delivery_on_check`: `CHECK (((delivery_on IS NULL) OR (delivery_on ~ '^\d{4}(-\d{2}(-\d{2})?)?$'::text)))`
- `osc_commitments_due_on_check`: `CHECK (((due_on IS NULL) OR (due_on ~ '^\d{4}(-\d{2}(-\d{2})?)?$'::text)))`
- `osc_commitments_made_on_check`: `CHECK (((made_on IS NULL) OR (made_on ~ '^\d{4}(-\d{2}(-\d{2})?)?$'::text)))`
- `osc_commitments_signed_on_check`: `CHECK (((signed_on IS NULL) OR (signed_on ~ '^\d{4}(-\d{2}(-\d{2})?)?$'::text)))`

## 4. Sources, events and links of a record

Each record has an ordered list of sources (`obs_sources`; columns in [COMMON.md §3](COMMON.md#3-sources-of-a-record-obs_sources)). The **source type** uses this dataset's vocabulary:

| Code | Label | Definition |
|---|---|---|
| `official_page` | Official page of the government or body |  |
| `developer_document` | The developer's own document or page |  |
| `official_record` | Official record |  |
| `other` | Other |  |

Official source types (at least one source of these types is required to publish): `official_page`, `official_record`, `developer_document`.

This dataset defines no event types.

Links to records of other datasets (`obs_links`) are proposed by a rule or a person and shown only once a person has confirmed them (COMMON.md §5).

## 5. Status vocabulary

Editorial state of every record (shared; COMMON.md §2): `candidate`, `in_review`, `published`, `unpublished`, `rejected`, `archived`. Only `published` records are public.

The dataset's own status field is **`delivery_status`** (Evidence of delivery): a change of it is listed publicly as "status changed". Its values are in §3.1.

## 6. Verification and approval

Shared rule (COMMON.md §6): nothing is public unless it was approved and published under a recorded approval basis; collectors, seed steps and AI create candidates only. The server computes a checklist before approval; **blocking** items stop publication, **warnings** do not.

Shared checklist items (`modules/observatory/store.ts` `checklist`): `required` (every required field filled — blocking), `source` (at least one source — blocking), `official_source` (at least one official source, §4 — blocking), `reachable` (a source known to open — warning), `summary` (15–160 words — warning), `title` (at most 140 characters — warning), plus a short-quotation check for every field with a quotation limit.

Checklist items of this dataset (from the definition; texts as the admin shows them, passing / failing where both exist):

| Check | Kind | Text |
|---|---|---|
| `promise` | blocking | The promise has the instrument's address and words and the words naming the developer |
| `dates` | blocking | Dates read YYYY, YYYY-MM or YYYY-MM-DD, as the source gives them |
| `evidence` | blocking | A status of delivery has the evidence's address and words |
| `due` | blocking | "Done after the stated date" needs the due date and its source |
| `quote_checked` | warning | Open the instrument and the evidence and check that the quoted words are there, unchanged |
| `needs_person` | warning | Needs a person: … |
| `neutral` | note | Shown as what the sources state. "No public evidence found" only after a person looked in the places named in Sources & method. |

Rules enforced by the database on `osc_commitments` (CHECK constraints, verbatim):

- `osc_commitments_delivery_on_check`: `CHECK (((delivery_on IS NULL) OR (delivery_on ~ '^\d{4}(-\d{2}(-\d{2})?)?$'::text)))`
- `osc_commitments_delivery_status_check`: `CHECK ((delivery_status = ANY (ARRAY['done'::text, 'done_after_due'::text, 'partial'::text, 'no_public_evidence'::text, 'not_yet_due'::text, 'not_assessed'::text])))`
- `osc_commitments_due_on_check`: `CHECK (((due_on IS NULL) OR (due_on ~ '^\d{4}(-\d{2}(-\d{2})?)?$'::text)))`
- `osc_commitments_instrument_check`: `CHECK ((instrument = ANY (ARRAY['seoul_frontier_2024'::text, 'us_voluntary_2023'::text, 'eu_gpai_code_2025'::text, 'developer_framework'::text, 'other'::text])))`
- `osc_commitments_made_on_check`: `CHECK (((made_on IS NULL) OR (made_on ~ '^\d{4}(-\d{2}(-\d{2})?)?$'::text)))`
- `osc_commitments_signed_on_check`: `CHECK (((signed_on IS NULL) OR (signed_on ~ '^\d{4}(-\d{2}(-\d{2})?)?$'::text)))`
- `osc_quote_length`: `CHECK (((promise_quote IS NULL) OR ((length(btrim(promise_quote)) >= 10) AND (length(btrim(promise_quote)) <= 2000))))`

Database triggers on `osc_commitments`: `osc_quoted` (`osc_quoted`).

**First release.** By the owner decision of 1 Dec 2026 ("First-release approval delegated to the lead engineer"), the first release of the observatory trackers may be approved under the dedicated account "aipolicy first release — AI-checked" (approval basis `first_release_ai_checked`), only for items that passed an independent AI check against the official source (source fetched, quotation found word for word, date and facts confirmed). Items that fail stay in review for a person. Every monthly update after the first release is approved by a person; the database refuses an AI approval for a run item, an already-published item, or after `first_release_open` is false (record contract rule 5).

Every published record also carries eight separate verification dimensions and a derived evidence class (COMMON.md §7). They are never combined into a score.

## 7. Update frequency and upkeep

| Setting (Target Registry) | Value |
|---|---|
| Kind | tracker |
| How items arrive | collector jobs `safety_commitments_collect_source` worked by the monthly-run step `observatory-datasets-collect` |
| Default frequency | monthly |
| Monthly run can be started (`run`) | yes |
| Run items wait for the owner's approval of the run (`gated`) | yes |
| Stale after (frequency + grace) | 10 days of grace |
| Minimum precision of a verification campaign | 0.95 |
| First release still open (`firstReleaseOpen`, seed value) | yes |
| Catalogue update frequency (`ds_datasets.update_frequency`) | monthly |
| A published record is "outdated" when its last check is older than | 365 days (`staleAfterDays`) |

Update policy, as the catalogue states it: DRAFT — Checked once a month inside the monthly update: the instruments' official pages are read again; every candidate is checked by a person against its sources before publication.

Upkeep of the tracker **Commitments vs delivery** (ai-safety):

| Upkeep | Value |
|---|---|
| Path | collector_and_manual |
| Sources (registry ids) | int-obs-safety-commitment-pages |
| Expected review load | 0–5 new items a month (a new signatory or instrument); statuses re-checked when a framework is added; about 20 minutes a month |
| When a source breaks | A page that cannot be read, or whose quoted words changed, is noted in the collection run and shown in the admin's source health; nothing is created from it. The page states when the sources were last checked. |
| Maintained by | An analyst of the observatories (admin: AI Safety observatory → Approvals; Safety Commitments → Records), who also adds new instruments to instruments.ts. |

## 8. Licence

aipolicy's own work in this dataset is licensed **Creative Commons Attribution 4.0 International (CC-BY-4.0)**, https://creativecommons.org/licenses/by/4.0/. Catalogue wording: "aipolicy's own work (selection, classification, structure). Quoted words remain their authors' and keep their own terms; see each source."

Third-party text (quotations, source titles, abstracts, the source's own words) stays under its own terms and is quoted, not relicensed. Each export row states the source licence in `source_licence`.

## 9. Known limitations and coverage

- DRAFT — "No public evidence found" means none was found where we looked; it does not mean nothing was done. Not an assessment of any developer.
- DRAFT — A delivery status says what a public source shows, with its words; “no public evidence found” means none was found where we looked, not that nothing was done. Not an assessment of a developer.

Open findings of the record-contract report (`docs/architecture/RECORD-CONTRACT-STATUS.md`, 1 Dec 2026, warn mode):

- osc_commitments.signed_on: missing signed_on_precision, signed_on_basis
- osc_commitments.made_on: missing made_on_precision
- osc_commitments.due_on: missing due_on_precision, due_on_basis
- osc_commitments.delivery_checked_on: missing delivery_checked_on_precision, delivery_checked_on_basis
- osc_commitments.delivery_on: missing delivery_on_precision
- osc_commitments: no BEFORE DELETE guard
- osc_commitments.made_on_basis: text, not aip_date_basis
- osc_commitments.delivery_on_basis: text, not aip_date_basis
- osc_commitments.delivery_basis: text, not aip_date_basis
- osc_commitments: history written by application code, not by a shared trigger
- obs_records.date_key: missing date_key_precision, date_key_basis

## 10. Citation

Template (`ds_datasets.citation`; `{edition}` is "version …, data as of …" or "data as of …", `{accessed}` the day of access):

> aipolicy ({year}). Safety Commitments, {edition}. https://aipolicy.ai/observatories/ai-safety/ (accessed {accessed}).

Example: aipolicy (2026). Safety Commitments, data as of 2026-12-01. https://aipolicy.ai/observatories/ai-safety/ (accessed 2026-12-01).

Cite this codebook as: aipolicy (2026). Safety Commitments — codebook, version 1.0.0. docs/codebooks/safety-commitments.md.

## 11. Trackers that read this dataset

- **Commitments vs delivery** (ai-safety observatory, view `table`) — codebook: [observatory-ai-safety.md](observatory-ai-safety.md#tracker-commitments)


## 12. Version and changelog

| Version | Date | Change |
|---|---|---|
| 1.0.0 | 2026-12-01 | First published codebook, written from the definition, the migrations and the Target Registry as they stand on this date. |

A change of a field, a vocabulary or a rule in the code is a new codebook version (minor for additions, major for a change of meaning). Data-model history — migrations that create or change this dataset's tables:

- `311_safety_commitments.sql` — AI Safety & Alignment Observatory, step 2 (owner decision of 1 Dec 2026: observatories are products with their own
- `362_record_contract_warn.sql` — The record contract, WARN MODE (technical backbone review of 1 Dec 2026, §1 "Record contract" and §7 item 11: start in
