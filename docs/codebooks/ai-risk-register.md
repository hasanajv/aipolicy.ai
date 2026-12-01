# AI Risk Register — codebook

**Codebook version 1.0.0** · written 2026-12-01 from the code · dataset id `ai-risk-register` · record id `RR-` followed by 8–12 hexadecimal characters · public API `/v1/ai-risk-register` · catalogue status `in_development`, not yet listed in the public catalogue (the owner lists it when its wording is approved) · public wording of the rules: **DRAFT**.

Machine-readable data dictionary: [`json/ai-risk-register.json`](json/ai-risk-register.json). Shared conventions (record states, sources, verification, dates, licence): [COMMON.md](COMMON.md).

Sources of truth: `api/src/modules/datasets/ai-risk/definition.ts` (fields, vocabularies, checks), `api/src/modules/targets/registry.ts` (upkeep), the migrations listed in §12 (column types and database rules), and the catalogue row in `ds_datasets`.

## 1. Purpose and scope

DRAFT — wording for the owner's approval. A catalogue of AI risk categories: for each category its definition and what official assessments say about it, in their own words, with the evidence level the words support (documented events, potential risk, speculative scenario). Shown on the AI Risk Intelligence Observatory page; not a database of its own.

Coverage, as the catalogue states it: DRAFT — Statements from a curated list of official and intergovernmental assessments, each re-checked against its source every month. Not every assessment, and not every risk.

Under the dividing rule (owner decision of 1 Dec 2026, `docs/architecture/DECISIONS.md`), this dataset is an **observatory record type** — observatories "watch AI itself and its effects". Anything that is a legal or official governance instrument lives in a database, once; an observatory may show it only as a view that links back.

### Rules stated in the definition file (verbatim code comment)

```text
The record types of the AI Risk Intelligence Observatory's trackers (docs/OBSERVATORIES.md §29; migrations 315–317):
   * AI Risk Register statements (ai-risk-register, RR-…): a risk category's definition, or what an official assessment
     says about it, in the source's own words, with the evidence level those words support;
   * AI Security Incidents & Attacks (ai-security-incidents, SI-…): documented attacks on and misuse of AI systems, as
     authoritative public sources report them;
   * AI Risk Assessments by Governments (ai-risk-assessments, RA-…): official assessments and the risks they cover.
 All three live on the shared observatory scaffold (sources, claims, versions, verification, review, the monthly gate,
 search). Collectors create CANDIDATES; a person publishes. No AI anywhere. Public wording is DRAFT.
```

### Inclusion criteria (verbatim from code)

Methodology rules served with the dataset (`methodology.rules`):

- `quoted` — DRAFT — Every statement carries its official source and the source's own words, unchanged; the monthly collector re-checks that the words are still there.
- `levels` — DRAFT — The evidence level follows a written rule and is decided by the person who approves the statement: documented events (the source says it has happened), potential risk (it can or could happen), speculative scenario (a hypothesised scenario, or experts disagree). A speculative scenario is never shown as a fact.
- `incidents` — DRAFT — Incidents are not copied into the register: it links to the AI Incident Map and counts its published cases by a fixed mapping of harm types.

Inclusion criteria of the tracker **Risk register** (ai-risk observatory; `trackers/*.ts` `inclusion`):

- DRAFT — Sources: official national or international assessments and frameworks (governments, public agencies, international bodies, government-mandated scientific reports). Company blogs, press articles and opinion pieces are not sources of the register.
- DRAFT — A statement is included only when it names one register category explicitly and its words are still on the official source (checked every month).
- DRAFT — One definition per category; assessment statements only where the words support an evidence level by the written rule.

Scope of that tracker, in words: Every AI Risk Register statement: definitions and assessment statements from a curated list of official assessments, each re-checked word for word against its source every month.

Keyword rule for collected items (`keywords`; a registered source may override it in `obs_dataset_sources.keywords`): "risk", "assessment".

A collected item that matches the rule becomes a **candidate** only; a person decides inclusion (see §6).

### Out of scope, and what the dataset does not claim

- DRAFT — The evidence level describes what a source's words support; it is not a measure of how likely or how severe a risk is.

