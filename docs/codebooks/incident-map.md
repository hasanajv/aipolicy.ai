# AI Incident Map — codebook

**Codebook version 1.0.0** · written 2026-12-01 from the code · dataset id `incident-map` · catalogue status `in_development`, listed in the public catalogue · case id `IM-` + 6 hexadecimal characters.

Machine-readable data dictionary: [`json/incident-map.json`](json/incident-map.json). Shared conventions: [COMMON.md](COMMON.md). Sources of truth: `api/src/incidents/constants.ts` (vocabularies, field labels, codebook, methodology), `api/src/incidents/public-fields.ts`, migrations 035–038, 071–073, 191 (`im_cases`, `im_sources`, `im_timeline`).

## 1. Purpose and scope

The AI Incident Map is a sourced record of documented cases in which an automated or AI system harmed people, or is alleged in legal proceedings to have done so. It is being built by aipolicy, a Swiss-based research project, as part of its Bias Registry. One entry is one case: one system, one organisation, one course of events.

What it is not (verbatim from `METHODOLOGY.what_it_is_not`):

- It is not a complete list. It contains the cases we could trace to sources we opened and read. A country with more cases is not necessarily a country with more harm: it may simply publish more court and regulator decisions.
- It is not a judgment of our own. Each case shows how far the matter has got with a court, a regulator or an inquiry, and nothing beyond that.
- It is separate from the reports that people send to the Bias Registry. Those reports are confidential and are not shown here.

Under the dividing rule this is a **database** (incidents are part of "the record of how AI is governed").

### Inclusion criteria (verbatim, `METHODOLOGY.inclusion`)

A case is included when all of the following hold.

- The system is automated decision-making, algorithmic scoring or profiling, AI or machine learning, biometric recognition, or generative AI. Automated systems without AI are included when they made decisions about people at scale, and are marked as rule-based automation.
- The harm concerns people: discrimination, wrongful denial of a benefit or service, wrongful arrest, financial loss, privacy or data-protection violations through automated processing or biometric surveillance, physical harm, loss of work, and similar.
- The case rests on sources we retrieved and read: court rulings, regulator decisions, official inquiries and audits, the organisation's own statements, peer-reviewed studies, and press or civil-society reporting.
- Every statement in the entry (summary, numbers, dates, outcome, legal status) is supported by a listed source. Numbers are given as the source gives them.

Excluded:

- Pure data breaches, ordinary software outages and purely hypothetical risks.
- Cases we could not trace to at least two independent press or civil-society sources, or one in-depth investigation with documents.
- Records copied from other incident databases. We use such databases only to find the underlying court, regulator or press sources, which we then open.

Wording rules:

- Summaries are written in our own words and in neutral language. We use no words of blame beyond what the deciding body found.
- Pending and settled matters are described as allegations ("alleges", "according to the complaint"). A settlement without admission is never described as a finding.
- Private individuals are not named, even where the press names them. The formal name of published litigation may appear. Organisations, public bodies and public officials acting officially are named.

Monthly intake keyword rule (`DEFAULT_KEYWORDS`; editable in settings): "algorithm", "algorithmic", "automated decision", "automated decision-making", "automated processing", "artificial intelligence", "AI", "machine learning", "facial recognition", "face recognition", "biometric", "profiling", "chatbot", "generative AI", "deepfake", "predictive policing", "credit scoring", "automated system", "robodebt", "scoring", "algorithme", "intelligence artificielle", "reconnaissance faciale", "biométrique", "biométrie", "profilage", "décision automatisée", "Algorithmus", "künstliche Intelligenz", "Gesichtserkennung", "biometrisch", "automatisierte Entscheidung", "KI", "algoritme", "kunstmatige intelligentie", "gezichtsherkenning", "biometrische", "geautomatiseerde besluitvorming", "profilering", "algoritmo", "intelligenza artificiale", "riconoscimento facciale", "biometrico", "biometrici", "profilazione", "decisione automatizzata", "inteligencia artificial", "reconocimiento facial", "biométrico", "decisión automatizada", "elaboración de perfiles", "algoritm", "artificiell intelligens", "ansiktsigenkänning", "biometri", "automatiserat beslut". A match only proposes a candidate.

