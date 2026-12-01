# AI Governance Implementation Database — codebook

**Codebook version 1.0.0** · written 2026-12-01 from the code · dataset id `governance-implementation` · catalogue status `in_development`, listed in the public catalogue.

Machine-readable data dictionary: [`json/governance-implementation.json`](json/governance-implementation.json). Shared conventions: [COMMON.md](COMMON.md). Sources of truth: `api/src/modules/datasets/governance-implementation/codebook.ts` (indicator seed, layers, value statuses), `derive.ts`, `export.ts`, `public-fields.ts`, migrations 145, 146, 257 (`gov_indicators`, `gov_observations`).

## 1. Purpose and scope

Indicators of how AI governance is implemented in each jurisdiction, each observation with its source. Not a ranking. A living database, updated monthly.

Coverage, as the catalogue states it: A living database: it is updated every month, and new values are added only for indicators a researcher has approved, and only after they have been checked against their sources. Jurisdictions in scope are not all covered.

Rules of the codebook file (verbatim code comment):

```text
AI Governance Implementation Observatory — the DRAFT codebook (brief §4.10; docs/GOVERNANCE-IMPLEMENTATION.md).

 Seeded from the brief's dimensions as a starting point for the researchers. EVERY entry is a draft awaiting a
 researcher's approval: nothing here is a methodology, and no value of a draft indicator is ever public. Researchers may
 change any field (a change makes a new version) or withdraw an indicator. The seed never overwrites an indicator that
 exists (a person's edits are kept).

 Rules of this file:
   * Never a composite score, an index or a ranking: each indicator is observed on its own, per jurisdiction and period.
   * A "no" is a value like any other: it needs an official source that states it. Absence of evidence is the state
     "no evidence found" (with what was searched and when), never "no"; nothing collected yet is "not collected".
   * `derivation` names a written rule (derive.ts) that PROPOSES a value from the platform's own published data exactly as
     the coding rules say; a person confirms each proposal. A derivation never proposes "no" or a missing-data state.
 ------------------------------------------------------------------ shared wording of the seed
```

Inclusion: an indicator is observed only once a researcher has approved its definition (`gov_indicators.status = approved`); no value of a draft indicator is ever public. A value is recorded only with its source and the evidence its coding rules require (constraint `gov_obs_value_with_source_and_evidence`).

## 2. Unit of observation

