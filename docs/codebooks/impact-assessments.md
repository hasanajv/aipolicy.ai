# AI Impact Assessment Registry — codebook

**Codebook version 1.0.0** · written 2026-12-01 from the code · dataset id `impact-assessments` · record id `IA-` followed by 8–12 hexadecimal characters · public API `/v1/impact-assessments` · catalogue status `in_development`, listed in the public catalogue · public wording of the rules: **APPROVED**.

Machine-readable data dictionary: [`json/impact-assessments.json`](json/impact-assessments.json). Shared conventions (record states, sources, verification, dates, licence): [COMMON.md](COMMON.md).

Sources of truth: `api/src/modules/datasets/impact-assessments/definition.ts` (fields, vocabularies, checks), `api/src/modules/targets/registry.ts` (upkeep), the migrations listed in §12 (column types and database rules), and the catalogue row in `ds_datasets`.

## 1. Purpose and scope

Impact assessments of AI and algorithmic systems, with their framework, completion, availability and contents, each with its source. A living database, updated monthly.

Coverage, as the catalogue states it: A living database: it is updated every month, and new assessments are added only after they have been checked against their sources. It is not a complete list.

Under the dividing rule (owner decision of 1 Dec 2026, `docs/architecture/DECISIONS.md`), this dataset is a **database** — "the record of how AI is governed". Anything that is a legal or official governance instrument lives in a database, once; an observatory may show it only as a view that links back.

### Rules stated in the definition file (verbatim code comment)

```text
AI Impact Assessment Registry (brief §4.5; M3.9; docs/IMPACT-ASSESSMENTS.md) — the third observatory on the shared
 scaffold (src/modules/observatory). This file is configuration: vocabularies, fields, the dataset's own checklist
 items and the values that follow by rule.

 THE RULES, in code, on every screen and in the database (migration 105):
   * An assessment documents; it never certifies. Its existence does not show that a system is lawful, safe, fair or
     compliant. Our own title and summary may not say so (blocking item + database trigger); the document's own
     conclusion is only quoted, with its source.
   * A risk or impact level is never inferred: only as the document states it, with the document as its source; a level
     copied from the Algorithm Register's extraction blocks publication until a person checks it in the document.
   * A planned or required assessment is not a completed one: no assessment date, level or conclusion before
     completion; every stated status has the source that states it.
   * The six contents (risks, affected groups, consultation, mitigation, human oversight, monitoring) are quoted with
     their source, or "not stated in the document". Never inferred; collectors never fill them.
   * Links to Algorithm Register entries are proposed (two signals) and confirmed by a person.
 The texts that the public will read are DRAFTS until the owner approves them (methodology.wording = 'draft').
```

### Inclusion criteria (verbatim from code)

Methodology rules served with the dataset (`methodology.rules`):

- `not_proof` — An impact assessment documents what an organisation examined. Its existence does not show that a system is lawful, safe, fair or compliant, and the registry never says so. Where a document reaches a conclusion, it is quoted with its source.
- `level_not_inferred` — A risk or impact level is shown only as the document states it, with the document as its source. It is never computed from questionnaire answers or inferred from other facts.
- `planned_not_completed` — A planned or required assessment is not a completed one. An assessment is shown as completed only where a source cited on the record states it; an assessment date, a level and a conclusion are shown only for completed assessments.
- `contents` — Risks assessed, affected groups, consultation, mitigation, human oversight and monitoring are quoted as the document states them, with their source, or marked "not stated in the document". They are never inferred. "Not stated" describes the document, not what the organisation did.
- `links` — Links to systems in the Algorithm Register are proposed by written rules that need two signals (for example the same organisation and the same document) and are shown only after a person confirms them.
- `selection` — Candidates come from free public sources only — algorithm registers that state assessments and open-government portals that publish them — selected by written rules, without AI. Every candidate is checked against its sources before it is published; nothing is published automatically.

Keyword rule for collected items (`keywords`; a registered source may override it in `obs_dataset_sources.keywords`): .

A collected item that matches the rule becomes a **candidate** only; a person decides inclusion (see §6).

### Out of scope, and what the dataset does not claim

- It is not a complete list of AI impact assessments. Most assessments are not published; many registers only say that one exists.
- A country or organisation with more records is not necessarily one that assesses more: it may publish more of its assessments, or publish them in the places we read.
- The registry describes documents. It does not evaluate their quality, and it does not verify that the measures they describe were taken.

## 2. Unit of observation

