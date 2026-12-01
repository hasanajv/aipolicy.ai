# Global Algorithm Register — codebook

**Codebook version 1.0.0** · written 2026-12-01 from the code · dataset id `algorithm-register` · catalogue status `in_development`, listed in the public catalogue · entry id `AR-` + 10 hexadecimal characters.

Machine-readable data dictionary: [`json/algorithm-register.json`](json/algorithm-register.json). Shared conventions: [COMMON.md](COMMON.md). Sources of truth: `api/src/algorithms/constants.ts` (codes, labels, codebook), `api/src/algorithms/public-fields.ts`, `api/src/algorithms/public-coding.ts`, migrations 034, 037, 176, 180, 193, 205–209, 267 (`algo_systems`, `algo_sources`).

## 1. Purpose and scope

A database of algorithmic and AI systems that public bodies themselves have declared in official registers and inventories. One row is one system as described in one source entry.

Coverage, as the catalogue states it: The register shows what public bodies declare, not everything they use.

Under the dividing rule this is a **database**: public-sector algorithms are part of "the record of how AI is governed".

### Inclusion criteria

The code holds no row-level inclusion test: an entry is included because a registered source lists it. What a source contributes is decided per source ("Kind of record", decided per source, never per row; `KINDS`):

| Kind (`kind`) | Label | Definition |
|---|---|---|
| `official_register` | Official register entry | An entry in a register or inventory kept by the public body itself or by its government. |
| `research_compilation` | Research compilation | A case collected by a public research body from public material (the European Commission Joint Research Centre's Public Sector Tech Watch). It overlaps with official registers and is included for breadth, not for counting. |
| `commercial_ai_category` | Category of commercial AI use | A category of off-the-shelf commercial AI that an agency reports using, as published in the United States federal inventory. It is not one system. |
| `oversight_compendium` | Oversight-body compendium | A system listed in a compendium published by an official oversight body (for example an ombudsman), from what agencies reported to it. |
| `academic_repository` | Academic open repository | A system described in an openly licensed repository kept by a university research group. |
| `non_official_open_database` | Non-official open database | A system listed in an openly licensed database kept by a civil-society observatory, not by the public body. |
| `official_survey` | Official survey | A project reported in an official survey (for example a national council's survey of AI projects in courts). |

A source that is only listed, with no entry taken from it, has no kind of record. Rules (docs/ALGORITHM-REGISTER.md "Rules"): source text stays in its original language; nothing is translated or invented; empty means "not stated by the source"; a system that disappears from its source is kept and marked withdrawn with the date; the register shows what public bodies declare, not everything they use.

Description rule (verbatim, `DESCRIPTION_RULE`): From the register's own fields, in the original language; nothing is translated. Where a register describes a system in several fields, they are joined into one description, usually each under a label naming the field. Formatting such as HTML tags is removed. Descriptions longer than about 4,000 characters are cut; the cut is marked in the text or in the notes.

## 2. Unit of observation

One row is one system as described in **one source entry** (`algo_systems`). The same system listed by two sources is two rows, flagged as possibly the same system (`possible_duplicate_of`), never merged. The id is derived from the source and the entry's id in that source, so it stays the same from one monthly snapshot to the next.

## 3. Fields

Columns in the order of the export (`EXPORT_COLUMNS`). "Origin" is the codebook's own classification of each column: **source** (taken from the source), **mapped** (source wording mapped to a code), **derived** (our classification by written rule), **provenance**, **ours** (aipolicy's bookkeeping).

| Column | Label | Type | Origin | Values | Meaning (from code) |
|---|---|---|---|---|---|
| `id` | Register ID | text | ours |  | Our identifier for the row. It is derived from the source and the entry's id in that source, so it stays the same from one monthly snapshot to the next. (schema note: 'AR-' + 10 hex of sha256(source_id, source_record_id): stable across snapshots) |
| `kind` | Kind of record | text | ours | see §1 | What sort of source the row comes from: an official register entry, a research compilation, a category of commercial AI use, an oversight-body compendium, an academic repository, a non-official open database or an official survey. Decided per source. |
| `jurisdiction` | Country code | text | source |  | ISO 3166-1 alpha-2 code of the country of the public body; EU for EU institutions. |
| `country` | Country | computed | source |  | ISO 3166-1 alpha-2 code of the country of the public body; EU for EU institutions. |
| `level` | Level of government | text | source | see §3.1 `level` | national, regional, local, supranational, other_public. |
| `subnational_unit` | State / region / city | text |  |  |  |
| `public_body` | Public body | text | source |  | The body that uses or owns the system, as the source writes it. |
| `public_body_type` | Type of body | text | derived | see §3.1 `public_body_type` | Filled only where it follows from a source field; otherwise empty. |
| `name_original` | System name (as published) | text | source |  | From the register's own fields, in the original language; nothing is translated. Where a register describes a system in several fields, they are joined into one description, usually each under a label naming the field. Formatting such as HTML tags is removed. Descriptions longer than about 4,000 characters are cut; the cut is marked in the text or in the notes. |
| `name_en` | English name (if the source gives one) | text | source |  | Only where the source itself provides an English version. |
| `language` | Language | text |  |  |  |
| `description_original` | Description (as published) | text | source |  | From the register's own fields, in the original language; nothing is translated. Where a register describes a system in several fields, they are joined into one description, usually each under a label naming the field. Formatting such as HTML tags is removed. Descriptions longer than about 4,000 characters are cut; the cut is marked in the text or in the notes. |
| `status` | Status | text | mapped | see §3.1 `status` | in_use, in_development, pilot, decommissioned, planned, not_stated; mapped from the source wording shown next to it. |
| `src_status` | Status (source wording) | text | mapped |  | in_use, in_development, pilot, decommissioned, planned, not_stated; mapped from the source wording shown next to it. |
| `start_date` | In use since | text | source |  | As stated by the source. |
| `end_date` | Ended | text | source |  | As stated by the source. |
| `policy_area` | Policy area (derived) | text | derived | see §3.1 `policy_area` | One of 19 areas. Basis source_field = mapped from the source's own category; human_confirmed = confirmed by a person; not_coded = no rule fired. A code assigned only by a keyword rule is not published until a person has checked it: the cell is empty and the basis reads not_checked. |
| `policy_area_basis` | Policy area: basis | text |  | see §3.1 `basis` |  |
| `function` | What it does (derived) | text | derived | see §3.1 `function` | Function of the system, from the source's own task label (source_field) or confirmed by a person (human_confirmed). A code assigned only by a keyword rule is not published until a person has checked it: the cell is empty and the basis reads not_checked. |
| `function_basis` | Function: basis | text |  | see §3.1 `basis` |  |
| `technology` | Technology (derived) | text | derived | see §3.1 `technology` | rule_based, machine_learning, generative_ai, computer_vision, natural_language_processing, robotic_process_automation, statistical_model, mixed, not_stated. |
| `technology_basis` | Technology: basis | text |  | see §3.1 `basis` |  |
| `automation_level` | Role in decisions | text | derived | see §3.1 `automation_level` | Only from explicit source statements: fully_automated_decision, human_decides_with_support, no_decision_about_individuals, not_stated. Shown where the source has a field for it (source_field) or a person has confirmed it (human_confirmed). A code assigned only by a keyword rule is not published until a person has checked it: the cell is empty and the basis reads not_checked. |
| `automation_basis` | Role: basis | text |  | see §3.1 `basis` |  |
| `src_category` | Category (source wording) | text |  |  |  |
| `src_risk_label` | Risk / impact label (source wording) | text | source |  | The source's own classification, verbatim (for example a Canadian impact level or a US "rights-impacting" flag). Labels from different sources are not comparable. |
| `impact_assessment` | Impact assessment | text | source | see §3.1 `impact_assessment` | yes or no only where the source has an explicit field; otherwise not_stated. |
| `impact_assessment_detail` | Impact assessment: detail | text |  |  |  |
| `personal_data` | Personal data | text | source | see §3.1 `personal_data` | yes or no only where the source has an explicit field; otherwise not_stated. |
| `human_oversight_original` | Human oversight (as published) | text | source |  | The source's own text. |
| `legal_basis_original` | Legal basis (as published) | text | source |  | The source's own text. |
| `developer` | Developer / supplier | text | source |  | Supplier as written; in_house, external, mixed or not_stated. |
| `developer_type` | Developed | text | source | see §3.1 `developer_type` | Supplier as written; in_house, external, mixed or not_stated. |
| `contact_original` | Contact (organisation) | text | source |  | Organisational contact only. Personal names and personal e-mail addresses are removed. |
| `source_name` | Source register | computed |  |  |  |
| `source_id` | Source ID | text |  |  |  |
| `source_record_id` | ID in source | text |  |  |  |
| `entry_url` | Link to the entry | text | provenance |  | The entry's page in the official source, or the file it was taken from. |
| `source_updated` | Source last updated | text | provenance |  | The source's own date for the entry, and when we retrieved it (UTC). |
| `retrieved_at` | Retrieved (UTC) | timestamptz | provenance |  | The source's own date for the entry, and when we retrieved it (UTC). |
| `possible_duplicate_of` | Possibly the same system as | text | ours |  | Another row with the same country, body and name from a different source. A flag for review; nothing was merged. (schema note: id of a row with the same country, body and name in another source) |
| `notes` | Notes | text |  |  |  |
| `first_seen` | First seen (snapshot) | text | ours |  | The monthly snapshot in which the row first appeared, and the latest snapshot in which its source still listed it. |
| `last_seen` | Last seen (snapshot) | text | ours |  | The monthly snapshot in which the row first appeared, and the latest snapshot in which its source still listed it. |
| `withdrawn_at` | Withdrawn from the source | timestamptz | ours |  | The date on which a monthly update no longer found the entry in its source. The row is kept, never deleted. (schema note: set when a refresh no longer finds the entry in its source) |

Withheld codes (verbatim, `WITHHELD_RULE`): A code assigned only by a keyword rule is not published until a person has checked it: the cell is empty and the basis reads not_checked.

### 3.1 Allowed values (`ENUMS`)

**`status`**: `in_use` = In use; `in_development` = In development; `pilot` = Pilot; `planned` = Planned; `decommissioned` = Ended; `not_stated` = Not stated

**`level`**: `national` = National; `regional` = Regional (state, province, region); `local` = Local (city, municipality); `supranational` = Supranational; `other_public` = Other public body

**`policy_area`**: `social_benefits` = Social benefits; `employment` = Employment; `tax_and_revenue` = Tax and revenue; `policing_and_security` = Policing and security; `justice_and_courts` = Justice and courts; `migration_and_borders` = Migration and borders; `health` = Health; `education` = Education; `transport_and_mobility` = Transport and mobility; `environment_and_energy` = Environment and energy; `housing_and_planning` = Housing and planning; `public_services_and_customer_contact` = Public services and customer contact; `internal_administration` = Internal administration; `defence` = Defence; `agriculture_and_food` = Agriculture and food; `economy_and_business` = Economy and business; `culture_and_archives` = Culture and archives; `statistics_and_research` = Statistics and research; `other` = Other; `not_coded` = Not coded

**`function`**: `eligibility_or_entitlement_decision` = Eligibility or entitlement decision; `risk_scoring_or_fraud_detection` = Risk scoring or fraud detection; `prioritisation_or_triage` = Prioritisation or triage; `prediction_or_forecasting` = Prediction or forecasting; `classification_or_detection` = Classification or detection; `matching_or_allocation` = Matching or allocation; `chatbot_or_virtual_assistant` = Chatbot or virtual assistant; `text_generation_or_summarisation` = Text generation or summarisation; `translation_or_transcription` = Translation or transcription; `image_or_video_analysis` = Image or video analysis; `search_or_information_retrieval` = Search or information retrieval; `process_automation` = Process automation; `other` = Other; `not_coded` = Not coded

**`technology`**: `rule_based` = Rule-based; `machine_learning` = Machine learning; `generative_ai` = Generative AI; `computer_vision` = Computer vision; `natural_language_processing` = Natural language processing; `robotic_process_automation` = Robotic process automation; `statistical_model` = Statistical model; `mixed` = Mixed (rules and learning); `not_stated` = Not stated

**`automation_level`**: `fully_automated_decision` = Fully automated; `human_decides_with_support` = A person decides, with support from the system; `no_decision_about_individuals` = No decision about individuals; `not_stated` = Not stated

**`public_body_type`**: `ministry_or_department` = Ministry or department; `agency_or_regulator` = Agency or regulator; `municipality` = Municipality; `regional_government` = Regional government; `police_or_justice` = Police or justice; `health_body` = Health body; `education_body` = Education body; `social_security_body` = Social security body; `tax_or_customs` = Tax or customs; `other` = Other

**`developer_type`**: `in_house` = In-house; `external` = External supplier; `mixed` = In-house and external; `not_stated` = Not stated

**`impact_assessment`**: `yes` = Yes; `no` = No; `not_stated` = Not stated

**`personal_data`**: `yes` = Yes; `no` = No; `not_stated` = Not stated

**`basis`**: `source_field` = Mapped from the source's own category; `rule` = Keyword rule on the source text; `not_coded` = Not coded; `extracted` = Extracted from a structured source field; `human_confirmed` = Confirmed by a person; `not_checked` = Keyword rule, not yet checked by a person: not shown

**`change`**: `new` = New; `changed` = Changed; `withdrawn` = Withdrawn

**`refresh_mode`**: `automatic` = Downloaded again automatically each month; `manual` = Carried forward; updated by hand; `none` = Not in the register

**`automation_feasibility`**: `high` = Stable file or API; `medium` = Structured web pages; `low` = PDF or manual

The database also accepts `extracted` and `ai_suggested` as basis values (constraint, migration 193); `ai_suggested` is reserved and not used while AI is off.

### 3.2 Dates

`start_date` (In use since) and `end_date` (Ended) are as stated by the source, as text; `start_year` is the first year found in `start_date`. `source_updated` is the source's own date for the entry; `retrieved_at` is when aipolicy retrieved it (UTC timestamp). `first_seen` / `last_seen` are monthly snapshot ids (e.g. `2026-11`); `withdrawn_at` is the date a monthly update no longer found the entry. Precision and basis of the source dates are not stored (record contract).

## 4. Status vocabulary

`status` (mapped from the source wording kept in `src_status`): `in_use` = In use; `in_development` = In development; `pilot` = Pilot; `planned` = Planned; `decommissioned` = Ended; `not_stated` = Not stated. Public listing: an entry is public unless hidden by a person (`hidden_at`, with a reason) — a withdrawn entry stays, marked withdrawn. Monthly change types: `new` = New; `changed` = Changed; `withdrawn` = Withdrawn.

## 5. Verification and approval

Entries are not approved one by one: the register reproduces what official sources publish, and every value shows its origin. A person can hide or unhide an entry (with a reason; logged) and confirm or correct one coded field of one entry (`algo_coding_confirmations`; basis becomes `human_confirmed` while the entry's content is unchanged). The source entry itself is never edited. No AI is used.

Verification dimensions: COMMON.md §6.4 (the per-value basis is kept as the native label).

Rules enforced by the database on `algo_systems` (verbatim):

- `algo_systems_automation_basis_values`: `CHECK ((automation_basis = ANY (ARRAY['source_field'::text, 'rule'::text, 'not_coded'::text, 'extracted'::text, 'ai_suggested'::text, 'human_confirmed'::text])))`
- `algo_systems_function_basis_values`: `CHECK ((function_basis = ANY (ARRAY['source_field'::text, 'rule'::text, 'not_coded'::text, 'extracted'::text, 'ai_suggested'::text, 'human_confirmed'::text])))`
- `algo_systems_policy_area_basis_values`: `CHECK ((policy_area_basis = ANY (ARRAY['source_field'::text, 'rule'::text, 'not_coded'::text, 'extracted'::text, 'ai_suggested'::text, 'human_confirmed'::text])))`
- `algo_systems_technology_basis_values`: `CHECK ((technology_basis = ANY (ARRAY['source_field'::text, 'rule'::text, 'not_coded'::text, 'extracted'::text, 'ai_suggested'::text, 'human_confirmed'::text])))`

Triggers on `algo_systems`: `search_index_trg`.

## 6. Update frequency and upkeep

A monthly refresh downloads each source that has an adapter again, compares by id, inserts new rows, records old and new value of every changed field, and marks rows the source no longer lists as withdrawn (kept). A source that fails, or returns fewer than half the rows held for it, keeps its rows untouched. Sources without an automatic download are carried forward as last retrieved (`refresh_mode`). Each refresh that touched a source records a snapshot (`2026-12`, `2026-12-r2`).

| Target Registry (`algorithm-register`) | Value |
|---|---|
| Kind | database |
| How items arrive | the monthly-run step `register-compare` |
| Default frequency | monthly |
| Monthly run can be started | yes |
| Run items wait for the owner's approval (`gated`) | no |
| Grace before "stale" | 10 days |
| Minimum precision of a verification campaign | not set |
| Public "Updates" label follows the schedule | yes |
| Catalogue update frequency | monthly |

## Licence

aipolicy's own work: **CC BY 4.0** (https://creativecommons.org/licenses/by/4.0/). Catalogue wording: "aipolicy's own work in this database (summaries, classifications, structure and codebook) is available under CC BY 4.0 — reuse with credit to aipolicy. Entries copied from official registers keep each register's licence, listed under Sources." Third-party text keeps its own terms (COMMON.md §8).

## Citation

Template: aipolicy ({year}). Global Algorithm Register, {edition}. A Swiss-based research project. https://aipolicy.ai/intelligence-hub/algorithm-register/ (accessed {accessed}).

Example: aipolicy (2026). Global Algorithm Register, data as of 2026-12-01. A Swiss-based research project. https://aipolicy.ai/intelligence-hub/algorithm-register/ (accessed 2026-12-01).

Cite this codebook as: aipolicy (2026). Global Algorithm Register — codebook, version 1.0.0. docs/codebooks/algorithm-register.md.

## Known limitations and coverage

- It is not a list of all algorithms governments use. It contains only what public bodies have chosen, or been required, to declare. A country with many rows is a country that publishes more, not necessarily one that uses more. Bodies exempt from declaring (for example defence and intelligence) are absent.
- Names and descriptions in the "as published" fields are taken from the official source's own fields, in their original language; nothing is translated. Where a source describes a system in several fields, they are joined into one description, usually each under a label naming the field; formatting such as HTML tags is removed; descriptions longer than about 4,000 characters are cut, and the cut is marked in the text or in the notes. An empty field means the source does not state it; nothing was guessed.
- Fields marked "derived" (policy area, what it does, technology, role in decisions) are our classifications. They were assigned only by written keyword and mapping rules, and each has a "basis": source_field (mapped from the source's own category), rule (keyword rule on the source text) or not_coded. They have not been checked row by row by a person. Policy area, what it does and role in decisions are published only where the source states them (source_field) or a person has confirmed them (human_confirmed); a code from a keyword rule alone is not published until a person has checked it (the field is empty and its basis is not_checked).
- The same system can appear twice when two sources list it (for example a city register and a national one). Such rows are flagged as possibly the same system, not removed.
- Risk and impact labels are each source's own wording. Labels from different sources are not comparable.
- Sources without an automatic monthly download are carried forward as they were last retrieved; each source shows its retrieval date.

## Version and changelog

| Version | Date | Change |
|---|---|---|
| 1.0.0 | 2026-12-01 | First published codebook, written from the code as it stands on this date. |

Migrations that create or change the tables (`algo_systems`, `algo_sources`):

- `034_algorithm_register.sql` — Global Algorithm Register: the second database of the Intelligence Hub (docs/ALGORITHM-REGISTER.md).
- `035_incident_map.sql` — AI Incident Map: a database of the Bias Registry arm (docs/INCIDENT-MAP.md).
- `037_database_audit_fixes.sql` — Fixes from the audit of the two new databases (18 November 2026). Nothing in 034–036 is edited.
- `043_source_registry.sql` — M1.5 (read side) and M1.6 (write side): the central source registry (brief §6; data-architecture.md §3;
- `046_entities.sql` — M1.7: canonical entities (brief §5, §8; data-architecture.md §2; docs/ENTITIES-AND-EVIDENCE.md).
- `047_evidence.sql` — M1.8: documents, passages and claims (brief §6, §7; data-architecture.md §4–§6; docs/ENTITIES-AND-EVIDENCE.md).
- `048_verification_dimensions.sql` — M1.9: record-level verification dimensions (brief §7; data-architecture.md §6; docs/VERIFICATION-DIMENSIONS.md).
- `049_record_versions.sql` — M1.11: record versions and publication states (data-architecture.md §7, §8.1; docs/RECORD-VERSIONS.md).
- `061_search_documents.sql` — M2.12: one search index over every public dataset (docs/SEARCH.md; brief §15 global search, §17 search).
- `065_dataset_licence.sql` — M8.5 (part): data licence of the three public databases (owner decision of 18 November 2026,
- `066_observatory_scaffold.sql` — M3.0: the shared observatory scaffold (docs/OBSERVATORY-SCAFFOLD.md; data-architecture.md §10, §10.2).
- `086_coverage.sql` — M4.11: coverage matrix and population dashboard (brief §19 "coverage matrix per jurisdiction", §27 "per dataset report …
- `095_dedup.sql` — M4.9: one deduplication engine for all datasets (brief §4 dataset 4, §8, §27; docs/DEDUPLICATION.md).
- `165_performance_indexes.sql` — M8.10 — performance review: indexes for hot queries found by the index audit (docs/OPERATIONS.md §5).
- `175_relationships.sql` — M5.1 Typed relationships across every dataset (brief §5; docs/INTELLIGENCE.md §9).
- `176_register_canonical_systems.sql` — M2.8 Canonical Register system records (brief §4 dataset 4: "source-level entries plus canonical system records";
- `180_register_sort_keys.sql` — M8.10 follow-up (docs/OPERATIONS.md §7.4): stored sort keys for the Global Algorithm Register list.
- `193_register_provenance.sql` — M2.10 Algorithm Register: provenance values of the derived codes (docs/ALGORITHM-REGISTER.md "Provenance values").
- `205_register_public_coding.sql` — Algorithm Register: keyword-rule codes are not public until a person checks them (owner, 24 Nov 2026: "Hide until a
- `206_register_landing_pages.sql` — Algorithm Register: two landing pages of the 2026-11 snapshot pointed to a home page (source audit of 24 Nov 2026,
- `208_register_coding_proposals.sql` — Algorithm Register: the 21 coded-field corrections of the source audit of 24 Nov 2026 are PROPOSALS, not a person's
- `267_algo_sources_not_listed.sql` — Accuracy audit 26 Nov 2026: a source of the Algorithm Register source list whose existence could not be confirmed (or
- `281_search_sources.sql` — aipolicy 2.0, Phase 2, WP2.3 — global search, part 1: one registry of search sources and the index columns for the
- `283_search_rebuild.sql` — aipolicy 2.0, Phase 2, WP2.3 — global search, part 3: the first fill of the new columns (arm, evidence class, record
- `286_ke_records.sql` — aipolicy 2.0, Phase 2, WP2.1 — the common record layer of the Knowledge Engine (docs/KNOWLEDGE-ENGINE.md §2;
- `288_ke_graph.sql` — aipolicy 2.0, Phase 2, WP2.2 — knowledge graph read support (docs/KNOWLEDGE-ENGINE.md §3–§4).
- `290_observatory_records.sql` — aipolicy 2.0, Phase 3, WP3.1 — the two record types the six intelligence observatories need that no database holds
- `309_register_public_coding_narrow.sql` — WP7.2 load-test follow-up (docs/OPERATIONS.md §9.8): the same view algo_public_coding (migration 205), cheaper to join.
- `361_target_status.sql` — "Last updated", staleness and the public update label per target (technical backbone review of 1 Dec 2026, G3, D9 and
- `362_record_contract_warn.sql` — The record contract, WARN MODE (technical backbone review of 1 Dec 2026, §1 "Record contract" and §7 item 11: start in
