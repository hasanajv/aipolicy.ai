# AI Risk Assessments by Governments — codebook

**Codebook version 1.0.0** · written 2026-12-01 from the code · dataset id `ai-risk-assessments` · record id `RA-` followed by 8–12 hexadecimal characters · public API `/v1/ai-risk-assessments` · catalogue status `in_development`, not yet listed in the public catalogue (the owner lists it when its wording is approved) · public wording of the rules: **DRAFT**.

Machine-readable data dictionary: [`json/ai-risk-assessments.json`](json/ai-risk-assessments.json). Shared conventions (record states, sources, verification, dates, licence): [COMMON.md](COMMON.md).

Sources of truth: `api/src/modules/datasets/ai-risk/definition.ts` (fields, vocabularies, checks), `api/src/modules/targets/registry.ts` (upkeep), the migrations listed in §12 (column types and database rules), and the catalogue row in `ds_datasets`.

## 1. Purpose and scope

DRAFT — wording for the owner's approval. Official national and international assessments and reports on AI risks: issuer, date, kind of document and the risks it covers, with the document's own words. What each says about a risk is held in the AI Risk Register. Shown on the AI Risk Intelligence Observatory page; not a database of its own.

Coverage, as the catalogue states it: DRAFT — A curated list of official assessments, each re-checked against its source every month; new assessments are added by a person. Not every assessment.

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

- `official` — DRAFT — Official national and international assessments only: governments, public agencies, international bodies and government-mandated scientific reports.
- `once` — DRAFT — What an assessment says about each risk is held once, in the AI Risk Register, with its own words and evidence level.

Inclusion criteria of the tracker **Official risk assessments** (ai-risk observatory; `trackers/*.ts` `inclusion`):

- DRAFT — A national or international assessment, threat assessment, risk framework or declaration issued by a government, a public agency, an international body or a government-mandated scientific panel, that assesses AI risks in its own text.
- DRAFT — Included with at least one register statement quoted from it; re-checked against its official page every month.

Scope of that tracker, in words: Every AI Risk Assessments item: a curated list of official assessments, each re-checked against its official page every month; new assessments are added by a person.

Keyword rule for collected items (`keywords`; a registered source may override it in `obs_dataset_sources.keywords`): "risk assessment", "AI safety report", "threat assessment".

A collected item that matches the rule becomes a **candidate** only; a person decides inclusion (see §6).

### Out of scope, and what the dataset does not claim

- DRAFT — A curated list, re-checked monthly; aipolicy does not grade assessments or their conclusions.

## 2. Unit of observation

