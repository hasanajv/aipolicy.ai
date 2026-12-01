# Codebooks of the aipolicy databases and observatory trackers

**Release 1.0.0** · 2026-12-01 · roadmap item C3 ("Codebook per database and tracker, versioned, published with each release"; docs/ROADMAP-RESEARCH-GRADE.md).

One codebook per database, per observatory record type and per observatory (its trackers), each with a machine-readable data dictionary in [`json/`](json/) (Frictionless-style: `schema.fields` with `name`, `title`, `type`, `format`, `constraints`, plus `x-aipolicy` for the codes, rules and provenance). Every codebook gives: purpose and scope (inclusion criteria verbatim from code), unit of observation, every field (type, allowed values with definitions, required or not, source of the value), dates with precision and basis, status vocabulary, verification and approval, update frequency and upkeep, licence, known limitations, citation, version and changelog.

Start with [COMMON.md](COMMON.md): record states, sources, links, the publication rule, verification dimensions, evidence classes, dates, licence and citation conventions shared by all datasets. Fields whose meaning could not be determined from the code are listed in [GAPS.md](GAPS.md).

**Databases vs observatories** (owner decision of 1 Dec 2026): databases are the record of how AI is governed (laws and provisions, regulators, enforcement, incidents, public-sector algorithms, remedies, impact assessments, evaluations and audits, standards); observatories watch AI itself and its effects. A legal or official governance instrument lives in a database, once; an observatory may show it only as a view that links back.

## Databases

| Codebook | Dataset id | Unit | Data dictionary |
|---|---|---|---|
| [AI Incident Map](incident-map.md) | `incident-map` | case | [json/incident-map.json](json/incident-map.json) |
| [Global AI Law & Standards Database](law-and-standards.md) | `law-and-standards` | record | [json/law-and-standards.json](json/law-and-standards.json) |
| [AI Law Provision Matrix (with threshold values)](law-provision-matrix.md) | `law-provision-matrix` | cell | [json/law-provision-matrix.json](json/law-provision-matrix.json) |
| [Global Algorithm Register](algorithm-register.md) | `algorithm-register` | system | [json/algorithm-register.json](json/algorithm-register.json) |
| [AI Enforcement & Litigation Tracker](enforcement.md) | `enforcement` | action | [json/enforcement.json](json/enforcement.json) |
| [AI Impact Assessment Registry](impact-assessments.md) | `impact-assessments` | assessment | [json/impact-assessments.json](json/impact-assessments.json) |
| [AI System Evaluation & Audit Database](evaluations.md) | `evaluations` | evaluation | [json/evaluations.json](json/evaluations.json) |
| [AI Accountability & Remedy Database](accountability.md) | `accountability` | mechanism | [json/accountability.json](json/accountability.json) |
| [Standards Implementation Tracker](standards-implementation.md) | `standards-implementation` | piece of implementation evidence | [json/standards-implementation.json](json/standards-implementation.json) |
| [AI Governance Implementation Database](governance-implementation.md) | `governance-implementation` | observation | [json/governance-implementation.json](json/governance-implementation.json) |
| [aipolicy Bias Registry](bias-registry.md) | `bias-registry` | report | [json/bias-registry.json](json/bias-registry.json) |

## Observatory record types (the items the trackers read)

| Codebook | Dataset id | Unit | Data dictionary |
|---|---|---|---|
| [AI Models](ai-models.md) | `ai-models` | model | [json/ai-models.json](json/ai-models.json) |
| [Research Publications](research-publications.md) | `research-publications` | publication | [json/research-publications.json](json/research-publications.json) |
| [Field Developments](observatory-developments.md) | `observatory-developments` | development | [json/observatory-developments.json](json/observatory-developments.json) |
| [Safety Commitments](safety-commitments.md) | `safety-commitments` | commitment | [json/safety-commitments.json](json/safety-commitments.json) |
| [Safety Frameworks](safety-frameworks.md) | `safety-frameworks` | framework version | [json/safety-frameworks.json](json/safety-frameworks.json) |
| [Strategic Measures](strategic-measures.md) | `strategic-measures` | measure | [json/strategic-measures.json](json/strategic-measures.json) |
| [AI Risk Register](ai-risk-register.md) | `ai-risk-register` | statement | [json/ai-risk-register.json](json/ai-risk-register.json) |
| [AI Security Incidents & Attacks](ai-security-incidents.md) | `ai-security-incidents` | incident report | [json/ai-security-incidents.json](json/ai-security-incidents.json) |
| [AI Risk Assessments by Governments](ai-risk-assessments.md) | `ai-risk-assessments` | assessment | [json/ai-risk-assessments.json](json/ai-risk-assessments.json) |
| [AI Socioeconomic Evidence](socioeconomic-evidence.md) | `socioeconomic-evidence` | study | [json/socioeconomic-evidence.json](json/socioeconomic-evidence.json) |
| [AI Socioeconomic Indicators](socioeconomic-indicators.md) | `socioeconomic-indicators` | series | [json/socioeconomic-indicators.json](json/socioeconomic-indicators.json) |
| [Public Opinion on AI](public-opinion-ai.md) | `public-opinion-ai` | survey result | [json/public-opinion-ai.json](json/public-opinion-ai.json) |

