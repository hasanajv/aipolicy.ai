# Safety Frameworks — codebook

**Codebook version 1.0.0** · written 2026-12-01 from the code · dataset id `safety-frameworks` · record id `SF-` followed by 8–12 hexadecimal characters · public API `/v1/safety-frameworks` · catalogue status `in_development`, not yet listed in the public catalogue (the owner lists it when its wording is approved) · public wording of the rules: **DRAFT**.

Machine-readable data dictionary: [`json/safety-frameworks.json`](json/safety-frameworks.json). Shared conventions (record states, sources, verification, dates, licence): [COMMON.md](COMMON.md).

Sources of truth: `api/src/modules/datasets/safety-frameworks/definition.ts` (fields, vocabularies, checks), `api/src/modules/targets/registry.ts` (upkeep), the migrations listed in §12 (column types and database rules), and the catalogue row in `ds_datasets`.

## 1. Purpose and scope

DRAFT — wording for the owner's approval. Published versions of AI developers' frontier safety frameworks and policies: version history, dates, the risk domains each covers and its thresholds as stated. Shown on the AI Safety & Alignment observatory page; not a database of its own.

Coverage, as the catalogue states it: DRAFT — The frameworks of the developers in the curated list, each version whose document or official page states its date. Not every policy of every developer.

Under the dividing rule (owner decision of 1 Dec 2026, `docs/architecture/DECISIONS.md`), this dataset is an **observatory record type** — observatories "watch AI itself and its effects". Anything that is a legal or official governance instrument lives in a database, once; an observatory may show it only as a view that links back.

### Rules stated in the definition file (verbatim code comment)

```text
Safety Frameworks (dataset 'safety-frameworks'; migration 312; docs/OBSERVATORIES.md §25). The AI Safety & Alignment
 observatory's framework item: ONE published version of an AI developer's frontier safety framework or policy — name and
 version as the document states them, the date the document (or its official page) states, the risk domains it covers
 (codebook; written keyword rules over the document's quoted words, or a person) and threshold excerpts, verbatim.
 The version history of a developer is the list of its items. Configuration only.
```

### Inclusion criteria (verbatim from code)

Methodology rules served with the dataset (`methodology.rules`):

- `quoted` — DRAFT — Every version carries its document and the words that state its version and date. Thresholds are excerpts in the document's own words.
- `domains` — DRAFT — Risk domains are coded by written keyword rules over the document's quoted words (or by a person); the words are shown with them.
- `rules` — DRAFT — The listed documents are read again every month (no AI); a changed or new document is a candidate that a person checks.

Inclusion criteria of the tracker **Safety frameworks** (ai-safety observatory; `trackers/*.ts` `inclusion`):

- DRAFT — A developer's own published framework or policy for severe or catastrophic risks from frontier AI (not a general AI-principles page).
- DRAFT — One item per version whose document, or the developer's own page, states its date; undated documents are listed for a person, not queued.
- DRAFT — A candidate is created only when every quoted word is still in the document.