## 2. Unit of observation

One case: one system, one organisation, one course of events (`im_cases`, catalogue unit `case`). Each case has a permanent id (IM- and six characters). It does not change when the case is edited. Each case has an ordered source list (`im_sources`; the first source is the strongest) and a dated timeline (`im_timeline`).

## 3. Fields

Public columns, in the order of the CSV/Excel export (`EXPORT_COLUMNS`). Meaning from the codebook in code (`CODEBOOK`) and the schema notes; "Required" = `REQUIRED_FIELDS` (needed before review/publication).

| Column | Label | Type | Required | Values | Meaning (from code) |
|---|---|---|---|---|---|
| `id` | Case ID | text | no |  | The permanent id of the case on the map (IM- and six characters). It does not change. (schema note: public id, 'IM-' + 6 hex characters of the hash of the key; never changes) |
| `title` | Title | text | yes |  | A neutral description of the case, in our own words. |
| `case_name` | Formal case name | text | no |  | The name or number of the litigation or decision, where there is one. |
| `country` | Country code | text | yes |  | Where the harm occurred (the main country), as an ISO 3166-1 code and by name. (schema note: ISO 3166-1 alpha-2, where the harm occurred) |
| `country_name` | Country | computed | no |  | Where the harm occurred (the main country), as an ISO 3166-1 code and by name. |
| `other_countries` | Other countries | text[] | no |  |  |
| `place` | Place | text | no |  | The city or region, only where the case concerns a specific place. Empty for cases that concern a whole country. |
| `lat` | Latitude | double precision | no |  | The city or region, only where the case concerns a specific place. Empty for cases that concern a whole country. (schema note: only for a specific place; a country centroid is never stored) |
| `lon` | Longitude | double precision | no |  | The city or region, only where the case concerns a specific place. Empty for cases that concern a whole country. |
| `date_start` | Start (harm or deployment began) | text | yes |  | When the harm or the deployment began (a year, a year and month, or a date). (schema note: YYYY, YYYY-MM or YYYY-MM-DD) |
| `date_key` | Date of the key ruling, decision or report | text | yes |  | The date used to place the case on the timeline. |
| `sector` | Sector | text | yes | see §3.1 | The area of life the system was used in. |
| `system_name` | System name | text | no |  |  |
| `system_type` | Type of system | text | yes | see §3.1 | What kind of system it was, and whether the sources describe it as AI or machine learning, as rule-based automation, or do not say. |
| `ai_involved` | AI involved | text | yes | see §3.1 | What kind of system it was, and whether the sources describe it as AI or machine learning, as rule-based automation, or do not say. |
| `deployer` | Organisation that used the system | text | yes |  | The deployer, as the sources name it. Private individuals are never named. |
| `deployer_type` | Type of organisation | text | yes | see §3.1 |  |
| `developer` | Developer or vendor | text | no |  |  |
| `harm_types` | Types of harm | text[] | yes | see §3.1 | What happened to people, on which grounds where the sources state them, and who was affected in the sources' words. |
| `affected_groups` | Affected groups | text[] | no |  | What happened to people, on which grounds where the sources state them, and who was affected in the sources' words. |
| `protected_grounds` | Protected grounds | text[] | no | see §3.1 | What happened to people, on which grounds where the sources state them, and who was affected in the sources' words. |
| `people_affected` | People affected (as the source states) | text | no |  | The number as the source states it, with its qualifier (for example "about 26,000 families"). |
| `legal_status` | Legal status | text | yes | see §3.1 | How far the matter has got. Pending and settled matters are allegations; a settlement is not a finding of wrongdoing. |
| `status_group` | Status group | text | no | see §3.1 | Established (court, regulator, official inquiry, or acknowledged by the operator), alleged or pending, reported, or not upheld (the claim was rejected, no violation was found, or an earlier decision was annulled: not a finding of harm). |
| `status_as_of` | Status as of | text | yes |  | The date at which our sources establish the legal status. |
| `outcome` | Outcome | text | no |  | Fines, compensation, withdrawal of the system or changes of law, as sourced. Amounts are in the currency of the decision and are not converted. A fine that was annulled is described in the outcome and is not given as a sanction amount. |
| `sanction_amount` | Sanction amount | numeric | no |  | Fines, compensation, withdrawal of the system or changes of law, as sourced. Amounts are in the currency of the decision and are not converted. A fine that was annulled is described in the outcome and is not given as a sanction amount. |
| `sanction_currency` | Sanction currency | text | no |  | Fines, compensation, withdrawal of the system or changes of law, as sourced. Amounts are in the currency of the decision and are not converted. A fine that was annulled is described in the outcome and is not given as a sanction amount. |
| `subject_position` | Position of the organisation | text | no |  | What the organisation has said, for every case that is alleged, pending or reported. Optional where the matter is established or was not upheld. |
| `evidence_grade` | Evidence grade | text | yes | see §3.1 | A: an official document was retrieved. B: the official act is established through two independent secondary sources, or the case rests on a study. C: press or NGO reporting only (at least two independent outlets, or one in-depth investigation); the legal status shown is as those sources report it. |
| `summary` | Summary | text | yes |  |  |
| `what_the_system_did` | What the system did | text | yes |  |  |
| `status_source_url` | Source of the legal status | text | no |  | (schema note: the source that establishes the legal status (import: the first source)) |
| `sources_count` | sources_count | computed | no |  | Number of sources of the case. |
| `first_source_url` | first_source_url | computed | no |  | Address of the first (strongest) source. |
| `published_at` | Published | timestamptz | no |  | (schema note: of the current publication) |
| `updated_at` | Last updated | timestamptz | no |  | Last change to what the public sees. |

