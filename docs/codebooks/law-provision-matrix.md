# AI Law Provision Matrix — codebook of the data

**Codebook version 1.0.0** (data codebook) · written 2026-12-01 from the code · targets `law-provision-matrix` and `law-thresholds` (matrix kind, no separate catalogue row: the matrix attaches to Law & Standards records) · public API `/v1/law-provisions` · coding codebook **version 3** (current).

Machine-readable: [`json/law-provision-matrix.json`](json/law-provision-matrix.json). Sources of truth: `api/src/modules/datasets/law-provisions/codebook.ts` (the coding codebook v1–v3), migrations 341, 342, 355, 359 (`lpm_laws`, `lpm_cells`, `lpm_threshold_values`), docs/LAW-PROVISION-MATRIX.md. This document summarises the coding codebook and links to it; it does not repeat the provision definitions.

## 1. Purpose and scope

Major AI laws are read clause by clause against one list of 31 questions (the coding codebook). Each answer (a **cell**) gives the value, the article, the exact words of the official text, the address and the coding date. The matrix attaches to Law & Standards records and never repeats a law record: title, status, dates and the official address are read live from Law & Standards. It is information, not legal advice; every page, API answer and CSV says so, with the coding date.

Scope rules of the coding codebook (verbatim, version notes): 31 provisions in six themes. Coded from the official text of each instrument only; implementing decrees, guidance and other laws of the same jurisdiction are outside the cell unless the coder note says otherwise. Version 2 added eight boundary sentences after the independent check of the first release. Version 3 (after the independent check of the second release) adds two general rules, six boundary sentences (prohibited practices, threshold, accuracy and security, risk management, impact assessment, penalties) and a users field for thresholds. Who is bound. A duty addressed only to the State or government is coded "partly" with the note "binds the State, not operators"; where the State is bound as a deployer of AI systems, code the duty as for any deployer and note "applies to public bodies as deployers". Implementing instruments. For a decree, regulation or other instrument made under a parent act, a provision is "present" only where the instrument itself states the duty; where it sets only criteria, methods or procedure for a duty created by the parent act, it is coded "partly" with the note "duty in the parent act".

A law is coded only from its official text; if the text cannot be retrieved, the law is not coded (never from a summary).

## 2. Unit of observation

One **cell** = one law × one provision (`lpm_cells`, unique per law and provision). A **law** (`lpm_laws`) is one coded instrument, linked one-to-one to its Law & Standards record (`record_id`). A **threshold value** (`lpm_threshold_values`) is one numeric threshold of the provision `systemic_risk_threshold`; a law with several thresholds keeps them as values of its one threshold provision.

## 3. The coding codebook (summary; full text in `codebook.ts`)

| Version | Released | What changed |
|---|---|---|
| 1 | 2026-12-01 | First version: 31 provisions in six themes. Coded from the official text of each instrument only; implementing decrees, guidance and other laws of the same jurisdiction are outside the cell unless the coder note says otherwise. |
| 2 | 2026-12-01 | 31 provisions in six themes. Coded from the official text of each instrument only; implementing decrees, guidance and other laws of the same jurisdiction are outside the cell unless the coder note says otherwise. Version 2 adds eight boundary sentences after the independent check of the first release (risk management, human oversight, conformity assessment, right to an explanation, redress, penalties, sandboxes, retention periods). |
| 3 | 2026-12-01 | 31 provisions in six themes. Coded from the official text of each instrument only; implementing decrees, guidance and other laws of the same jurisdiction are outside the cell unless the coder note says otherwise. Version 2 added eight boundary sentences after the independent check of the first release. Version 3 (after the independent check of the second release) adds two general rules, six boundary sentences (prohibited practices, threshold, accuracy and security, risk management, impact assessment, penalties) and a users field for thresholds. Who is bound. A duty addressed only to the State or government is coded "partly" with the note "binds the State, not operators"; where the State is bound as a deployer of AI systems, code the duty as for any deployer and note "applies to public bodies as deployers". Implementing instruments. For a decree, regulation or other instrument made under a parent act, a provision is "present" only where the instrument itself states the duty; where it sets only criteria, methods or procedure for a duty created by the parent act, it is coded "partly" with the note "duty in the parent act". |

A released codebook version is never edited: a change of meaning is a new version, and cells coded under the old one keep its number (`lpm_cells.codebook_version`). General rules added in version 3 (verbatim):