## Observatories and their trackers

| Codebook | Trackers | Data dictionary |
|---|---|---|
| [Frontier AI & Model Intelligence Observatory](observatory-frontier-ai.md) | Model tracker, Model disclosure, Compute & infrastructure, Developer profiles | [json/observatory-frontier-ai.json](json/observatory-frontier-ai.json) |
| [AI Research Intelligence Observatory](observatory-ai-research.md) | Research Publications (database), Conference calendar | [json/observatory-ai-research.json](json/observatory-ai-research.json) |
| [AI Safety & Alignment Observatory](observatory-ai-safety.md) | Commitments vs delivery, Safety frameworks, Safety research | [json/observatory-ai-safety.json](json/observatory-ai-safety.json) |
| [AI Risk Intelligence Observatory](observatory-ai-risk.md) | Risk register, Security incidents & attacks, Official risk assessments | [json/observatory-ai-risk.json](json/observatory-ai-risk.json) |
| [AI Geopolitics & Strategic Intelligence Observatory](observatory-ai-geopolitics.md) | Compute & capability thresholds in law, Export controls & chip policy | [json/observatory-ai-geopolitics.json](json/observatory-ai-geopolitics.json) |
| [AI Socioeconomic Impact Observatory](observatory-ai-socioeconomic.md) | Evidence tracker, Official indicators, Public opinion | [json/observatory-ai-socioeconomic.json](json/observatory-ai-socioeconomic.json) |

Not covered: AI Policy News and aipolicy Monthly (publications, not datasets); the AI Procurement & Vendor Database (retired, removed from the public platform).

## How these codebooks are made and versioned

- **From the code, not the prose.** Fields, labels, vocabularies, required rules, checklists and derived values are read from the dataset definitions (`api/src/modules/datasets/*/definition.ts`, `api/src/incidents/constants.ts`, `api/src/algorithms/constants.ts`, `api/src/intel/taxonomy.ts`, `api/src/modules/datasets/*/codebook.ts`); column types and database rules from the migrations applied to an empty database; upkeep from the Target Registry; inclusion criteria and tracker definitions from `api/src/modules/observatories/trackers/`. Catalogue texts (description, coverage, limitations, licence scope, citation) are the `ds_datasets` rows the migrations write.
- **Wording status.** Text marked "DRAFT" in the code is quoted as DRAFT: it awaits the owner's approval and may change.
- **Versioning.** The release number applies to the whole set. A change of a field, a vocabulary or a rule in the code is a new codebook version: patch for wording, minor for additions, major for a change of meaning. Each codebook's changelog lists its versions and the migrations that shaped its tables. The AI Law Provision Matrix keeps its own coding-codebook versions (v1–v3) in addition.
- **Machine-readable dictionary served by the API.** Listed datasets also serve `<api>/dictionary.json` (`api/src/routes/dictionary.ts`), hashed as `dictionary_version`; the JSON files here add the rules, vocabularies and provenance that the served dictionary does not carry.
- **Licence of these codebooks:** CC BY 4.0 (aipolicy's own work). Quotations of third-party sources inside them keep their own terms.

## Changelog

| Release | Date | Change |
|---|---|---|
| 1.0.0 | 2026-12-01 | First release: 11 database codebooks (incl. the Provision Matrix and the Bias Registry aggregates), 12 observatory record types, 6 observatories with 17 trackers, COMMON.md and GAPS.md; 29 JSON data dictionaries. |