Further public fields, shown only while the publication setting `publication.incident_brief_fields_public` is on (`incidents/public-fields.ts`): `region`, `city`, `investigation_date` (date the investigation opened), `proceeding`, `subject_position_date` (date of the organisation's position), and the court, regulator or inquiry body (`authority_entity_id` with `authority_role` ∈ court, regulator, inquiry, ombudsman, other).

Internal fields (never returned by the public API): `collector_confidence` (high / medium; not defined in code, GAPS.md #12), `review_note`, `editor_notes`, `hold_reason`, `state`, `state_reason`, review and import bookkeeping columns.

### 3.1 Allowed values

**`sector`**

| Code | Label | Definition |
|---|---|---|
| `social_benefits` | Social benefits |  |
| `employment` | Employment |  |
| `tax_and_revenue` | Tax and revenue |  |
| `policing_and_security` | Policing and security |  |
| `justice_and_courts` | Justice and courts |  |
| `migration_and_borders` | Migration and borders |  |
| `health` | Health |  |
| `education` | Education |  |
| `transport_and_mobility` | Transport and mobility |  |
| `housing_and_planning` | Housing and planning |  |
| `finance_credit_insurance` | Finance, credit and insurance |  |
| `consumer_and_platforms` | Consumer services and platforms |  |
| `media_and_information` | Media and information |  |
| `public_services` | Public services |  |
| `other` | Other |  |

**`system_type`**

| Code | Label | Definition |
|---|---|---|
| `risk_scoring_or_fraud_detection` | Risk scoring or fraud detection | A system that scores people or cases for risk, or selects them for a fraud check. |
| `eligibility_or_entitlement_decision` | Eligibility or entitlement decision | A system that decides, or prepares the decision, whether a person receives a benefit, a service or a status. |
| `facial_or_biometric_recognition` | Facial or biometric recognition | A system that identifies or verifies people from their face, voice, fingerprints or other body features. |
| `hiring_or_worker_management` | Hiring or worker management | A system used to screen job applicants, or to allocate, monitor, rate or dismiss workers. |
| `credit_or_insurance_scoring` | Credit or insurance scoring | A system that scores people for credit, lending, insurance prices or similar financial decisions. |
| `predictive_policing_or_justice_risk` | Predictive policing or justice risk assessment | A system that predicts where crime may happen or who may offend, or that rates a person's risk in criminal justice. |
| `content_recommendation_or_moderation` | Content recommendation or moderation | A system that ranks, recommends, removes or restricts content or accounts. |
| `generative_ai` | Generative AI | A system that produces text, images, audio or video, such as a chatbot or an image generator. |
| `autonomous_vehicle_or_robot` | Autonomous vehicle or robot | A vehicle or machine that moves or acts without a person controlling each step. |
| `automated_debt_or_enforcement` | Automated debt recovery or enforcement | A system that calculates debts, issues demands or fines, or starts enforcement automatically. |
| `medical_or_health_algorithm` | Medical or health algorithm | A system used in diagnosis, triage, treatment or the allocation of care. |
| `education_assessment_or_proctoring` | Education assessment or proctoring | A system that grades students, predicts results or monitors exams. |
| `other` | Other |  |

**`harm_types`**

| Code | Label | Definition |
|---|---|---|
| `discrimination` | Discrimination |  |
| `wrongful_denial_of_benefit_or_service` | Wrongful denial of a benefit or service |  |
| `financial_loss_or_wrongful_debt` | Financial loss or wrongful debt |  |
| `wrongful_arrest_or_detention` | Wrongful arrest or detention |  |
| `privacy_or_data_protection_violation` | Privacy or data protection violation |  |
| `loss_of_employment_or_opportunity` | Loss of employment or opportunity |  |
| `physical_harm_or_death` | Physical harm or death |  |
| `psychological_harm` | Psychological harm |  |
| `reputational_harm` | Reputational harm |  |
| `denial_of_due_process` | Denial of due process |  |

**`protected_grounds`**

| Code | Label | Definition |
|---|---|---|
| `race_or_ethnicity` | Race or ethnicity |  |
| `nationality_or_migration_status` | Nationality or migration status |  |
| `sex_or_gender` | Sex or gender |  |
| `age` | Age |  |
| `disability` | Disability |  |
| `religion` | Religion |  |
| `socioeconomic_status` | Socioeconomic status |  |
| `sexual_orientation` | Sexual orientation |  |
| `other` | Other |  |
| `none_stated` | None stated in the sources |  |

**`legal_status`**

| Code | Label | Definition |
|---|---|---|
| `final_court_ruling` | Final court ruling | A court has ruled and, as far as the sources show, the ruling is final (no appeal is pending). |
| `court_ruling_under_appeal` | Court ruling, under appeal | A court has ruled, but an appeal is pending or still possible. The ruling may be changed or set aside. |
| `regulator_decision` | Regulator decision | A regulator or supervisory authority has issued a decision (for example a fine or an order) and the sources show no pending appeal. |
| `regulator_decision_under_appeal` | Regulator decision, under appeal | A regulator has issued a decision that the organisation is challenging. The decision may be changed or annulled. |
| `official_inquiry_finding` | Finding of an official inquiry | An official inquiry, audit office, ombudsman or parliamentary committee has published findings. These are official findings, not a court judgment. |
| `acknowledged_by_operator` | Acknowledged by the operator | The organisation that used the system has itself publicly acknowledged the problem. |
| `settlement_no_admission` | Settled without admission | The matter was settled. A settlement is not a finding of wrongdoing, and the organisation did not admit the claims. |
| `pending_litigation` | Pending litigation | A case has been filed and is not decided. The claims are allegations that have not been proven. |
| `regulator_investigation_open` | Regulator investigation open | A regulator has opened an investigation or announced charges. Nothing has been decided. |
| `study_or_audit_finding` | Study or audit finding | A peer-reviewed study, or an analysis the operator itself disclosed, reports the problem. No court or regulator has ruled on it. |
| `reported_only` | Reported only | The case rests on press or civil-society reporting. No court, regulator or official inquiry has made a finding. |
| `claim_rejected_or_no_violation_found` | Claim rejected or no violation found | A court, tribunal or regulator examined the matter and rejected the claim, found no violation, or found the system compliant. |
| `decision_annulled` | Decision annulled | An earlier decision, fine or ban against the organisation was annulled or cancelled by a court, and no later ruling has restored it. |

**`evidence_grade`**

| Code | Label | Definition |
|---|---|---|
| `A` | A: official document | An official primary document was retrieved: a court judgment or order, a regulator's decision or press release, the report of an official inquiry, audit office, ombudsman or parliament, or the operator's own published admission. |
| `B` | B: official act through secondary sources, or a study | The official act is established through at least two independent reputable secondary sources (the primary document could not be retrieved), or the case rests on a peer-reviewed study or the operator's own disclosed analysis. |
| `C` | C: press or civil-society reporting | Press or NGO reporting only (at least two independent outlets, or one in-depth investigation). The legal status shown is as those sources report it. |

**`deployer_type`**

| Code | Label | Definition |
|---|---|---|
| `public_body` | Public body |  |
| `company` | Company |  |
| `police_or_justice` | Police or justice authority |  |
| `other` | Other |  |

**`ai_involved`**

| Code | Label | Definition |
|---|---|---|
| `ai_or_machine_learning` | AI or machine learning | The sources describe the system as artificial intelligence or as a model trained on data. |
| `rule_based_automation` | Rule-based automation | The sources describe a system that applied fixed rules automatically, without a trained model. Included because it made decisions about people at scale. |
| `unclear` | Not clear from the sources | The sources do not say how the system worked. |

**`source_type`**

| Code | Label | Definition |
|---|---|---|
| `court_ruling` | Court ruling |  |
| `regulator_decision` | Regulator decision |  |
| `official_report` | Official report |  |
| `legislative_record` | Legislative record |  |
| `operator_statement` | Statement by the operator |  |
| `peer_reviewed_study` | Peer-reviewed study |  |
| `press` | Press |  |
| `ngo_report` | NGO report |  |

**`change`**

| Code | Label | Definition |
|---|---|---|
| `added` | Added | The case was published on the map. |
| `updated` | Updated | Facts, sources or the timeline of a published case were updated. |
| `status_changed` | Legal status changed | The legal status changed, for example an appeal was decided. |
| `corrected` | Corrected | An error was corrected. The correction note says what changed. |
| `withdrawn` | Withdrawn | The case was taken off the map. |

**`related_kind`**

| Code | Label | Definition |
|---|---|---|
| `law` | Law |  |
| `register_entry` | Register entry |  |
| `other` | Other |  |

### 3.2 Status groups (derived from `legal_status`)

| Group | Label | Definition | Legal statuses in the group |
|---|---|---|---|
| `established` | Established | Decided by a court or regulator, found by an official inquiry, or acknowledged by the organisation itself. | final_court_ruling, regulator_decision, official_inquiry_finding, acknowledged_by_operator |
| `alleged_or_pending` | Alleged or pending | Under appeal, settled without admission, or not yet decided. These are allegations, not findings. | court_ruling_under_appeal, regulator_decision_under_appeal, settlement_no_admission, pending_litigation, regulator_investigation_open |
| `reported` | Reported | Reported by a study, an audit, the press or civil society. No court or regulator has ruled. | study_or_audit_finding, reported_only |
| `not_upheld` | Not upheld | The matter was examined and the claim was not upheld, or an earlier decision against the organisation was annulled. Shown so the record is complete: these are not findings of harm. | claim_rejected_or_no_violation_found, decision_annulled |

The organisation's position is required for the groups `alleged_or_pending` and `reported`; a sanction amount is listed as a sanction only outside `not_upheld` (an annulled fine is told in the outcome).

### 3.3 Dates

`date_start` (when the harm or the deployment began), `date_key` (the date of the key ruling, decision or report; places the case on the timeline), `status_as_of` (the date at which the sources establish the legal status), `investigation_date`, `subject_position_date` and timeline dates are partial dates (`YYYY`, `YYYY-MM`, `YYYY-MM-DD`); precision is the length. The basis of a date is not stored. `year` = the year of `date_key` (else `date_start`).

### 3.4 Sources (`im_sources`) and timeline (`im_timeline`)

| Column | Type | Meaning |
|---|---|---|
| `id` | bigint |  |
| `case_id` | text |  |
| `position` | integer |  |
| `url` | text |  |
| `title` | text |  |
| `publisher` | text |  |
| `type` | text |  |
| `date` | text |  |
| `language` | text |  |
| `retrieved_at` | timestamptz |  |
| `supports` | text |  |
| `quote` | text |  |
| `http_status` | integer |  |
| `last_checked` | timestamptz |  |
| `ok` | boolean |  |
| `check_note` | text |  |

Source type (`im_sources.type`) values: `court_ruling` (Court ruling), `regulator_decision` (Regulator decision), `official_report` (Official report), `legislative_record` (Legislative record), `operator_statement` (Statement by the operator), `peer_reviewed_study` (Peer-reviewed study), `press` (Press), `ngo_report` (NGO report). Official types: `court_ruling`, `regulator_decision`, `official_report`, `legislative_record`.

| Column | Type | Meaning |
|---|---|---|
| `id` | bigint |  |
| `case_id` | text |  |
| `position` | integer |  |
| `date` | text |  |
| `event` | text |  |
| `source_index` | integer | position of the source in im_sources, or null |

## 4. Status vocabulary

| State | Label | Definition |
|---|---|---|
| `candidate` | Candidate | Started from the monthly intake or by hand; not yet ready for review. |
| `in_review` | In review | Waiting for a person to check it against its sources. Not public. |
| `published` | Published | Public on the website and in the app. |
| `rejected` | Rejected | Checked and not accepted. Not public. |
| `unpublished` | Unpublished | Was public and has been taken off. Not public. |

Public list of changes (`change`): `added` — The case was published on the map.; `updated` — Facts, sources or the timeline of a published case were updated.; `status_changed` — The legal status changed, for example an appeal was decided.; `corrected` — An error was corrected. The correction note says what changed.; `withdrawn` — The case was taken off the map.

## 5. Verification and approval

Nothing is published automatically. Every case is checked against its sources before it appears, and every publication, edit and withdrawal is recorded with the name of the person and the time. A monthly check looks for new decisions on official feeds, tests that every source link still works and flags cases whose status needs a new look; it only prepares work for a person and publishes nothing.

Evidence grades: Every case carries an evidence grade that says what kind of source it rests on. Cases below grade C are not included. (values in §3.1).

Legal statuses: Every case shows its legal status and the date at which our sources establish it. The statuses fall into four groups. Cases that are alleged or pending are reviewed at regular intervals, because appeals are decided and investigations are closed. A case whose status is older than the review interval is checked again.

Position of the organisation: For every case that is alleged, pending or reported (not decided by a court or regulator, not found by an official inquiry, not acknowledged by the operator), the entry records what the organisation has said, with its source. For a matter that was not upheld the position is shown where the sources give one. Where a position is required and we found no statement, the entry says so: "No public statement found in the sources consulted". We do not invent or paraphrase a position that was not made.

Corrections: We correct errors openly. When a published case is corrected, the correction is dated and shown on the case page and in the list of changes, and it says what was changed. When a legal status changes (for example, an appeal is decided), the change is recorded with its source. A case that no longer meets the inclusion rules is withdrawn, and the withdrawal is recorded.

Right of reply: Any organisation named in a case can write to us to request a correction or to add its position. Write to info@aipolicy.ai with the case id (for example IM-3FA9C2) and, where possible, a public source for what should be changed. We will answer, correct what is wrong, and add the organisation's position to the entry with its source.

Re-review intervals by status group (default settings, months): alleged_or_pending 6, established 12, reported 12, not_upheld 24; possible duplicates are looked for within 180 days.

Verification dimensions and evidence class: COMMON.md §6.4–6.5 (the legal status, status group and evidence grade stay the case's own labels and are kept verbatim as `native`).

Rules enforced by the database on `im_cases` (verbatim):

- `im_cases_authority_role_check`: `CHECK (((authority_role IS NULL) OR (authority_role = ANY (ARRAY['court'::text, 'regulator'::text, 'inquiry'::text, 'ombudsman'::text, 'other'::text]))))`
- `im_cases_authority_with_role`: `CHECK (((authority_entity_id IS NULL) = (authority_role IS NULL)))`
- `im_cases_city_check`: `CHECK (((city IS NULL) OR (char_length(city) <= 200)))`
- `im_cases_evidence_grade_check`: `CHECK (((evidence_grade IS NULL) OR (evidence_grade = ANY (ARRAY['A'::text, 'B'::text, 'C'::text]))))`
- `im_cases_investigation_date_check`: `CHECK (((investigation_date IS NULL) OR (investigation_date ~ '^\d{4}(-\d{2}(-\d{2})?)?$'::text)))`
- `im_cases_proceeding_check`: `CHECK (((proceeding IS NULL) OR (char_length(proceeding) <= 600)))`
- `im_cases_region_check`: `CHECK (((region IS NULL) OR (char_length(region) <= 200)))`
- `im_cases_state_check`: `CHECK ((state = ANY (ARRAY['candidate'::text, 'in_review'::text, 'published'::text, 'rejected'::text, 'unpublished'::text])))`
- `im_cases_subject_position_date_check`: `CHECK (((subject_position_date IS NULL) OR (subject_position_date ~ '^\d{4}(-\d{2}(-\d{2})?)?$'::text)))`

Triggers on `im_cases`: `search_index_trg`.

## 6. Update frequency and upkeep

The map is planned to be updated once a month. Each update lists what was added, updated, corrected or withdrawn. The date of the data is shown on every page. No AI is used to select, write or publish cases.

| Target Registry (`incident-map`) | Value |
|---|---|
| Kind | database |
| How items arrive | the monthly-run step `incident-map-check` |
| Default frequency | monthly |
| Monthly run can be started | yes |
| Run items wait for the owner's approval (`gated`) | no |
| Grace before "stale" | 10 days |
| Minimum precision of a verification campaign | not set |
| Public "Updates" label follows the schedule | yes |
| Catalogue update frequency | monthly |

## Licence

aipolicy's own work: **CC BY 4.0** (https://creativecommons.org/licenses/by/4.0/). Catalogue wording: "aipolicy's own work in this database (summaries, classifications, structure and codebook) is available under CC BY 4.0 — reuse with credit to aipolicy. Texts and data from other sources keep their own terms; see Sources." Third-party text keeps its own terms (COMMON.md §8).

## Citation

Template: aipolicy ({year}). AI Incident Map, {edition}. A Swiss-based research project. https://aipolicy.ai/registry/incident-map/ (accessed {accessed}).

Example: aipolicy (2026). AI Incident Map, data as of 2026-12-01. A Swiss-based research project. https://aipolicy.ai/registry/incident-map/ (accessed 2026-12-01).

Cite this codebook as: aipolicy (2026). AI Incident Map — codebook, version 1.0.0. docs/codebooks/incident-map.md.

Note from the methodology: The summaries are our own text. Court and regulator documents belong to their publishers and are linked, not copied.

## Known limitations and coverage

- It is not a complete list. It contains the cases we could trace to sources we opened and read. A country with more cases is not necessarily a country with more harm: it may simply publish more court and regulator decisions.
- It is not a judgment of our own. Each case shows how far the matter has got with a court, a regulator or an inquiry, and nothing beyond that.
- It is separate from the reports that people send to the Bias Registry. Those reports are confidential and are not shown here.

- im_cases.subject_position_date: missing subject_position_date_precision, subject_position_date_basis
- im_cases.date_key: missing date_key_precision, date_key_basis
- im_cases.investigation_date: missing investigation_date_precision, investigation_date_basis
- im_cases: history written by application code, not by a shared trigger

## Version and changelog

| Version | Date | Change |
|---|---|---|
| 1.0.0 | 2026-12-01 | First published codebook, written from the code as it stands on this date. |

Migrations that create or change the tables (`im_cases`, `im_sources`, `im_timeline`):

- `035_incident_map.sql` — AI Incident Map: a database of the Bias Registry arm (docs/INCIDENT-MAP.md).
- `036_incident_hold.sql` — AI Incident Map: the hold list. A case can be held for an editorial decision (from the researchers' hold list at
- `037_database_audit_fixes.sql` — Fixes from the audit of the two new databases (18 November 2026). Nothing in 034–036 is edited.
- `038_incident_not_upheld.sql` — AI Incident Map: a fourth status group, "not upheld" (owner's decision of 18 November 2026: every verifiable,
- `042_datasets.sql` — M1.4: dataset metadata registry (docs/architecture/data-architecture.md §9.9).
- `046_entities.sql` — M1.7: canonical entities (brief §5, §8; data-architecture.md §2; docs/ENTITIES-AND-EVIDENCE.md).
- `047_evidence.sql` — M1.8: documents, passages and claims (brief §6, §7; data-architecture.md §4–§6; docs/ENTITIES-AND-EVIDENCE.md).
- `048_verification_dimensions.sql` — M1.9: record-level verification dimensions (brief §7; data-architecture.md §6; docs/VERIFICATION-DIMENSIONS.md).
- `049_record_versions.sql` — M1.11: record versions and publication states (data-architecture.md §7, §8.1; docs/RECORD-VERSIONS.md).
- `061_search_documents.sql` — M2.12: one search index over every public dataset (docs/SEARCH.md; brief §15 global search, §17 search).
- `066_observatory_scaffold.sql` — M3.0: the shared observatory scaffold (docs/OBSERVATORY-SCAFFOLD.md; data-architecture.md §10, §10.2).
- `072_incident_review_fields.sql` — M2.1: record-keeping fields of an Incident Map case (brief §4 "last checked, next review, reviewer"; §19–21
- `073_incident_candidates.sql` — M2.3: Incident Map discovery de-duplicated against existing cases, and manual-source submission in the admin panel.
- `095_dedup.sql` — M4.9: one deduplication engine for all datasets (brief §4 dataset 4, §8, §27; docs/DEDUPLICATION.md).
- `175_relationships.sql` — M5.1 Typed relationships across every dataset (brief §5; docs/INTELLIGENCE.md §9).
- `185_corrections.sql` — M7.5 Corrections and organisation responses for every public dataset (docs/CORRECTIONS.md; brief §3 layer 4, §8,
- `191_incident_brief_fields.sql` — M2.2 Incident Map: the brief's remaining case fields (docs/INCIDENT-MAP.md "Brief fields"; brief §4 dataset 2).
- `281_search_sources.sql` — aipolicy 2.0, Phase 2, WP2.3 — global search, part 1: one registry of search sources and the index columns for the
- `286_ke_records.sql` — aipolicy 2.0, Phase 2, WP2.1 — the common record layer of the Knowledge Engine (docs/KNOWLEDGE-ENGINE.md §2;
- `288_ke_graph.sql` — aipolicy 2.0, Phase 2, WP2.2 — knowledge graph read support (docs/KNOWLEDGE-ENGINE.md §3–§4).
- `290_observatory_records.sql` — aipolicy 2.0, Phase 3, WP3.1 — the two record types the six intelligence observatories need that no database holds
- `361_target_status.sql` — "Last updated", staleness and the public update label per target (technical backbone review of 1 Dec 2026, G3, D9 and
- `362_record_contract_warn.sql` — The record contract, WARN MODE (technical backbone review of 1 Dec 2026, §1 "Record contract" and §7 item 11: start in