- Who is bound. A duty addressed only to the State or government is coded "partly" with the note "binds the State, not operators"; where the State is bound as a deployer of AI systems, code the duty as for any deployer and note "applies to public bodies as deployers".
- Implementing instruments. For a decree, regulation or other instrument made under a parent act, a provision is "present" only where the instrument itself states the duty; where it sets only criteria, methods or procedure for a duty created by the parent act, it is coded "partly" with the note "duty in the parent act".

Themes: `scope` = Scope and definitions; `risk` = Risk approach; `obligations` = Obligations; `gpai` = General-purpose and frontier models; `rights` = Rights and remedies; `governance` = Governance and enforcement.

| Provision key | Theme | Label | Structured values recorded | Not applicable only if absent |
|---|---|---|---|---|
| `ai_definition` | scope | Definition of AI | term (text) |  |
| `territorial_scope` | scope | Territorial scope | extraterritorial (text) |  |
| `exempt_defence` | scope | Exemption: military, defence, national security |  |  |
| `exempt_research` | scope | Exemption: research and development |  |  |
| `exempt_open_source` | scope | Exemption: open source |  |  |
| `risk_tiers` | risk | Risk classification | tiers (list) |  |
| `prohibited_practices` | risk | Prohibited practices | practices (list) |  |
| `high_risk_categories` | risk | High-risk categories | term (text), areas (list) |  |
| `risk_management` | obligations | Risk management |  |  |
| `impact_assessment` | obligations | Impact assessment |  |  |
| `data_governance` | obligations | Data governance |  |  |
| `transparency_users` | obligations | Transparency to users |  |  |
| `content_labelling` | obligations | Labelling of AI-generated content |  |  |
| `human_oversight` | obligations | Human oversight |  |  |
| `accuracy_security` | obligations | Accuracy, robustness and cybersecurity |  |  |
| `documentation_logging` | obligations | Documentation and record-keeping | retention (list) |  |
| `conformity_assessment` | obligations | Conformity or prior assessment |  |  |
| `registration` | obligations | Registration or filing | deadline (text) |  |
| `post_market_monitoring` | obligations | Monitoring after deployment |  |  |
| `incident_reporting` | obligations | Serious-incident reporting | deadline (text), recipient (text) |  |
| `local_representative` | obligations | Local representative |  |  |
| `gpai_obligations` | gpai | Obligations for general-purpose models |  |  |
| `systemic_risk_threshold` | gpai | Threshold for the most capable models | compute (text), revenue (text), users (text) | gpai_obligations |
| `right_explanation` | rights | Right to an explanation | deadline (text) |  |
| `complaint_mechanism` | rights | Complaint mechanism |  |  |
| `redress` | rights | Redress | private_right_of_action (text) |  |
| `enforcement_authority` | governance | Enforcement authority | authority (text) |  |
| `penalties` | governance | Penalties | max_amount (number), min_amount (number), currency (text), turnover_percent (number), basis (text), type (text) |  |
| `sandboxes` | governance | Regulatory sandbox |  |  |
| `entry_into_force` | governance | Entry into force | date (date) |  |
| `application_dates` | governance | Application dates by provision | dates (dates) |  |

### 3.1 Cell values (`value`)

| Code | Label | Definition |
|---|---|---|
| `present` | Present | The text contains the provision as defined, for the persons it regulates. The cell gives the article and a quotation. |
| `partial` | Partly | The text addresses the subject only in part: as a duty to endeavour or a principle, for a narrow group of actors only, by cross-reference to another act, or with the detail left to later rules. The note says which. |
| `absent` | Not found | Not found in the text as coded on the coding date. A statement about the text that was read, not an interpretation: other laws of the same jurisdiction may cover the subject. |
| `not_applicable` | Not applicable | The provision cannot arise because it depends on another provision that the text does not contain (see the codebook entry). |
| `unclear` | Unclear | The text is ambiguous on the point and the coder did not choose. The note explains the ambiguity. |

"Not found" is always a statement about the text that was read on the coding date, never about the law in practice.

## 4. Fields

**`lpm_laws`**

| Column | Type | Schema note |
|---|---|---|
| `id` | text | stable key, e.g. 'eu-ai-act' |
| `record_id` | uuid | the Law & Standards record |
| `short_name` | text | column heading only |
| `jurisdiction` | text | as shown in the matrix (a US state law names its state) |
| `text_version` | text | which version of the text was read |
| `language` | text | language of the text coded |
| `language_note` | text |  |
| `source_url` | text |  |
| `source_note` | text |  |
| `codebook_version` | integer |  |
| `coded_on` | date |  |
| `coder` | text |  |
| `position` | integer |  |
| `record_fingerprint` | text | the record's legal fields when coded or last re-checked |
| `recheck_reason` | text |  |
| `recheck_at` | timestamptz |  |
| `created_at` | timestamptz |  |
| `updated_at` | timestamptz |  |

