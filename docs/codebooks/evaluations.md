# AI System Evaluation & Audit Database — codebook

**Codebook version 1.0.0** · written 2026-12-01 from the code · dataset id `evaluations` · record id `EV-` followed by 8–12 hexadecimal characters · public API `/v1/evaluations` · catalogue status `in_development`, listed in the public catalogue · public wording of the rules: **APPROVED**.

Machine-readable data dictionary: [`json/evaluations.json`](json/evaluations.json). Shared conventions (record states, sources, verification, dates, licence): [COMMON.md](COMMON.md).

Sources of truth: `api/src/modules/datasets/evaluations/definition.ts` (fields, vocabularies, checks), `api/src/modules/targets/registry.ts` (upkeep), the migrations listed in §12 (column types and database rules), and the catalogue row in `ds_datasets`.

## 1. Purpose and scope

Published evaluations and audits of AI systems and models, with the version, configuration and date tested, the evaluator and its independence, each with its source. A living database, updated monthly.

Coverage, as the catalogue states it: A living database: it is updated every month, and new evaluations are added only after they have been checked against their sources. It is not a complete list.

Under the dividing rule (owner decision of 1 Dec 2026, `docs/architecture/DECISIONS.md`), this dataset is a **database** — "the record of how AI is governed". Anything that is a legal or official governance instrument lives in a database, once; an observatory may show it only as a view that links back.

### Rules stated in the definition file (verbatim code comment)

```text
AI System Evaluation & Audit Observatory (brief §4.7; M3.13; docs/EVALUATIONS.md) — the fourth observatory on the
 shared scaffold (src/modules/observatory). This file is configuration: vocabularies, fields, the dataset's own
 checklist items and the values that follow by rule.

 THE RULES, in code, on every screen and in the database (migration 120):
   * A result applies only to the version, configuration and date tested. No result, finding or stated outcome until
     the record says, for each of the three, what the report states or that it does not state it; every record is shown
     with that scope.
   * A pass/fail, score or rating is never inferred: only as the report states it, verbatim, with its source, checked by
     a person. Our own words never report one that is not stated.
   * Who performed the evaluation and whether it is independent are stated with a source, never assumed; collectors and
     the seed never fill them.
   * An evaluation by the developer of the system is labelled "self-reported by the developer" (by rule and by the
     database); a self-report is never "independent".
   * Our own text never says a system "is safe / secure / compliant / lawful / fair" (blocking item + database trigger).
   * Contents (methodology, benchmark, sample, population, task, groups, results, findings, limitations, statistical
     uncertainty, replication) are quoted with their source, or "not stated in the report". Results are never re-computed
     or compared across reports: incompatible metrics are never compared.
   * Links to Algorithm Register entries and impact assessments are proposed (two signals) and confirmed by a person.
 The public texts are approved by the owner's instruction of 18 Nov 2026, evening (DECISIONS.md, Procurement decisions,
 item 1); listed by migration 130 (methodology.wording = 'approved').
```

### Inclusion criteria (verbatim from code)

Methodology rules served with the dataset (`methodology.rules`):

- `scope` — An evaluation result applies only to the version, configuration and date tested. Every record states the version, the configuration and the test period as the report states them, or says that the report does not state them. A result is never carried over to another version, another configuration or a later date.
- `not_inferred` — A pass or fail, a score or a rating is shown only as the report states it, verbatim, with the report as its source. It is never computed from the results or inferred from other facts.
- `evaluator` — Who performed an evaluation, and whether the evaluator is independent, is shown only as a source states it, with that source. It is never assumed from the publisher, the address or the kind of organisation. Where no source says so, the record says "independence not stated".
- `self_report` — An evaluation carried out and published by the developer of the system is labelled "self-reported by the developer". A self-reported evaluation is never shown as independent.
- `not_certification` — An evaluation describes what was tested and what the report found. The observatory never says that a system is safe, secure, fair, lawful or compliant; where a report reaches a conclusion, it is quoted with its source.
- `no_comparison` — Results are quoted as each report states them and are never re-computed. Results measured with different metrics, on different populations, tasks or versions are not compared; any comparison states the metric, the population, the task and the context.
- `contents` — Methodology, benchmark, sample, population, task, groups, results, findings, limitations, statistical uncertainty and replication are quoted as the report states them, with their source, or marked "not stated in the report". They are never inferred.
- `links` — Links to systems in the Algorithm Register and to impact assessments are proposed by written rules that need two signals (for example the same organisation and the same document) and are shown only after a person confirms them.
- `selection` — Candidates come from free public sources only — evaluations published by AI safety and security institutes and public bodies, and algorithm registers that link to evaluation, audit and peer-review reports — selected by written rules, without AI. Every candidate is checked against its sources before it is published; nothing is published automatically.

Keyword rule for collected items (`keywords`; a registered source may override it in `obs_dataset_sources.keywords`): "evaluation", "evaluating", "assessment", "audit", "auditing", "testing", "red teaming", "red-teaming", "peer review", "benchmark".

A collected item that matches the rule becomes a **candidate** only; a person decides inclusion (see §6).

### Out of scope, and what the dataset does not claim

- It is not a complete list of AI evaluations. Most evaluations are not published, and many are published by developers about their own systems.
- A system or country with more records is not necessarily one that is tested more: it may publish more of its evaluations, or publish them in the places we read.
- The observatory describes reports. It does not repeat the tests, assess the quality of the methods, or verify the results.

## 2. Unit of observation

