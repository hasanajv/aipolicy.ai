# AI Accountability & Remedy Database — codebook

**Codebook version 1.0.0** · written 2026-12-01 from the code · dataset id `accountability` · record id `AM-` followed by 8–12 hexadecimal characters · public API `/v1/accountability` · catalogue status `in_development`, listed in the public catalogue · public wording of the rules: **APPROVED**.

Machine-readable data dictionary: [`json/accountability.json`](json/accountability.json). Shared conventions (record states, sources, verification, dates, licence): [COMMON.md](COMMON.md).

Sources of truth: `api/src/modules/datasets/accountability/definition.ts` (fields, vocabularies, checks), `api/src/modules/targets/registry.ts` (upkeep), the migrations listed in §12 (column types and database rules), and the catalogue row in `ds_datasets`.

## 1. Purpose and scope

Rights to explanation and human review, complaint routes and remedies for automated decisions, each with its legal basis and source. A living database, updated monthly.

Coverage, as the catalogue states it: A living database: it is updated every month, and new records are added only after they have been checked against their sources. It is not a complete list.

Under the dividing rule (owner decision of 1 Dec 2026, `docs/architecture/DECISIONS.md`), this dataset is a **database** — "the record of how AI is governed". Anything that is a legal or official governance instrument lives in a database, once; an observatory may show it only as a view that links back.

### Rules stated in the definition file (verbatim code comment)

```text
AI Accountability & Remedy Observatory (brief §4.9; M3.21; docs/ACCOUNTABILITY-REMEDY.md) — the sixth observatory on the
 shared scaffold (src/modules/observatory). This file is configuration: vocabularies, fields, the dataset's own checklist
 items and the values that follow by rule.

 THE RULES, in code, on every screen and in the database (migration 140):
   * A mechanism that exists in law is not evidence that it is available or effective in practice. The legal basis
     (formal right) and the practical availability (documented procedure, observed in use) are separate fields, each with
     its own source; the practical source is never the legal text.
   * Eligibility, procedure, time limits, costs, human review, appeal, remedies, languages and accessibility only as a
     source states them (quoted, with the source) or "not stated" — never inferred.
   * Evidence of use (case numbers, decisions, complaints) only with its source and the period it covers.
   * Never legal advice: our own words never address the reader or say what a person is entitled to or should do
     (blocking item + database trigger); every public page carries a standing note that points to the official body.
   * Links to Law & Standards records (legal basis), Enforcement records and Incident Map cases are proposed (two
     signals) and confirmed by a person.
 The public texts are approved (owner's instruction of 18 Nov 2026, evening) and the pages listed (migration 141). Exports carry
 texts quoted from institution pages and reports only as short quotations (EXPORT_QUOTE); since 23 Nov 2026 those texts are
 short quotations at entry as well unless their source is openly licensed (quoteLimit; migration 142).
```

### Inclusion criteria (verbatim from code)

Methodology rules served with the dataset (`methodology.rules`):

- `law_not_practice` — A mechanism that exists in law is not evidence that it is available or effective in practice. Every record keeps the legal basis (the formal right) and the practical availability (a procedure documented by the institution, or evidence of use) apart, each with its own source. The source of the practical availability is never the legal text itself.
- `as_stated` — Who may use a mechanism, the procedure, time limits, costs, human review, appeal rights, possible outcomes, languages and accessibility are shown only as a source states them, quoted with that source, or marked "not stated". They are never inferred.
- `use` — Evidence of use — numbers of complaints, requests or decisions — is shown only with its source and the period it covers.
- `not_advice` — The observatory describes mechanisms; it is not legal advice. It never says what any person is entitled to or should do. For a specific situation, the official body named on the record is the place to ask.
- `legal_basis` — A legal basis is quoted from the official text, with its provision and address, or recorded as named by a source and not yet quoted. A record of the Law & Standards Database is never the legal basis itself.
- `links` — Links to Law & Standards records, Enforcement records and Incident Map cases are proposed by written rules that need two signals (for example the same institution and a document on its official site) and are shown only after a person confirms them.
- `selection` — Candidates come from free public sources only — the official texts of laws, the complaint and guidance pages of data protection authorities, ombuds institutions and equality bodies, and laws already described in the Law & Standards Database — selected by written rules, without AI. Every candidate is checked against its sources before it is published; nothing is published automatically.

Keyword rule for collected items (`keywords`; a registered source may override it in `obs_dataset_sources.keywords`): "complaint", "complain", "appeal", "redress", "remedy", "explanation", "human review", "ombudsman", "contest", "object".

A collected item that matches the rule becomes a **candidate** only; a person decides inclusion (see §6).

### Out of scope, and what the dataset does not claim

- It is not a complete list of accountability mechanisms. It starts with a small number of jurisdictions and institutions.
- A country with more records does not necessarily offer more or better remedies: it may publish more, or publish in the places and languages we read.
- The observatory does not test whether a mechanism works, how long it takes or whether it succeeds. It shows what the sources state, with their dates.

## 2. Unit of observation