**`lpm_cells`**

| Column | Type | Schema note |
|---|---|---|
| `id` | bigint |  |
| `law_id` | text |  |
| `codebook_version` | integer |  |
| `provision_key` | text |  |
| `value` | text |  |
| `structured` | jsonb |  |
| `articles` | text | article or section numbers as cited |
| `quote` | text | the exact words of the official text |
| `quote_language` | text |  |
| `quote_translation` | text | aipolicy working translation of a non-English quotation (never official) |
| `source_url` | text |  |
| `coded_on` | date |  |
| `coder` | text |  |
| `note` | text |  |
| `second_pass` | text | result of the coder's second reading of the cell against its quotation |
| `state` | text |  |
| `review_note` | text |  |
| `approved_by_staff` | uuid |  |
| `approved_by_name` | text |  |
| `approved_at` | timestamptz |  |
| `recheck` | boolean |  |
| `recheck_reason` | text |  |
| `recheck_at` | timestamptz |  |
| `version` | integer |  |
| `created_by_kind` | text |  |
| `created_at` | timestamptz |  |
| `updated_at` | timestamptz |  |
| `run_id` | bigint |  |
| `collector_job_id` | bigint |  |
| `approval_basis` | text |  |
| `approval_ref` | text |  |
| `first_published_at` | timestamptz |  |

**`lpm_threshold_values`**