One row = one **assessment** (catalogue `record_unit`), stored as one row of `obs_records` (the shared columns) joined 1:1 to one row of `ara_assessments` (the dataset's own columns) on `id`. The id is permanent: it is derived from the record's origin key (`obs_records.key`) and never changes. Each record carries its own ordered list of sources and, where the dataset defines event types, dated events (§4).

## 3. Fields

"Required" means required for publication (the server checklist blocks publication while it is empty). "Conditional" rules are quoted from the code. "Public" = served by the public API and the exports; internal fields never are. The **type** is the field kind of the definition and, in brackets, the PostgreSQL column type. Enumerated fields are exported as their **label**, not their code (CSV/Excel); the API returns the code and `<field>_label`.

| Field | Label | Type | Required | Public | Values | Meaning (from code) |
|---|---|---|---|---|---|---|
| `title` | Title (as the document is titled) | text (text), max 400 chars | yes | yes |  |  |
| `country` | Country of the issuer (or INT) | country code (text) | no | yes |  | (schema note: ISO 3166-1 alpha-2, EU or INT) |
| `date_key` | Main date | partial date (text) | no | yes |  | (schema note: the record's main date (YYYY, YYYY-MM, YYYY-MM-DD)) |
| `issuer` | Issuer (as named) | text (text), max 300 chars | yes | yes |  | (schema note: as the document names it) |
| `issuer_type` | Kind of issuer | code (one value) (text) | yes | yes | see §3.1 `issuer_type` |  |
| `document_type` | Kind of document | code (one value) (text) | yes | yes | see §3.1 `document_type` |  |
| `published_on` | Published | partial date (text) | yes | yes |  |  |
| `risks_covered` | Risks assessed (register codebook) | list of text values (text[]) | no | yes | codes, see §3.1 `risks_covered` | (schema note: the categories the document ASSESSES (its assessment statements in the register)) |
| `risks_defined` | Risks defined (register codebook) | list of text values (text[]) | no | yes | codes, see §3.1 `risks_defined` | (schema note: the categories the document DEFINES (its definition statements in the register)) |
| `date_basis` | How the date is known (when not the document's own date) | text (text), max 300 chars | no | yes |  | (schema note: how the date is known when it is not the document's own date (e.g. "page date modified")) |
| `source_url` | Official page | web address (text) | yes | yes |  |  |
| `source_publisher` | Publisher | text (text), max 300 chars | no | yes |  |  |
| `source_quote` | The document's own words about what it assesses | long text (text), max 1500 chars | yes | yes |  | (schema note: the document's own words about what it assesses) |
| `licence_stated` | Licence (as the document states it) | text (text), max 200 chars | no | yes |  |  |
| `selection_basis` | Selection basis (internal) | text (text) | no | no (internal) |  |  |

Columns added by every export (CSV, Excel, JSON) of the dataset (`api/src/modules/observatory/public.ts` `exportRows`): `id`, `title`, `summary`, `country`, `date` (= `date_key`, where public), `sources_count` (number of sources), `official_source_url` (the first source whose type is an official type, §4), `licence` (licence of aipolicy's work), `source_licence` (licence of the source content, from the source registry), `published_at` (date first published), `updated_at` (date of the last public update), `url` (record page). A column with too few filled values in published records is left out of downloads by the completeness rule (`modules/publishing/field-visibility.ts`).

### 3.1 Allowed values

**`issuer_type`** — Kind of issuer

| Code | Label | Definition |
|---|---|---|
| `national_government` | National government | A government or ministry. |
| `government_agency` | Government agency | A public agency (a standards body, a cyber security agency, a safety institute). |
| `international_body` | International body | An international or intergovernmental organisation or a group of governments. |
| `intergovernmental_report` | Intergovernmental scientific report | A scientific report mandated by governments (e.g. the International AI Safety Report). |

**`document_type`** — Kind of document

| Code | Label | Definition |
|---|---|---|
| `risk_assessment` | Risk assessment |  |
| `national_risk_register` | National risk register |  |
| `threat_assessment` | Threat assessment |  |
| `scientific_report` | Scientific report |  |
| `risk_framework` | Risk framework or profile |  |
| `declaration` | Declaration |  |

**`risks_covered`** — Risks assessed (register codebook) (list; each value is a code of `RISK_CODES`)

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

**`risks_defined`** — Risks defined (register codebook) (list; each value is a code of `RISK_CODES`)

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

### 3.2 Date fields: precision and basis

Every date field of this dataset is stored as **text** holding a partial date: `YYYY`, `YYYY-MM` or `YYYY-MM-DD` (checked as a real calendar date on save). **Precision is the length of the value** (year, month or day); there is no separate precision column. A date is entered with the precision its source gives, never completed.

| Field | Label | What the date is (from code) | Basis recorded in |
|---|---|---|---|
| `date_key` | Main date |  | `date_basis` |
| `published_on` | Published |  | `date_basis` |

How the main date `date_key` and other derived values are set (applied before every write; `normalise` in the definition):

```ts
normalise: (r) => (r.published_on ? { date_key: r.published_on } : {})
```

Date shapes enforced by the database:

- `ara_assessments_published_on_check`: `CHECK (((published_on IS NULL) OR (published_on ~ '^\d{4}(-\d{2}(-\d{2})?)?$'::text)))`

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

The dataset's own status field is **`document_type`** (Kind of document): a change of it is listed publicly as "status changed". Its values are in §3.1.

## 6. Verification and approval

Shared rule (COMMON.md §6): nothing is public unless it was approved and published under a recorded approval basis; collectors, seed steps and AI create candidates only. The server computes a checklist before approval; **blocking** items stop publication, **warnings** do not.

Shared checklist items (`modules/observatory/store.ts` `checklist`): `required` (every required field filled — blocking), `source` (at least one source — blocking), `official_source` (at least one official source, §4 — blocking), `reachable` (a source known to open — warning), `summary` (15–160 words — warning), `title` (at most 140 characters — warning), plus a short-quotation check for every field with a quotation limit.

Checklist items of this dataset (from the definition; texts as the admin shows them, passing / failing where both exist):

| Check | Kind | Text |
|---|---|---|
| `risks_known` | blocking | The risks it assesses or defines use the register's codebook (at least one) |
| `statements` | warning | What the assessment says about each risk is entered once, as statements of the AI Risk Register that point to this assessment. |

Rules enforced by the database on `ara_assessments` (CHECK constraints, verbatim):

- `ara_assessments_document_type_check`: `CHECK ((document_type = ANY (ARRAY['risk_assessment'::text, 'national_risk_register'::text, 'threat_assessment'::text, 'scientific_report'::text, 'risk_framework'::text, 'declaration'::text])))`
- `ara_assessments_issuer_type_check`: `CHECK ((issuer_type = ANY (ARRAY['national_government'::text, 'government_agency'::text, 'international_body'::text, 'intergovernmental_report'::text])))`
- `ara_assessments_published_on_check`: `CHECK (((published_on IS NULL) OR (published_on ~ '^\d{4}(-\d{2}(-\d{2})?)?$'::text)))`
- `ara_defined_known`: `CHECK ((risks_defined <@ ARRAY['cyber_risk'::text, 'bio_chem_misuse'::text, 'autonomous_systems_risk'::text, 'misinformation_manipulation'::text, 'harmful_content_fraud'::text, 'algorithmic_discrimination'::text, 'privacy'::text, 'power_concentration'::text, 'critical_infrastructure'::text, 'labour_displacement'::text, 'incidents_failures'::text, 'systemic_risk'::text]))`
- `ara_quote_length`: `CHECK (((source_quote IS NULL) OR ((length(btrim(source_quote)) >= 10) AND (length(btrim(source_quote)) <= 1500))))`
- `ara_risks_known`: `CHECK ((risks_covered <@ ARRAY['cyber_risk'::text, 'bio_chem_misuse'::text, 'autonomous_systems_risk'::text, 'misinformation_manipulation'::text, 'harmful_content_fraud'::text, 'algorithmic_discrimination'::text, 'privacy'::text, 'power_concentration'::text, 'critical_infrastructure'::text, 'labour_displacement'::text, 'incidents_failures'::text, 'systemic_risk'::text]))`

Database triggers on `ara_assessments`: `ara_quoted` (`ara_quoted`).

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

Update policy, as the catalogue states it: DRAFT — The collector of the monthly update re-checks every assessment's words on its official page; a person adds new assessments in the admin and checks every item before publication.

Upkeep of the tracker **Official risk assessments** (ai-risk):

| Upkeep | Value |
|---|---|
| Path | collector_and_manual |
| Sources (registry ids) | int-ai-risk-curated-sources, int-ai-safety-report, eu-enisa |
| Expected review load | 0–2 a month; about 20 minutes a month |
| When a source breaks | An official page that cannot be read, or whose quoted words changed, is noted in the collection run and the admin's source health; the page states the date of the last check. |
| Maintained by | An analyst of the observatories (admin: AI Risk Intelligence observatory → Approvals; AI Risk Assessments → Records). |
| Point-in-time collection | compiled 2026-12-01; stale after 120 days |

## 8. Licence

aipolicy's own work in this dataset is licensed **Creative Commons Attribution 4.0 International (CC-BY-4.0)**, https://creativecommons.org/licenses/by/4.0/. Catalogue wording: "aipolicy's own work (selection, classification, structure). Quoted words and published values remain their authors' and keep their own terms; see each source."

Third-party text (quotations, source titles, abstracts, the source's own words) stays under its own terms and is quoted, not relicensed. Each export row states the source licence in `source_licence`.

## 9. Known limitations and coverage

- DRAFT — A curated list, re-checked monthly; aipolicy does not grade assessments or their conclusions.
- DRAFT — An assessment is listed with what it covers; aipolicy does not grade assessments or their conclusions.

Open findings of the record-contract report (`docs/architecture/RECORD-CONTRACT-STATUS.md`, 1 Dec 2026, warn mode):

- ara_assessments.published_on: missing published_on_precision, published_on_basis
- ara_assessments: no BEFORE DELETE guard
- ara_assessments.date_basis: text, not aip_date_basis
- ara_assessments: history written by application code, not by a shared trigger
- obs_records.date_key: missing date_key_precision, date_key_basis

## 10. Citation

Template (`ds_datasets.citation`; `{edition}` is "version …, data as of …" or "data as of …", `{accessed}` the day of access):

> AIPolicy ({year}). AI Risk Assessments by Governments, {edition}. https://aipolicy.ai/observatories/ai-risk/ (accessed {accessed}).

Example: AIPolicy (2026). AI Risk Assessments by Governments, data as of 2026-12-01. https://aipolicy.ai/observatories/ai-risk/ (accessed 2026-12-01).

Cite this codebook as: AIPolicy (2026). AI Risk Assessments by Governments — codebook, version 1.0.0. docs/codebooks/ai-risk-assessments.md.

## 11. Trackers that read this dataset

- **Official risk assessments** (ai-risk observatory, view `table`) — codebook: [observatory-ai-risk.md](observatory-ai-risk.md#tracker-assessments)


## 12. Version and changelog

| Version | Date | Change |
|---|---|---|
| 1.0.0 | 2026-12-01 | First published codebook, written from the definition, the migrations and the Target Registry as they stand on this date. |

A change of a field, a vocabulary or a rule in the code is a new codebook version (minor for additions, major for a change of meaning). Data-model history — migrations that create or change this dataset's tables:

- `317_ai_risk_assessments.sql` — AI Risk Intelligence Observatory, tracker 3: RISK ASSESSMENTS BY GOVERNMENTS (docs/OBSERVATORIES.md §29). Official
- `362_record_contract_warn.sql` — The record contract, WARN MODE (technical backbone review of 1 Dec 2026, §1 "Record contract" and §7 item 11: start in