One row = one **evaluation** (catalogue `record_unit`), stored as one row of `obs_records` (the shared columns) joined 1:1 to one row of `evo_evaluations` (the dataset's own columns) on `id`. The id is permanent: it is derived from the record's origin key (`obs_records.key`) and never changes. Each record carries its own ordered list of sources and, where the dataset defines event types, dated events (§4).

## 3. Fields

"Required" means required for publication (the server checklist blocks publication while it is empty). "Conditional" rules are quoted from the code. "Public" = served by the public API and the exports; internal fields never are. The **type** is the field kind of the definition and, in brackets, the PostgreSQL column type. Enumerated fields are exported as their **label**, not their code (CSV/Excel); the API returns the code and `<field>_label`.

| Field | Label | Type | Required | Public | Values | Meaning (from code) |
|---|---|---|---|---|---|---|
| `title` | Title | text (text), max 300 chars | yes | yes |  | The evaluator, the kind of evaluation and the system, e.g. "Sample institute — pre-deployment test of a sample model, version 1.0". |
| `summary` | Summary | long text (text), max 6000 chars | yes | yes |  | In our own words: who evaluated which version of which system, how, when and what the report covers. Never "the system is safe/compliant/fair", never a pass/fail or a score the report does not state, never a comparison without metric, population, task and context. |
| `country` | Country of the evaluator | country code (text) | yes | yes |  | The country of the evaluator or publishing body (INT for international bodies). (schema note: ISO 3166-1 alpha-2, EU or INT) |
| `other_countries` | Other countries concerned | list of country codes (text[]) | no | yes |  |  |
| `jurisdiction` | Region or municipality | text (text), max 200 chars | no | yes |  | (schema note: free text or ISO 3166-2 where narrower than the country) |
| `date_key` | Main date | partial date (text) | no | yes |  | Set from the end of the test period, else its start, else the publication date. (schema note: the record's main date (YYYY, YYYY-MM, YYYY-MM-DD)) |
| `evaluation_type` | Kind of evaluation | code (one value) (text) | yes | yes | see §3.1 `evaluation_type` |  |
| `type_basis` | Kind: basis | code (one value) (text) | conditional | yes | see §3.1 `type_basis` |  |
| `category` | Main category | code (one value) (text) | yes | yes | see §3.1 `category` |  |
| `category_basis` | Category: basis | code (one value) (text) | conditional | yes | see §3.1 `category_basis` |  |
| `other_categories` | Other categories | list of text values (text[]) | no | yes |  | Codes from the category list: bias_fairness, disparate_performance, robustness, explainability, safety, security, privacy, reliability, accessibility, human_oversight, sector_performance. |
| `system_name` | System or model evaluated (as named) | text (text), max 300 chars | yes | yes |  | (schema note: the system or model as the report names it) |
| `system_entity_id` | System or model (entity) | entity id (text) | no | yes |  | Link to the aipolicy entity register (role `ai_system`, entity types SYS, MOD); the name as the source gives it is in `system_name`. |
| `system_kind` | Kind of system | code (one value) (text) | yes | yes | see §3.1 `system_kind` |  |
| `developer_name` | Developer (as a source names it) | text (text), max 300 chars | no | yes |  | (schema note: the developer of the system, as a source names it) |
| `developer_entity_id` | Developer (entity) | entity id (text) | no | yes |  | Link to the aipolicy entity register (role `developer`, entity types CO, ORG, INST, AUTH, DEPT); the name as the source gives it is in `developer_name`. |
| `developer_source` | Developer: source | web address (text) | conditional | yes |  |  |
| `deployer_name` | Organisation using the system | text (text), max 300 chars | no | yes |  | Where the evaluation concerns a system used by a public body or another organisation. (schema note: the organisation that uses the system (a public body), where the report concerns one) |
| `deployer_entity_id` | Organisation using the system (entity) | entity id (text) | no | yes |  | Link to the aipolicy entity register (role `deployer`, entity types AUTH, INST, DEPT, ORG, CO); the name as the source gives it is in `deployer_name`. |
| `version_status` | Version tested: stated? | code (one value) (text) | yes | yes | see §3.1 `version_status` | The model or system version as the report states it. A result applies only to the version tested. |
| `version_tested` | Version tested | text (text), max 1000 chars | conditional | yes |  |  |
| `version_source` | Version tested: source | web address (text) | conditional | yes |  |  |
| `configuration_status` | Configuration tested: stated? | code (one value) (text) | yes | yes | see §3.1 `configuration_status` | Settings, access, mitigations and context as the report states them. A result applies only to the configuration tested. |
| `configuration_tested` | Configuration tested | text (text), max 1000 chars | conditional | yes |  | (schema note: e.g. access given, mitigations on or off, settings, deployment context) |
| `configuration_source` | Configuration tested: source | web address (text) | conditional | yes |  |  |
| `tested_status` | Test period: stated? | code (one value) (text) | yes | yes | see §3.1 `tested_status` | When the test was carried out, as the report states it. A result applies only to the date tested. |
| `tested_from` | Tested from | partial date (text) | conditional | yes |  | (schema note: YYYY, YYYY-MM or YYYY-MM-DD as the report states it) |
| `tested_to` | Tested until | partial date (text) | no | yes |  |  |
| `tested_source` | Test period: source | web address (text) | conditional | yes |  |  |
| `evaluator_name` | Evaluator | text (text), max 300 chars | yes | yes |  | Who performed the evaluation, as a source states it. Never assumed from the publisher or the address. |
| `evaluator_entity_id` | Evaluator (entity) | entity id (text) | no | yes |  | Link to the aipolicy entity register (role `evaluator`, entity types AUTH, INST, DEPT, ORG, CO); the name as the source gives it is in `evaluator_name`. |
| `evaluator_kind` | Kind of evaluator | code (one value) (text) | yes | yes | see §3.1 `evaluator_kind` |  |
| `evaluator_source` | Evaluator: source | web address (text) | conditional | yes |  |  |
| `evaluator_basis` | Evaluator: basis | code (one value) (text) | conditional | yes | see §3.1 `evaluator_basis` |  |
| `independence` | Independence | code (one value) (text) | yes | yes | see §3.1 `independence` | Only as a source states it. An evaluation by the developer is self-reported. |
| `independence_text` | Independence: as the source states it | long text (text), max 2000 chars | no | yes |  | (schema note: what the source says about independence, quoted) |
| `independence_source` | Independence: source | web address (text) | conditional | yes |  |  |
| `publisher_name` | Publisher of the report | text (text), max 300 chars | no | yes |  |  |
| `publisher_entity_id` | Publisher (entity) | entity id (text) | no | yes |  | Link to the aipolicy entity register (role `publisher`, entity types AUTH, INST, DEPT, ORG, CO); the name as the source gives it is in `publisher_name`. |
| `published_on` | Publication date | partial date (text) | no | yes |  |  |
| `report_title` | Report title | text (text), max 600 chars | no | yes |  |  |
| `report_url` | Report address | web address (text) | conditional | yes |  |  |
| `report_availability` | Public availability | code (one value) (text) | yes | yes | see §3.1 `report_availability` |  |
| `report_language` | Language of the report | text (text), max 12 chars | no | yes |  | Format (code or name) not defined in code (GAPS.md #3). |
| `outcome_stated` | Pass/fail, score or rating (as stated) | text (text), max 500 chars | no | yes |  | Verbatim from the report, only where the report states one. Never computed, never inferred. (schema note: verbatim, e.g. "did not meet the threshold"; never computed) Applies to records whose report or summary is published. |
| `outcome_scheme` | Scale or threshold of the outcome | text (text), max 300 chars | no | yes |  | Applies to records whose report or summary is published. |
| `outcome_source` | Outcome: source | web address (text) | conditional | yes |  |  |
| `outcome_basis` | Outcome: basis | code (one value) (text) | conditional | yes | see §3.1 `outcome_basis` |  |
| `methodology_status` | Methodology | code (one value) (text) | yes | yes | see §3.1 `methodology_status` | Stated in the report (quote it) or not stated in the reports consulted. Never inferred. |
| `methodology_text` | Methodology: text as published | long text (text), max 6000 chars | conditional | yes |  |  |
| `methodology_source` | Methodology: source | web address (text) | conditional | yes |  |  |
| `benchmark_status` | Benchmark or test set | code (one value) (text) | yes | yes | see §3.1 `benchmark_status` | Stated in the report (quote it) or not stated in the reports consulted. Never inferred. |
| `benchmark_text` | Benchmark or test set: text as published | long text (text), max 6000 chars | conditional | yes |  |  |
| `benchmark_source` | Benchmark or test set: source | web address (text) | conditional | yes |  |  |
| `sample_status` | Sample | code (one value) (text) | yes | yes | see §3.1 `sample_status` | Stated in the report (quote it) or not stated in the reports consulted. Never inferred. |
| `sample_text` | Sample: text as published | long text (text), max 6000 chars | conditional | yes |  |  |
| `sample_source` | Sample: source | web address (text) | conditional | yes |  |  |
| `population_status` | Population | code (one value) (text) | yes | yes | see §3.1 `population_status` | Stated in the report (quote it) or not stated in the reports consulted. Never inferred. |
| `population_text` | Population: text as published | long text (text), max 6000 chars | conditional | yes |  |  |
| `population_source` | Population: source | web address (text) | conditional | yes |  |  |
| `task_status` | Task | code (one value) (text) | yes | yes | see §3.1 `task_status` | Stated in the report (quote it) or not stated in the reports consulted. Never inferred. |
| `task_text` | Task: text as published | long text (text), max 6000 chars | conditional | yes |  |  |
| `task_source` | Task: source | web address (text) | conditional | yes |  |  |
| `groups_status` | Groups and fairness dimensions | code (one value) (text) | yes | yes | see §3.1 `groups_status` | Stated in the report (quote it) or not stated in the reports consulted. Never inferred. |
| `groups_text` | Groups and fairness dimensions: text as published | long text (text), max 6000 chars | conditional | yes |  |  |
| `groups_source` | Groups and fairness dimensions: source | web address (text) | conditional | yes |  |  |
| `results_status` | Results (performance, safety, robustness, transparency measures) | code (one value) (text) | yes | yes | see §3.1 `results_status` | Stated in the report (quote it) or not stated in the reports consulted. Never inferred. |
| `results_text` | Results (performance, safety, robustness, transparency measures): text as published | long text (text), max 6000 chars | conditional | yes |  |  |
| `results_source` | Results (performance, safety, robustness, transparency measures): source | web address (text) | conditional | yes |  |  |
| `findings_status` | Main findings | code (one value) (text) | yes | yes | see §3.1 `findings_status` | Stated in the report (quote it) or not stated in the reports consulted. Never inferred. |
| `findings_text` | Main findings: text as published | long text (text), max 6000 chars | conditional | yes |  |  |
| `findings_source` | Main findings: source | web address (text) | conditional | yes |  |  |
| `limitations_status` | Limitations | code (one value) (text) | yes | yes | see §3.1 `limitations_status` | Stated in the report (quote it) or not stated in the reports consulted. Never inferred. |
| `limitations_text` | Limitations: text as published | long text (text), max 6000 chars | conditional | yes |  |  |
| `limitations_source` | Limitations: source | web address (text) | conditional | yes |  |  |
| `uncertainty_status` | Statistical uncertainty | code (one value) (text) | yes | yes | see §3.1 `uncertainty_status` | Stated in the report (quote it) or not stated in the reports consulted. Never inferred. |
| `uncertainty_text` | Statistical uncertainty: text as published | long text (text), max 6000 chars | conditional | yes |  |  |
| `uncertainty_source` | Statistical uncertainty: source | web address (text) | conditional | yes |  |  |
| `replication_status` | Replication | code (one value) (text) | yes | yes | see §3.1 `replication_status` | Stated in the report (quote it) or not stated in the reports consulted. Never inferred. |
| `replication_text` | Replication: text as published | long text (text), max 6000 chars | conditional | yes |  |  |
| `replication_source` | Replication: source | web address (text) | conditional | yes |  |  |
| `sector` | Sector | code (one value) (text) | yes | yes | see §3.1 `sector` |  |
| `status_as_of` | Status as of | partial date (text) | yes | yes |  | The date on which a source last confirmed the report and its availability. |
| `selection_basis` | Selection rule (internal) | text (text), max 1000 chars | no | no (internal) |  | (schema note: internal: which rule created a candidate (register seed, collection)) |

Conditional requirements (code of the definition):

- `type_basis`: `(r) => !!r.evaluation_type && r.evaluation_type !== 'not_stated'`
- `category_basis`: `(r) => !!r.category && r.category !== 'not_stated'`
- `developer_source`: `(r) => !!r.developer_name`
- `version_tested`: `r=>r[`${key}_status`]==="stated"`
- `version_source`: `r=>r[`${key}_status`]==="stated"`
- `configuration_tested`: `r=>r[`${key}_status`]==="stated"`
- `configuration_source`: `r=>r[`${key}_status`]==="stated"`
- `tested_from`: `(r) => r.tested_status === 'stated' && !r.tested_to`
- `tested_source`: `(r) => r.tested_status === 'stated'`
- `evaluator_source`: `(r) => !!(r.evaluator_name || r.evaluator_kind)`
- `evaluator_basis`: `(r) => !!r.evaluator_name`
- `independence_source`: `(r) => !!r.independence && r.independence !== 'not_stated'`
- `report_url`: `(r) => ['published', 'summary_published'].includes(r.report_availability)`
- `outcome_source`: `(r) => !!r.outcome_stated`
- `outcome_basis`: `(r) => !!r.outcome_stated`
- `methodology_text`: `r=>r[`${c.key}_status`]==="stated"`
- `methodology_source`: `r=>r[`${c.key}_status`]==="stated"`
- `benchmark_text`: `r=>r[`${c.key}_status`]==="stated"`
- `benchmark_source`: `r=>r[`${c.key}_status`]==="stated"`
- `sample_text`: `r=>r[`${c.key}_status`]==="stated"`
- `sample_source`: `r=>r[`${c.key}_status`]==="stated"`
- `population_text`: `r=>r[`${c.key}_status`]==="stated"`
- `population_source`: `r=>r[`${c.key}_status`]==="stated"`
- `task_text`: `r=>r[`${c.key}_status`]==="stated"`
- `task_source`: `r=>r[`${c.key}_status`]==="stated"`
- `groups_text`: `r=>r[`${c.key}_status`]==="stated"`
- `groups_source`: `r=>r[`${c.key}_status`]==="stated"`
- `results_text`: `r=>r[`${c.key}_status`]==="stated"`
- `results_source`: `r=>r[`${c.key}_status`]==="stated"`
- `findings_text`: `r=>r[`${c.key}_status`]==="stated"`
- `findings_source`: `r=>r[`${c.key}_status`]==="stated"`
- `limitations_text`: `r=>r[`${c.key}_status`]==="stated"`
- `limitations_source`: `r=>r[`${c.key}_status`]==="stated"`
- `uncertainty_text`: `r=>r[`${c.key}_status`]==="stated"`
- `uncertainty_source`: `r=>r[`${c.key}_status`]==="stated"`
- `replication_text`: `r=>r[`${c.key}_status`]==="stated"`
- `replication_source`: `r=>r[`${c.key}_status`]==="stated"`

Columns added by every export (CSV, Excel, JSON) of the dataset (`api/src/modules/observatory/public.ts` `exportRows`): `id`, `title`, `summary`, `country`, `date` (= `date_key`, where public), `sources_count` (number of sources), `official_source_url` (the first source whose type is an official type, §4), `licence` (licence of aipolicy's work), `source_licence` (licence of the source content, from the source registry), `published_at` (date first published), `updated_at` (date of the last public update), `url` (record page). A column with too few filled values in published records is left out of downloads by the completeness rule (`modules/publishing/field-visibility.ts`).

### 3.1 Allowed values

**`evaluation_type`** — Kind of evaluation

| Code | Label | Definition |
|---|---|---|
| `pre_deployment_test` | Pre-deployment test | A test of a system or model before its release or deployment, for example by an AI safety or security institute with access given by the developer. |
| `post_deployment_test` | Test of a system in use | A test of a system or model after it was released or deployed. |
| `audit` | Audit | An audit of a system or of its use, for example by a public auditor, a regulator or an audit firm. |
| `peer_review` | Peer review of a system | A review of a system by qualified experts, for example a peer review required by Canada’s Directive on Automated Decision-Making. |
| `red_teaming` | Red-teaming exercise |  |
| `benchmark_study` | Benchmark study | Results on a named benchmark or test set, as published. |
| `conformity_test` | Conformity or certification test | A test against a standard or a certification scheme. It records a procedure; it is not a finding that the system is safe or lawful. |
| `research_study` | Research study |  |
| `regulatory_test` | Test by a regulator | A test carried out by a regulator or supervisory authority, for example in an investigation. |
| `other` | Other evaluation |  |
| `not_stated` | Kind not stated in the sources |  |

**`type_basis`** — Kind: basis

| Code | Label | Definition |
|---|---|---|
| `stated_by_source` | Stated by the source |  |
| `keyword_rule` | Keyword rule (not confirmed by a person) | Assigned by a written keyword rule on the source text; a person has not confirmed it. |
| `person` | Classified by a person |  |

**`category`** — Main category

| Code | Label | Definition |
|---|---|---|
| `bias_fairness` | Bias and fairness |  |
| `disparate_performance` | Disparate performance across groups |  |
| `robustness` | Robustness |  |
| `explainability` | Explainability and transparency |  |
| `safety` | Safety |  |
| `security` | Security and misuse (including cyber capabilities) |  |
| `privacy` | Privacy |  |
| `reliability` | Reliability and accuracy |  |
| `accessibility` | Accessibility |  |
| `human_oversight` | Human oversight |  |
| `sector_performance` | Performance in a sector |  |
| `other` | Other |  |
| `not_stated` | Not stated |  |

**`category_basis`** — Category: basis

| Code | Label | Definition |
|---|---|---|
| `stated_by_source` | Stated by the source |  |
| `keyword_rule` | Keyword rule (not confirmed by a person) | Assigned by a written keyword rule on the source text; a person has not confirmed it. |
| `person` | Classified by a person |  |

**`system_kind`** — Kind of system

| Code | Label | Definition |
|---|---|---|
| `ai_model` | AI model | A model, such as a general-purpose language model, as released by its developer. |
| `ai_system` | AI system or product |  |
| `public_sector_algorithm` | Algorithmic system used by a public body | A system listed in an algorithm register or used by a public body. |
| `not_stated` | Not stated |  |

**`version_status`** — Version tested: stated?

| Code | Label | Definition |
|---|---|---|
| `stated` | Stated in the report | Quoted as the report states it, with its source. A result applies only to this. |
| `not_stated` | Not stated in the report | The report does not state it. Results cannot be assumed to apply to other versions, configurations or dates. |

**`configuration_status`** — Configuration tested: stated?

| Code | Label | Definition |
|---|---|---|
| `stated` | Stated in the report | Quoted as the report states it, with its source. A result applies only to this. |
| `not_stated` | Not stated in the report | The report does not state it. Results cannot be assumed to apply to other versions, configurations or dates. |

**`tested_status`** — Test period: stated?

| Code | Label | Definition |
|---|---|---|
| `stated` | Stated in the report | Quoted as the report states it, with its source. A result applies only to this. |
| `not_stated` | Not stated in the report | The report does not state it. Results cannot be assumed to apply to other versions, configurations or dates. |

**`evaluator_kind`** — Kind of evaluator

| Code | Label | Definition |
|---|---|---|
| `ai_safety_institute` | AI safety or security institute |  |
| `regulator` | Regulator or supervisory authority |  |
| `public_auditor` | Public auditor (court of audit, audit office) |  |
| `public_body` | Other public body |  |
| `independent_auditor` | Audit firm or independent auditor |  |
| `academic` | Researchers (university or research institute) |  |
| `standards_body` | Standards or testing body |  |
| `civil_society` | Civil society organisation |  |
| `developer` | The developer of the system | The organisation that developed the system evaluated it: a self-reported evaluation. |
| `other` | Other |  |

**`evaluator_basis`** — Evaluator: basis

| Code | Label | Definition |
|---|---|---|
| `stated_by_source` | Stated by the source |  |
| `person` | Checked by a person in the report |  |

**`independence`** — Independence

| Code | Label | Definition |
|---|---|---|
| `independent_stated` | Independent (as stated by a source) | A source cited on the record states that the evaluator is independent of the developer and of the organisation using the system. |
| `commissioned` | Commissioned by the developer or the user | A source states that the evaluation was commissioned or paid for by the developer or by the organisation using the system. |
| `joint_with_developer` | Carried out with the developer | A source states that the developer took part, for example by giving access to the model or reviewing the results. |
| `self_reported_by_developer` | Self-reported by the developer | The developer of the system evaluated it and published the results. A self-reported evaluation is not an independent one. |
| `internal_to_deployer` | Internal to the organisation using the system | The organisation that uses the system evaluated it (for example its internal audit). |
| `not_stated` | Independence not stated | The sources do not say whether the evaluator is independent. It is not assumed. |

**`report_availability`** — Public availability

| Code | Label | Definition |
|---|---|---|
| `published` | Report published | The evaluation report, or its results, is published at the address given. |
| `summary_published` | Summary published | Only a summary of the evaluation is published. |
| `referenced_not_published` | Referred to, not published | A source refers to the evaluation, but the report is not published. |
| `on_request` | Available on request |  |
| `not_published` | Not published |  |
| `not_stated` | Availability not stated |  |

**`outcome_basis`** — Outcome: basis

| Code | Label | Definition |
|---|---|---|
| `checked_in_document` | As stated in the report (checked by a person) |  |

**`methodology_status`** — Methodology

| Code | Label | Definition |
|---|---|---|
| `stated` | Stated in the report | The report addresses this; its text is quoted as published, with its source. |
| `not_stated` | Not stated in the report | The reports consulted do not address this. This does not mean the evaluator did not consider it. |

**`benchmark_status`** — Benchmark or test set

| Code | Label | Definition |
|---|---|---|
| `stated` | Stated in the report | The report addresses this; its text is quoted as published, with its source. |
| `not_stated` | Not stated in the report | The reports consulted do not address this. This does not mean the evaluator did not consider it. |

**`sample_status`** — Sample

| Code | Label | Definition |
|---|---|---|
| `stated` | Stated in the report | The report addresses this; its text is quoted as published, with its source. |
| `not_stated` | Not stated in the report | The reports consulted do not address this. This does not mean the evaluator did not consider it. |

**`population_status`** — Population

| Code | Label | Definition |
|---|---|---|
| `stated` | Stated in the report | The report addresses this; its text is quoted as published, with its source. |
| `not_stated` | Not stated in the report | The reports consulted do not address this. This does not mean the evaluator did not consider it. |

**`task_status`** — Task

| Code | Label | Definition |
|---|---|---|
| `stated` | Stated in the report | The report addresses this; its text is quoted as published, with its source. |
| `not_stated` | Not stated in the report | The reports consulted do not address this. This does not mean the evaluator did not consider it. |

**`groups_status`** — Groups and fairness dimensions

| Code | Label | Definition |
|---|---|---|
| `stated` | Stated in the report | The report addresses this; its text is quoted as published, with its source. |
| `not_stated` | Not stated in the report | The reports consulted do not address this. This does not mean the evaluator did not consider it. |

**`results_status`** — Results (performance, safety, robustness, transparency measures)

| Code | Label | Definition |
|---|---|---|
| `stated` | Stated in the report | The report addresses this; its text is quoted as published, with its source. |
| `not_stated` | Not stated in the report | The reports consulted do not address this. This does not mean the evaluator did not consider it. |

**`findings_status`** — Main findings

| Code | Label | Definition |
|---|---|---|
| `stated` | Stated in the report | The report addresses this; its text is quoted as published, with its source. |
| `not_stated` | Not stated in the report | The reports consulted do not address this. This does not mean the evaluator did not consider it. |

**`limitations_status`** — Limitations

| Code | Label | Definition |
|---|---|---|
| `stated` | Stated in the report | The report addresses this; its text is quoted as published, with its source. |
| `not_stated` | Not stated in the report | The reports consulted do not address this. This does not mean the evaluator did not consider it. |

**`uncertainty_status`** — Statistical uncertainty

| Code | Label | Definition |
|---|---|---|
| `stated` | Stated in the report | The report addresses this; its text is quoted as published, with its source. |
| `not_stated` | Not stated in the report | The reports consulted do not address this. This does not mean the evaluator did not consider it. |

**`replication_status`** — Replication

| Code | Label | Definition |
|---|---|---|
| `stated` | Stated in the report | The report addresses this; its text is quoted as published, with its source. |
| `not_stated` | Not stated in the report | The reports consulted do not address this. This does not mean the evaluator did not consider it. |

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
| `general_purpose` | General-purpose (not one sector) |  |
| `other` | Other |  |
| `not_stated` | Not stated |  |

### 3.2 Date fields: precision and basis

Every date field of this dataset is stored as **text** holding a partial date: `YYYY`, `YYYY-MM` or `YYYY-MM-DD` (checked as a real calendar date on save). **Precision is the length of the value** (year, month or day); there is no separate precision column. A date is entered with the precision its source gives, never completed.

| Field | Label | What the date is (from code) | Basis recorded in |
|---|---|---|---|
| `date_key` | Main date | Set from the end of the test period, else its start, else the publication date. | not stored |
| `tested_from` | Tested from | YYYY, YYYY-MM or YYYY-MM-DD as the report states it | not stored |
| `tested_to` | Tested until |  | not stored |
| `published_on` | Publication date |  | not stored |
| `status_as_of` | Status as of | The date on which a source last confirmed the report and its availability. | not stored |

How the main date `date_key` and other derived values are set (applied before every write; `normalise` in the definition):

```ts
function normalise(r: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  const d = r.tested_to ?? r.tested_from ?? r.published_on;
  if (d) out.date_key = d;
  if (!r.independence) out.independence = 'not_stated';
  if (!r.report_availability) out.report_availability = 'not_stated';
  // An evaluation by the developer is self-reported: the evaluator's own source states who evaluated, so it is the
  // independence source too. (A person can still record what the source says in independence_text.)
  if (isSelfReport(r) && r.evaluator_source && (!r.independence || r.independence === 'not_stated')) {
    out.independence = 'self_reported_by_developer';
    out.independence_source = r.independence_source ?? r.evaluator_source;
  }
  return out;
}
```

## 4. Sources, events and links of a record

Each record has an ordered list of sources (`obs_sources`; columns in [COMMON.md §3](COMMON.md#3-sources-of-a-record-obs_sources)). The **source type** uses this dataset's vocabulary:

| Code | Label | Definition |
|---|---|---|
| `evaluation_report` | Evaluation, test or audit report |  |
| `evaluation_summary` | Published summary of the evaluation |  |
| `official_register` | Official register or open-data record (algorithm register, inventory) |  |
| `authority_publication` | Publication of a public body |  |
| `regulator_publication` | Publication of a regulator or supervisory authority |  |
| `audit_report` | Report of a public auditor |  |
| `peer_review` | Peer review report |  |
| `benchmark_publication` | Benchmark results published by a public body or testing programme |  |
| `research_paper` | Research paper |  |
| `developer_publication` | Publication of the developer (model card, system card, technical report) | A self-report: the developer describes its own evaluation. |
| `press` | Press |  |
| `other` | Other |  |

Official source types (at least one source of these types is required to publish): `evaluation_report`, `evaluation_summary`, `official_register`, `authority_publication`, `regulator_publication`, `audit_report`, `peer_review`, `benchmark_publication`, `research_paper`, `developer_publication`.

Dated events (`obs_events`) use these event types:

| Code | Label | Definition |
|---|---|---|
| `tested` | Tested |  |
| `published` | Report published |  |
| `updated` | Report updated |  |
| `replicated` | Replicated or re-tested |  |
| `responded` | Response of the developer or user |  |
| `withdrawn` | Report withdrawn |  |
| `other` | Other step |  |

Links to records of other datasets (`obs_links`) are proposed by a rule or a person and shown only once a person has confirmed them (COMMON.md §5).

## 5. Status vocabulary

Editorial state of every record (shared; COMMON.md §2): `candidate`, `in_review`, `published`, `unpublished`, `rejected`, `archived`. Only `published` records are public.

The dataset's own status field is **`report_availability`** (Public availability): a change of it is listed publicly as "status changed". Its values are in §3.1.

## 6. Verification and approval

Shared rule (COMMON.md §6): nothing is public unless it was approved and published under a recorded approval basis; collectors, seed steps and AI create candidates only. The server computes a checklist before approval; **blocking** items stop publication, **warnings** do not.

Shared checklist items (`modules/observatory/store.ts` `checklist`): `required` (every required field filled — blocking), `source` (at least one source — blocking), `official_source` (at least one official source, §4 — blocking), `reachable` (a source known to open — warning), `summary` (15–160 words — warning), `title` (at most 140 characters — warning), plus a short-quotation check for every field with a quotation limit.

Checklist items of this dataset (from the definition; texts as the admin shows them, passing / failing where both exist):

| Check | Kind | Text |
|---|---|---|
| `not_certification` | blocking | The title and summary do not say that the system is safe, secure, compliant, lawful or fair / Our own words say that the system is safe, secure, compliant, lawful or fair |
| `no_inferred_outcome` | blocking | No pass/fail, score or rating in our own words beyond what the report states / The title or summary reports a pass/fail, a score or a rating, but no outcome stated by the report is recorded |
| `scope_answered` | blocking | No result recorded yet / The version, configuration and date tested are recorded (stated or not stated) / A result applies only to the version, configuration and date tested: say whether the report states the … |
| `scope_sources` | blocking | Each stated version, configuration and date has its source on the record / The stated … needs its source, cited on the record |
| `status_source` | blocking | The evaluation has its source / No report, register entry or publication is marked as establishing the evaluation |
| `evaluator_source` | blocking | Evaluator not yet recorded (never assumed) / The evaluator has its source / Who performed the evaluation needs a source, cited on the record, that says so |
| `independence_source` | blocking | Independence not stated (shown as such; never assumed) / The independence has its source / Independence needs a source, cited on the record, that states it |
| `self_report` | blocking | Not an evaluation by the developer / Self-reported by the developer (labelled as such) / The evaluator is the developer: the evaluation must be labelled "self-reported by the developer" |
| `outcome` | blocking | No pass/fail, score or rating recorded (none is ever inferred) / The outcome is as stated in the report, with its source / The outcome needs the report as a source cited on the record |
| `developer_source` | blocking | No developer recorded / The developer has its source / The developer needs a source, cited on the record, that names it |
| `report_source` | blocking | No report address recorded / The report is among the sources / The report address must be one of the record’s sources |
| `categories` | blocking | Other categories are from the category list / Not a category code: … |
| `type_rule` | warning | The kind of evaluation was assigned by a keyword rule |
| `category_rule` | warning | The category was assigned by a keyword rule |
| `comparison` | warning | The title or summary compares systems or results |
| `quality_words` | warning | The summary calls the system robust, accurate or reliable in our own words |
| `independence_open` | warning | Independence is not stated: it is shown as "independence not stated" |
| `notes` | note | Shown publicly with the notes: "… It does not show that the system is safe, fair or compliant."… |

Rules enforced by the database on `evo_evaluations` (CHECK constraints, verbatim):

- `evo_contents_never_inferred`: `CHECK (((((methodology_status IS DISTINCT FROM 'stated'::text) AND (methodology_text IS NULL)) OR ((methodology_status = 'stated'::text) AND (methodology_text IS NOT NULL) AND (methodology_source IS NOT NULL))) AND (((benchmark_status IS DISTINCT FROM 'stated'::text) AND (benchmark_text IS NULL)) OR ((benchmark_status = 'stated'::text) AND (benchmark_text IS NOT NULL) AND (benchmark_source IS NOT NULL))) AND (((sample_status IS DISTINCT FROM 'stated'::text) AND (sample_text IS NULL)) OR ((sample_status = 'stated'::text) AND (sample_text IS NOT NULL) AND (sample_source IS NOT NULL))) AND (((population_status IS DISTINCT FROM 'stated'::text) AND (population_text IS NULL)) OR ((population_status = 'stated'::text) AND (population_text IS NOT NULL) AND (population_source IS NOT NULL))) AND (((task_status IS DISTINCT FROM 'stated'::text) AND (task_text IS NULL)) OR ((task_status = 'stated'::text) AND (task_text IS NOT NULL) AND (task_source IS NOT NULL))) AND (((groups_status IS DISTINCT FROM 'stated'::text) AND (groups_text IS NULL)) OR ((groups_status = 'stated'::text) AND (groups_text IS NOT NULL) AND (groups_source IS NOT NULL))) AND (((results_status IS DISTINCT FROM 'stated'::text) AND (results_text IS NULL)) OR ((results_status = 'stated'::text) AND (results_text IS NOT NULL) AND (results_source IS NOT NULL))) AND (((findings_status IS DISTINCT FROM 'stated'::text) AND (findings_text IS NULL)) OR ((findings_status = 'stated'::text) AND (findings_text IS NOT NULL) AND (findings_source IS NOT NULL))) AND (((limitations_status IS DISTINCT FROM 'stated'::text) AND (limitations_text IS NULL)) OR ((limitations_status = 'stated'::text) AND (limitations_text IS NOT NULL) AND (limitations_source IS NOT NULL))) AND (((uncertainty_status IS DISTINCT FROM 'stated'::text) AND (uncertainty_text IS NULL)) OR ((uncertainty_status = 'stated'::text) AND (uncertainty_text IS NOT NULL) AND (uncertainty_source IS NOT NULL))) AND (((replication_status IS DISTINCT FROM 'stated'::text) AND (replication_text IS NULL)) OR ((replication_status = 'stated'::text) AND (replication_text IS NOT NULL) AND (replication_source IS NOT NULL)))))`
- `evo_developer_has_its_source`: `CHECK ((((developer_name IS NULL) AND (developer_entity_id IS NULL)) OR (developer_source IS NOT NULL)))`
- `evo_evaluations_benchmark_status_check`: `CHECK ((benchmark_status = ANY (ARRAY['stated'::text, 'not_stated'::text])))`
- `evo_evaluations_category_basis_check`: `CHECK ((category_basis = ANY (ARRAY['stated_by_source'::text, 'keyword_rule'::text, 'person'::text])))`
- `evo_evaluations_category_check`: `CHECK ((category = ANY (ARRAY['bias_fairness'::text, 'disparate_performance'::text, 'robustness'::text, 'explainability'::text, 'safety'::text, 'security'::text, 'privacy'::text, 'reliability'::text, 'accessibility'::text, 'human_oversight'::text, 'sector_performance'::text, 'other'::text, 'not_stated'::text])))`
- `evo_evaluations_configuration_status_check`: `CHECK ((configuration_status = ANY (ARRAY['stated'::text, 'not_stated'::text])))`
- `evo_evaluations_evaluation_type_check`: `CHECK ((evaluation_type = ANY (ARRAY['pre_deployment_test'::text, 'post_deployment_test'::text, 'audit'::text, 'peer_review'::text, 'red_teaming'::text, 'benchmark_study'::text, 'conformity_test'::text, 'research_study'::text, 'regulatory_test'::text, 'other'::text, 'not_stated'::text])))`
- `evo_evaluations_evaluator_basis_check`: `CHECK ((evaluator_basis = ANY (ARRAY['stated_by_source'::text, 'person'::text])))`
- `evo_evaluations_evaluator_kind_check`: `CHECK ((evaluator_kind = ANY (ARRAY['ai_safety_institute'::text, 'regulator'::text, 'public_auditor'::text, 'public_body'::text, 'independent_auditor'::text, 'academic'::text, 'standards_body'::text, 'civil_society'::text, 'developer'::text, 'other'::text])))`
- `evo_evaluations_findings_status_check`: `CHECK ((findings_status = ANY (ARRAY['stated'::text, 'not_stated'::text])))`
- `evo_evaluations_groups_status_check`: `CHECK ((groups_status = ANY (ARRAY['stated'::text, 'not_stated'::text])))`
- `evo_evaluations_independence_check`: `CHECK ((independence = ANY (ARRAY['independent_stated'::text, 'commissioned'::text, 'joint_with_developer'::text, 'self_reported_by_developer'::text, 'internal_to_deployer'::text, 'not_stated'::text])))`
- `evo_evaluations_limitations_status_check`: `CHECK ((limitations_status = ANY (ARRAY['stated'::text, 'not_stated'::text])))`
- `evo_evaluations_methodology_status_check`: `CHECK ((methodology_status = ANY (ARRAY['stated'::text, 'not_stated'::text])))`
- `evo_evaluations_outcome_basis_check`: `CHECK ((outcome_basis = 'checked_in_document'::text))`
- `evo_evaluations_population_status_check`: `CHECK ((population_status = ANY (ARRAY['stated'::text, 'not_stated'::text])))`
- `evo_evaluations_replication_status_check`: `CHECK ((replication_status = ANY (ARRAY['stated'::text, 'not_stated'::text])))`
- `evo_evaluations_report_availability_check`: `CHECK ((report_availability = ANY (ARRAY['published'::text, 'summary_published'::text, 'referenced_not_published'::text, 'on_request'::text, 'not_published'::text, 'not_stated'::text])))`
- `evo_evaluations_results_status_check`: `CHECK ((results_status = ANY (ARRAY['stated'::text, 'not_stated'::text])))`
- `evo_evaluations_sample_status_check`: `CHECK ((sample_status = ANY (ARRAY['stated'::text, 'not_stated'::text])))`
- `evo_evaluations_sector_check`: `CHECK ((sector = ANY (ARRAY['health'::text, 'welfare'::text, 'employment'::text, 'education'::text, 'migration'::text, 'policing_justice'::text, 'finance'::text, 'tax'::text, 'insurance'::text, 'housing'::text, 'public_administration'::text, 'transport'::text, 'defence'::text, 'research'::text, 'general_purpose'::text, 'other'::text, 'not_stated'::text])))`
- `evo_evaluations_system_kind_check`: `CHECK ((system_kind = ANY (ARRAY['ai_model'::text, 'ai_system'::text, 'public_sector_algorithm'::text, 'not_stated'::text])))`
- `evo_evaluations_task_status_check`: `CHECK ((task_status = ANY (ARRAY['stated'::text, 'not_stated'::text])))`
- `evo_evaluations_tested_status_check`: `CHECK ((tested_status = ANY (ARRAY['stated'::text, 'not_stated'::text])))`
- `evo_evaluations_type_basis_check`: `CHECK ((type_basis = ANY (ARRAY['stated_by_source'::text, 'keyword_rule'::text, 'person'::text])))`
- `evo_evaluations_uncertainty_status_check`: `CHECK ((uncertainty_status = ANY (ARRAY['stated'::text, 'not_stated'::text])))`
- `evo_evaluations_version_status_check`: `CHECK ((version_status = ANY (ARRAY['stated'::text, 'not_stated'::text])))`
- `evo_evaluator_has_its_source`: `CHECK ((((evaluator_name IS NULL) AND (evaluator_entity_id IS NULL) AND (evaluator_kind IS NULL)) OR (evaluator_source IS NOT NULL)))`
- `evo_independence_has_its_source`: `CHECK ((((independence = 'not_stated'::text) AND (independence_text IS NULL)) OR ((independence <> 'not_stated'::text) AND (independence_source IS NOT NULL))))`
- `evo_outcome_never_inferred`: `CHECK ((((outcome_stated IS NULL) AND (outcome_scheme IS NULL) AND (outcome_source IS NULL) AND (outcome_basis IS NULL)) OR ((outcome_stated IS NOT NULL) AND (outcome_source IS NOT NULL) AND (outcome_basis IS NOT NULL))))`
- `evo_report_with_address`: `CHECK (((report_availability = ANY (ARRAY['published'::text, 'summary_published'::text])) = (report_url IS NOT NULL)))`
- `evo_result_bound_to_scope`: `CHECK ((((outcome_stated IS NULL) AND (results_status IS DISTINCT FROM 'stated'::text) AND (findings_status IS DISTINCT FROM 'stated'::text)) OR ((version_status IS NOT NULL) AND (configuration_status IS NOT NULL) AND (tested_status IS NOT NULL))))`
- `evo_scope_quoted`: `CHECK (((((version_status IS DISTINCT FROM 'stated'::text) AND (version_tested IS NULL)) OR ((version_status = 'stated'::text) AND (version_tested IS NOT NULL) AND (version_source IS NOT NULL))) AND (((configuration_status IS DISTINCT FROM 'stated'::text) AND (configuration_tested IS NULL)) OR ((configuration_status = 'stated'::text) AND (configuration_tested IS NOT NULL) AND (configuration_source IS NOT NULL))) AND (((tested_status IS DISTINCT FROM 'stated'::text) AND (tested_from IS NULL) AND (tested_to IS NULL)) OR ((tested_status = 'stated'::text) AND (COALESCE(tested_from, tested_to) IS NOT NULL) AND (tested_source IS NOT NULL)))))`
- `evo_self_report_labelled`: `CHECK ((((evaluator_kind IS DISTINCT FROM 'developer'::text) OR (independence = 'self_reported_by_developer'::text)) AND (NOT ((evaluator_entity_id IS NOT NULL) AND (evaluator_entity_id = developer_entity_id) AND (independence <> 'self_reported_by_developer'::text))) AND (NOT ((evaluator_name IS NOT NULL) AND (developer_name IS NOT NULL) AND (aip_fold(btrim(evaluator_name)) = aip_fold(btrim(developer_name))) AND (independence <> 'self_reported_by_developer'::text)))))`

**Initial collection.** The records of the initial collection were published on 24 Nov 2026 by the owner's decision "Publish the initial collections after checking" (`docs/architecture/DECISIONS.md`, 24 Nov 2026), after an independent source check of every waiting record: 14 records published, 2 held for a person. They carry the approval basis `owner_decision` and the human-review dimension "bulk-published, not individually reviewed"; they are not labelled as individually reviewed by a person. Records added by later monthly runs are approved by a person (the run is `gated`).

Every published record also carries eight separate verification dimensions and a derived evidence class (COMMON.md §7). They are never combined into a score.

## 7. Update frequency and upkeep

| Setting (Target Registry) | Value |
|---|---|
| Kind | database |
| How items arrive | collector jobs `evaluation_collect_source` worked by the monthly-run step `evaluations-collect` |
| Default frequency | monthly |
| Monthly run can be started (`run`) | yes |
| Run items wait for the owner's approval of the run (`gated`) | yes |
| Stale after (frequency + grace) | 10 days of grace |
| Minimum precision of a verification campaign | 0.95 |
| First release still open (`firstReleaseOpen`, seed value) | no |
| Catalogue update frequency (`ds_datasets.update_frequency`) | monthly |
| A published record is "outdated" when its last check is older than | 365 days (`staleAfterDays`) |

## 8. Licence

aipolicy's own work in this dataset is licensed **Creative Commons Attribution 4.0 International (CC-BY-4.0)**, https://creativecommons.org/licenses/by/4.0/. Catalogue wording: "aipolicy's own work in this observatory (summaries, classifications, structure and codebook) is available under CC BY 4.0 — reuse with credit to aipolicy. Evaluation reports remain their publishers' and keep their own terms; see Sources."

Third-party text (quotations, source titles, abstracts, the source's own words) stays under its own terms and is quoted, not relicensed. Each export row states the source licence in `source_licence`.

## 9. Known limitations and coverage

- It is not a complete list of AI evaluations. Most evaluations are not published, and many are published by developers about their own systems.
- A system or country with more records is not necessarily one that is tested more: it may publish more of its evaluations, or publish them in the places we read.
- The observatory describes reports. It does not repeat the tests, assess the quality of the methods, or verify the results.
- Incompatible metrics are never compared; every comparison states metric, population, task and context.

Open findings of the record-contract report (`docs/architecture/RECORD-CONTRACT-STATUS.md`, 1 Dec 2026, warn mode):

- evo_evaluations.published_on: missing published_on_precision, published_on_basis
- evo_evaluations: no BEFORE DELETE guard
- evo_evaluations.category_basis: text, not aip_date_basis
- evo_evaluations.type_basis: text, not aip_date_basis
- evo_evaluations.outcome_basis: text, not aip_date_basis
- evo_evaluations.evaluator_basis: text, not aip_date_basis
- evo_evaluations: history written by application code, not by a shared trigger
- obs_records.date_key: missing date_key_precision, date_key_basis
- evaluations: 14 published record(s) without a quoted source

## 10. Citation

Template (`ds_datasets.citation`; `{edition}` is "version …, data as of …" or "data as of …", `{accessed}` the day of access):

> aipolicy ({year}). AI System Evaluation & Audit Database, {edition}. A Swiss-based research project. https://aipolicy.ai/evaluations/ (accessed {accessed}).

Example: aipolicy (2026). AI System Evaluation & Audit Database, data as of 2026-12-01. A Swiss-based research project. https://aipolicy.ai/evaluations/ (accessed 2026-12-01).

Cite this codebook as: aipolicy (2026). AI System Evaluation & Audit Database — codebook, version 1.0.0. docs/codebooks/evaluations.md.

## 11. Trackers that read this dataset

No observatory tracker reads this dataset directly.

## 12. Version and changelog

| Version | Date | Change |
|---|---|---|
| 1.0.0 | 2026-12-01 | First published codebook, written from the definition, the migrations and the Target Registry as they stand on this date. |

A change of a field, a vocabulary or a rule in the code is a new codebook version (minor for additions, major for a change of meaning). Data-model history — migrations that create or change this dataset's tables:

- `120_evaluations.sql` — M3.13: AI System Evaluation & Audit Observatory (brief §4.7; data-architecture.md §10.2 row 7; docs/EVALUATIONS.md).
- `286_ke_records.sql` — aipolicy 2.0, Phase 2, WP2.1 — the common record layer of the Knowledge Engine (docs/KNOWLEDGE-ENGINE.md §2;
- `290_observatory_records.sql` — aipolicy 2.0, Phase 3, WP3.1 — the two record types the six intelligence observatories need that no database holds
- `362_record_contract_warn.sql` — The record contract, WARN MODE (technical backbone review of 1 Dec 2026, §1 "Record contract" and §7 item 11: start in