| Column | Type | Schema note |
|---|---|---|
| `id` | bigint |  |
| `record_id` | uuid | the instrument's Law & Standards record |
| `proposal_id` | uuid | … or its pending Law & Standards candidate |
| `law_id` | text | the matrix law, where the instrument is coded |
| `provision_key` | text |  |
| `value_text` | text | as written ("10^25 floating-point operations …") |
| `value_log10` | double precision | 10^25 → 25 (one log scale for every threshold) |
| `unit` | text |  |
| `triggers` | text | what it triggers (our short words; the quote is the source's) |
| `article` | text |  |
| `quote` | text | the instrument's or its authority's exact words |
| `source_url` | text |  |
| `source_publisher` | text |  |
| `status` | text |  |
| `status_quote` | text |  |
| `status_url` | text |  |
| `event_date` | text |  |
| `effective_date` | text |  |
| `date_basis` | text |  |
| `jurisdiction` | text |  |
| `title` | text | our neutral words ("EU AI Act — training-compute threshold …") |
| `verification` | jsonb | e.g. {"fable_5_2": "confirmed", "checked_on": "2026-12-01"} |
| `state` | text |  |
| `review_note` | text |  |
| `approved_by_staff` | uuid |  |
| `approved_by_name` | text |  |
| `approved_at` | timestamptz |  |
| `origin` | text | 'migration 355' \| 'collector:<source id>' \| 'manual' |
| `origin_key` | text | stable key of a collected value (curated entry key) |
| `created_at` | timestamptz |  |
| `updated_at` | timestamptz |  |
| `run_id` | bigint |  |
| `collector_job_id` | bigint |  |
| `approval_basis` | text |  |
| `approval_ref` | text |  |
| `first_published_at` | timestamptz |  |

Quotations are at most 600 characters ("enough to support the cell, within the terms of the official source"); a quotation in another language than English carries a working translation (`quote_translation`).

Threshold units (`unit`): `training_operations`, `operations_per_second`, `business_users`, `revenue`, `other`. Threshold status (`status`): `in_force`, `applies_from`, `adopted`, `announced`, `guidance`, `revoked`, `rescinded` — each only with the words of a source that states it (`status_quote`, `status_url`). `value_log10` places every threshold on one power-of-ten scale (10^25 → 25); thresholds in different units are never compared.

### 4.1 Dates

`coded_on` (date, full) is the coding date shown on every cell. Threshold `event_date` and `effective_date` are partial dates (pattern enforced); `date_basis` is free text (record contract D2: date bases are not yet one vocabulary).

## 5. Status vocabulary

Cells: `candidate`, `published`, `rejected`, `unpublished` (a reason is required to reject or unpublish). A cell flagged `recheck` stays public, marked "under re-check", until a person confirms or corrects it. Threshold values use the same publication rule.

## 6. Verification and approval

First coding by an AI model (Claude Fable 5.2, owner's choice of 1 Dec 2026) in two passes (`second_pass`: agree / changed); a program checks that each quotation sits inside the article it cites; an independent run of the same model coded all cells again from the official texts. Nothing is public without an approval recorded in the database.

| Approval basis | Meaning |
|---|---|
| `person_review` | A person read the cell against the official text and approved it in the admin (every update and re-check after the first release). |
| `first_release_ai_checked` | First release only: approved under the account "aipolicy first release — AI-checked" because the independent check confirmed the cell (same value, quotation passes the program check). Disputed cells stay for a person. |
| `owner_decision_batch` | A recorded owner decision covering a batch. |
| `migration_carry_over` | Carried over by a migration with its recorded decision (threshold values moved by migration 355). |

Rules enforced by the database on `lpm_cells` (verbatim):

- `lpm_cells_approval_basis_check`: `CHECK ((approval_basis = ANY (ARRAY['person_review'::text, 'owner_decision_batch'::text, 'first_release_ai_checked'::text, 'migration_carry_over'::text])))`
- `lpm_cells_created_by_kind_check`: `CHECK ((created_by_kind = ANY (ARRAY['person'::text, 'system'::text])))`
- `lpm_cells_quote_language_check`: `CHECK (((quote_language IS NULL) OR (quote_language ~ '^[a-z]{2,3}$'::text)))`
- `lpm_cells_second_pass_check`: `CHECK ((second_pass = ANY (ARRAY['agree'::text, 'changed'::text])))`
- `lpm_cells_source_url_check`: `CHECK ((source_url ~ '^https://'::text))`
- `lpm_cells_state_check`: `CHECK ((state = ANY (ARRAY['candidate'::text, 'published'::text, 'rejected'::text, 'unpublished'::text])))`
- `lpm_cells_value_check`: `CHECK ((value = ANY (ARRAY['present'::text, 'partial'::text, 'absent'::text, 'not_applicable'::text, 'unclear'::text])))`
- `lpm_evidence_required`: `CHECK (((value <> ALL (ARRAY['present'::text, 'partial'::text])) OR ((COALESCE(btrim(articles), ''::text) <> ''::text) AND (COALESCE(btrim(quote), ''::text) <> ''::text))))`
- `lpm_note_required`: `CHECK (((value = ANY (ARRAY['present'::text, 'partial'::text])) OR (COALESCE(btrim(note), ''::text) <> ''::text)))`
- `lpm_published_by_a_person`: `CHECK (((state <> 'published'::text) OR ((approved_by_staff IS NOT NULL) AND (approved_at IS NOT NULL))))`
- `lpm_quote_has_article`: `CHECK (((COALESCE(btrim(quote), ''::text) = ''::text) OR (COALESCE(btrim(articles), ''::text) <> ''::text)))`
- `lpm_quote_short`: `CHECK (((quote IS NULL) OR (length(quote) <= 600)))`
- `lpm_rejected_with_reason`: `CHECK (((state <> ALL (ARRAY['rejected'::text, 'unpublished'::text])) OR (COALESCE(btrim(review_note), ''::text) <> ''::text)))`
- `lpm_translation_marked`: `CHECK (((COALESCE(btrim(quote), ''::text) = ''::text) OR (COALESCE(quote_language, 'en'::text) = 'en'::text) OR (COALESCE(btrim(quote_translation), ''::text) <> ''::text)))`

Triggers on `lpm_cells`: `lpm_cells_first_release_guard`, `lpm_cells_run_gate`, `lpm_cells_run_stamp_frozen`.

Rules enforced by the database on `lpm_threshold_values` (verbatim):

- `lpm_threshold_attached`: `CHECK (((record_id IS NOT NULL) OR (proposal_id IS NOT NULL)))`
- `lpm_threshold_published_by_a_person`: `CHECK (((state <> 'published'::text) OR ((approved_by_staff IS NOT NULL) AND (approved_at IS NOT NULL) AND (record_id IS NOT NULL))))`
- `lpm_threshold_rejected_with_reason`: `CHECK (((state <> ALL (ARRAY['rejected'::text, 'unpublished'::text])) OR (COALESCE(btrim(review_note), ''::text) <> ''::text)))`
- `lpm_threshold_status_quoted`: `CHECK (((status IS NULL) OR (status <> ALL (ARRAY['revoked'::text, 'rescinded'::text])) OR ((COALESCE(btrim(status_quote), ''::text) <> ''::text) AND (COALESCE(btrim(status_url), ''::text) <> ''::text))))`
- `lpm_threshold_values_approval_basis_check`: `CHECK ((approval_basis = ANY (ARRAY['person_review'::text, 'owner_decision_batch'::text, 'first_release_ai_checked'::text, 'migration_carry_over'::text])))`
- `lpm_threshold_values_effective_date_check`: `CHECK (((effective_date IS NULL) OR (effective_date ~ '^\d{4}(-\d{2}(-\d{2})?)?$'::text)))`
- `lpm_threshold_values_event_date_check`: `CHECK (((event_date IS NULL) OR (event_date ~ '^\d{4}(-\d{2}(-\d{2})?)?$'::text)))`
- `lpm_threshold_values_source_url_check`: `CHECK ((source_url ~ '^https://'::text))`
- `lpm_threshold_values_state_check`: `CHECK ((state = ANY (ARRAY['candidate'::text, 'published'::text, 'rejected'::text, 'unpublished'::text])))`
- `lpm_threshold_values_status_check`: `CHECK (((status IS NULL) OR (status = ANY (ARRAY['in_force'::text, 'applies_from'::text, 'adopted'::text, 'announced'::text, 'guidance'::text, 'revoked'::text, 'rescinded'::text]))))`
- `lpm_threshold_values_unit_check`: `CHECK ((unit = ANY (ARRAY['training_operations'::text, 'operations_per_second'::text, 'business_users'::text, 'revenue'::text, 'other'::text])))`

Triggers on `lpm_threshold_values`: `lpm_threshold_values_first_release_guard`, `lpm_threshold_values_run_gate`, `lpm_threshold_values_run_stamp_frozen`.

## 7. Update frequency and upkeep

| Target Registry | Value |
|---|---|
| law-provision-matrix | step `provision-matrix-recheck`, monthly, gated, minimum precision 0.95 |
| law-thresholds | collector jobs `law_standards_governance_feed`, monthly, gated |

A change of a coded law's Law & Standards record flags the cells concerned for re-check automatically (triggers `lpm_record_changed`, `lpm_relationship_added`). A published cell older than 365 days is listed as "routine re-check due" (nothing changes by itself). Expected monthly load for nine laws: about 3–4 hours of a reviewer's time (docs/LAW-PROVISION-MATRIX.md §6).

## 8. Licence

aipolicy's coding (values, structured fields, notes, codebook) is CC BY 4.0. Quotations of official texts are short on purpose and stay under the terms of the official source (COMMON.md §8).

## 9. Known limitations and coverage

- Coded from the official text of each instrument only; implementing decrees, guidance and other laws of the same jurisdiction are outside the cell unless the note says otherwise.
- One codebook version per cell: `UNIQUE (law_id, provision_key)` blocks cells of two codebook versions from coexisting for the same law (INFRA-REVIEW D7).
- `lpm_cells` has no retrieval time and no text hash: a quotation cannot be re-proved word for word from the database alone (record contract rule 3, D3).

## 10. Citation

No catalogue citation template exists for the matrix (it has no `ds_datasets` row). Cite the coding date and the codebook version with the cell. Cite this document as: aipolicy (2026). AI Law Provision Matrix — codebook of the data, version 1.0.0. docs/codebooks/law-provision-matrix.md.

## Version and changelog

| Version | Date | Change |
|---|---|---|
| 1.0.0 | 2026-12-01 | First published codebook, written from the code as it stands on this date. |

Migrations that create or change the tables (`lpm_laws`, `lpm_cells`, `lpm_threshold_values`, `lpm_provisions`):

- `341_law_provision_matrix.sql` — AI Law Provision Matrix (owner decision of 1 Dec 2026; docs/LAW-PROVISION-MATRIX.md): major AI laws coded clause by
- `342_law_provision_recheck.sql` — AI Law Provision Matrix: when the Law & Standards record of a coded law changes, the cells that may no longer hold
- `355_governance_instruments_to_law_and_standards.sql` — Databases vs observatories: the dividing rule (owner decision of 1 Dec 2026, docs/architecture/DECISIONS.md): "anything that
- `358_run_stamp_gate.sql` — Gate items by their stamped run, not by time (technical backbone review of 1 Dec 2026, §2.3; record contract E15).
- `359_first_release_guard.sql` — The AI first-release guard (technical backbone review of 1 Dec 2026, D5 — Critical; owner decision of 1 Dec 2026
- `361_target_status.sql` — "Last updated", staleness and the public update label per target (technical backbone review of 1 Dec 2026, G3, D9 and
- `362_record_contract_warn.sql` — The record contract, WARN MODE (technical backbone review of 1 Dec 2026, §1 "Record contract" and §7 item 11: start in