Scope of that tracker, in words: Every Safety Frameworks item: one per published version whose document (or the developer's page) states its date.

Keyword rule for collected items (`keywords`; a registered source may override it in `obs_dataset_sources.keywords`): "responsible scaling policy", "frontier safety framework", "preparedness framework".

A collected item that matches the rule becomes a **candidate** only; a person decides inclusion (see §6).

### Out of scope, and what the dataset does not claim

- DRAFT — A framework is shown as its developer writes it; aipolicy does not assess whether it is followed or adequate.

## 2. Unit of observation

One row = one **framework version** (catalogue `record_unit`), stored as one row of `obs_records` (the shared columns) joined 1:1 to one row of `osf_frameworks` (the dataset's own columns) on `id`. The id is permanent: it is derived from the record's origin key (`obs_records.key`) and never changes. Each record carries its own ordered list of sources and, where the dataset defines event types, dated events (§4).

## 3. Fields

"Required" means required for publication (the server checklist blocks publication while it is empty). "Conditional" rules are quoted from the code. "Public" = served by the public API and the exports; internal fields never are. The **type** is the field kind of the definition and, in brackets, the PostgreSQL column type. Enumerated fields are exported as their **label**, not their code (CSV/Excel); the API returns the code and `<field>_label`.

| Field | Label | Type | Required | Public | Values | Meaning (from code) |
|---|---|---|---|---|---|---|
| `title` | Title (our neutral words) | text (text), max 300 chars | yes | yes |  | e.g. "Anthropic — Responsible Scaling Policy, Version 3.0". Never a verdict or a ranking. |
| `summary` | Summary (our words, optional) | long text (text), max 1500 chars | no | yes |  |  |
| `country` | Country of the developer | country code (text) | no | yes |  | (schema note: ISO 3166-1 alpha-2, EU or INT) |
| `date_key` | Main date | partial date (text) | no | yes |  | Set from the date the document states. (schema note: the record's main date (YYYY, YYYY-MM, YYYY-MM-DD)) |
| `developer_name` | Developer | text (text), max 200 chars | yes | yes |  |  |
| `developer_entity_id` | Developer (entity) | entity id (text) | no | yes |  | Link to the aipolicy entity register (role `developer`, entity types CO, ORG); the name as the source gives it is in `developer_name`. |
| `framework_name` | Framework (as titled) | text (text), max 300 chars | yes | yes |  | (schema note: as the document titles it) |
| `version_label` | Version (as stated) | text (text), max 120 chars | no | yes |  | (schema note: as the document states it ("Version 3.0", "Beta")) |
| `published_on` | Date (as stated) | partial date (text) | yes | yes |  |  |
| `date_quote` | Words stating version and date | long text (text), max 600 chars | yes | yes |  | (schema note: the document's (or its official page's) words that state version and date) |
| `date_basis` | How the date is known | code (one value) (text) | no | yes | see §3.1 `date_basis` |  |
| `date_evidence` | Date evidence | text (text), max 300 chars | no | yes |  | (schema note: e.g. "PDF metadata: CreationDate 2025-02-11"; "file name 2025.02.20") |
| `needs_person` | Needs a person (internal) | text (text), max 600 chars | no | no (internal) |  | (schema note: internal: why a person must check the date (metadata or file-name dates)) |
| `document_url` | Document | web address (text) | yes | yes |  |  |
| `landing_url` | Developer's page | web address (text) | no | yes |  | (schema note: the developer's page that announces or dates it) |
| `risk_domains` | Risk domains covered | list of text values (text[]) | no | yes | codes, see §3.1 `risk_domains` |  |
| `domains_basis` | How the domains were read | code (one value) (text) | no | yes | see §3.1 `domains_basis` |  |
| `domain_quotes` | The document's words naming its risk domains | list of text values (text[]) | no | yes |  | (schema note: the document's words the domains were read from) |
| `thresholds_stated` | Thresholds as stated (excerpts) | list of text values (text[]) | no | yes |  | (schema note: excerpts, verbatim) |
| `not_read_note` | Document not read | text (text), max 400 chars | no | yes |  | (schema note: why the document itself could not be read (e.g. robots.txt)) |
| `selection_basis` | Selection basis (internal) | text (text) | no | no (internal) |  | No schema note in its migration (GAPS.md #4). |

Columns added by every export (CSV, Excel, JSON) of the dataset (`api/src/modules/observatory/public.ts` `exportRows`): `id`, `title`, `summary`, `country`, `date` (= `date_key`, where public), `sources_count` (number of sources), `official_source_url` (the first source whose type is an official type, §4), `licence` (licence of aipolicy's work), `source_licence` (licence of the source content, from the source registry), `published_at` (date first published), `updated_at` (date of the last public update), `url` (record page). A column with too few filled values in published records is left out of downloads by the completeness rule (`modules/publishing/field-visibility.ts`).

### 3.1 Allowed values

**`date_basis`** — How the date is known

| Code | Label | Definition |
|---|---|---|
| `stated_in_document` | Stated in the document |  |
| `developer_page` | Stated on the developer's page |  |
| `document_metadata` | From the document's metadata | The document states no publication date; the date is the PDF's own creation date, to the month. A person checks it. |
| `file_name` | From the file name | The document states no date; the developer's file name carries one. A person checks it. |

**`risk_domains`** — Risk domains covered

| Code | Label | Definition |
|---|---|---|
| `cbrn` | CBRN weapons | Uplift towards chemical, biological, radiological or nuclear weapons. |
| `cyber` | Cyber offence | Uplift towards cyberattacks or the exploitation of vulnerabilities. |
| `autonomy` | Autonomy & replication | Autonomous operation, self-replication or adaptation of a model. |
| `ai_rnd` | AI R&D | Automation or acceleration of AI research and development, including self-improvement. |
| `loss_of_control` | Loss of control | Undermining human control, misalignment, deceptive alignment or sabotage. |
| `manipulation` | Persuasion & manipulation | Persuasion or harmful manipulation of people at scale. |
| `other` | Other |  |

**`domains_basis`** — How the domains were read

| Code | Label | Definition |
|---|---|---|
| `keyword_rule` | Written keyword rules over the document's quoted words |  |
| `person` | A person's reading of the document |  |

### 3.2 Date fields: precision and basis

Every date field of this dataset is stored as **text** holding a partial date: `YYYY`, `YYYY-MM` or `YYYY-MM-DD` (checked as a real calendar date on save). **Precision is the length of the value** (year, month or day); there is no separate precision column. A date is entered with the precision its source gives, never completed.

| Field | Label | What the date is (from code) | Basis recorded in |
|---|---|---|---|
| `date_key` | Main date | Set from the date the document states. | `date_basis` |
| `published_on` | Date (as stated) |  | `date_basis` |

How the main date `date_key` and other derived values are set (applied before every write; `normalise` in the definition):

```ts
normalise: (r) => (r.published_on ? { date_key: r.published_on } : {})
```

Date shapes enforced by the database:

- `osf_frameworks_published_on_check`: `CHECK (((published_on IS NULL) OR (published_on ~ '^\d{4}(-\d{2}(-\d{2})?)?$'::text)))`

## 4. Sources, events and links of a record

Each record has an ordered list of sources (`obs_sources`; columns in [COMMON.md §3](COMMON.md#3-sources-of-a-record-obs_sources)). The **source type** uses this dataset's vocabulary:

| Code | Label | Definition |
|---|---|---|
| `developer_document` | The developer's own document |  |
| `developer_page` | The developer's own page |  |
| `other` | Other |  |

Official source types (at least one source of these types is required to publish): `developer_document`, `developer_page`.

This dataset defines no event types.

Links to records of other datasets (`obs_links`) are proposed by a rule or a person and shown only once a person has confirmed them (COMMON.md §5).

## 5. Status vocabulary

Editorial state of every record (shared; COMMON.md §2): `candidate`, `in_review`, `published`, `unpublished`, `rejected`, `archived`. Only `published` records are public.

## 6. Verification and approval

Shared rule (COMMON.md §6): nothing is public unless it was approved and published under a recorded approval basis; collectors, seed steps and AI create candidates only. The server computes a checklist before approval; **blocking** items stop publication, **warnings** do not.

Shared checklist items (`modules/observatory/store.ts` `checklist`): `required` (every required field filled — blocking), `source` (at least one source — blocking), `official_source` (at least one official source, §4 — blocking), `reachable` (a source known to open — warning), `summary` (15–160 words — warning), `title` (at most 140 characters — warning), plus a short-quotation check for every field with a quotation limit.

Checklist items of this dataset (from the definition; texts as the admin shows them, passing / failing where both exist):

| Check | Kind | Text |
|---|---|---|
| `quoted` | blocking | The version has its document's address and the words stating its version and date |
| `date_form` | blocking | The date reads YYYY, YYYY-MM or YYYY-MM-DD, as the document gives it |
| `domains_known` | blocking | Risk domains use the codebook |
| `domains_words` | blocking | Coded domains come with the document's words |
| `quote_checked` | warning | Open the document and check that the quoted words are there, unchanged |
| `needs_person` | warning | Needs a person: … |

Rules enforced by the database on `osf_frameworks` (CHECK constraints, verbatim):

- `osf_domains_known`: `CHECK ((risk_domains <@ ARRAY['cbrn'::text, 'cyber'::text, 'autonomy'::text, 'ai_rnd'::text, 'loss_of_control'::text, 'manipulation'::text, 'other'::text]))`
- `osf_domains_with_words`: `CHECK (((cardinality(risk_domains) = 0) OR ((cardinality(domain_quotes) + cardinality(thresholds_stated)) > 0)))`
- `osf_frameworks_date_basis_check`: `CHECK (((date_basis IS NULL) OR (date_basis = ANY (ARRAY['stated_in_document'::text, 'developer_page'::text, 'document_metadata'::text, 'file_name'::text]))))`
- `osf_frameworks_domains_basis_check`: `CHECK (((domains_basis IS NULL) OR (domains_basis = ANY (ARRAY['keyword_rule'::text, 'person'::text]))))`
- `osf_frameworks_published_on_check`: `CHECK (((published_on IS NULL) OR (published_on ~ '^\d{4}(-\d{2}(-\d{2})?)?$'::text)))`

Database triggers on `osf_frameworks`: `osf_quoted` (`osf_quoted`).

**First release.** By the owner decision of 1 Dec 2026 ("First-release approval delegated to the lead engineer"), the first release of the observatory trackers may be approved under the dedicated account "aipolicy first release — AI-checked" (approval basis `first_release_ai_checked`), only for items that passed an independent AI check against the official source (source fetched, quotation found word for word, date and facts confirmed). Items that fail stay in review for a person. Every monthly update after the first release is approved by a person; the database refuses an AI approval for a run item, an already-published item, or after `first_release_open` is false (record contract rule 5).

Every published record also carries eight separate verification dimensions and a derived evidence class (COMMON.md §7). They are never combined into a score.

## 7. Update frequency and upkeep

| Setting (Target Registry) | Value |
|---|---|
| Kind | tracker |
| How items arrive | collector jobs `safety_frameworks_collect_source` worked by the monthly-run step `observatory-datasets-collect` |
| Default frequency | monthly |
| Monthly run can be started (`run`) | yes |
| Run items wait for the owner's approval of the run (`gated`) | yes |
| Stale after (frequency + grace) | 10 days of grace |
| Minimum precision of a verification campaign | 0.95 |
| First release still open (`firstReleaseOpen`, seed value) | yes |
| Catalogue update frequency (`ds_datasets.update_frequency`) | monthly |
| A published record is "outdated" when its last check is older than | 365 days (`staleAfterDays`) |

Update policy, as the catalogue states it: DRAFT — Checked once a month inside the monthly update: each listed document is read again; a changed or new document is a candidate that a person checks.

Upkeep of the tracker **Safety frameworks** (ai-safety):

| Upkeep | Value |
|---|---|
| Path | collector_and_manual |
| Sources (registry ids) | int-obs-safety-framework-documents |
| Expected review load | 1–3 new versions a month; about 30 minutes a month |
| When a source breaks | A document that cannot be read, or whose words changed (usually a new version), is noted in the collection run and the admin's source health; a person adds the new version to frameworks.ts. The page states when the sources were last checked. |
| Maintained by | An analyst of the observatories (admin: AI Safety observatory → Approvals; Safety Frameworks → Records). |

## 8. Licence

aipolicy's own work in this dataset is licensed **Creative Commons Attribution 4.0 International (CC-BY-4.0)**, https://creativecommons.org/licenses/by/4.0/. Catalogue wording: "aipolicy's own work (selection, classification, structure). Quoted words remain their authors' and keep their own terms; see each source."

Third-party text (quotations, source titles, abstracts, the source's own words) stays under its own terms and is quoted, not relicensed. Each export row states the source licence in `source_licence`.

## 9. Known limitations and coverage

- DRAFT — A framework is shown as its developer writes it; aipolicy does not assess whether it is followed or adequate.
- DRAFT — Thresholds are excerpts in the document's own words; read the document for the full text. Domains are assigned by written keyword rules over the quoted words. Not an assessment of a framework.

Open findings of the record-contract report (`docs/architecture/RECORD-CONTRACT-STATUS.md`, 1 Dec 2026, warn mode):

- osf_frameworks.published_on: missing published_on_precision, published_on_basis
- osf_frameworks: no BEFORE DELETE guard
- osf_frameworks.domains_basis: text, not aip_date_basis
- osf_frameworks.date_basis: text, not aip_date_basis
- osf_frameworks: history written by application code, not by a shared trigger
- obs_records.date_key: missing date_key_precision, date_key_basis

## 10. Citation

Template (`ds_datasets.citation`; `{edition}` is "version …, data as of …" or "data as of …", `{accessed}` the day of access):

> AIPolicy ({year}). Safety Frameworks, {edition}. https://aipolicy.ai/observatories/ai-safety/ (accessed {accessed}).

Example: AIPolicy (2026). Safety Frameworks, data as of 2026-12-01. https://aipolicy.ai/observatories/ai-safety/ (accessed 2026-12-01).

Cite this codebook as: AIPolicy (2026). Safety Frameworks — codebook, version 1.0.0. docs/codebooks/safety-frameworks.md.

## 11. Trackers that read this dataset

- **Safety frameworks** (ai-safety observatory, view `table`) — codebook: [observatory-ai-safety.md](observatory-ai-safety.md#tracker-frameworks)


## 12. Version and changelog

| Version | Date | Change |
|---|---|---|
| 1.0.0 | 2026-12-01 | First published codebook, written from the definition, the migrations and the Target Registry as they stand on this date. |

A change of a field, a vocabulary or a rule in the code is a new codebook version (minor for additions, major for a change of meaning). Data-model history — migrations that create or change this dataset's tables:

- `312_safety_frameworks.sql` — AI Safety & Alignment Observatory, step 2 (docs/OBSERVATORIES.md §0, §25). A SAFETY FRAMEWORK VERSION is one published
- `362_record_contract_warn.sql` — The record contract, WARN MODE (technical backbone review of 1 Dec 2026, §1 "Record contract" and §7 item 11: start in