One row = one **assessment** (catalogue `record_unit`), stored as one row of `obs_records` (the shared columns) joined 1:1 to one row of `ia_assessments` (the dataset's own columns) on `id`. The id is permanent: it is derived from the record's origin key (`obs_records.key`) and never changes. Each record carries its own ordered list of sources and, where the dataset defines event types, dated events (§4).

## 3. Fields

"Required" means required for publication (the server checklist blocks publication while it is empty). "Conditional" rules are quoted from the code. "Public" = served by the public API and the exports; internal fields never are. The **type** is the field kind of the definition and, in brackets, the PostgreSQL column type. Enumerated fields are exported as their **label**, not their code (CSV/Excel); the API returns the code and `<field>_label`.

| Field | Label | Type | Required | Public | Values | Meaning (from code) |
|---|---|---|---|---|---|---|
| `title` | Title | text (text), max 300 chars | yes | yes |  | The organisation, the kind of assessment and the system, e.g. "Sample agency — algorithmic impact assessment of a triage tool". |
| `summary` | Summary | long text (text), max 6000 chars | yes | yes |  | In our own words: who assessed which system, under which framework, and what the document covers. Never "the system is safe/lawful/compliant". |
| `country` | Country | country code (text) | yes | yes |  | (schema note: ISO 3166-1 alpha-2, EU or INT) |
| `other_countries` | Other countries concerned | list of country codes (text[]) | no | yes |  |  |
| `jurisdiction` | Region or municipality | text (text), max 200 chars | no | yes |  | (schema note: free text or ISO 3166-2 where narrower than the country) |
| `date_key` | Main date | partial date (text) | no | yes |  | Set from the assessment date, else the publication date. (schema note: the record's main date (YYYY, YYYY-MM, YYYY-MM-DD)) |
| `assessment_type` | Kind of assessment | code (one value) (text) | yes | yes | see §3.1 `assessment_type` |  |
| `type_basis` | Kind: basis | code (one value) (text) | conditional | yes | see §3.1 `type_basis` |  |
| `legal_framework` | Legal framework | code (one value) (text) | yes | yes | see §3.1 `legal_framework` |  |
| `legal_framework_detail` | Legal framework (as the document names it) | text (text), max 500 chars | no | yes |  | (schema note: as the document names it, e.g. "Directive on Automated Decision-Making, s. 6.1") |
| `completion_status` | Completion | code (one value) (text) | yes | yes | see §3.1 `completion_status` | Only as a source states it. A planned or required assessment is not a completed one. |
| `completion_basis` | Completion: basis | code (one value) (text) | conditional | yes | see §3.1 `completion_basis` |  |
| `completion_source_url` | Completion: source | web address (text) | conditional | yes |  | (schema note: the source that states the status (planned, required, in progress, completed)) |
| `assessed_on` | Assessment date | partial date (text) | no | yes |  | Only for a completed assessment, as the document states it. (schema note: YYYY, YYYY-MM or YYYY-MM-DD: the date of the completed assessment as the document states it) |
| `published_on` | Publication date | partial date (text) | no | yes |  | (schema note: the date the document (or the dataset holding it) was published) |
| `authority_name` | Organisation responsible for the system | text (text), max 300 chars | yes | yes |  | (schema note: the organisation responsible for the system (deployer, public body), as the source names it) |
| `authority_entity_id` | Organisation (entity) | entity id (text) | no | yes |  | Link to the aipolicy entity register (role `authority`, entity types AUTH, INST, DEPT, ORG, CO); the name as the source gives it is in `authority_name`. |
| `author_name` | Author of the assessment | text (text), max 300 chars | no | yes |  | Only where the document names the unit or firm that wrote it. (schema note: who wrote the assessment, where the document says (a unit, a consultancy)) |
| `author_entity_id` | Author (entity) | entity id (text) | no | yes |  | Link to the aipolicy entity register (role `author`, entity types AUTH, INST, DEPT, ORG, CO); the name as the source gives it is in `author_name`. |
| `reviewer_name` | Independent reviewer | text (text), max 300 chars | no | yes |  | Only where a source names the reviewer (peer review, external audit). (schema note: an independent reviewer (peer review, external audit), only where a source names them) |
| `reviewer_entity_id` | Independent reviewer (entity) | entity id (text) | no | yes |  | Link to the aipolicy entity register (role `independent_reviewer`, entity types AUTH, INST, DEPT, ORG, CO); the name as the source gives it is in `reviewer_name`. |
| `reviewer_source_url` | Independent reviewer: source | web address (text) | conditional | yes |  |  |
| `ai_system_name` | System assessed (as named) | text (text), max 300 chars | no | yes |  | (schema note: the system assessed, as the document names it) |
| `ai_system_entity_id` | System assessed (entity) | entity id (text) | no | yes |  | Link to the aipolicy entity register (role `ai_system`, entity types SYS, MOD); the name as the source gives it is in `ai_system_name`. |
| `document_title` | Document title | text (text), max 600 chars | no | yes |  |  |
| `document_url` | Document address | web address (text) | conditional | yes |  | (schema note: the assessment document (or its published summary)) |
| `document_availability` | Public availability | code (one value) (text) | yes | yes | see §3.1 `document_availability` |  |
| `document_language` | Language of the document | text (text), max 12 chars | no | yes |  | Format (code or name) not defined in code (GAPS.md #3). |
| `risk_level_stated` | Risk or impact level (as stated) | text (text), max 200 chars | no | yes |  | Verbatim from the document. Never computed from answers or inferred. (schema note: verbatim, e.g. "Impact Level: 2"; never computed or inferred) |
| `risk_level_scheme` | Scale of the level | text (text), max 200 chars | no | yes |  | (schema note: the scale it belongs to, e.g. "Canada AIA impact levels I–IV") |
| `risk_level_source` | Level: source | web address (text) | conditional | yes |  |  |
| `risk_level_basis` | Level: basis | code (one value) (text) | conditional | yes | see §3.1 `risk_level_basis` |  |
| `conclusion_stated` | Conclusion (quoted from the document) | long text (text), max 4000 chars | no | yes |  | The document’s own words, in quotation. Not our assessment. (schema note: the document's own conclusion, quoted) Applies to records completed (as a source states). |
| `conclusion_source` | Conclusion: source | web address (text) | conditional | yes |  |  |
| `risks_status` | Risks assessed | code (one value) (text) | yes | yes | see §3.1 `risks_status` | Stated in the document (quote it) or not stated in the documents consulted. Never inferred. |
| `risks_text` | Risks assessed: text as published | long text (text), max 6000 chars | conditional | yes |  |  |
| `risks_source` | Risks assessed: source | web address (text) | conditional | yes |  |  |
| `affected_groups_status` | Affected groups | code (one value) (text) | yes | yes | see §3.1 `affected_groups_status` | Stated in the document (quote it) or not stated in the documents consulted. Never inferred. |
| `affected_groups_text` | Affected groups: text as published | long text (text), max 6000 chars | conditional | yes |  |  |
| `affected_groups_source` | Affected groups: source | web address (text) | conditional | yes |  |  |
| `consultation_status` | Consultation | code (one value) (text) | yes | yes | see §3.1 `consultation_status` | Stated in the document (quote it) or not stated in the documents consulted. Never inferred. |
| `consultation_text` | Consultation: text as published | long text (text), max 6000 chars | conditional | yes |  |  |
| `consultation_source` | Consultation: source | web address (text) | conditional | yes |  |  |
| `mitigation_status` | Mitigation measures | code (one value) (text) | yes | yes | see §3.1 `mitigation_status` | Stated in the document (quote it) or not stated in the documents consulted. Never inferred. |
| `mitigation_text` | Mitigation measures: text as published | long text (text), max 6000 chars | conditional | yes |  |  |
| `mitigation_source` | Mitigation measures: source | web address (text) | conditional | yes |  |  |
| `oversight_status` | Human oversight | code (one value) (text) | yes | yes | see §3.1 `oversight_status` | Stated in the document (quote it) or not stated in the documents consulted. Never inferred. |
| `oversight_text` | Human oversight: text as published | long text (text), max 6000 chars | conditional | yes |  |  |
| `oversight_source` | Human oversight: source | web address (text) | conditional | yes |  |  |
| `monitoring_status` | Monitoring | code (one value) (text) | yes | yes | see §3.1 `monitoring_status` | Stated in the document (quote it) or not stated in the documents consulted. Never inferred. |
| `monitoring_text` | Monitoring: text as published | long text (text), max 6000 chars | conditional | yes |  |  |
| `monitoring_source` | Monitoring: source | web address (text) | conditional | yes |  |  |
| `sector` | Sector | code (one value) (text) | yes | yes | see §3.1 `sector` |  |
| `status_as_of` | Status as of | partial date (text) | yes | yes |  | The date on which a source last confirmed the completion status and availability. |
| `selection_basis` | Selection rule (internal) | text (text), max 1000 chars | no | no (internal) |  | (schema note: internal: which rule created a candidate (register seed, collection)) |

Conditional requirements (code of the definition):

- `type_basis`: `(r) => !!r.assessment_type && r.assessment_type !== 'not_stated'`
- `completion_basis`: `(r) => !!r.completion_status && r.completion_status !== 'not_stated'`
- `completion_source_url`: `(r) => !!r.completion_status && r.completion_status !== 'not_stated'`
- `reviewer_source_url`: `(r) => !!r.reviewer_name`
- `document_url`: `(r) => ['published', 'summary_published'].includes(r.document_availability)`
- `risk_level_source`: `(r) => !!r.risk_level_stated`
- `risk_level_basis`: `(r) => !!r.risk_level_stated`
- `conclusion_source`: `(r) => !!r.conclusion_stated`
- `risks_text`: `r=>r[`${c.key}_status`]==="stated"`
- `risks_source`: `r=>r[`${c.key}_status`]==="stated"`
- `affected_groups_text`: `r=>r[`${c.key}_status`]==="stated"`
- `affected_groups_source`: `r=>r[`${c.key}_status`]==="stated"`
- `consultation_text`: `r=>r[`${c.key}_status`]==="stated"`
- `consultation_source`: `r=>r[`${c.key}_status`]==="stated"`
- `mitigation_text`: `r=>r[`${c.key}_status`]==="stated"`
- `mitigation_source`: `r=>r[`${c.key}_status`]==="stated"`
- `oversight_text`: `r=>r[`${c.key}_status`]==="stated"`
- `oversight_source`: `r=>r[`${c.key}_status`]==="stated"`
- `monitoring_text`: `r=>r[`${c.key}_status`]==="stated"`
- `monitoring_source`: `r=>r[`${c.key}_status`]==="stated"`

Columns added by every export (CSV, Excel, JSON) of the dataset (`api/src/modules/observatory/public.ts` `exportRows`): `id`, `title`, `summary`, `country`, `date` (= `date_key`, where public), `sources_count` (number of sources), `official_source_url` (the first source whose type is an official type, §4), `licence` (licence of aipolicy's work), `source_licence` (licence of the source content, from the source registry), `published_at` (date first published), `updated_at` (date of the last public update), `url` (record page). A column with too few filled values in published records is left out of downloads by the completeness rule (`modules/publishing/field-visibility.ts`).

### 3.1 Allowed values

**`assessment_type`** — Kind of assessment

| Code | Label | Definition |
|---|---|---|
| `algorithmic_impact` | Algorithmic or AI impact assessment | An assessment of the impacts of an automated decision system or AI system, such as the Canadian Algorithmic Impact Assessment or a US federal AI impact assessment. |
| `fundamental_rights` | Fundamental-rights impact assessment | An assessment of the impact of an AI system on fundamental or human rights, such as a FRIA under Article 27 of the EU AI Act or a Dutch IAMA. |
| `dpia` | Data protection impact assessment (DPIA) | An assessment of the risks of processing personal data (for example Article 35 GDPR) for a process that uses an AI or algorithmic system. |
| `privacy_impact` | Privacy impact assessment (PIA) | A privacy impact assessment of a system that includes an AI or algorithmic component (for example under section 208 of the US E-Government Act). |
| `equality` | Equality impact assessment | An assessment of effects on equality and non-discrimination, such as a UK public sector equality duty analysis. |
| `human_rights` | Human-rights impact assessment |  |
| `ethics` | Ethics assessment | An assessment against an ethics framework or checklist (for example DEDA or a data ethics framework). |
| `risk_assessment` | Public-sector AI risk assessment |  |
| `conformity` | Conformity assessment documentation | Documentation of a conformity assessment. It records a procedure; it is not a finding that the system is safe or lawful. |
| `independent_audit` | Independent audit |  |
| `accountability_report` | Accountability report |  |
| `other` | Other assessment |  |
| `not_stated` | Kind not stated in the sources |  |

**`type_basis`** — Kind: basis

| Code | Label | Definition |
|---|---|---|
| `stated_by_source` | Stated by the source |  |
| `keyword_rule` | Keyword rule (not confirmed by a person) | Assigned by a written keyword rule on the source text; a person has not confirmed it. |
| `person` | Classified by a person |  |

**`legal_framework`** — Legal framework

| Code | Label | Definition |
|---|---|---|
| `eu_ai_act_art27` | EU AI Act, Article 27 (fundamental-rights impact assessment) |  |
| `eu_ai_act_conformity` | EU AI Act, conformity assessment (Article 43) |  |
| `gdpr_art35` | GDPR, Article 35 (DPIA) |  |
| `uk_gdpr_art35` | UK GDPR, Article 35 (DPIA) |  |
| `ca_directive_adm` | Canada, Directive on Automated Decision-Making |  |
| `us_omb_ai_memo` | United States, OMB memorandum on federal AI use (AI impact assessment) |  |
| `us_e_government_act_208` | United States, E-Government Act, section 208 (privacy impact assessment) |  |
| `uk_equality_duty` | United Kingdom, public sector equality duty |  |
| `national_guidance` | National guidance or framework (not a legal duty) |  |
| `other` | Other |  |
| `none_stated` | No legal framework stated |  |

**`completion_status`** — Completion

| Code | Label | Definition |
|---|---|---|
| `planned` | Planned | The source says the assessment will be carried out. A planned assessment is not a completed one. |
| `required` | Required | A rule requires the assessment. A required assessment is not a completed one. |
| `in_progress` | In progress | The source says the assessment is being carried out. It is not completed. |
| `completed` | Completed (as stated by a source) | A source cited on the record states that the assessment was completed. This does not show that the system is lawful, safe or fair. |
| `not_stated` | Completion not stated in the sources | The sources do not say whether the assessment was completed. |

**`completion_basis`** — Completion: basis

| Code | Label | Definition |
|---|---|---|
| `stated_by_source` | Stated by the source |  |
| `person` | Checked by a person in the document |  |

**`document_availability`** — Public availability

| Code | Label | Definition |
|---|---|---|
| `published` | Document published | The assessment document, or its results, is published at the address given. |
| `summary_published` | Summary published | Only a summary of the assessment is published. |
| `referenced_not_published` | Referred to, not published | A source refers to the assessment, but the document is not published. |
| `on_request` | Available on request | The organisation says the document can be requested; it is not published. |
| `not_published` | Not published | The organisation says the document is not published. |
| `not_stated` | Availability not stated | The sources do not say whether the document is available. |

**`risk_level_basis`** — Level: basis

| Code | Label | Definition |
|---|---|---|
| `checked_in_document` | As stated in the document (checked in the document) | Compared word for word with the document: by a person, or by the independent source check of 24 Nov 2026 (records published by the owner’s decision). |
| `register_extract` | Copied from the Algorithm Register’s extraction (not yet checked) | The Algorithm Register read the level from the document by a written rule. A person checks it in the document before publication. |

**`risks_status`** — Risks assessed

| Code | Label | Definition |
|---|---|---|
| `stated` | Stated in the document | The document addresses this; its text is quoted as published, with its source. |
| `not_stated` | Not stated in the document | The documents consulted do not address this. This does not mean the organisation did not consider it. |

**`affected_groups_status`** — Affected groups

| Code | Label | Definition |
|---|---|---|
| `stated` | Stated in the document | The document addresses this; its text is quoted as published, with its source. |
| `not_stated` | Not stated in the document | The documents consulted do not address this. This does not mean the organisation did not consider it. |

**`consultation_status`** — Consultation

| Code | Label | Definition |
|---|---|---|
| `stated` | Stated in the document | The document addresses this; its text is quoted as published, with its source. |
| `not_stated` | Not stated in the document | The documents consulted do not address this. This does not mean the organisation did not consider it. |

**`mitigation_status`** — Mitigation measures

| Code | Label | Definition |
|---|---|---|
| `stated` | Stated in the document | The document addresses this; its text is quoted as published, with its source. |
| `not_stated` | Not stated in the document | The documents consulted do not address this. This does not mean the organisation did not consider it. |

**`oversight_status`** — Human oversight

| Code | Label | Definition |
|---|---|---|
| `stated` | Stated in the document | The document addresses this; its text is quoted as published, with its source. |
| `not_stated` | Not stated in the document | The documents consulted do not address this. This does not mean the organisation did not consider it. |

**`monitoring_status`** — Monitoring

| Code | Label | Definition |
|---|---|---|
| `stated` | Stated in the document | The document addresses this; its text is quoted as published, with its source. |
| `not_stated` | Not stated in the document | The documents consulted do not address this. This does not mean the organisation did not consider it. |

**`sector`** — Sector

| Code | Label | Definition |
|---|---|---|
| `health` | Health |  |
| `welfare` | Welfare and social services |  |
| `employment` | Employment |  |
| `education` | Education |  |
| `migration` | Migration and borders |  |
| `policing_justice` | Policing and justice |  |
| `finance` | Public finance |  |
| `tax` | Tax and customs |  |
| `insurance` | Insurance |  |
| `housing` | Housing |  |
| `public_administration` | Public administration |  |
| `transport` | Transport |  |
| `defence` | Defence |  |
| `research` | Research |  |
| `other` | Other |  |
| `not_stated` | Not stated |  |

### 3.2 Date fields: precision and basis

Every date field of this dataset is stored as **text** holding a partial date: `YYYY`, `YYYY-MM` or `YYYY-MM-DD` (checked as a real calendar date on save). **Precision is the length of the value** (year, month or day); there is no separate precision column. A date is entered with the precision its source gives, never completed.

| Field | Label | What the date is (from code) | Basis recorded in |
|---|---|---|---|
| `date_key` | Main date | Set from the assessment date, else the publication date. | not stored |
| `assessed_on` | Assessment date | Only for a completed assessment, as the document states it. | not stored |
| `published_on` | Publication date | the date the document (or the dataset holding it) was published | not stored |
| `status_as_of` | Status as of | The date on which a source last confirmed the completion status and availability. | not stored |

How the main date `date_key` and other derived values are set (applied before every write; `normalise` in the definition):

```ts
function normalise(r: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  if (r.assessed_on || r.published_on) out.date_key = r.assessed_on ?? r.published_on;
  if (!r.completion_status) out.completion_status = 'not_stated';
  if (!r.document_availability) out.document_availability = 'not_stated';
  return out;
}
```

## 4. Sources, events and links of a record

Each record has an ordered list of sources (`obs_sources`; columns in [COMMON.md §3](COMMON.md#3-sources-of-a-record-obs_sources)). The **source type** uses this dataset's vocabulary:

| Code | Label | Definition |
|---|---|---|
| `assessment_document` | Assessment document (or its published results) |  |
| `assessment_summary` | Published summary of the assessment |  |
| `official_register` | Official register or open-data record (algorithm register, open-government portal) |  |
| `authority_publication` | Publication of the organisation |  |
| `regulator_publication` | Publication of a regulator or data-protection authority |  |
| `peer_review` | Peer review or independent review |  |
| `audit_report` | Audit report |  |
| `legal_text` | Law, regulation or directive |  |
| `press` | Press |  |
| `research` | Research |  |
| `other` | Other |  |

Official source types (at least one source of these types is required to publish): `assessment_document`, `assessment_summary`, `official_register`, `authority_publication`, `regulator_publication`, `peer_review`, `audit_report`, `legal_text`.

Dated events (`obs_events`) use these event types:

| Code | Label | Definition |
|---|---|---|
| `required` | Assessment required |  |
| `started` | Assessment started |  |
| `completed` | Assessment completed |  |
| `reviewed` | Independent review |  |
| `published` | Document published |  |
| `updated` | Assessment updated |  |
| `withdrawn` | Document withdrawn |  |
| `other` | Other step |  |

Links to records of other datasets (`obs_links`) are proposed by a rule or a person and shown only once a person has confirmed them (COMMON.md §5).

## 5. Status vocabulary

Editorial state of every record (shared; COMMON.md §2): `candidate`, `in_review`, `published`, `unpublished`, `rejected`, `archived`. Only `published` records are public.

The dataset's own status field is **`completion_status`** (Completion): a change of it is listed publicly as "status changed". Its values are in §3.1.

## 6. Verification and approval

Shared rule (COMMON.md §6): nothing is public unless it was approved and published under a recorded approval basis; collectors, seed steps and AI create candidates only. The server computes a checklist before approval; **blocking** items stop publication, **warnings** do not.

Shared checklist items (`modules/observatory/store.ts` `checklist`): `required` (every required field filled — blocking), `source` (at least one source — blocking), `official_source` (at least one official source, §4 — blocking), `reachable` (a source known to open — warning), `summary` (15–160 words — warning), `title` (at most 140 characters — warning), plus a short-quotation check for every field with a quotation limit.

Checklist items of this dataset (from the definition; texts as the admin shows them, passing / failing where both exist):

| Check | Kind | Text |
|---|---|---|
| `not_certification` | blocking | The title and summary do not present the assessment as proof that the system is lawful, safe or fair / An assessment is not proof: the title or summary says the system is lawful, compliant, safe or fair |
| `planned_not_completed` | blocking | No results recorded for an assessment that is not stated as completed / A planned or required assessment is not a completed one: an assessment date, a level or a conclusion is recorded without a source stating completion |
| `status_source` | blocking | The status has its source / No assessment document, summary, register entry or official publication is marked as establishing the status |
| `completion_source` | blocking | Completion not stated (shown as such) / The completion status has its source / The completion status needs a source, cited on the record, that states it |
| `risk_level` | blocking | No level recorded (none is ever inferred) / The level was copied from the Algorithm Register’s extraction: check it in the document / The level is as stated in the document, with its source / The level needs the document as a source cited on the record |
| `conclusion_source` | blocking | No conclusion quoted / The conclusion is quoted with its source / A quoted conclusion needs its source, cited on the record |
| `document_source` | blocking | No document address recorded / The document is among the sources / The document address must be one of the record’s sources |
| `reviewer_rule` | blocking | No independent reviewer recorded / The independent reviewer has its source / An independent reviewer needs a source, cited on the record, that names them |
| `type_rule` | warning | The kind of assessment was assigned by a keyword rule |
| `planned_wording` | warning | The record says "completed" but the title or summary speaks of a planned or ongoing assessment |
| `done_wording` | warning | The summary says the assessment was carried out, but the completion status does not say so |
| `notes` | note | Shown publicly with the notes: "An assessment documents what an organisation examined; it does not show that the system is lawful, safe or fair."… |

Rules enforced by the database on `ia_assessments` (CHECK constraints, verbatim):

- `ia_assessments_affected_groups_status_check`: `CHECK ((affected_groups_status = ANY (ARRAY['stated'::text, 'not_stated'::text])))`
- `ia_assessments_assessment_type_check`: `CHECK ((assessment_type = ANY (ARRAY['algorithmic_impact'::text, 'fundamental_rights'::text, 'dpia'::text, 'privacy_impact'::text, 'equality'::text, 'human_rights'::text, 'ethics'::text, 'risk_assessment'::text, 'conformity'::text, 'independent_audit'::text, 'accountability_report'::text, 'other'::text, 'not_stated'::text])))`
- `ia_assessments_completion_basis_check`: `CHECK ((completion_basis = ANY (ARRAY['stated_by_source'::text, 'person'::text])))`
- `ia_assessments_completion_status_check`: `CHECK ((completion_status = ANY (ARRAY['planned'::text, 'required'::text, 'in_progress'::text, 'completed'::text, 'not_stated'::text])))`
- `ia_assessments_consultation_status_check`: `CHECK ((consultation_status = ANY (ARRAY['stated'::text, 'not_stated'::text])))`
- `ia_assessments_document_availability_check`: `CHECK ((document_availability = ANY (ARRAY['published'::text, 'summary_published'::text, 'referenced_not_published'::text, 'on_request'::text, 'not_published'::text, 'not_stated'::text])))`
- `ia_assessments_legal_framework_check`: `CHECK ((legal_framework = ANY (ARRAY['eu_ai_act_art27'::text, 'eu_ai_act_conformity'::text, 'gdpr_art35'::text, 'uk_gdpr_art35'::text, 'ca_directive_adm'::text, 'us_omb_ai_memo'::text, 'us_e_government_act_208'::text, 'uk_equality_duty'::text, 'national_guidance'::text, 'other'::text, 'none_stated'::text])))`
- `ia_assessments_mitigation_status_check`: `CHECK ((mitigation_status = ANY (ARRAY['stated'::text, 'not_stated'::text])))`
- `ia_assessments_monitoring_status_check`: `CHECK ((monitoring_status = ANY (ARRAY['stated'::text, 'not_stated'::text])))`
- `ia_assessments_oversight_status_check`: `CHECK ((oversight_status = ANY (ARRAY['stated'::text, 'not_stated'::text])))`
- `ia_assessments_risk_level_basis_check`: `CHECK ((risk_level_basis = ANY (ARRAY['checked_in_document'::text, 'register_extract'::text])))`
- `ia_assessments_risks_status_check`: `CHECK ((risks_status = ANY (ARRAY['stated'::text, 'not_stated'::text])))`
- `ia_assessments_sector_check`: `CHECK ((sector = ANY (ARRAY['health'::text, 'welfare'::text, 'employment'::text, 'education'::text, 'migration'::text, 'policing_justice'::text, 'finance'::text, 'tax'::text, 'insurance'::text, 'housing'::text, 'public_administration'::text, 'transport'::text, 'defence'::text, 'research'::text, 'other'::text, 'not_stated'::text])))`
- `ia_assessments_type_basis_check`: `CHECK ((type_basis = ANY (ARRAY['stated_by_source'::text, 'keyword_rule'::text, 'person'::text])))`
- `ia_conclusion_quoted_with_source`: `CHECK (((conclusion_stated IS NULL) = (conclusion_source IS NULL)))`
- `ia_contents_never_inferred`: `CHECK (((((risks_status IS DISTINCT FROM 'stated'::text) AND (risks_text IS NULL)) OR ((risks_status = 'stated'::text) AND (risks_text IS NOT NULL) AND (risks_source IS NOT NULL))) AND (((affected_groups_status IS DISTINCT FROM 'stated'::text) AND (affected_groups_text IS NULL)) OR ((affected_groups_status = 'stated'::text) AND (affected_groups_text IS NOT NULL) AND (affected_groups_source IS NOT NULL))) AND (((consultation_status IS DISTINCT FROM 'stated'::text) AND (consultation_text IS NULL)) OR ((consultation_status = 'stated'::text) AND (consultation_text IS NOT NULL) AND (consultation_source IS NOT NULL))) AND (((mitigation_status IS DISTINCT FROM 'stated'::text) AND (mitigation_text IS NULL)) OR ((mitigation_status = 'stated'::text) AND (mitigation_text IS NOT NULL) AND (mitigation_source IS NOT NULL))) AND (((oversight_status IS DISTINCT FROM 'stated'::text) AND (oversight_text IS NULL)) OR ((oversight_status = 'stated'::text) AND (oversight_text IS NOT NULL) AND (oversight_source IS NOT NULL))) AND (((monitoring_status IS DISTINCT FROM 'stated'::text) AND (monitoring_text IS NULL)) OR ((monitoring_status = 'stated'::text) AND (monitoring_text IS NOT NULL) AND (monitoring_source IS NOT NULL)))))`
- `ia_document_with_address`: `CHECK (((document_availability = ANY (ARRAY['published'::text, 'summary_published'::text])) = (document_url IS NOT NULL)))`
- `ia_planned_is_not_completed`: `CHECK (((completion_status = 'completed'::text) OR ((assessed_on IS NULL) AND (risk_level_stated IS NULL) AND (conclusion_stated IS NULL))))`
- `ia_reviewer_has_its_source`: `CHECK ((((reviewer_name IS NULL) AND (reviewer_entity_id IS NULL)) OR (reviewer_source_url IS NOT NULL)))`
- `ia_risk_level_never_inferred`: `CHECK ((((risk_level_stated IS NULL) AND (risk_level_scheme IS NULL) AND (risk_level_source IS NULL) AND (risk_level_basis IS NULL)) OR ((risk_level_stated IS NOT NULL) AND (risk_level_source IS NOT NULL) AND (risk_level_basis IS NOT NULL))))`
- `ia_status_has_its_source`: `CHECK (((completion_status = 'not_stated'::text) OR (completion_source_url IS NOT NULL)))`

**Initial collection.** The records of the initial collection were published on 24 Nov 2026 by the owner's decision "Publish the initial collections after checking" (`docs/architecture/DECISIONS.md`, 24 Nov 2026), after an independent source check of every waiting record: 192 records published, 81 held for a person. They carry the approval basis `owner_decision` and the human-review dimension "bulk-published, not individually reviewed"; they are not labelled as individually reviewed by a person. Records added by later monthly runs are approved by a person (the run is `gated`).

Every published record also carries eight separate verification dimensions and a derived evidence class (COMMON.md §7). They are never combined into a score.

## 7. Update frequency and upkeep

| Setting (Target Registry) | Value |
|---|---|
| Kind | database |
| How items arrive | collector jobs `impact_assessment_collect_source` worked by the monthly-run step `impact-assessments-collect` |
| Default frequency | monthly |
| Monthly run can be started (`run`) | yes |
| Run items wait for the owner's approval of the run (`gated`) | yes |
| Stale after (frequency + grace) | 10 days of grace |
| Minimum precision of a verification campaign | 0.95 |
| First release still open (`firstReleaseOpen`, seed value) | no |
| Catalogue update frequency (`ds_datasets.update_frequency`) | monthly |
| A published record is "outdated" when its last check is older than | 365 days (`staleAfterDays`) |

## 8. Licence

aipolicy's own work in this dataset is licensed **Creative Commons Attribution 4.0 International (CC-BY-4.0)**, https://creativecommons.org/licenses/by/4.0/. Catalogue wording: "aipolicy's own work in this registry (summaries, classifications, structure and codebook) is available under CC BY 4.0 — reuse with credit to aipolicy. Assessment documents remain their publishers' and keep their own terms; see Sources."

Third-party text (quotations, source titles, abstracts, the source's own words) stays under its own terms and is quoted, not relicensed. Each export row states the source licence in `source_licence`.

## 9. Known limitations and coverage

- It is not a complete list of AI impact assessments. Most assessments are not published; many registers only say that one exists.
- A country or organisation with more records is not necessarily one that assesses more: it may publish more of its assessments, or publish them in the places we read.
- The registry describes documents. It does not evaluate their quality, and it does not verify that the measures they describe were taken.
- The existence of an assessment does not mean a system is safe, fair or compliant; the registry documents, it never certifies.

Open findings of the record-contract report (`docs/architecture/RECORD-CONTRACT-STATUS.md`, 1 Dec 2026, warn mode):

- ia_assessments.assessed_on: missing assessed_on_precision, assessed_on_basis
- ia_assessments.published_on: missing published_on_precision, published_on_basis
- ia_assessments: no BEFORE DELETE guard
- ia_assessments.type_basis: text, not aip_date_basis
- ia_assessments.completion_basis: text, not aip_date_basis
- ia_assessments.risk_level_basis: text, not aip_date_basis
- ia_assessments: history written by application code, not by a shared trigger
- obs_records.date_key: missing date_key_precision, date_key_basis
- impact-assessments: 192 published record(s) without a quoted source

## 10. Citation

Template (`ds_datasets.citation`; `{edition}` is "version …, data as of …" or "data as of …", `{accessed}` the day of access):

> aipolicy ({year}). AI Impact Assessment Registry, {edition}. A Swiss-based research project. https://aipolicy.ai/impact-assessments/ (accessed {accessed}).

Example: aipolicy (2026). AI Impact Assessment Registry, data as of 2026-12-01. A Swiss-based research project. https://aipolicy.ai/impact-assessments/ (accessed 2026-12-01).

Cite this codebook as: aipolicy (2026). AI Impact Assessment Registry — codebook, version 1.0.0. docs/codebooks/impact-assessments.md.

## 11. Trackers that read this dataset

No observatory tracker reads this dataset directly.

## 12. Version and changelog

| Version | Date | Change |
|---|---|---|
| 1.0.0 | 2026-12-01 | First published codebook, written from the definition, the migrations and the Target Registry as they stand on this date. |

A change of a field, a vocabulary or a rule in the code is a new codebook version (minor for additions, major for a change of meaning). Data-model history — migrations that create or change this dataset's tables:

- `105_impact_assessments.sql` — M3.9: AI Impact Assessment Registry (brief §4.5; data-architecture.md §10.2 row 5; docs/IMPACT-ASSESSMENTS.md).
- `286_ke_records.sql` — aipolicy 2.0, Phase 2, WP2.1 — the common record layer of the Knowledge Engine (docs/KNOWLEDGE-ENGINE.md §2;
- `290_observatory_records.sql` — aipolicy 2.0, Phase 3, WP3.1 — the two record types the six intelligence observatories need that no database holds
- `362_record_contract_warn.sql` — The record contract, WARN MODE (technical backbone review of 1 Dec 2026, §1 "Record contract" and §7 item 11: start in