One row = one **mechanism** (catalogue `record_unit`), stored as one row of `obs_records` (the shared columns) joined 1:1 to one row of `acc_mechanisms` (the dataset's own columns) on `id`. The id is permanent: it is derived from the record's origin key (`obs_records.key`) and never changes. Each record carries its own ordered list of sources and, where the dataset defines event types, dated events (§4).

## 3. Fields

"Required" means required for publication (the server checklist blocks publication while it is empty). "Conditional" rules are quoted from the code. "Public" = served by the public API and the exports; internal fields never are. The **type** is the field kind of the definition and, in brackets, the PostgreSQL column type. Enumerated fields are exported as their **label**, not their code (CSV/Excel); the API returns the code and `<field>_label`.

| Field | Label | Type | Required | Public | Values | Meaning (from code) |
|---|---|---|---|---|---|---|
| `title` | Title | text (text), max 300 chars | yes | yes |  | The institution or law, and the mechanism, e.g. "Sample authority — complaint route (sample)". Never addresses the reader. |
| `summary` | Summary | long text (text), max 6000 chars | yes | yes |  | In our own words: what the mechanism is, who handles it and what the sources state. Never "you can/should …", never what a person is entitled to, never that it works or is available in practice unless a source with its date shows it. |
| `country` | Country or jurisdiction | country code (text) | yes | yes |  | The country (EU for an EU instrument, INT for a treaty). (schema note: ISO 3166-1 alpha-2, EU or INT) |
| `other_countries` | Other countries concerned | list of country codes (text[]) | no | yes |  |  |
| `jurisdiction` | Region or municipality | text (text), max 200 chars | no | yes |  | (schema note: free text or ISO 3166-2 where narrower than the country) |
| `date_key` | Main date | partial date (text) | no | no (internal) |  | The date of the instrument or mechanism, when a source gives it. Never the day the entry was checked. (schema note: the record's main date (YYYY, YYYY-MM, YYYY-MM-DD)) |
| `mechanism_type` | Kind of mechanism | code (one value) (text) | yes | yes | see §3.1 `mechanism_type` |  |
| `type_basis` | Kind: basis | code (one value) (text) | conditional | yes | see §3.1 `type_basis` |  |
| `other_types` | Other kinds | list of text values (text[]) | no | yes |  | Codes from the list: right_to_explanation, human_review, contest_or_object, information_notice, access_to_information, transparency_obligation, administrative_complaint, administrative_appeal, judicial_remedy, ombuds_complaint, equality_body_complaint, compensation, public_reporting, opt_out. |
| `institution_status` | Institution | code (one value) (text) | yes | yes | see §3.1 `institution_status` |  |
| `institution_name` | Institution (as a source names it) | text (text), max 300 chars | conditional | yes |  |  |
| `institution_entity_id` | Institution (entity) | entity id (text) | no | yes |  | Link to the aipolicy entity register (role `institution`, entity types AUTH, INST, DEPT, ORG); the name as the source gives it is in `institution_name`. |
| `institution_kind` | Kind of institution | code (one value) (text) | yes | yes | see §3.1 `institution_kind` |  |
| `institution_source` | Institution: source | web address (text) | conditional | yes |  |  |
| `legal_basis_status` | Legal basis | code (one value) (text) | yes | yes | see §3.1 `legal_basis_status` | A right in law is the FORMAL side only. It is never evidence that the mechanism is available in practice. |
| `legal_basis_instrument` | Law or instrument (as the source names it) | text (text), max 400 chars | conditional | yes |  | (schema note: the law or instrument, as the source names it) |
| `legal_basis_provision` | Provision (article, section) | text (text), max 200 chars | conditional | yes |  | (schema note: article, section, paragraph) |
| `legal_basis_text` | Provision: text as published | long text (text), max 6000 chars | conditional | yes |  | (schema note: the provision quoted from the official text) |
| `legal_basis_source` | Legal basis: source (official text) | web address (text) | conditional | yes |  | (schema note: the official text (or the source that names it)) |
| `formal_status` | Status of the legal basis | code (one value) (text) | yes | yes | see §3.1 `formal_status` |  |
| `formal_status_source` | Status: source | web address (text) | conditional | yes |  |  |
| `practical_status` | Practical availability | code (one value) (text) | yes | yes | see §3.1 `practical_status` | Its own source, never the legal text: an official page that documents the procedure, or evidence of use with its period. |
| `practical_text` | Practical availability: as the source states it | long text (text), max 3000 chars | no | yes |  | (schema note: what that source states, quoted) Quoted text: at most 300 characters when the licence of the source in `practical_source` is not an open reuse licence. Exports carry at most 300 characters of it (a short quotation). |
| `practical_source` | Practical availability: source | web address (text) | conditional | yes |  |  |
| `practical_checked_on` | Practical availability: checked on | partial date (text) | conditional | yes |  | (schema note: YYYY-MM-DD: when a person (or the address check) last saw it) |
| `guidance_url` | Official guidance or complaint page | web address (text) | conditional | yes |  | (schema note: the official page or guidance that documents the procedure) |
| `guidance_language` | Language of the guidance | text (text), max 12 chars | no | yes |  | Format (code or name) not defined in code (GAPS.md #3). |
| `sector_scope` | Sectors | code (one value) (text) | yes | yes | see §3.1 `sector_scope` |  |
| `sectors` | Sectors (codes) | list of text values (text[]) | no | yes |  | Codes: health, welfare, employment, education, migration, policing_justice, finance, tax, insurance, housing, public_administration, transport, online_platforms, other. |
| `sector_source` | Sectors: source | web address (text) | conditional | yes |  |  |
| `eligibility_status` | Who may use it (eligible persons) | code (one value) (text) | yes | yes | see §3.1 `eligibility_status` | Stated by the source (quote it) or not stated in the sources consulted. Never inferred. |
| `eligibility_text` | Who may use it (eligible persons): text as published | long text (text), max 4000 chars | conditional | yes |  | Quoted text: at most 300 characters when the licence of the source in `eligibility_source` is not an open reuse licence. Exports carry at most 300 characters of it (a short quotation). |
| `eligibility_source` | Who may use it (eligible persons): source | web address (text) | conditional | yes |  |  |
| `procedure_status` | Procedure | code (one value) (text) | yes | yes | see §3.1 `procedure_status` | Stated by the source (quote it) or not stated in the sources consulted. Never inferred. |
| `procedure_text` | Procedure: text as published | long text (text), max 4000 chars | conditional | yes |  | Quoted text: at most 300 characters when the licence of the source in `procedure_source` is not an open reuse licence. Exports carry at most 300 characters of it (a short quotation). |
| `procedure_source` | Procedure: source | web address (text) | conditional | yes |  |  |
| `time_limits_status` | Time limits | code (one value) (text) | yes | yes | see §3.1 `time_limits_status` | Stated by the source (quote it) or not stated in the sources consulted. Never inferred. |
| `time_limits_text` | Time limits: text as published | long text (text), max 4000 chars | conditional | yes |  | Quoted text: at most 300 characters when the licence of the source in `time_limits_source` is not an open reuse licence. Exports carry at most 300 characters of it (a short quotation). |
| `time_limits_source` | Time limits: source | web address (text) | conditional | yes |  |  |
| `costs_status` | Costs | code (one value) (text) | yes | yes | see §3.1 `costs_status` | Stated by the source (quote it) or not stated in the sources consulted. Never inferred. |
| `costs_text` | Costs: text as published | long text (text), max 4000 chars | conditional | yes |  | Quoted text: at most 300 characters when the licence of the source in `costs_source` is not an open reuse licence. Exports carry at most 300 characters of it (a short quotation). |
| `costs_source` | Costs: source | web address (text) | conditional | yes |  |  |
| `human_review_status` | Human review | code (one value) (text) | yes | yes | see §3.1 `human_review_status` | Stated by the source (quote it) or not stated in the sources consulted. Never inferred. |
| `human_review_text` | Human review: text as published | long text (text), max 4000 chars | conditional | yes |  | Quoted text: at most 300 characters when the licence of the source in `human_review_source` is not an open reuse licence. Exports carry at most 300 characters of it (a short quotation). |
| `human_review_source` | Human review: source | web address (text) | conditional | yes |  |  |
| `appeal_status` | Appeal rights | code (one value) (text) | yes | yes | see §3.1 `appeal_status` | Stated by the source (quote it) or not stated in the sources consulted. Never inferred. |
| `appeal_text` | Appeal rights: text as published | long text (text), max 4000 chars | conditional | yes |  | Quoted text: at most 300 characters when the licence of the source in `appeal_source` is not an open reuse licence. Exports carry at most 300 characters of it (a short quotation). |
| `appeal_source` | Appeal rights: source | web address (text) | conditional | yes |  |  |
| `remedies_status` | Remedies and possible outcomes | code (one value) (text) | yes | yes | see §3.1 `remedies_status` | Stated by the source (quote it) or not stated in the sources consulted. Never inferred. |
| `remedies_text` | Remedies and possible outcomes: text as published | long text (text), max 4000 chars | conditional | yes |  | Quoted text: at most 300 characters when the licence of the source in `remedies_source` is not an open reuse licence. Exports carry at most 300 characters of it (a short quotation). |
| `remedies_source` | Remedies and possible outcomes: source | web address (text) | conditional | yes |  |  |
| `languages_status` | Languages | code (one value) (text) | yes | yes | see §3.1 `languages_status` | Stated by the source (quote it) or not stated in the sources consulted. Never inferred. |
| `languages_text` | Languages: text as published | long text (text), max 4000 chars | conditional | yes |  | Quoted text: at most 300 characters when the licence of the source in `languages_source` is not an open reuse licence. Exports carry at most 300 characters of it (a short quotation). |
| `languages_source` | Languages: source | web address (text) | conditional | yes |  |  |
| `accessibility_status` | Accessibility | code (one value) (text) | yes | yes | see §3.1 `accessibility_status` | Stated by the source (quote it) or not stated in the sources consulted. Never inferred. |
| `accessibility_text` | Accessibility: text as published | long text (text), max 4000 chars | conditional | yes |  | Quoted text: at most 300 characters when the licence of the source in `accessibility_source` is not an open reuse licence. Exports carry at most 300 characters of it (a short quotation). |
| `accessibility_source` | Accessibility: source | web address (text) | conditional | yes |  |  |
| `remedy_types` | Remedy types (codes, only as stated) | list of text values (text[]) | no | yes |  | Codes: explanation_given, decision_reviewed, decision_annulled, order_to_comply, fine_or_sanction, compensation_paid, recommendation, finding_published, mediation, other. Only when "Remedies and possible outcomes" is stated. |
| `language_codes` | Languages (codes, only as stated) | list of text values (text[]) | no | yes |  | ISO 639-1 codes, only when "Languages" is stated. |
| `use_status` | Evidence of use | code (one value) (text) | yes | yes | see §3.1 `use_status` | Only with its source and the period it covers. |
| `use_text` | Evidence of use: as the source states it | long text (text), max 2000 chars | conditional | yes |  | (schema note: quoted, e.g. "In 2025 we received … complaints") Quoted text: at most 300 characters when the licence of the source in `use_source` is not an open reuse licence. Exports carry at most 300 characters of it (a short quotation). |
| `use_count` | Number (as stated) | number (numeric) | no | yes |  |  |
| `use_unit` | What is counted (as stated) | text (text), max 200 chars | conditional | yes |  | (schema note: what is counted, as the source says (complaints received, decisions, requests)) |
| `use_period_from` | Period from | partial date (text) | conditional | yes |  | (schema note: YYYY, YYYY-MM or YYYY-MM-DD) |
| `use_period_to` | Period until | partial date (text) | no | yes |  |  |
| `use_source` | Evidence of use: source | web address (text) | conditional | yes |  |  |
| `status_as_of` | Last verified | partial date (text) | yes | yes |  | The date on which a source last confirmed the mechanism. |
| `selection_basis` | Selection rule (internal) | text (text), max 1000 chars | no | no (internal) |  | (schema note: internal: which rule created a candidate) |

Conditional requirements (code of the definition):

- `type_basis`: `(r) => !!r.mechanism_type && r.mechanism_type !== 'not_stated'`
- `institution_name`: `(r) => r.institution_status === 'named'`
- `institution_source`: `(r) => r.institution_status === 'named'`
- `legal_basis_instrument`: `(r) => ['quoted', 'named'].includes(r.legal_basis_status)`
- `legal_basis_provision`: `(r) => r.legal_basis_status === 'quoted'`
- `legal_basis_text`: `(r) => r.legal_basis_status === 'quoted'`
- `legal_basis_source`: `(r) => r.legal_basis_status !== 'not_checked'`
- `formal_status_source`: `(r) => !!r.formal_status && r.formal_status !== 'not_stated'`
- `practical_source`: `(r) => !!r.practical_status && r.practical_status !== 'not_assessed'`
- `practical_checked_on`: `(r) => !!r.practical_status && r.practical_status !== 'not_assessed'`
- `guidance_url`: `(r) => r.practical_status === 'documented_procedure'`
- `sector_source`: `(r) => !!r.sector_scope && r.sector_scope !== 'not_stated'`
- `eligibility_text`: `r=>r[`${c.key}_status`]==="stated"`
- `eligibility_source`: `r=>r[`${c.key}_status`]==="stated"`
- `procedure_text`: `r=>r[`${c.key}_status`]==="stated"`
- `procedure_source`: `r=>r[`${c.key}_status`]==="stated"`
- `time_limits_text`: `r=>r[`${c.key}_status`]==="stated"`
- `time_limits_source`: `r=>r[`${c.key}_status`]==="stated"`
- `costs_text`: `r=>r[`${c.key}_status`]==="stated"`
- `costs_source`: `r=>r[`${c.key}_status`]==="stated"`
- `human_review_text`: `r=>r[`${c.key}_status`]==="stated"`
- `human_review_source`: `r=>r[`${c.key}_status`]==="stated"`
- `appeal_text`: `r=>r[`${c.key}_status`]==="stated"`
- `appeal_source`: `r=>r[`${c.key}_status`]==="stated"`
- `remedies_text`: `r=>r[`${c.key}_status`]==="stated"`
- `remedies_source`: `r=>r[`${c.key}_status`]==="stated"`
- `languages_text`: `r=>r[`${c.key}_status`]==="stated"`
- `languages_source`: `r=>r[`${c.key}_status`]==="stated"`
- `accessibility_text`: `r=>r[`${c.key}_status`]==="stated"`
- `accessibility_source`: `r=>r[`${c.key}_status`]==="stated"`
- `use_text`: `(r) => r.use_status === 'stated'`
- `use_unit`: `(r) => r.use_count != null`
- `use_period_from`: `(r) => r.use_status === 'stated' && !r.use_period_to`
- `use_source`: `(r) => r.use_status === 'stated'`

Columns added by every export (CSV, Excel, JSON) of the dataset (`api/src/modules/observatory/public.ts` `exportRows`): `id`, `title`, `summary`, `country`, `date` (= `date_key`, where public), `sources_count` (number of sources), `official_source_url` (the first source whose type is an official type, §4), `licence` (licence of aipolicy's work), `source_licence` (licence of the source content, from the source registry), `published_at` (date first published), `updated_at` (date of the last public update), `url` (record page). A column with too few filled values in published records is left out of downloads by the completeness rule (`modules/publishing/field-visibility.ts`).

### 3.1 Allowed values

**`mechanism_type`** — Kind of mechanism

| Code | Label | Definition |
|---|---|---|
| `right_to_explanation` | Right to an explanation | A right to obtain an explanation of a decision, or of the role of an automated system in it, as the source states it. |
| `human_review` | Human review or intervention | A right to have a decision reviewed by a person, or to obtain human intervention, as the source states it. |
| `contest_or_object` | Right to contest or object | A right to contest a decision, to express a point of view or to object to processing, as the source states it. |
| `information_notice` | Right to be informed | An obligation to inform a person that a system is used or that a decision concerns them. |
| `access_to_information` | Access to information | A right of access to information about the processing or the logic involved, or a freedom-of-information route. |
| `transparency_obligation` | Transparency obligation | An obligation on providers, deployers or public bodies to disclose that, or how, a system is used. |
| `administrative_complaint` | Complaint to an authority | A complaint route to a supervisory authority such as a data protection authority or a market surveillance authority. |
| `administrative_appeal` | Administrative appeal or internal review | An appeal or review within the administration that took the decision. |
| `judicial_remedy` | Judicial remedy | A route to a court or tribunal. |
| `ombuds_complaint` | Complaint to an ombuds | A complaint route to an ombuds institution about the conduct of public bodies. |
| `equality_body_complaint` | Report or complaint to an equality body | A route to an equality body or a human-rights institution about discrimination. |
| `compensation` | Compensation | A right to compensation for damage, as the source states it. |
| `public_reporting` | Public reporting | A route to report an infringement or a concern publicly or to an oversight body. |
| `opt_out` | Opt-out | A right to opt out of an automated process or of profiling, as the source states it. |
| `other` | Other mechanism |  |
| `not_stated` | Kind not stated in the sources |  |

**`type_basis`** — Kind: basis

| Code | Label | Definition |
|---|---|---|
| `stated_by_source` | Stated by the source |  |
| `keyword_rule` | Keyword rule (not confirmed by a person) | Assigned by a written keyword rule on the source text; a person has not confirmed it. |
| `page_title` | Read from the official page title (not confirmed by a person) | Assigned from the title of the official page; a person has not confirmed it. |
| `person` | Classified by a person |  |

**`institution_status`** — Institution

| Code | Label | Definition |
|---|---|---|
| `named` | Named by a source | A source cited on the record names the institution that handles the mechanism. |
| `kind_only` | Kind of body only | The source designates a kind of body (for example "the supervisory authority") without naming one. |
| `not_stated` | Institution not stated |  |

**`institution_kind`** — Kind of institution

| Code | Label | Definition |
|---|---|---|
| `data_protection_authority` | Data protection authority |  |
| `ombuds` | Ombuds institution |  |
| `equality_body` | Equality body |  |
| `human_rights_institution` | National human-rights institution |  |
| `ai_or_market_surveillance_authority` | AI or market surveillance authority |  |
| `sector_regulator` | Sector regulator |  |
| `court_or_tribunal` | Court or tribunal |  |
| `deploying_organisation` | The organisation that uses the system | For example the deployer that has to give an explanation or a human review. |
| `other_public_body` | Other public body |  |
| `not_named` | Not named |  |

**`legal_basis_status`** — Legal basis

| Code | Label | Definition |
|---|---|---|
| `quoted` | Quoted from the official text | The instrument, the provision and its text as published, with the official text as its source. |
| `named` | Named by a source, not yet quoted | A source names the law or instrument; the provision has not been quoted from the official text. |
| `none_stated` | No legal basis stated | The source describes the mechanism without naming a legal basis. |
| `not_checked` | Not yet checked | Nobody has yet checked the legal basis. |

**`formal_status`** — Status of the legal basis

| Code | Label | Definition |
|---|---|---|
| `in_force` | In force (as stated) |  |
| `adopted_not_yet_applicable` | Adopted, not yet applicable (as stated) |  |
| `proposed` | Proposed (as stated) |  |
| `repealed` | Repealed (as stated) |  |
| `not_stated` | Status not stated |  |

**`practical_status`** — Practical availability

| Code | Label | Definition |
|---|---|---|
| `documented_procedure` | Procedure documented by the institution | An official page or guidance describes how the mechanism is used. This shows that a procedure is documented, not that it works well. |
| `observed_in_use` | Use documented by a source | A source with its period (an annual report, decisions) shows that the mechanism has been used. |
| `reported_unavailable` | Reported as not available in practice | A source reports that the mechanism is not available or not used in practice. |
| `not_assessed` | Practical availability not assessed | Nobody has yet checked whether, or how, the mechanism is available in practice. A right in law is not evidence that it is. |

**`sector_scope`** — Sectors

| Code | Label | Definition |
|---|---|---|
| `all_sectors` | All sectors (as stated) |  |
| `specific_sectors` | Specific sectors (as stated) |  |
| `not_stated` | Sectors not stated |  |

**`eligibility_status`** — Who may use it (eligible persons)

| Code | Label | Definition |
|---|---|---|
| `stated` | Stated by the source | The source addresses this; its text is quoted as published, with its source. |
| `not_stated` | Not stated by the source | The sources consulted do not address this. It is not inferred. |

**`procedure_status`** — Procedure

| Code | Label | Definition |
|---|---|---|
| `stated` | Stated by the source | The source addresses this; its text is quoted as published, with its source. |
| `not_stated` | Not stated by the source | The sources consulted do not address this. It is not inferred. |

**`time_limits_status`** — Time limits

| Code | Label | Definition |
|---|---|---|
| `stated` | Stated by the source | The source addresses this; its text is quoted as published, with its source. |
| `not_stated` | Not stated by the source | The sources consulted do not address this. It is not inferred. |

**`costs_status`** — Costs

| Code | Label | Definition |
|---|---|---|
| `stated` | Stated by the source | The source addresses this; its text is quoted as published, with its source. |
| `not_stated` | Not stated by the source | The sources consulted do not address this. It is not inferred. |

**`human_review_status`** — Human review

| Code | Label | Definition |
|---|---|---|
| `stated` | Stated by the source | The source addresses this; its text is quoted as published, with its source. |
| `not_stated` | Not stated by the source | The sources consulted do not address this. It is not inferred. |

**`appeal_status`** — Appeal rights

| Code | Label | Definition |
|---|---|---|
| `stated` | Stated by the source | The source addresses this; its text is quoted as published, with its source. |
| `not_stated` | Not stated by the source | The sources consulted do not address this. It is not inferred. |

**`remedies_status`** — Remedies and possible outcomes

| Code | Label | Definition |
|---|---|---|
| `stated` | Stated by the source | The source addresses this; its text is quoted as published, with its source. |
| `not_stated` | Not stated by the source | The sources consulted do not address this. It is not inferred. |

**`languages_status`** — Languages

| Code | Label | Definition |
|---|---|---|
| `stated` | Stated by the source | The source addresses this; its text is quoted as published, with its source. |
| `not_stated` | Not stated by the source | The sources consulted do not address this. It is not inferred. |

**`accessibility_status`** — Accessibility

| Code | Label | Definition |
|---|---|---|
| `stated` | Stated by the source | The source addresses this; its text is quoted as published, with its source. |
| `not_stated` | Not stated by the source | The sources consulted do not address this. It is not inferred. |

**`use_status`** — Evidence of use

| Code | Label | Definition |
|---|---|---|
| `stated` | Evidence of use stated | A source states how often the mechanism was used, for a stated period. |
| `not_stated` | No evidence of use recorded |  |

### 3.2 Date fields: precision and basis

Every date field of this dataset is stored as **text** holding a partial date: `YYYY`, `YYYY-MM` or `YYYY-MM-DD` (checked as a real calendar date on save). **Precision is the length of the value** (year, month or day); there is no separate precision column. A date is entered with the precision its source gives, never completed.

| Field | Label | What the date is (from code) | Basis recorded in |
|---|---|---|---|
| `date_key` | Main date | The date of the instrument or mechanism, when a source gives it. Never the day the entry was checked. | not stored |
| `practical_checked_on` | Practical availability: checked on | YYYY-MM-DD: when a person (or the address check) last saw it | not stored |
| `use_period_from` | Period from | YYYY, YYYY-MM or YYYY-MM-DD | not stored |
| `use_period_to` | Period until |  | not stored |
| `status_as_of` | Last verified | The date on which a source last confirmed the mechanism. | not stored |

How the main date `date_key` and other derived values are set (applied before every write; `normalise` in the definition):

```ts
function normalise(r: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  // (the status date is the day the entry was last checked, not the date of the instrument: it is never the record's main date; accuracy audit 26 Nov 2026)
  for (const [k, v] of [['institution_status', 'not_stated'], ['legal_basis_status', 'not_checked'], ['formal_status', 'not_stated'], ['practical_status', 'not_assessed'], ['sector_scope', 'not_stated'], ['use_status', 'not_stated']] as const)
    if (!r[k]) out[k] = v;
  return out;
}
```

## 4. Sources, events and links of a record

Each record has an ordered list of sources (`obs_sources`; columns in [COMMON.md §3](COMMON.md#3-sources-of-a-record-obs_sources)). The **source type** uses this dataset's vocabulary:

| Code | Label | Definition |
|---|---|---|
| `official_legal_text` | Official text of a law or treaty |  |
| `official_gazette` | Official journal or gazette |  |
| `institution_page` | Official page of the institution (complaint or guidance page) |  |
| `official_guidance` | Official guidance of a public body |  |
| `annual_report` | Annual report or statistics of the institution |  |
| `decision` | Decision of an authority, ombuds or court |  |
| `law_database_record` | Record of the Law & Standards Database | Our own record of the law; its summary is AI-assisted research, not the law. The official text is cited separately. |
| `research` | Research or civil-society report |  |
| `press` | Press |  |
| `other` | Other |  |

Official source types (at least one source of these types is required to publish): `official_legal_text`, `official_gazette`, `institution_page`, `official_guidance`, `annual_report`, `decision`.

Dated events (`obs_events`) use these event types:

| Code | Label | Definition |
|---|---|---|
| `adopted` | Adopted |  |
| `entered_into_force` | Entered into force |  |
| `applicable` | Applicable from |  |
| `amended` | Amended |  |
| `procedure_changed` | Procedure changed |  |
| `repealed` | Repealed |  |
| `other` | Other step |  |

Links to records of other datasets (`obs_links`) are proposed by a rule or a person and shown only once a person has confirmed them (COMMON.md §5).

## 5. Status vocabulary

Editorial state of every record (shared; COMMON.md §2): `candidate`, `in_review`, `published`, `unpublished`, `rejected`, `archived`. Only `published` records are public.

The dataset's own status field is **`practical_status`** (Practical availability): a change of it is listed publicly as "status changed". Its values are in §3.1.

## 6. Verification and approval

Shared rule (COMMON.md §6): nothing is public unless it was approved and published under a recorded approval basis; collectors, seed steps and AI create candidates only. The server computes a checklist before approval; **blocking** items stop publication, **warnings** do not.

Shared checklist items (`modules/observatory/store.ts` `checklist`): `required` (every required field filled — blocking), `source` (at least one source — blocking), `official_source` (at least one official source, §4 — blocking), `reachable` (a source known to open — warning), `summary` (15–160 words — warning), `title` (at most 140 characters — warning), plus a short-quotation check for every field with a quotation limit.

Checklist items of this dataset (from the definition; texts as the admin shows them, passing / failing where both exist):

| Check | Kind | Text |
|---|---|---|
| `not_advice` | blocking | The title and summary describe the mechanism; they do not address the reader or advise / Our own words address the reader or say what a person is entitled to or should do |
| `law_not_practice` | blocking | Our own words do not say that the mechanism works or is available in practice / Our own words describe practice; a source on practice is recorded / Our own words say the mechanism works or is available in practice, but its practical availability is not assessed |
| `legal_basis_checked` | blocking | The legal basis is recorded (quoted, named by a source, or none stated) / The legal basis has not been checked: quote the provision from the official text, or record that the source names none |
| `legal_basis_source` | blocking | No legal basis recorded yet / The legal basis has its source on the record / The legal basis needs its source (the official text), cited on the record |
| `practice_source` | blocking | Practical availability not assessed (shown as such; never assumed from the law) / The law is not evidence of practice: the practical availability needs its own source / The practical availability has its own source / The practical availability needs its source, cited on the record |
| `use_source` | blocking | No evidence of use recorded (none is inferred) / The evidence of use has its source and period / The evidence of use needs its source, cited on the record |
| `institution_source` | blocking | No institution named (never assumed) / The institution has its source / The institution needs a source, cited on the record, that names it |
| `formal_status_source` | blocking | Status of the legal basis not stated / The status of the legal basis has its source / The status of the legal basis needs its source, cited on the record |
| `status_source` | blocking | The mechanism has its primary source / No official text, institution page or report is marked as establishing the mechanism |
| `codes` | blocking | Kinds, remedy types and sectors are codes from the lists / Not a code: … |
| `type_rule` | warning | The kind of mechanism was assigned by a written rule |
| `legal_basis_named` | warning | The legal basis is named but its provision is not quoted |
| `effect_words` | warning | Our own words describe how well the mechanism works |
| `law_db_not_law` | warning | A Law & Standards Database record is marked as establishing the mechanism |
| `contents_open` | warning | Not yet answered (stated or not stated): … |
| `notes` | note | Shown publicly with the note: "…" |

Rules enforced by the database on `acc_mechanisms` (CHECK constraints, verbatim):

- `acc_codes_only_when_stated`: `CHECK ((((cardinality(remedy_types) = 0) OR (NOT (remedies_status IS DISTINCT FROM 'stated'::text))) AND ((cardinality(language_codes) = 0) OR (NOT (languages_status IS DISTINCT FROM 'stated'::text)))))`
- `acc_formal_status_has_its_source`: `CHECK (((formal_status = 'not_stated'::text) OR (formal_status_source IS NOT NULL)))`
- `acc_guidance_with_address`: `CHECK (((practical_status <> 'documented_procedure'::text) OR (guidance_url IS NOT NULL)))`
- `acc_institution_has_its_source`: `CHECK ((((institution_status = 'named'::text) AND (institution_name IS NOT NULL) AND (institution_source IS NOT NULL)) OR ((institution_status = 'kind_only'::text) AND (institution_name IS NULL) AND (institution_kind IS NOT NULL) AND (institution_kind <> 'not_named'::text)) OR ((institution_status = 'not_stated'::text) AND (institution_name IS NULL) AND (institution_entity_id IS NULL))))`
- `acc_legal_basis_has_its_source`: `CHECK ((((legal_basis_status = 'quoted'::text) AND (legal_basis_instrument IS NOT NULL) AND (legal_basis_provision IS NOT NULL) AND (legal_basis_text IS NOT NULL) AND (legal_basis_source IS NOT NULL)) OR ((legal_basis_status = 'named'::text) AND (legal_basis_instrument IS NOT NULL) AND (legal_basis_text IS NULL) AND (legal_basis_source IS NOT NULL)) OR ((legal_basis_status = 'none_stated'::text) AND (legal_basis_instrument IS NULL) AND (legal_basis_provision IS NULL) AND (legal_basis_text IS NULL) AND (legal_basis_source IS NOT NULL)) OR ((legal_basis_status = 'not_checked'::text) AND (legal_basis_text IS NULL))))`
- `acc_mechanisms_accessibility_status_check`: `CHECK ((accessibility_status = ANY (ARRAY['stated'::text, 'not_stated'::text])))`
- `acc_mechanisms_appeal_status_check`: `CHECK ((appeal_status = ANY (ARRAY['stated'::text, 'not_stated'::text])))`
- `acc_mechanisms_costs_status_check`: `CHECK ((costs_status = ANY (ARRAY['stated'::text, 'not_stated'::text])))`
- `acc_mechanisms_eligibility_status_check`: `CHECK ((eligibility_status = ANY (ARRAY['stated'::text, 'not_stated'::text])))`
- `acc_mechanisms_formal_status_check`: `CHECK ((formal_status = ANY (ARRAY['in_force'::text, 'adopted_not_yet_applicable'::text, 'proposed'::text, 'repealed'::text, 'not_stated'::text])))`
- `acc_mechanisms_human_review_status_check`: `CHECK ((human_review_status = ANY (ARRAY['stated'::text, 'not_stated'::text])))`
- `acc_mechanisms_institution_kind_check`: `CHECK ((institution_kind = ANY (ARRAY['data_protection_authority'::text, 'ombuds'::text, 'equality_body'::text, 'human_rights_institution'::text, 'ai_or_market_surveillance_authority'::text, 'sector_regulator'::text, 'court_or_tribunal'::text, 'deploying_organisation'::text, 'other_public_body'::text, 'not_named'::text])))`
- `acc_mechanisms_institution_status_check`: `CHECK ((institution_status = ANY (ARRAY['named'::text, 'kind_only'::text, 'not_stated'::text])))`
- `acc_mechanisms_languages_status_check`: `CHECK ((languages_status = ANY (ARRAY['stated'::text, 'not_stated'::text])))`
- `acc_mechanisms_legal_basis_status_check`: `CHECK ((legal_basis_status = ANY (ARRAY['quoted'::text, 'named'::text, 'none_stated'::text, 'not_checked'::text])))`
- `acc_mechanisms_mechanism_type_check`: `CHECK ((mechanism_type = ANY (ARRAY['right_to_explanation'::text, 'human_review'::text, 'contest_or_object'::text, 'information_notice'::text, 'access_to_information'::text, 'transparency_obligation'::text, 'administrative_complaint'::text, 'administrative_appeal'::text, 'judicial_remedy'::text, 'ombuds_complaint'::text, 'equality_body_complaint'::text, 'compensation'::text, 'public_reporting'::text, 'opt_out'::text, 'other'::text, 'not_stated'::text])))`
- `acc_mechanisms_practical_status_check`: `CHECK ((practical_status = ANY (ARRAY['documented_procedure'::text, 'observed_in_use'::text, 'reported_unavailable'::text, 'not_assessed'::text])))`
- `acc_mechanisms_procedure_status_check`: `CHECK ((procedure_status = ANY (ARRAY['stated'::text, 'not_stated'::text])))`
- `acc_mechanisms_remedies_status_check`: `CHECK ((remedies_status = ANY (ARRAY['stated'::text, 'not_stated'::text])))`
- `acc_mechanisms_sector_scope_check`: `CHECK ((sector_scope = ANY (ARRAY['all_sectors'::text, 'specific_sectors'::text, 'not_stated'::text])))`
- `acc_mechanisms_time_limits_status_check`: `CHECK ((time_limits_status = ANY (ARRAY['stated'::text, 'not_stated'::text])))`
- `acc_mechanisms_type_basis_check`: `CHECK ((type_basis = ANY (ARRAY['stated_by_source'::text, 'keyword_rule'::text, 'page_title'::text, 'person'::text])))`
- `acc_mechanisms_use_count_check`: `CHECK (((use_count IS NULL) OR (use_count >= (0)::numeric)))`
- `acc_mechanisms_use_status_check`: `CHECK ((use_status = ANY (ARRAY['stated'::text, 'not_stated'::text])))`
- `acc_practice_separate_from_law`: `CHECK ((((practical_status = 'not_assessed'::text) AND (practical_text IS NULL) AND (practical_source IS NULL)) OR ((practical_status <> 'not_assessed'::text) AND (practical_source IS NOT NULL) AND (practical_checked_on IS NOT NULL) AND (practical_source IS DISTINCT FROM legal_basis_source) AND ((practical_status <> 'observed_in_use'::text) OR (use_status = 'stated'::text)))))`
- `acc_sectors_as_stated`: `CHECK ((((sector_scope = 'not_stated'::text) AND (cardinality(sectors) = 0)) OR ((sector_scope = 'all_sectors'::text) AND (cardinality(sectors) = 0) AND (sector_source IS NOT NULL)) OR ((sector_scope = 'specific_sectors'::text) AND (cardinality(sectors) > 0) AND (sector_source IS NOT NULL))))`
- `acc_stated_never_inferred`: `CHECK (((((eligibility_status IS DISTINCT FROM 'stated'::text) AND (eligibility_text IS NULL)) OR ((NOT (eligibility_status IS DISTINCT FROM 'stated'::text)) AND (eligibility_text IS NOT NULL) AND (eligibility_source IS NOT NULL))) AND (((procedure_status IS DISTINCT FROM 'stated'::text) AND (procedure_text IS NULL)) OR ((NOT (procedure_status IS DISTINCT FROM 'stated'::text)) AND (procedure_text IS NOT NULL) AND (procedure_source IS NOT NULL))) AND (((time_limits_status IS DISTINCT FROM 'stated'::text) AND (time_limits_text IS NULL)) OR ((NOT (time_limits_status IS DISTINCT FROM 'stated'::text)) AND (time_limits_text IS NOT NULL) AND (time_limits_source IS NOT NULL))) AND (((costs_status IS DISTINCT FROM 'stated'::text) AND (costs_text IS NULL)) OR ((NOT (costs_status IS DISTINCT FROM 'stated'::text)) AND (costs_text IS NOT NULL) AND (costs_source IS NOT NULL))) AND (((human_review_status IS DISTINCT FROM 'stated'::text) AND (human_review_text IS NULL)) OR ((NOT (human_review_status IS DISTINCT FROM 'stated'::text)) AND (human_review_text IS NOT NULL) AND (human_review_source IS NOT NULL))) AND (((appeal_status IS DISTINCT FROM 'stated'::text) AND (appeal_text IS NULL)) OR ((NOT (appeal_status IS DISTINCT FROM 'stated'::text)) AND (appeal_text IS NOT NULL) AND (appeal_source IS NOT NULL))) AND (((remedies_status IS DISTINCT FROM 'stated'::text) AND (remedies_text IS NULL)) OR ((NOT (remedies_status IS DISTINCT FROM 'stated'::text)) AND (remedies_text IS NOT NULL) AND (remedies_source IS NOT NULL))) AND (((languages_status IS DISTINCT FROM 'stated'::text) AND (languages_text IS NULL)) OR ((NOT (languages_status IS DISTINCT FROM 'stated'::text)) AND (languages_text IS NOT NULL) AND (languages_source IS NOT NULL))) AND (((accessibility_status IS DISTINCT FROM 'stated'::text) AND (accessibility_text IS NULL)) OR ((NOT (accessibility_status IS DISTINCT FROM 'stated'::text)) AND (accessibility_text IS NOT NULL) AND (accessibility_source IS NOT NULL)))))`
- `acc_use_with_source_and_period`: `CHECK ((((use_status = 'not_stated'::text) AND (use_text IS NULL) AND (use_count IS NULL) AND (use_unit IS NULL) AND (use_period_from IS NULL) AND (use_period_to IS NULL) AND (use_source IS NULL)) OR ((use_status = 'stated'::text) AND (use_text IS NOT NULL) AND (use_source IS NOT NULL) AND (COALESCE(use_period_from, use_period_to) IS NOT NULL) AND ((use_count IS NULL) OR (use_unit IS NOT NULL)))))`

Database triggers on `acc_mechanisms`: `acc_short_quotation` (`acc_short_quotation`).

**Initial collection.** The records of the initial collection were published on 24 Nov 2026 by the owner's decision "Publish the initial collections after checking" (`docs/architecture/DECISIONS.md`, 24 Nov 2026), after an independent source check of every waiting record: 30 records published, 3 held for a person. They carry the approval basis `owner_decision` and the human-review dimension "bulk-published, not individually reviewed"; they are not labelled as individually reviewed by a person. Records added by later monthly runs are approved by a person (the run is `gated`).

Every published record also carries eight separate verification dimensions and a derived evidence class (COMMON.md §7). They are never combined into a score.

## 7. Update frequency and upkeep

| Setting (Target Registry) | Value |
|---|---|
| Kind | database |
| How items arrive | the monthly-run step `accountability-collect` |
| Default frequency | monthly |
| Monthly run can be started (`run`) | yes |
| Run items wait for the owner's approval of the run (`gated`) | yes |
| Stale after (frequency + grace) | 10 days of grace |
| Minimum precision of a verification campaign | 0.95 |
| First release still open (`firstReleaseOpen`, seed value) | no |
| Catalogue update frequency (`ds_datasets.update_frequency`) | monthly |
| A published record is "outdated" when its last check is older than | 365 days (`staleAfterDays`) |

## 8. Licence

aipolicy's own work in this dataset is licensed **Creative Commons Attribution 4.0 International (CC-BY-4.0)**, https://creativecommons.org/licenses/by/4.0/. Catalogue wording: "aipolicy's own work in this observatory (summaries, classifications, structure and codebook) is available under CC BY 4.0 — reuse with credit to aipolicy. Laws, official pages, guidance and reports remain their authors' and keep their own terms; see Sources."

Third-party text (quotations, source titles, abstracts, the source's own words) stays under its own terms and is quoted, not relicensed. Each export row states the source licence in `source_licence`. Fields carrying third-party quotations with a length limit: `practical_text`, `eligibility_text`, `procedure_text`, `time_limits_text`, `costs_text`, `human_review_text`, `appeal_text`, `remedies_text`, `languages_text`, `accessibility_text`, `use_text`.

## 9. Known limitations and coverage

- It is not a complete list of accountability mechanisms. It starts with a small number of jurisdictions and institutions.
- A country with more records does not necessarily offer more or better remedies: it may publish more, or publish in the places and languages we read.
- The observatory does not test whether a mechanism works, how long it takes or whether it succeeds. It shows what the sources state, with their dates.
- A right in law is not necessarily accessible in practice: formal rights, documented procedures and observed implementation are distinguished.

Open findings of the record-contract report (`docs/architecture/RECORD-CONTRACT-STATUS.md`, 1 Dec 2026, warn mode):

- acc_mechanisms.practical_checked_on: missing practical_checked_on_precision, practical_checked_on_basis
- acc_mechanisms: no BEFORE DELETE guard
- acc_mechanisms.type_basis: text, not aip_date_basis
- acc_mechanisms: history written by application code, not by a shared trigger
- obs_records.date_key: missing date_key_precision, date_key_basis
- accountability: 17 published record(s) without a quoted source

## 10. Citation

Template (`ds_datasets.citation`; `{edition}` is "version …, data as of …" or "data as of …", `{accessed}` the day of access):

> aipolicy ({year}). AI Accountability & Remedy Database, {edition}. A Swiss-based research project. https://aipolicy.ai/accountability/ (accessed {accessed}).

Example: aipolicy (2026). AI Accountability & Remedy Database, data as of 2026-12-01. A Swiss-based research project. https://aipolicy.ai/accountability/ (accessed 2026-12-01).

Cite this codebook as: aipolicy (2026). AI Accountability & Remedy Database — codebook, version 1.0.0. docs/codebooks/accountability.md.

## 11. Trackers that read this dataset

No observatory tracker reads this dataset directly.

## 12. Version and changelog

| Version | Date | Change |
|---|---|---|
| 1.0.0 | 2026-12-01 | First published codebook, written from the definition, the migrations and the Target Registry as they stand on this date. |

A change of a field, a vocabulary or a rule in the code is a new codebook version (minor for additions, major for a change of meaning). Data-model history — migrations that create or change this dataset's tables:

- `140_accountability.sql` — M3.21: AI Accountability & Remedy Observatory (brief §4.9; data-architecture.md §10.2 row 9; docs/ACCOUNTABILITY-REMEDY.md).
- `142_accountability_short_quotations.sql` — Short quotations at entry in the AI Accountability & Remedy Observatory (decision of 23 Nov 2026,
- `286_ke_records.sql` — aipolicy 2.0, Phase 2, WP2.1 — the common record layer of the Knowledge Engine (docs/KNOWLEDGE-ENGINE.md §2;
- `288_ke_graph.sql` — aipolicy 2.0, Phase 2, WP2.2 — knowledge graph read support (docs/KNOWLEDGE-ENGINE.md §3–§4).
- `290_observatory_records.sql` — aipolicy 2.0, Phase 3, WP3.1 — the two record types the six intelligence observatories need that no database holds
- `362_record_contract_warn.sql` — The record contract, WARN MODE (technical backbone review of 1 Dec 2026, §1 "Record contract" and §7 item 11: start in