## 2. Unit of observation

One row = one **statement** (catalogue `record_unit`), stored as one row of `obs_records` (the shared columns) joined 1:1 to one row of `arr_statements` (the dataset's own columns) on `id`. The id is permanent: it is derived from the record's origin key (`obs_records.key`) and never changes. Each record carries its own ordered list of sources and, where the dataset defines event types, dated events (§4).

## 3. Fields

"Required" means required for publication (the server checklist blocks publication while it is empty). "Conditional" rules are quoted from the code. "Public" = served by the public API and the exports; internal fields never are. The **type** is the field kind of the definition and, in brackets, the PostgreSQL column type. Enumerated fields are exported as their **label**, not their code (CSV/Excel); the API returns the code and `<field>_label`.

| Field | Label | Type | Required | Public | Values | Meaning (from code) |
|---|---|---|---|---|---|---|
| `title` | Title (our neutral words) | text (text), max 300 chars | yes | yes |  | E.g. "Cybersecurity — International AI Safety Report 2026". Never a ranking or an alarm. |
| `country` | Country of the source (or INT) | country code (text) | no | yes |  | (schema note: ISO 3166-1 alpha-2, EU or INT) |
| `date_key` | Main date | partial date (text) | no | yes |  | Set from the source date. (schema note: the record's main date (YYYY, YYYY-MM, YYYY-MM-DD)) |
| `category` | Risk category | code (one value) (text) | yes | yes | see §3.1 `category` |  |
| `role` | Kind of statement | code (one value) (text) | yes | yes | see §3.1 `role` |  |
| `evidence_level` | Evidence level (a person decides, by the written rule) | code (one value) (text) | conditional | yes | see §3.1 `evidence_level` | Documented events: the source reports that it has happened. Potential risk: the source says it can or could happen, without real-world occurrence. Speculative scenario: the source presents it as a hypothesised scenario or says experts disagree. |
| `quote` | The source's own words | long text (text), max 1500 chars | yes | yes |  | Exactly as the source writes it. Never rewritten or shortened inside a sentence. (schema note: the source's own words, never rewritten) |
| `source_url` | Source | web address (text) | yes | yes |  |  |
| `source_title` | Title of the source | text (text), max 400 chars | yes | yes |  |  |
| `source_publisher` | Publisher of the source | text (text), max 300 chars | yes | yes |  |  |
| `source_date` | Date of the source | partial date (text) | yes | yes |  |  |
| `locator` | Page or section (as the source numbers it) | text (text), max 200 chars | no | yes |  | (schema note: page or section as the source numbers it) |
| `source_licence` | Licence of the source (as it states it) | text (text), max 200 chars | no | yes |  | (schema note: the source's licence as it states it (e.g. "Open Government Licence v3.0")) |
| `source_date_basis` | How the source date is known (when not the document's own date) | text (text), max 300 chars | no | yes |  | (schema note: how the source date is known (e.g. "page date modified"), when not the document's own date) |
| `assessment_id` | The assessment (risk-assessments tracker) | text (text), max 40 chars | no | yes |  | RA-… id of the assessment this statement comes from, when it is in the tracker. |
| `selection_basis` | Selection basis (internal) | text (text) | no | no (internal) |  | (schema note: internal: the curated list entry or person that proposed it) |

Conditional requirements (code of the definition):

- `evidence_level`: `(r) => r.role === 'assessment'`

Columns added by every export (CSV, Excel, JSON) of the dataset (`api/src/modules/observatory/public.ts` `exportRows`): `id`, `title`, `summary`, `country`, `date` (= `date_key`, where public), `sources_count` (number of sources), `official_source_url` (the first source whose type is an official type, §4), `licence` (licence of aipolicy's work), `source_licence` (licence of the source content, from the source registry), `published_at` (date first published), `updated_at` (date of the last public update), `url` (record page). A column with too few filled values in published records is left out of downloads by the completeness rule (`modules/publishing/field-visibility.ts`).

### 3.1 Allowed values

**`category`** — Risk category

| Code | Label | Definition |
|---|---|---|
| `cyber_risk` | Cybersecurity risks | AI used to carry out or assist cyberattacks, and attacks on AI systems themselves. |
| `bio_chem_misuse` | Biological and chemical misuse risks | AI that eases access to knowledge or capabilities for biological or chemical weapons. |
| `autonomous_systems_risk` | Autonomous systems and loss of control | AI systems acting outside human control or oversight, including hypothesised loss-of-control scenarios. |
| `misinformation_manipulation` | Misinformation and manipulation | AI-generated content used to deceive or to influence beliefs and behaviour. |
| `harmful_content_fraud` | Fraud and harmful synthetic content | AI-generated content used for fraud, extortion, impersonation or abuse (e.g. deepfakes). |
| `algorithmic_discrimination` | Algorithmic discrimination | Unfair or unequal treatment produced or amplified by AI systems. |
| `privacy` | Privacy and data protection | Leakage, misuse or inference of personal data through AI systems. |
| `power_concentration` | Concentration of AI power | Concentration of market, economic or political power through AI. |
| `critical_infrastructure` | Critical infrastructure risks | AI-related risks to energy, water, transport, health, finance and other essential services. |
| `labour_displacement` | Labour-market disruption | Displacement of work and changes in employment and wages caused by AI. |
| `incidents_failures` | Malfunctions and failures | Harm from AI systems that fail or behave unreliably (e.g. fabricated information). |
| `systemic_risk` | AI-related systemic risks | Risks to systems as a whole (financial, social, political) from the spread of AI. |

**`role`** — Kind of statement

| Code | Label | Definition |
|---|---|---|
| `definition` | Definition | How an official source defines the risk category. |
| `assessment` | Assessment | What an official assessment says about the risk, with the evidence level its words support. |

**`evidence_level`** — Evidence level (a person decides, by the written rule)

| Code | Label | Definition |
|---|---|---|
| `documented_events` | Documented events | The source reports, in its own words, that the harm or misuse has occurred (incidents, observed use, measured real-world effects). |
| `potential_risk` | Potential risk | The source says AI can or could cause it — from capabilities, tests or laboratory evidence — without reporting that it has occurred in the real world. |
| `speculative_scenario` | Speculative scenario | The source presents it as a hypothesised or future scenario, or says experts disagree whether it is possible. Never shown as a fact. |

### 3.2 Date fields: precision and basis

Every date field of this dataset is stored as **text** holding a partial date: `YYYY`, `YYYY-MM` or `YYYY-MM-DD` (checked as a real calendar date on save). **Precision is the length of the value** (year, month or day); there is no separate precision column. A date is entered with the precision its source gives, never completed.

| Field | Label | What the date is (from code) | Basis recorded in |
|---|---|---|---|
| `date_key` | Main date | Set from the source date. | not stored |
| `source_date` | Date of the source |  | `source_date_basis` |

How the main date `date_key` and other derived values are set (applied before every write; `normalise` in the definition):

```ts
normalise: (r) => (r.source_date ? { date_key: r.source_date } : {})
```

Date shapes enforced by the database:

- `arr_statements_source_date_check`: `CHECK (((source_date IS NULL) OR (source_date ~ '^\d{4}(-\d{2}(-\d{2})?)?$'::text)))`

## 4. Sources, events and links of a record

Each record has an ordered list of sources (`obs_sources`; columns in [COMMON.md §3](COMMON.md#3-sources-of-a-record-obs_sources)). The **source type** uses this dataset's vocabulary:

| Code | Label | Definition |
|---|---|---|
| `official_report` | Official report or assessment |  |
| `official_page` | Official page of a public body |  |
| `developer_report` | Developer's own report |  |
| `knowledge_base` | Public knowledge base (e.g. MITRE ATLAS) |  |
| `other` | Other |  |

Official source types (at least one source of these types is required to publish): `official_report`, `official_page`.

This dataset defines no event types.

Links to records of other datasets (`obs_links`) are proposed by a rule or a person and shown only once a person has confirmed them (COMMON.md §5).

## 5. Status vocabulary

Editorial state of every record (shared; COMMON.md §2): `candidate`, `in_review`, `published`, `unpublished`, `rejected`, `archived`. Only `published` records are public.

The dataset's own status field is **`evidence_level`** (Evidence level (a person decides, by the written rule)): a change of it is listed publicly as "status changed". Its values are in §3.1.

## 6. Verification and approval

Shared rule (COMMON.md §6): nothing is public unless it was approved and published under a recorded approval basis; collectors, seed steps and AI create candidates only. The server computes a checklist before approval; **blocking** items stop publication, **warnings** do not.

Shared checklist items (`modules/observatory/store.ts` `checklist`): `required` (every required field filled — blocking), `source` (at least one source — blocking), `official_source` (at least one official source, §4 — blocking), `reachable` (a source known to open — warning), `summary` (15–160 words — warning), `title` (at most 140 characters — warning), plus a short-quotation check for every field with a quotation limit.

Checklist items of this dataset (from the definition; texts as the admin shows them, passing / failing where both exist):

| Check | Kind | Text |
|---|---|---|
| `level_by_role` | blocking | An assessment statement has its evidence level (documented events, potential risk or speculative scenario) |
| `level_rule` | warning | Evidence level: "documented" only where the source says it has happened; "speculative" where the source calls it a scenario or says experts disagree. A speculative scenario is never shown as a fact. |
| `date_form` | blocking | The source date reads YYYY, YYYY-MM or YYYY-MM-DD |

Rules enforced by the database on `arr_statements` (CHECK constraints, verbatim):

- `arr_level_by_role`: `CHECK ((((role = 'definition'::text) AND (evidence_level IS NULL)) OR ((role = 'assessment'::text) AND (evidence_level IS NOT NULL)) OR (role IS NULL)))`
- `arr_quote_length`: `CHECK (((quote IS NULL) OR ((length(btrim(quote)) >= 10) AND (length(btrim(quote)) <= 1500))))`
- `arr_statements_category_check`: `CHECK ((category = ANY (ARRAY['cyber_risk'::text, 'bio_chem_misuse'::text, 'autonomous_systems_risk'::text, 'misinformation_manipulation'::text, 'harmful_content_fraud'::text, 'algorithmic_discrimination'::text, 'privacy'::text, 'power_concentration'::text, 'critical_infrastructure'::text, 'labour_displacement'::text, 'incidents_failures'::text, 'systemic_risk'::text])))`
- `arr_statements_evidence_level_check`: `CHECK ((evidence_level = ANY (ARRAY['documented_events'::text, 'potential_risk'::text, 'speculative_scenario'::text])))`
- `arr_statements_role_check`: `CHECK ((role = ANY (ARRAY['definition'::text, 'assessment'::text])))`
- `arr_statements_source_date_check`: `CHECK (((source_date IS NULL) OR (source_date ~ '^\d{4}(-\d{2}(-\d{2})?)?$'::text)))`

Database triggers on `arr_statements`: `arr_quoted` (`arr_quoted`).

**First release.** By the owner decision of 1 Dec 2026 ("First-release approval delegated to the lead engineer"), the first release of the observatory trackers may be approved under the dedicated account "aipolicy first release — AI-checked" (approval basis `first_release_ai_checked`), only for items that passed an independent AI check against the official source (source fetched, quotation found word for word, date and facts confirmed). Items that fail stay in review for a person. Every monthly update after the first release is approved by a person; the database refuses an AI approval for a run item, an already-published item, or after `first_release_open` is false (record contract rule 5).

Every published record also carries eight separate verification dimensions and a derived evidence class (COMMON.md §7). They are never combined into a score.

## 7. Update frequency and upkeep

| Setting (Target Registry) | Value |
|---|---|
| Kind | tracker |
| How items arrive | collector jobs `ai_risk_collect_source` worked by the monthly-run step `observatory-datasets-collect` |
| Default frequency | monthly |
| Monthly run can be started (`run`) | yes |
| Run items wait for the owner's approval of the run (`gated`) | yes |
| Stale after (frequency + grace) | 10 days of grace |
| Minimum precision of a verification campaign | 0.95 |
| First release still open (`firstReleaseOpen`, seed value) | yes |
| Catalogue update frequency (`ds_datasets.update_frequency`) | monthly |
| A published record is "outdated" when its last check is older than | 365 days (`staleAfterDays`) |

Update policy, as the catalogue states it: DRAFT — The collector of the monthly update re-checks every statement's words on its source; new statements are added by a person in the admin when a new assessment is published. Every statement is checked by a person before publication.

Upkeep of the tracker **Risk register** (ai-risk):

| Upkeep | Value |
|---|---|
| Path | collector_and_manual |
| Sources (registry ids) | int-ai-risk-curated-sources |
| Expected review load | 0–6 statements a month (when an official assessment is published); every statement re-checked automatically; about 30 minutes a month |
| When a source breaks | A source that cannot be read, or whose quoted words changed, is noted in the collection run and shown in the admin's source health; the statement is not proposed again until a person checks it. The page states the date of the last check. |
| Maintained by | An analyst of the observatories (admin: AI Risk Intelligence observatory → Approvals; AI Risk Register → Records), who adds statements of new assessments to ai-risk/curated.ts or in the admin. |
| Point-in-time collection | compiled 2026-12-01; stale after 120 days |

## 8. Licence

aipolicy's own work in this dataset is licensed **Creative Commons Attribution 4.0 International (CC-BY-4.0)**, https://creativecommons.org/licenses/by/4.0/. Catalogue wording: "aipolicy's own work (selection, classification, structure). Quoted words and published values remain their authors' and keep their own terms; see each source."

Third-party text (quotations, source titles, abstracts, the source's own words) stays under its own terms and is quoted, not relicensed. Each export row states the source licence in `source_licence`.

## 9. Known limitations and coverage

- DRAFT — The evidence level describes what a source's words support; it is not a measure of how likely or how severe a risk is.
- DRAFT — A statement is what its source says, quoted; the evidence level is a person's reading of those words by a written rule, not a measure of how likely or how severe a risk is.

Open findings of the record-contract report (`docs/architecture/RECORD-CONTRACT-STATUS.md`, 1 Dec 2026, warn mode):

- arr_statements.source_date: missing source_date_precision
- arr_statements: no BEFORE DELETE guard
- arr_statements.source_date_basis: text, not aip_date_basis
- arr_statements: history written by application code, not by a shared trigger
- obs_records.date_key: missing date_key_precision, date_key_basis

## 10. Citation

Template (`ds_datasets.citation`; `{edition}` is "version …, data as of …" or "data as of …", `{accessed}` the day of access):

> aipolicy ({year}). AI Risk Register, {edition}. https://aipolicy.ai/observatories/ai-risk/ (accessed {accessed}).

Example: aipolicy (2026). AI Risk Register, data as of 2026-12-01. https://aipolicy.ai/observatories/ai-risk/ (accessed 2026-12-01).

Cite this codebook as: aipolicy (2026). AI Risk Register — codebook, version 1.0.0. docs/codebooks/ai-risk-register.md.

## 11. Trackers that read this dataset

- **Risk register** (ai-risk observatory, view `table`) — codebook: [observatory-ai-risk.md](observatory-ai-risk.md#tracker-register)


## 12. Version and changelog

| Version | Date | Change |
|---|---|---|
| 1.0.0 | 2026-12-01 | First published codebook, written from the definition, the migrations and the Target Registry as they stand on this date. |

A change of a field, a vocabulary or a rule in the code is a new codebook version (minor for additions, major for a change of meaning). Data-model history — migrations that create or change this dataset's tables:

- `315_ai_risk_register.sql` — AI Risk Intelligence Observatory, tracker 1: the RISK REGISTER (owner decision of 1 Dec 2026: observatories are products
- `317_ai_risk_assessments.sql` — AI Risk Intelligence Observatory, tracker 3: RISK ASSESSMENTS BY GOVERNMENTS (docs/OBSERVATORIES.md §29). Official
- `362_record_contract_warn.sql` — The record contract, WARN MODE (technical backbone review of 1 Dec 2026, §1 "Record contract" and §7 item 11: start in