One **observation** = one indicator × one jurisdiction × one period (`gov_observations`; `period` is the calendar year the observation describes, `as_of` the date the status was last confirmed in a source). The **codebook** (`gov_indicators`) is the second table: one row per indicator, versioned. Never a composite score, an index or a ranking (constraint `gov_indicator_not_composite` refuses those words in an indicator's name or unit).

## 3. Fields of an observation (`gov_observations`)

| Column | Type | Schema note |
|---|---|---|
| `id` | bigint |  |
| `indicator_id` | text |  |
| `indicator_version` | integer |  |
| `jurisdiction` | text |  |
| `period` | text | the year (or date) the observation describes |
| `as_of` | text | the date the status was last confirmed in a source |
| `value_status` | text |  |
| `value_code` | text |  |
| `value_number` | numeric |  |
| `value_currency` | text |  |
| `value_date` | text |  |
| `value_text` | text |  |
| `source_url` | text |  |
| `source_title` | text |  |
| `source_publisher` | text |  |
| `evidence_quote` | text |  |
| `evidence_refs` | jsonb | the platform's published records the value rests on |
| `coding_note` | text |  |
| `search_note` | text | "no evidence found": which sources were searched, with which terms |
| `searched_on` | text |  |
| `review_state` | text |  |
| `origin` | text |  |
| `created_by` | text |  |
| `created_at` | timestamptz |  |
| `updated_at` | timestamptz |  |
| `confirmed_by_staff` | uuid |  |
| `confirmed_by_name` | text |  |
| `confirmed_at` | timestamptz |  |
| `decision_note` | text | internal: why a proposal was rejected, withdrawn or changed |
| `recheck_reason` | text | internal: set when the platform's data no longer gives the confirmed derived value |
| `confirmation_basis` | text |  |
| `confirmation_decision` | text |  |
| `run_id` | bigint |  |
| `collector_job_id` | bigint |  |

Public columns of the observations download: `indicator_id`, `indicator`, `indicator_version`, `jurisdiction`, `jurisdiction_name`, `period`, `as_of`, `value_status`, `value_status_label`, `value`, `value_code`, `value_number`, `value_currency`, `value_date`, `value_text`, `source_url`, `source_title`, `source_publisher`, `evidence_quote`, `evidence_records`, `coding_note`, `search_note`, `searched_on`, `origin`, `confirmed_on`, `licence`, `source_licence`, `url`.

### 3.1 Value status (`value_status`)

| Code | Label | Definition |
|---|---|---|
| `value` | Value recorded | A value with its source and the evidence the coding rules require. |
| `not_collected` | Not collected | No observation has been recorded yet. This says nothing about the jurisdiction. |
| `not_applicable` | Not applicable | The indicator does not apply to this jurisdiction, for the reason recorded (for example, no national level of government of that kind). |
| `no_evidence_found` | No evidence found | A person searched the sources named in the coding rules on the date recorded and found no evidence. This is not a "no". |

None of the missing-data states is shown as 0 or "no". A "no" is a value like any other and needs an official source that states it.

### 3.2 Layers

| Code | Label | Definition |
|---|---|---|
| `de_jure` | De jure | What law and binding official instruments provide (formal rules). |
| `institutional_capacity` | Institutional capacity | Which bodies, mandates, units, registers and resources exist to carry out the rules. |
| `de_facto` | De facto | What is observably done in practice: publications, decisions, entries and other outputs. |

### 3.3 Dates

`period` (`YYYY`, `YYYY-MM` or `YYYY-MM-DD`; the codebook defines it as the calendar year described), `as_of` and `searched_on` (full dates `YYYY-MM-DD`), `value_date` (partial date) are text; patterns are enforced by the database (§5).

## 4. The indicator codebook (`gov_indicators`)

Each indicator has: id (`GOV-XXX-00`), dimension, layer, name, concept, operational definition, unit, value type (categorical, count, amount, date, text), allowed values, source description, coding rules, evidence requirements, missing-data treatment, update frequency (continuous, monthly, quarterly, annually, irregular), limitations, an optional derivation rule, version and status (draft, approved, withdrawn). The table below is the **seed** in `codebook.ts` (origin `seed:brief-2026-11-18`); researchers may edit any field (a change makes a new version) and the live definitions are served with the data (`/v1/governance-implementation`, codebook download). The full text of every definition is in the JSON dictionary. The live definitions may differ from the seed (GAPS.md #11).

| Id | Dimension | Layer | Name | Unit | Value type | Allowed values | Derivation |
|---|---|---|---|---|---|---|---|
| GOV-LEG-01 | legislation | de_jure | AI-specific binding law in force | jurisdiction-year (yes / no) | categorical | yes, no | law_ai_law_in_force |
| GOV-LEG-02 | legislation | de_jure | AI-specific bill or draft law under consideration | jurisdiction-year (yes) | categorical | yes | law_ai_bill_pending |
| GOV-LEG-03 | legislation | de_jure | National AI strategy adopted | jurisdiction-year (yes / no) | categorical | yes, no | law_national_ai_strategy |
| GOV-LEG-04 | legislation | de_jure | Rules on automated decision-making by public bodies in law | jurisdiction-year (yes / no) | categorical | yes, no |  |
| GOV-INS-01 | institutional_responsibilities | de_jure | Competent authority for AI designated in law | jurisdiction-year (yes / no) | categorical | yes, no |  |
| GOV-INS-02 | institutional_responsibilities | institutional_capacity | Central government unit responsible for public-sector AI | jurisdiction-year (yes / no) | categorical | yes, no |  |
| GOV-INS-03 | institutional_responsibilities | institutional_capacity | Coordination mechanism between authorities on AI | jurisdiction-year (yes / no) | categorical | yes, no |  |
| GOV-RCP-01 | regulatory_capacity | institutional_capacity | Staff working on AI supervision (full-time equivalents) | full-time equivalents (as stated) | count |  |  |
| GOV-RCP-02 | regulatory_capacity | institutional_capacity | Budget for AI supervision (as stated) | amount in the stated currency | amount |  |  |
| GOV-RCP-03 | regulatory_capacity | de_jure | Power to obtain information from providers or deployers of AI | jurisdiction-year (yes / no) | categorical | yes, no |  |
| GOV-PST-01 | public_sector_transparency | de_jure | Duty for public bodies to disclose their use of algorithmic or AI systems | jurisdiction-year (yes / no) | categorical | yes, no |  |
| GOV-PST-02 | public_sector_transparency | de_facto | Public bodies publish statements on their AI use | jurisdiction-year (yes) | categorical | yes |  |
| GOV-REG-01 | registers | institutional_capacity | Official public register of algorithmic or AI systems at national or Union level | jurisdiction-year (yes / no) | categorical | yes, no | register_national |
| GOV-REG-02 | registers | institutional_capacity | Official public register of algorithmic or AI systems at sub-national level | jurisdiction-year (yes) | categorical | yes | register_subnational |
| GOV-REG-03 | registers | de_facto | Entries published in the jurisdiction's official registers (as held) | register entries | count |  | register_entries |
| GOV-REG-04 | registers | de_jure | Legal obligation to record systems in a public register | jurisdiction-year (yes / no) | categorical | yes, no |  |
| GOV-IAS-01 | impact_assessment | de_jure | Required impact assessment of algorithmic or AI systems used by public bodies | jurisdiction-year (yes / no) | categorical | yes, no |  |
| GOV-IAS-02 | impact_assessment | de_jure | Requirement to publish the impact assessment or its summary | jurisdiction-year (yes / no) | categorical | yes, no |  |
| GOV-IAS-03 | impact_assessment | de_facto | Completed impact assessment published | jurisdiction-year (yes) | categorical | yes | impact_assessment_published |
| GOV-PRC-01 | procurement_transparency | de_jure | AI-specific procurement rules for public buyers | jurisdiction-year (yes / no) | categorical | yes, no |  |
| GOV-PRC-02 | procurement_transparency | de_facto | Award of an AI-related public contract published | jurisdiction-year (yes) | categorical | yes | procurement_award_published |
| GOV-PRC-03 | procurement_transparency | de_facto | Contract text for an AI system published | jurisdiction-year (yes) | categorical | yes |  |
| GOV-OVR-01 | oversight_requirements | de_jure | Human oversight required for high-risk or automated decisions | jurisdiction-year (yes / no) | categorical | yes, no |  |
| GOV-OVR-02 | oversight_requirements | de_jure | Record-keeping or logging requirements for AI systems | jurisdiction-year (yes / no) | categorical | yes, no |  |
| GOV-OVR-03 | oversight_requirements | de_jure | Prohibited AI practices defined in law | jurisdiction-year (yes / no) | categorical | yes, no |  |
| GOV-CMP-01 | complaint_appeal | de_jure | Right to explanation, human review or to contest an automated decision in law | jurisdiction-year (yes / no) | categorical | yes, no | accountability_right_in_law |
| GOV-CMP-02 | complaint_appeal | institutional_capacity | Complaint route documented by an official body | jurisdiction-year (yes) | categorical | yes | accountability_documented_route |
| GOV-CMP-03 | complaint_appeal | de_facto | Complaints about AI or automated decisions reported by a competent body | complaints (as stated, one body) | count |  |  |
| GOV-ENF-01 | enforcement | de_jure | Power to sanction breaches of AI rules | jurisdiction-year (yes / no) | categorical | yes, no |  |
| GOV-ENF-02 | enforcement | de_facto | Final decision by a regulator or court concerning an AI system published | jurisdiction-year (yes) | categorical | yes | enforcement_final_decision |
| GOV-ENF-03 | enforcement | de_facto | Sanctions imposed under AI-specific law (as stated) | sanctions (as stated, one authority) | count |  |  |
| GOV-STD-01 | standards_adoption | de_jure | Technical standard for AI referenced in law or an official act | jurisdiction-year (yes) | categorical | yes | standards_referenced_in_law |
| GOV-STD-02 | standards_adoption | institutional_capacity | National standards body participates in international AI standardisation | jurisdiction-year (membership status) | categorical | participating, observing, not_member |  |
| GOV-STD-03 | standards_adoption | de_facto | Public body states it applies a standard to an AI system | jurisdiction-year (yes) | categorical | yes | standards_use_stated |
| GOV-IND-01 | independent_oversight | institutional_capacity | Independent body with a mandate over public-sector AI use | jurisdiction-year (yes / no) | categorical | yes, no |  |
| GOV-IND-02 | independent_oversight | de_facto | Audit or review of public-sector AI published by an independent body | jurisdiction-year (yes) | categorical | yes |  |
| GOV-IND-03 | independent_oversight | institutional_capacity | Data protection authority with powers over automated decisions | jurisdiction-year (yes / no) | categorical | yes, no |  |
| GOV-PAR-01 | participation | de_facto | Public consultation held on an AI law or strategy | jurisdiction-year (yes) | categorical | yes |  |
| GOV-PAR-02 | participation | institutional_capacity | Standing advisory body on AI that includes civil society | jurisdiction-year (yes / no) | categorical | yes, no |  |
| GOV-RES-01 | research_capacity | institutional_capacity | Public research funding programme dedicated to AI | jurisdiction-year (yes / no) | categorical | yes, no |  |
| GOV-RES-02 | research_capacity | institutional_capacity | Public institute for AI safety, testing or evaluation | jurisdiction-year (yes / no) | categorical | yes, no |  |

## 5. Verification and approval

An indicator becomes usable only when approved by a person (or by a recorded owner decision) with a methodology reference; an observation becomes public only when confirmed (`review_state = confirmed`) by a person or a recorded owner decision. A derivation (`origin = derived:<rule>`) only **proposes** a value from the platform's own published data; it never proposes "no" or a missing-data state, and a person confirms each proposal. The initial collection (41 indicators, 79 observations) was published on 24 Nov 2026 by the owner's decision after an independent source check; 53 items were held for a person.

Rules enforced by the database on `gov_observations` (verbatim):

- `gov_obs_confirmation_basis_check`: `CHECK ((confirmation_basis = ANY (ARRAY['person'::text, 'owner_decision'::text])))`
- `gov_obs_confirmed_by_a_person`: `CHECK (((review_state <> 'confirmed'::text) OR ((confirmed_by_name IS NOT NULL) AND (confirmed_at IS NOT NULL) AND ((confirmed_by_staff IS NOT NULL) OR ((confirmation_basis = 'owner_decision'::text) AND (confirmation_decision IS NOT NULL) AND (btrim(confirmation_decision) <> ''::text))))))`
- `gov_obs_derived_states_a_value`: `CHECK (((origin = 'person'::text) OR (value_status = 'value'::text)))`
- `gov_obs_missing_has_no_value`: `CHECK (((value_status = 'value'::text) OR (num_nonnulls(value_code, value_number, value_currency, value_date, value_text) = 0)))`
- `gov_obs_no_evidence_found_documented`: `CHECK (((value_status <> 'no_evidence_found'::text) OR ((search_note IS NOT NULL) AND (btrim(search_note) <> ''::text) AND (searched_on IS NOT NULL))))`
- `gov_obs_not_applicable_explained`: `CHECK (((value_status <> 'not_applicable'::text) OR ((coding_note IS NOT NULL) AND (btrim(coding_note) <> ''::text))))`
- `gov_obs_value_with_source_and_evidence`: `CHECK (((value_status <> 'value'::text) OR ((num_nonnulls(value_code, value_number, value_date, value_text) = 1) AND (source_url IS NOT NULL) AND ((evidence_quote IS NOT NULL) OR (jsonb_array_length(evidence_refs) > 0)))))`
- `gov_observations_as_of_check`: `CHECK (((as_of IS NULL) OR (as_of ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'::text)))`
- `gov_observations_evidence_quote_check`: `CHECK (((evidence_quote IS NULL) OR (length(evidence_quote) <= 1500)))`
- `gov_observations_evidence_refs_check`: `CHECK ((jsonb_typeof(evidence_refs) = 'array'::text))`
- `gov_observations_origin_check`: `CHECK (((origin = 'person'::text) OR (origin ~ '^derived:[a-z_]+$'::text)))`
- `gov_observations_period_check`: `CHECK ((period ~ '^[0-9]{4}(-[0-9]{2}(-[0-9]{2})?)?$'::text))`
- `gov_observations_review_state_check`: `CHECK ((review_state = ANY (ARRAY['proposed'::text, 'confirmed'::text, 'rejected'::text, 'withdrawn'::text])))`
- `gov_observations_searched_on_check`: `CHECK (((searched_on IS NULL) OR (searched_on ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'::text)))`
- `gov_observations_value_currency_check`: `CHECK (((value_currency IS NULL) OR (value_currency ~ '^[A-Z]{3}$'::text)))`
- `gov_observations_value_date_check`: `CHECK (((value_date IS NULL) OR (value_date ~ '^[0-9]{4}(-[0-9]{2}(-[0-9]{2})?)?$'::text)))`
- `gov_observations_value_status_check`: `CHECK ((value_status = ANY (ARRAY['value'::text, 'not_collected'::text, 'not_applicable'::text, 'no_evidence_found'::text])))`

Triggers on `gov_observations`: `gov_observation_matches_indicator`, `gov_observations_person_only`, `gov_observations_run_gate`, `gov_observations_run_stamp_frozen`.

Rules enforced by the database on `gov_indicators` (verbatim):

- `gov_indicator_approval_basis_check`: `CHECK ((approval_basis = ANY (ARRAY['person'::text, 'owner_decision'::text])))`
- `gov_indicator_approved_by_a_person`: `CHECK (((status <> 'approved'::text) OR ((approved_by_name IS NOT NULL) AND (approved_at IS NOT NULL) AND (methodology_ref IS NOT NULL) AND (btrim(methodology_ref) <> ''::text) AND (approved_version = version) AND ((approved_by_staff IS NOT NULL) OR ((approval_basis = 'owner_decision'::text) AND (approval_note IS NOT NULL) AND (btrim(approval_note) <> ''::text))))))`
- `gov_indicator_categorical_has_values`: `CHECK (((value_type <> 'categorical'::text) OR (jsonb_array_length(allowed_values) >= 1)))`
- `gov_indicator_complete_when_approved`: `CHECK (((status <> 'approved'::text) OR ((btrim(concept) <> ''::text) AND (btrim(operational_definition) <> ''::text) AND (btrim(unit) <> ''::text) AND (btrim(source_description) <> ''::text) AND (btrim(coding_rules) <> ''::text) AND (btrim(evidence_requirements) <> ''::text) AND (btrim(missing_data_treatment) <> ''::text) AND (btrim(limitations) <> ''::text))))`
- `gov_indicator_not_composite`: `CHECK ((NOT (lower(((name || ' '::text) || unit)) ~ '\m(score|scores|scoring|index|indices|indexes|rank|ranks|ranked|ranking|rankings|composite|league)\M'::text)))`
- `gov_indicators_allowed_values_check`: `CHECK ((jsonb_typeof(allowed_values) = 'array'::text))`
- `gov_indicators_derivation_check`: `CHECK (((derivation IS NULL) OR (derivation ~ '^[a-z_]+$'::text)))`
- `gov_indicators_id_check`: `CHECK ((id ~ '^GOV-[A-Z]{3}-[0-9]{2}$'::text))`
- `gov_indicators_layer_check`: `CHECK ((layer = ANY (ARRAY['de_jure'::text, 'institutional_capacity'::text, 'de_facto'::text])))`
- `gov_indicators_status_check`: `CHECK ((status = ANY (ARRAY['draft'::text, 'approved'::text, 'withdrawn'::text])))`
- `gov_indicators_update_frequency_check`: `CHECK ((update_frequency = ANY (ARRAY['continuous'::text, 'monthly'::text, 'quarterly'::text, 'annually'::text, 'irregular'::text])))`
- `gov_indicators_value_type_check`: `CHECK ((value_type = ANY (ARRAY['categorical'::text, 'count'::text, 'amount'::text, 'date'::text, 'text'::text])))`
- `gov_indicators_version_check`: `CHECK ((version >= 1))`

Triggers on `gov_indicators`: `gov_indicator_approved_is_frozen`, `gov_indicators_search`.

## 6. Update frequency and upkeep

| Target Registry (`governance-implementation`) | Value |
|---|---|
| Kind | database |
| How items arrive | the monthly-run step `governance-derive` |
| Default frequency | monthly |
| Monthly run can be started | yes |
| Run items wait for the owner's approval (`gated`) | yes |
| Grace before "stale" | 40 days |
| Minimum precision of a verification campaign | not set |
| Public "Updates" label follows the schedule | no — Public label "irregular" kept until the owner approves new wording: values are confirmed one by one as they are found. |
| Catalogue update frequency | irregular |

## Licence

aipolicy's own work: **CC BY 4.0** (https://creativecommons.org/licenses/by/4.0/). Catalogue wording: "aipolicy's own work in this observatory (the indicator codebook and the coding of observations) is available under CC BY 4.0 — reuse with credit to aipolicy. Laws, official pages and reports cited as evidence remain their authors' and keep their own terms." Third-party text keeps its own terms (COMMON.md §8).

## Citation

Template: aipolicy ({year}). AI Governance Implementation Database, {edition}. A Swiss-based research project. https://aipolicy.ai/governance-implementation/ (accessed {accessed}).

Example: aipolicy (2026). AI Governance Implementation Database, data as of 2026-12-01. A Swiss-based research project. https://aipolicy.ai/governance-implementation/ (accessed 2026-12-01).

Cite this codebook as: aipolicy (2026). AI Governance Implementation Database — codebook, version 1.0.0. docs/codebooks/governance-implementation.md.

## Known limitations and coverage

- No composite index without a methodology approved by the researchers.
- Each indicator states its own limitations (codebook field `limitations`).
- The Law & Standards Database is not complete; a missing instrument leaves an observation "not collected" (seed limitations).

## Version and changelog

| Version | Date | Change |
|---|---|---|
| 1.0.0 | 2026-12-01 | First published codebook, written from the code as it stands on this date. |

Migrations that create or change the tables (`gov_indicators`, `gov_observations`):

- `145_governance_implementation.sql` — M3.25–M3.27: AI Governance Implementation Observatory (brief §4.10; migration-plan Phase 3; docs/GOVERNANCE-IMPLEMENTATION.md).
- `146_governance_implementation_listed.sql` — Owner decision of 18 November 2026, evening (docs/architecture/DECISIONS.md, "Procurement decisions", item 1: the
- `257_publication_owner_decision.sql` — Publication by the owner's decision of 24 November 2026 (docs/architecture/DECISIONS.md, "Publish the initial
- `286_ke_records.sql` — aipolicy 2.0, Phase 2, WP2.1 — the common record layer of the Knowledge Engine (docs/KNOWLEDGE-ENGINE.md §2;
- `287_ke_types.sql` — aipolicy 2.0, Phase 2, WP2.2 — entity and relationship types of the knowledge graph (docs/KNOWLEDGE-ENGINE.md §3;
- `288_ke_graph.sql` — aipolicy 2.0, Phase 2, WP2.2 — knowledge graph read support (docs/KNOWLEDGE-ENGINE.md §3–§4).
- `290_observatory_records.sql` — aipolicy 2.0, Phase 3, WP3.1 — the two record types the six intelligence observatories need that no database holds
- `358_run_stamp_gate.sql` — Gate items by their stamped run, not by time (technical backbone review of 1 Dec 2026, §2.3; record contract E15).
- `359_first_release_guard.sql` — The AI first-release guard (technical backbone review of 1 Dec 2026, D5 — Critical; owner decision of 1 Dec 2026
- `361_target_status.sql` — "Last updated", staleness and the public update label per target (technical backbone review of 1 Dec 2026, G3, D9 and
- `362_record_contract_warn.sql` — The record contract, WARN MODE (technical backbone review of 1 Dec 2026, §1 "Record contract" and §7 item 11: start in
