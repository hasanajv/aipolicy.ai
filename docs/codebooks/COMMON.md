# Common conventions of the aipolicy codebooks

**Codebook version 1.0.0** · written 2026-12-01 from the code. Every dataset codebook in this folder refers here for what all datasets share. Plain language first; the exact code, column or constraint is named so that every statement can be checked.

## 1. How to read a codebook

- **Source of truth.** Each codebook is written from the code that defines the dataset (field definitions, vocabularies, checklists), the database migrations (column types and constraints) and the Target Registry (`api/src/modules/targets/registry.ts`, upkeep). Prose documents were used only for context; where they disagree with the code, the code is followed.
- **Field types.** text · long text · code (one value from a closed list) · list (several values) · partial date · number · currency code (ISO 4217, three capital letters) · country code (ISO 3166-1 alpha-2, or `EU` / `INT`) · web address · entity id (a link to aipolicy's entity register).
- **Codes and labels.** Every enumerated value has a stable **code** and a plain-English **label**; labels may be reworded, codes are not reused for another meaning. The API returns codes (and `<field>_label`); CSV and Excel exports of the scaffold datasets show labels.
- **"As stated".** A field whose label says "as stated", "as published" or "the source's words" holds the source's own words or figure, never aipolicy's estimate, conversion or summary.
- **Required** means required before a record can be published (the server checklist blocks publication). Fields are often empty in candidates.
- **Public** fields are served by the public API and downloads; internal fields (reviewer notes, selection basis, needs-a-person) never are. A public column that is too sparse in published records is left out of downloads by the completeness rule (`api/src/modules/publishing/field-visibility.ts`).
- **DRAFT wording.** Methodology text marked "DRAFT" awaits the owner's approval (CLAUDE.md content rules). The codebook quotes it as it stands in the code.

## 2. Record states (`obs_records.state`)

The 17 record datasets on the shared observatory scaffold (migration `066_observatory_scaffold.sql`) share one editorial state and one publication state. The native databases (Incident Map, Algorithm Register, Law & Standards, Governance Implementation, Provision Matrix) have their own state vocabularies, given in their codebooks.

| State (`state`) | Publication state (`pub_state`, generated) | Meaning |
|---|---|---|
| `candidate` | draft | Created by a collector, a seed step or a person; not yet submitted for review. Not public. |
| `in_review` | in_review | Submitted; waiting for a person to check it against its sources. Not public. |
| `published` | published | Approved and published under a recorded approval basis (§6). Public. |
| `unpublished` | unpublished | Was public and was taken off; the reason is kept in `state_reason` (internal). Not public. |
| `rejected` | archived | Checked and not accepted; reason in `state_reason`. Not public. |
| `archived` | archived | Kept but out of use, e.g. items moved to another database by the dividing rule (migration 355); `state_reason` says where. Never deleted. |

The state definitions above are read from the CHECK constraint, the generated column `pub_state` and the schema notes of migration 066; the database refuses any other state.

### Shared columns of every scaffold record (`obs_records`)

| Column | Type | Not null | Meaning (schema note in the migration, where the code gives one) |
|---|---|---|---|
| `id` | text | yes | e.g. EN-3F2A9C1B; derived from `key`, never changes |
| `dataset` | text | yes | The dataset id (`ds_datasets.id`). |
| `record_type` | text | yes | the dataset table holding the specific columns (enf_actions) |
| `key` | text | yes | stable origin key: incident-map:IM-…, url:<address>, manual:<uuid> |
| `title` | text | yes | Title; never empty. |
| `summary` | text | yes | Summary in aipolicy's own words. |
| `country` | text | no | ISO 3166-1 alpha-2, EU or INT |
| `other_countries` | text[] | yes |  |
| `jurisdiction` | text | no | free text or ISO 3166-2 where narrower than the country |
| `date_key` | text | no | the record's main date (YYYY, YYYY-MM, YYYY-MM-DD) |
| `year` | integer | no | The year of `date_key` (first four digits), set on every write (`observatory/store.ts`). |
| `state` | text | yes | Editorial state (§2). |
| `pub_state` | text | no | Publication state, generated from `state` (§2). |
| `state_reason` | text | no | why rejected, unpublished or archived (internal) |
| `origin` | text | yes | manual \| seed:incident-map \| seed:law-and-standards \| collector:<source id> |
| `origin_ref` | text | no | e.g. the Incident Map case id, the collected item's address |
| `created_by` | text | yes |  |
| `created_by_kind` | text | yes | 'system': a seed step or a collector (never a publisher) |
| `review_note` | text | no | what the reviewer should check (internal) |
| `editor_notes` | text | no | internal |
| `reviewer` | text | no |  |
| `reviewed_at` | timestamptz | no |  |
| `last_checked_at` | timestamptz | no |  |
| `next_review_at` | date | no |  |
| `record_version` | integer | yes |  |
| `source_version` | text | no | sha256 of the main source's latest stored version, when known |
| `method_note` | text | no |  |
| `approved_by` | text | no |  |
| `approved_by_staff` | uuid | no |  |
| `approved_at` | timestamptz | no |  |
| `approval_checklist` | jsonb | no | the server's checklist as it stood at approval |
| `published_by` | text | no |  |
| `published_by_staff` | uuid | no |  |
| `published_at` | timestamptz | no |  |
| `first_published_at` | timestamptz | no |  |
| `public_updated_at` | timestamptz | no |  |
| `edited_fields` | text[] | yes | fields a person changed (a later seed or collection never overwrites them) |
| `search_text` | text | yes | dataset-specific words for the search index (names, frameworks, outcome) |
| `card` | jsonb | yes | public card fields for search results |
| `created_at` | timestamptz | yes |  |
| `updated_at` | timestamptz | yes |  |
| `approval_basis` | text | yes | Basis of the approval (§6.1). |
| `approval_decision` | text | no | Reference of the owner decision or migration, where the basis requires one. |
| `run_id` | bigint | no | The monthly run that created the row (§6.3). |
| `collector_job_id` | bigint | no | The queue job that created the row (§6.3). |
| `approval_ref` | text | no | the verdicts an AI-checked approval rests on (aip_verdicts ids) |

Public: `id`, `title`, `summary`, `country`, `other_countries`, `jurisdiction`, `date_key` (as `date`) where a dataset lists them as fields, plus publication dates. All provenance, approval and note columns are internal.

## 3. Sources of a record (`obs_sources`)

Every record has an ordered list of sources (at most 100). The first is the strongest; a source that "establishes the status" is the one the record's status rests on.

| Column | Type | Not null | Meaning (schema note in the migration, where the code gives one) |
|---|---|---|---|
| `id` | bigint | yes |  |
| `record_id` | text | yes |  |
| `position` | integer | yes |  |
| `url` | text | yes |  |
| `document_id` | uuid | no |  |
| `source_id` | text | no |  |
| `title` | text | no |  |
| `publisher` | text | no |  |
| `source_type` | text | yes | per observatory vocabulary (enforcement: official_decision, court_judgment, …) |
| `role` | text | yes |  |
| `date` | text | no |  |
| `language` | text | no |  |
| `quote` | text | no | exact quotation, original language |
| `supports` | text | no | what the source supports, in our words |
| `http_status` | integer | no | link health as last known (copied with a seed, or from a check) |
| `ok` | boolean | no |  |
| `last_checked` | timestamptz | no |  |
| `origin` | text | yes |  |
| `added_by` | text | yes |  |
| `created_at` | timestamptz | yes |  |

| Role (`role`) | Meaning |
|---|---|
| `official_decision` | The official decision, judgment or document the record is about. |
| `establishes_status` | The source that establishes the record's current status (several dataset checklists require one). |
| `supporting` | Supports facts of the record (default). |
| `background` | Context only; supports no specific fact. |

The role meanings are read from the role names and the checklists that use them (e.g. Enforcement `status_source`); the code gives no longer definition (GAPS.md #9). Source types are per dataset (each codebook §4). Quotations (`quote`) are exact and in the original language; `supports` is aipolicy's own short description of what the source supports.

## 4. Dated events (`obs_events`)

| Column | Type | Not null | Meaning (schema note in the migration, where the code gives one) |
|---|---|---|---|
| `id` | bigint | yes |  |
| `record_id` | text | yes |  |
| `position` | integer | yes |  |
| `date` | text | no |  |
| `event_type` | text | yes |  |
| `description` | text | yes |  |
| `source_index` | integer | no |  |

Event types are per dataset (each codebook §4); a dataset without event types has no events.

## 5. Links to other datasets (`obs_links`)

| Column | Type | Not null | Meaning (schema note in the migration, where the code gives one) |
|---|---|---|---|
| `id` | bigint | yes |  |
| `record_id` | text | yes |  |
| `target_type` | text | yes |  |
| `target_id` | text | yes |  |
| `relation` | text | yes |  |
| `basis` | text | yes |  |
| `document_id` | uuid | no |  |
| `state` | text | yes |  |
| `note` | text | no |  |
| `created_by` | text | yes |  |
| `confirmed_by` | text | no |  |
| `created_at` | timestamptz | yes |  |

A link is only shown publicly once `state = confirmed`. `basis`: `shared_source_document` (both records cite the same stored document), `seed_origin` (the record was seeded from the target), `person` (entered by a person). `relation`: `RELATES_TO`, `ADDRESSED_BY`, `INVESTIGATES`, `APPLIES` (codes without definitions in the code, GAPS.md #10). Records of two datasets are never merged.

## 6. Verification and approval

### 6.1 The publication rule

Nothing is public unless it was approved and published under a recorded approval basis. Collectors, seed steps and AI run without a staff account and can only create candidates. The database enforces this (`obs_records`, constraint `obs_published_by_a_person`, verbatim):

```sql
CHECK (((state <> 'published'::text) OR ((approved_at IS NOT NULL) AND (published_at IS NOT NULL) AND (((approval_basis = 'person'::text) AND (approved_by_staff IS NOT NULL) AND (published_by_staff IS NOT NULL)) OR ((approval_basis = 'owner_decision'::text) AND (approval_decision IS NOT NULL) AND (btrim(approval_decision) <> ''::text) AND (approved_by IS NOT NULL) AND (published_by IS NOT NULL)) OR ((approval_basis = 'first_release_ai_checked'::text) AND (approved_by_staff IS NOT NULL) AND (published_by_staff IS NOT NULL) AND (COALESCE(btrim(approval_ref), ''::text) <> ''::text)) OR ((approval_basis = 'migration_carry_over'::text) AND (approval_decision IS NOT NULL) AND (btrim(approval_decision) <> ''::text) AND (approved_by IS NOT NULL))))))
```

| Approval basis (`approval_basis`) | Meaning (migrations 257 and 359) |
|---|---|
| `person` | A person reviewed and approved the record; the staff accounts of the approver and the publisher are stored. (Same meaning as `person_review` in the Provision Matrix tables.) |
| `owner_decision` | Published by a recorded owner decision covering a batch (the reference is in `approval_decision`), e.g. the initial collections of 24 Nov 2026 after an independent source check. Shown as "bulk-published, not individually reviewed". (= `owner_decision_batch`.) |
| `first_release_ai_checked` | First release only: approved under the account "aipolicy first release — AI-checked" because an independent AI check confirmed the item against its official source (source fetched, quotation found word for word, date and facts confirmed); `approval_ref` names the verdicts. Allowed only for an item never published before, with no monthly-run stamp, while the target's first release is open. That account can approve nothing else and cannot sign in. |
| `migration_carry_over` | Carried over by a migration from an earlier store with its recorded decision (e.g. items moved by the dividing rule). |

### 6.2 The server checklist

Before approval the server computes a checklist (`api/src/modules/observatory/store.ts`): every required field filled (blocking); at least one source (blocking); at least one source of an official type (blocking); a source known to open (warning); summary of 15–160 words (warning); title of at most 140 characters (warning); short quotations within the source licence (blocking). Each dataset adds its own items (codebook §6). The checklist as it stood at approval is stored with the record (`approval_checklist`).

### 6.3 Monthly updates and the owner's gate

Every collected row carries the monthly run (`run_id`) and the queue job (`collector_job_id`) that created it (migration 358; never changed afterwards). For a **gated** target (each codebook §7), a row of a run cannot be published until the owner has approved that target for that run, or approved the item. A collector row without a run is refused once the target's first release is closed. After the first release, every monthly update is approved by a person in the admin; no automatic approval.

### 6.4 Verification dimensions (`ev_verification`, migration 048)

Every published record carries eight separate answers, each derived by a fixed rule from what the dataset records; the rule is stored with the value (`basis`) and the dataset's own label is kept (`native`). They are **never combined into one score**. When no rule gives a value, the value is `not_recorded`, never a guess. `method` is `program`, `ai_assisted` or `human`.

| Dimension (code) | Question | Allowed values (database constraint) |
|---|---|---|
| Source accessibility (`source_accessibility`) | Could the platform reach the record's sources? | retrieved, blocked, broken, error, not_attempted, not_collected_paid, not_recorded |
| Source authority (`source_authority`) | How authoritative is the best source? | tier1_official_primary, tier2_igo, tier3_reputable_secondary, tier4_other, not_recorded |
| Retrieval (`retrieval`) | Was a source retrieved and its text read? | retrieved_and_read, retrieved_not_readable, retrieved_not_assessed, not_retrieved, not_recorded |
| Claim-to-source support (`claim_support`) | Does the source support what the record says? | supported, partly_supported, not_stated, contradicted, not_assessed, not_recorded |
| Completeness (`completeness`) | Are the required fields filled? | complete, missing_required, missing_optional, not_recorded |
| Classification confidence (`classification_confidence`) | How was the record classified? | stated_by_source, extracted, keyword_rule, ai_suggested, human_confirmed, not_coded, not_recorded |
| Human review (`human_review`) | Did a person review this record individually? | individually_reviewed, bulk_published_no_individual_review, not_reviewed, rejected, not_recorded |
| Current-status verification (`current_status`) | When was the current status last confirmed? | possibly_outdated, superseded, not_confirmed, not_checked, confirmed_current_at:<date>, stated_as_of:<date>, not_recorded |

Questions as worded in `docs/VERIFICATION-DIMENSIONS.md`; values verbatim from the CHECK constraint on `ev_verification`. The per-dataset rules that derive each value are in `api/src/modules/evidence/verification.ts`.

### 6.5 Evidence class (Knowledge Engine, migration 286)

Every record gets one evidence class, derived by one rule (`aip_ke_evidence_class`, mirrored in `api/src/modules/knowledge/records.ts` `evidenceClassOf`) from its verification dimensions; the first matching rule wins. A record no rule can classify is "not classified", never guessed. No AI is used. The class labels are DRAFT wording.

| Order | Code | Label | Definition | Rule |
|---|---|---|---|---|
| 1 | `verified` | Verified | A person reviewed the record individually against its source, and the source supports it. | human review = individually reviewed AND claim-to-source support = supported |
| 2 | `official_unverified` | Official, not independently verified | Taken from an official source (a government, regulator, court, official register or intergovernmental body); not individually reviewed against that source by a person. | best source authority = tier 1 (official primary) or tier 2 (intergovernmental), and not verified |
| 3 | `secondary_reporting` | Secondary reporting | Based on press, civil-society or other secondary reporting; not individually verified. | best source authority = tier 3 (reputable secondary) or tier 4 (other), and not verified |
| 4 | `research_finding` | Research finding | The decisive source is a research publication (a peer-reviewed study); not an official determination. | no official source, and the sources that establish the record are research publications |
| 5 | `ai_generated_interpretation` | AI-generated interpretation | Classified or summarised with AI assistance, and no source check supports it yet. Never treated as a fact. | classification confidence = AI-suggested AND claim support is neither supported nor partly supported AND not individually reviewed |
| 6 | `unverified_submission` | Unverified submission | Sent in by a member of the public or an organisation and not yet reviewed by a person. | the record originates from a submission AND not individually reviewed |

Note: the table order (`position`) is the display order. The order in which the rules are tried, per `docs/KNOWLEDGE-ENGINE.md` §2, is: unverified submission, verified, AI-generated interpretation, research finding, official not independently verified, secondary reporting.

## 7. Dates

- **Partial dates.** Dates of the facts a record describes are stored as text `YYYY`, `YYYY-MM` or `YYYY-MM-DD` (pattern `^\d{4}(-\d{2}(-\d{2})?)?$`, checked as a real calendar date on save). A date is entered with the precision its source gives and is never completed (a year is not turned into 1 January).
- **Precision** is the length of the value: 4 characters = year, 7 = month, 10 = day. No dataset stores a separate precision column yet (record-contract rule 2, warn mode).
- **Basis** (where the date comes from) is stored only where a dataset has a basis field (for example `aim_models.announced_basis`: announcement or repository created; `osf_frameworks.date_basis`). Elsewhere the basis is the field's definition (e.g. "the date of the developer's first public announcement") and is not stored per value. The platform-wide basis vocabulary `aip_date_basis` (migration 362) — `stated_in_document`, `official_announcement`, `publication_metadata`, `page_modified`, `repository_created`, `file_name`, `registry_entry`, `person_entered` — exists but is not yet used by the existing columns.
- **Main date** (`date_key`) places a record on timelines and lists. Each dataset sets it by a written rule from its own date fields (codebook §3.2, `normalise`).
- **Status as of** is the date on which a source last confirmed the record's status, not the day aipolicy checked the record.
- **System timestamps** (`created_at`, `published_at`, `updated_at`, `last_checked_at`) are full timestamps in UTC; exports give `published_at` and `updated_at` as dates.

## 8. Licence

- aipolicy's own work — summaries, classifications, codes, structure and codebooks — is licensed **CC BY 4.0** (Creative Commons Attribution 4.0 International, https://creativecommons.org/licenses/by/4.0/; owner decision of 18 Nov 2026). Reuse with credit to aipolicy. Each export row carries `licence` (aipolicy's work) and `source_licence` (the content of its sources).
- Third-party text — official documents, quotations, titles, abstracts, the source's own words — keeps its own terms. It is quoted, not relicensed.
- Short quotations at entry (`api/src/modules/observatory/licence.ts`): a field marked with a quotation limit may hold more than a short quotation only when the source registry records an **open reuse licence** for its source. The rule is narrow: no-derivatives, non-commercial, share-alike, "all rights reserved", ODbL or an unknown licence count as restricted; public domain / CC0 and attribution-only open licences (CC BY, Open Government Licence, EU reuse decision 2011/833, Licence Ouverte/Etalab, ODC-BY) count as open.
- Exports may cut such a field to a short quotation (marked "…") and always give its source address beside it.

## 9. Citation

Each dataset has a citation template in the catalogue (`ds_datasets.citation`), filled live by `api/src/modules/publishing/datasets.ts` `citationFor`: `{year}` and `{date}` from the date of the data, `{edition}` = "version <v>, data as of <date>" (or only "data as of <date>"), `{accessed}` = the day of access. The template of each dataset is in its codebook §10.

## 10. Version and changelog

| Version | Date | Change |
|---|---|---|
| 1.0.0 | 2026-12-01 | First published version of the common conventions. |
