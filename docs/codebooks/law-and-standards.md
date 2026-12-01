# Global AI Law & Standards Database — codebook

**Codebook version 1.0.0** · written 2026-12-01 from the code · dataset id `law-and-standards` · catalogue status `in_development`, listed in the public catalogue · record id: UUID, public key `public_key`.

Machine-readable data dictionary: [`json/law-and-standards.json`](json/law-and-standards.json). Shared conventions: [COMMON.md](COMMON.md). Sources of truth: `api/src/intel/taxonomy.ts` (kinds, subtypes, statuses, sectors, themes, grades), `api/src/intel/export-workbook.ts` (column definitions, "also the data dictionary"), `api/src/intel/public-fields.ts`, `api/src/intel/stats.ts`, `api/prompts/intel-extractor.md`, migrations 017–020, 028–029, 190, 355 (`intel_records`, `intel_institutions`, `intel_evidence`).

## 1. Purpose and scope

AI laws, regulations, strategies and institutions around the world. Every record shows its sources and whether it has been checked against the official text.

Coverage, as the catalogue states it: A living database, updated monthly, built to cover 110+ jurisdictions in scope.

Under the dividing rule this is the **database of record for every legal or official governance instrument** (laws, regulations, strategies, guidance, standards, export controls and chip measures, agreements, institutions). Observatories show such instruments only as views that link back here (e.g. the Geopolitics observatory's threshold and export-control trackers).

### Inclusion criteria (from code)

- A document passes a pre-filter without AI: it must contain AI terms of one of the languages in `taxonomy.ts` `LANGUAGES` (short tokens such as AI, KI, IA only as whole words).
- The extraction step classifies it (`api/prompts/intel-extractor.md`): `relevant` and `relevance` (0–1: "is it about AI governance?") and `ai_relation` (`ai_specific`, `ai_provisions`, `indirect`; the code does not define these three codes — GAPS.md #6).
- Every factual field needs a verbatim quote found in the document; values that fail the code checks are removed and listed for the reviewer (docs/INTELLIGENCE-HUB.md §5).
- A proposal becomes a record only when a person approves it in the verification queue (automatic publication is off; see §5).
- Secondary sources of grade E are used only to find developments, never to establish legal status (`GRADES.E`).

## 2. Unit of observation

One **record** = one instrument, document or event of one of eight classes (`kind`), in one jurisdiction (`country`; empty = international). A separate table holds **institutions** (`intel_institutions`). Every value can carry evidence (`intel_evidence`: field, claim, verbatim quote, address, grade, quote found automatically, human verified).

## 3. Fields

Columns of the public workbook and CSV (`RECORD_COLS`; descriptions verbatim from code):

| Column | Meaning (verbatim) | Public |
|---|---|---|
| `id` | Database id (UUID). For a published or internal record: intel_records.id. For a proposal awaiting verification: intel_proposals.id. | yes |
| `row_type` | "record" = a row of the Hub database; "proposal" = a candidate awaiting verification (internal workbook only). | yes |
| `publication_state` | "published" = verified and public. Anything else is not public; candidates are flagged "awaiting verification". | yes |
| `country_code` | ISO 3166-1 alpha-2 code; EU = European Union; empty = international instrument. | yes |
| `country` | Country or jurisdiction name. | yes |
| `kind` | Record class: legal, policy, discussion, consultation, enforcement, court, agreement, research. | yes |
| `type` | Record type within its class (label; see Methodology and Codebook). | yes |
| `type_code` | Record type code as stored in the database (intel_records.subtype). | yes |
| `title` | English title (official English title or translation). | yes |
| `original_title` | Title in the original language, where recorded. | yes |
| `status` | Status label. Adoption, entry into force and applicability are different statuses (see Methodology and Codebook). | yes |
| `status_code` | Status code as stored in the database. | yes |
| `ai_relation` | ai_specific / ai_provisions / indirect; empty = not established. | yes |
| `binding` | yes / no; empty = not established. | yes |
| `announced_on` | Date announced (YYYY, YYYY-MM or YYYY-MM-DD, as precise as the evidence allows). | yes |
| `introduced_on` | Date introduced in a legislature. | yes |
| `adopted_on` | Date adopted. | yes |
| `published_on` | Date of official publication. | yes |
| `in_force_on` | Date of entry into force. | yes |
| `applicable_on` | Date from which obligations apply. | yes |
| `institution` | Responsible institution, where recorded. | yes |
| `scope` | Scope of the instrument. | yes |
| `summary` | Summary. AI-generated unless edited (analysis_origin). | yes |
| `sectors` | Sector codes (Hub taxonomy), separated by "; ". | yes |
| `themes` | Theme codes (Hub taxonomy), separated by "; ". | yes |
| `tags` | Free tags, including topic codes of the original research snapshot. | yes |
| `official_url` | Address of the official text, where recorded. | yes |
| `evidence_grade` | Grade of the best source: A official primary … E other secondary (see Methodology and Codebook). | yes |
| `confidence` | Extraction confidence: high / medium / low. Not a verification result. | yes |
| `verification_outcome` | Latest verification decision, or "not yet verified". | yes |
| `last_verified` | Date of the latest verification decision; empty = never verified. | yes |
| `version` | Record version in the database (every change is a new version). | yes |
| `updated_at` | Last change of the row (UTC). | yes |
| `origin` | Where the row came from: pipeline, editor, migrated, or the research snapshot. | no (internal) |
| `review_reasons` | Why a person must review the candidate (internal). | no (internal) |
| `reviewer_notes` | Reviewer notes and decision notes (internal). | no (internal) |

Further record fields held in the database and served by the API (labels from `intel/public-fields.ts`):

| Field | Label | Type | Notes |
|---|---|---|---|
| `subtype` | Record type | text |  |
| `ends_on` | Ended on | text | applies to records repealed (legal instruments) |
| `enforcement_on` | Enforcement from | text |  |
| `original_language` | Original language | text |  |
| `institution_id` | Responsible institution | uuid |  |
| `regulated_entities` | Regulated entities | text[] |  |
| `technologies` | Technologies covered | text[] |  |
| `risk_classification` | Risk classification | text |  |
| `main_obligations` | Main obligations | text |  |
| `transparency` | Transparency | text |  |
| `human_oversight` | Human oversight | text |  |
| `data_governance` | Data governance | text |  |
| `accountability` | Accountability | text |  |
| `rights_implications` | Rights implications | text |  |
| `penalties` | Penalties (text) | text |  |
| `objectives` | Objectives | text |  |
| `budget` | Budget (as stated) | text |  |
| `responsibilities` | Responsibilities | text |  |
| `speaker` | Speaker | text |  |
| `position_type` | Kind of position | text |  |
| `main_positions` | Main positions | text |  |
| `summary_detail` | Detailed summary | text |  |
| `key_provisions` | Key provisions | text |  |
| `implications` | Implications | text |  |
| `gazette_ref` | Official gazette reference | text |  |
| `budget_amount` | Budget amount | numeric |  |
| `f_risk_based` | Risk-based regulation | text |  |
| `f_transparency` | Transparency requirements | text |  |
| `f_human_oversight` | Human oversight requirement | text |  |
| `f_data_governance` | Data governance requirement | text |  |
| `f_accountability` | Accountability requirement | text |  |
| `f_rights` | Fundamental rights protections | text |  |
| `f_penalties` | Penalties | text |  |
| `f_public_sector` | Public-sector AI governance | text |  |
| `f_sandbox` | Regulatory sandbox | text |  |

Every factual field the extraction fills (status, every date, binding, institution, scope, regulated entities, obligations, transparency, human oversight, data governance, accountability, rights, penalties, risk classification, objectives, budget, speaker, positions, each yes/no flag) needs an evidence entry with a quote copied character for character from the document (`api/prompts/intel-extractor.md`); values that fail are removed. What each fact text must contain is not defined beyond its label (GAPS.md #7); when a summary counts as `analysis_origin = mixed` is not defined (GAPS.md #8). `position_type` (discussions) says whose position it is: `official_government`, `regulator`, `parliamentary`, `political` (parties, individual politicians), `stakeholder`, `media`, `academic` (same prompt). `title_machine_translated` flags an English title translated by machine.

The nine framework flags (`f_risk_based` … `f_sandbox`) take `yes`, `no` or `unknown`; `unknown` is the column default when nobody has assessed the flag, never a coder's answer.

Institutions (`INSTITUTION_COLS`, verbatim):

| Column | Meaning (verbatim) |
|---|---|
| `id` | Database id: intel_institutions.id, intel_developments.id, or intel_proposals.id for a candidate. |
| `row_type` | "institution", "development", or "proposal" (a candidate institution awaiting verification; internal only). |
| `publication_state` | "published" or, in the internal workbook, the internal state; candidates are flagged "awaiting verification". |
| `country_code` | ISO 3166-1 alpha-2 code; empty = international body. |
| `country` | Country or jurisdiction name. |
| `name` | Institution name (English) or development headline. |
| `type` | Institution type or development category (label; see Methodology and Codebook). |
| `status` | Institution: active / planned / abolished / unknown. Development: the record status after the event, where recorded. |
| `date` | Institution: established on. Development: date of the event (or of publication). |
| `mandate` | Institution mandate, or summary of the development. |
| `supervisory_powers` | Institutions: yes / no / unknown (unknown is the default, never "no"). |
| `enforcement_powers` | Institutions: yes / no / unknown. |
| `related_record_id` | Developments: the record the event concerns, where linked. |
| `url` | Institution website or source of the development. |
| `verification_outcome` | Latest verification decision (for a development: of the record it concerns), or "not yet verified". |
| `last_verified` | Date of that decision; empty = never verified. |

### 3.1 Record classes and types (`kind`, `subtype`)

| Kind | Subtypes (code = label) |
|---|---|
| `legal` | `law` = Law (act of parliament); `regulation` = Regulation; `provision` = AI provisions in existing legislation; `draft` = Draft legislation; `bill` = Parliamentary bill; `government_proposal` = Government regulatory proposal; `executive_order` = Executive order; `decree` = Decree; `ministerial_regulation` = Ministerial regulation; `binding_decision` = Binding regulatory decision; `amendment` = Regulatory amendment; `guidance` = Regulatory guidance; `code_of_practice` = Code of practice; `standard` = Standard; `export_control` = Export-control rule or listing (AI chips, chip-making equipment, model weights); `chip_policy` = Chip subsidy or industrial-policy act |
| `policy` | `national_ai_strategy` = National AI strategy; `digital_strategy` = Digital transformation strategy; `action_plan` = National AI action plan; `innovation_policy` = AI innovation policy; `public_sector_strategy` = Public-sector AI strategy; `rd_programme` = AI research and development programme; `compute_programme` = National computing infrastructure programme; `skills_strategy` = AI skills and education strategy; `responsible_ai_framework` = Responsible AI framework; `procurement_policy` = Public procurement policy for AI; `investment_programme` = AI investment programme; `guideline` = Governance guidelines; `policy_statement` = Policy statement |
| `discussion` | `parliamentary_debate` = Parliamentary debate; `ministerial_statement` = Ministerial statement; `parliamentary_question` = Parliamentary question; `committee_hearing` = Committee hearing; `party_position` = Political party position; `regulator_statement` = Regulatory authority statement; `public_sector_report` = Public-sector report; `stakeholder_submission` = Official stakeholder submission; `conference` = Government-sponsored conference |
| `consultation` | `public_consultation` = Public consultation; `government_consultation` = Government consultation; `call_for_evidence` = Call for evidence |
| `enforcement` | `enforcement_decision` = Enforcement decision; `investigation` = Investigation; `fine` = Fine or sanction; `order` = Order or injunction |
| `court` | `court_judgment` = Court judgment; `court_order` = Court order; `pending_case` = Pending case |
| `agreement` | `treaty` = Treaty or convention; `declaration` = Declaration; `recommendation` = Recommendation or principles; `partnership` = Partnership or initiative; `bilateral` = Bilateral agreement; `standardisation` = International standard |
| `research` | `national_institute` = National AI institute; `research_programme` = Public research programme; `innovation_hub` = AI innovation hub; `infrastructure` = Public AI infrastructure; `public_private` = Public-private initiative; `education` = AI education and skills programme; `compute` = National AI compute initiative |

### 3.2 Status vocabularies (by kind)

Legal instruments (`LEGAL_STATUSES`; adoption ≠ entry into force ≠ full applicability):

| Order | Code | Label | Group | Definition |
|---|---|---|---|---|
| 1 | `announced` | Announced | pre | A public body has announced it will prepare the instrument; no text yet. |
| 2 | `under_consultation` | Under consultation | pre | A text or outline is open for public or stakeholder consultation. |
| 3 | `drafted` | Drafted | pre | A draft text has been published by the government or regulator. |
| 4 | `introduced` | Introduced in parliament | pre | Formally introduced in a legislature. |
| 5 | `under_review` | Under legislative review | pre | In committee, readings or negotiation between institutions. |
| 6 | `adopted` | Adopted | adopted | Finally approved by the competent body; not necessarily published or in force. |
| 7 | `published` | Published | adopted | Published in the official gazette or authoritative repository. |
| 8 | `in_force` | In force | applies | Legally in force; obligations may still apply later. |
| 9 | `partially_applicable` | Partially applicable | applies | Some obligations apply; others have later application dates. |
| 10 | `fully_applicable` | Fully applicable | applies | All obligations apply. |
| 11 | `amended` | Amended | applies | In force in an amended version (see related amendments). |
| 12 | `repealed` | Repealed | ended | No longer in force because it was repealed. |
| 13 | `withdrawn` | Withdrawn | ended | Withdrawn before adoption. |
| 14 | `superseded` | Superseded | ended | Replaced by another instrument (see relationships). |

Policy and research records: `announced` = Announced; `in_preparation` = In preparation; `under_consultation` = Under consultation; `adopted` = Adopted or published; `being_implemented` = Being implemented; `completed` = Completed; `expired` = Expired; `superseded` = Superseded; `withdrawn` = Withdrawn.

Consultations: `upcoming` = Upcoming; `open` = Open; `closed` = Closed; `outcome_published` = Outcome published.

Enforcement and court records: `opened` = Opened; `pending` = Pending; `decided` = Decided; `appealed` = Under appeal; `final` = Final; `closed` = Closed.

Agreements: `negotiation` = In negotiation; `adopted` = Adopted; `open_for_signature` = Open for signature; `in_force` = In force; `superseded` = Superseded.

Discussion records have no status vocabulary.

### 3.3 Sectors, themes, institution types, evidence grades

Sectors: `public_administration` = Public administration; `social_protection` = Social protection and welfare services; `employment` = Employment and labour markets; `healthcare` = Healthcare; `education` = Education; `finance` = Finance and banking; `criminal_justice` = Criminal justice; `policing` = Policing and surveillance; `migration` = Immigration and border management; `defence` = Defence and national security; `agriculture` = Agriculture; `energy_climate` = Energy and climate; `transport` = Transportation; `media` = Media and information; `elections` = Elections and democracy; `consumer` = Consumer protection; `data_protection` = Data protection and privacy.

| Theme | Label | Definition |
|---|---|---|
| `risk_based` | Risk-based regulation | Obligations scale with the risk an AI system poses. |
| `transparency` | Transparency | Disclosure that AI is used, explanations, labelling of AI-generated content. |
| `human_oversight` | Human oversight | A person can monitor, intervene in or override an AI system. |
| `data_governance` | Data governance | Quality, provenance and protection of data used by AI systems. |
| `accountability` | Accountability | Documentation, audits, conformity assessment, liability. |
| `fundamental_rights` | Fundamental rights | Non-discrimination, privacy, due process, impact assessments. |
| `algorithmic_discrimination` | Algorithmic discrimination | Bias and unequal treatment by automated systems. |
| `automated_decisions` | Automated decision-making | Decisions about people made or supported by algorithms. |
| `generative_ai` | Generative AI | General-purpose and generative models, foundation models. |
| `ai_safety` | AI safety | Frontier model safety, evaluations, incident reporting. |
| `public_sector_ai` | Public-sector AI | Use of AI by governments and public services. |
| `sandbox` | Regulatory sandboxes | Supervised testing environments for AI. |
| `biometrics` | Biometrics and surveillance | Facial recognition, emotion recognition, remote biometric identification. |
| `standards` | Standards and certification | Technical standards, conformity, certification schemes. |
| `innovation` | Innovation and investment | Funding, compute, skills, research — innovation policy, not regulation. |
| `institutions` | Institutional capacity | Creation or strengthening of bodies that govern AI. |

Institution types: `ministry` = Ministry; `ai_regulator` = AI regulatory authority; `data_protection_authority` = Data protection authority; `digital_regulator` = Digital regulator; `national_ai_office` = National AI office; `parliamentary_committee` = Parliamentary committee; `task_force` = Government AI task force; `standards_body` = Standards organisation; `research_institution` = Research institution; `oversight_body` = Public-sector AI oversight body; `independent_agency` = Independent agency; `court` = Court; `international_body` = International organisation; `other` = Other.

| Evidence grade | Label | Definition |
|---|---|---|
| `A` | Official primary source | Government, parliament, official gazette, regulator, court — the body that made or holds the instrument. |
| `B` | Official institutional or international organisation | Publications of public institutions and international organisations (OECD, UNESCO, Council of Europe, UN). |
| `C` | Academic or research institution | Universities, research institutes, established legal research organisations, think tanks. |
| `D` | Reputable media or specialist publication | Major newspapers, wire services, AI policy and legal-technology outlets. |
| `E` | Other secondary source | Any other source. Used only to find developments, never to establish legal status. |

The grade is the authority of the best source, "not the same as factual certainty" (`gradeOf`). Extraction confidence (`confidence`: high, medium, low) is not a verification result.

Verification outcome (`verification_outcome`; labels from `export-workbook.ts` `OUTCOMES`): `verified_primary` = Verified against a primary official source; `verified_multiple` = Verified against several independent sources; `partially_verified` = Partially verified (some fields unresolved); `secondary_only` = Secondary sources only; `access_blocked` = Source could not be accessed; `broken_link` = Broken link; `contradicted` = Contradicted by a source; `outdated` = Outdated; `unable_to_verify` = Unable to verify; `not_applicable` = Not applicable; empty = not yet verified.

### 3.4 Dates

`announced_on`, `introduced_on`, `adopted_on`, `published_on`, `in_force_on`, `applicable_on`, `enforcement_on`, `ends_on` are partial dates "as precise as the evidence allows" (`YYYY`, `YYYY-MM`, `YYYY-MM-DD`; schema note in migration 017). Each lifecycle date is expected only for records at the stage it belongs to (completeness rule, `intel/public-fields.ts`). A date value needs a quote that states the date (extraction checks). Precision is the length; the basis is the evidence row of the field (`intel_evidence.field`), not a column.

## 4. Status vocabulary (workflow)

Record states (`intel_records.state`, constraint): `discovered` → `retrieved` → `processing` → `classified` → `awaiting_verification` → `verified` → `published`, or `rejected`, `archived`. Only `published` records that are not deleted or merged are public. `verification` = `human` or `automatic` (automatic publication is off by default).

## 5. Verification and approval

In the admin verification queue each proposal shows the source text with the quotes beside the proposed values, the reasons it needs review and the values removed. A person approves (optionally editing), approves without publishing, rejects with a reason, sends back, or links it to an existing record. New legal instruments, status changes, legal dates and anything uncertain always go to a person. Every change writes a version (`intel_record_versions`). (docs/INTELLIGENCE-HUB.md §6.)

The records of the November 2026 research snapshot were bulk-published and show the human-review dimension "bulk-published, not individually reviewed" until an editor reviews them against the primary source (`law_reviews`; docs/VERIFICATION-DIMENSIONS.md).

Rules enforced by the database on `intel_records` (verbatim):

- `intel_records_ai_relation_check`: `CHECK ((ai_relation = ANY (ARRAY['ai_specific'::text, 'ai_provisions'::text, 'indirect'::text])))`
- `intel_records_analysis_origin_check`: `CHECK ((analysis_origin = ANY (ARRAY['ai'::text, 'editor'::text, 'mixed'::text])))`
- `intel_records_confidence_check`: `CHECK ((confidence = ANY (ARRAY['high'::text, 'medium'::text, 'low'::text])))`
- `intel_records_f_accountability_check`: `CHECK ((f_accountability = ANY (ARRAY['yes'::text, 'no'::text, 'unknown'::text])))`
- `intel_records_f_data_governance_check`: `CHECK ((f_data_governance = ANY (ARRAY['yes'::text, 'no'::text, 'unknown'::text])))`
- `intel_records_f_human_oversight_check`: `CHECK ((f_human_oversight = ANY (ARRAY['yes'::text, 'no'::text, 'unknown'::text])))`
- `intel_records_f_penalties_check`: `CHECK ((f_penalties = ANY (ARRAY['yes'::text, 'no'::text, 'unknown'::text])))`
- `intel_records_f_public_sector_check`: `CHECK ((f_public_sector = ANY (ARRAY['yes'::text, 'no'::text, 'unknown'::text])))`
- `intel_records_f_rights_check`: `CHECK ((f_rights = ANY (ARRAY['yes'::text, 'no'::text, 'unknown'::text])))`
- `intel_records_f_risk_based_check`: `CHECK ((f_risk_based = ANY (ARRAY['yes'::text, 'no'::text, 'unknown'::text])))`
- `intel_records_f_sandbox_check`: `CHECK ((f_sandbox = ANY (ARRAY['yes'::text, 'no'::text, 'unknown'::text])))`
- `intel_records_f_transparency_check`: `CHECK ((f_transparency = ANY (ARRAY['yes'::text, 'no'::text, 'unknown'::text])))`
- `intel_records_kind_check`: `CHECK ((kind = ANY (ARRAY['legal'::text, 'policy'::text, 'discussion'::text, 'consultation'::text, 'enforcement'::text, 'court'::text, 'agreement'::text, 'research'::text])))`
- `intel_records_origin_check`: `CHECK ((origin = ANY (ARRAY['pipeline'::text, 'editor'::text, 'migrated'::text])))`
- `intel_records_position_type_check`: `CHECK ((position_type = ANY (ARRAY['official_government'::text, 'regulator'::text, 'parliamentary'::text, 'political'::text, 'stakeholder'::text, 'media'::text, 'academic'::text])))`
- `intel_records_state_check`: `CHECK ((state = ANY (ARRAY['discovered'::text, 'retrieved'::text, 'processing'::text, 'classified'::text, 'awaiting_verification'::text, 'verified'::text, 'published'::text, 'rejected'::text, 'archived'::text])))`
- `intel_records_verification_check`: `CHECK ((verification = ANY (ARRAY['human'::text, 'automatic'::text])))`

Triggers on `intel_records`: `intel_records_public_key_trg`, `lpm_record_changed`, `search_index_trg`.

## 6. Update frequency and upkeep

Update policy (catalogue): The Intelligence Hub is a living database. It is updated periodically: each of its six databases is built to be updated every month. Between one update and the next, records can be added, corrected or withdrawn, so a figure or a record you see today may read differently later. When you cite the Hub, give the date of the data.

| Target Registry (`law-and-standards`) | Value |
|---|---|
| Kind | database |
| How items arrive | the monthly-run step `law-monitor` |
| Default frequency | monthly |
| Monthly run can be started | yes |
| Run items wait for the owner's approval (`gated`) | yes |
| Grace before "stale" | 10 days |
| Minimum precision of a verification campaign | 0.95 |
| Public "Updates" label follows the schedule | yes |
| Catalogue update frequency | monthly |

Law & Standards proposals are gated with the same rule as the other targets, but the target does not "fail closed" (`failClosed` = false). Reason recorded in the Target Registry: "The Intelligence Hub pipeline (hub-monthly, crawl and document processing) still runs outside the monthly update runs (review G5); every proposal is decided one by one by a person in Verify. Stamped proposals are gated by their run; set to fail closed once hub-monthly is a step of the run."

## Licence

aipolicy's own work: **CC BY 4.0** (https://creativecommons.org/licenses/by/4.0/). Catalogue wording: "aipolicy's own work in this database (summaries, classifications, structure and codebook) is available under CC BY 4.0 — reuse with credit to aipolicy. Texts and data from other sources keep their own terms; see Sources." Third-party text keeps its own terms (COMMON.md §8).

## Citation

Template: aipolicy ({year}). Global AI Law & Standards Database, {edition}. A Swiss-based research project. https://aipolicy.ai/intelligence-hub/law-and-standards/ (accessed {accessed}).

Example: aipolicy (2026). Global AI Law & Standards Database, data as of 2026-12-01. A Swiss-based research project. https://aipolicy.ai/intelligence-hub/law-and-standards/ (accessed 2026-12-01).

Cite this codebook as: aipolicy (2026). Global AI Law & Standards Database — codebook, version 1.0.0. docs/codebooks/law-and-standards.md.

## Known limitations and coverage

- Coverage measures how well we research a country, never how much regulation it has. A low score means "we know less", not "it does less".
- Counts of published records. The denominator is every published record in the dataset; "not yet verified" means no check has been made, not a negative result.

- intel_records.enforcement_on: missing enforcement_on_precision, enforcement_on_basis
- intel_records.applicable_on: missing applicable_on_precision, applicable_on_basis
- intel_records.introduced_on: missing introduced_on_precision, introduced_on_basis
- intel_records.ends_on: missing ends_on_precision, ends_on_basis
- intel_records.adopted_on: missing adopted_on_precision, adopted_on_basis
- intel_records.in_force_on: missing in_force_on_precision, in_force_on_basis
- intel_records.announced_on: missing announced_on_precision, announced_on_basis
- intel_records.published_on: missing published_on_precision, published_on_basis
- intel_records: history written by application code, not by a shared trigger

## Version and changelog

| Version | Date | Change |
|---|---|---|
| 1.0.0 | 2026-12-01 | First published codebook, written from the code as it stands on this date. |

Migrations that create or change the tables (`intel_records`, `intel_institutions`, `intel_evidence`):

- `017_intelligence_hub.sql` — Intelligence Hub v2: an evidence-first global AI governance database.
- `019_external_refs.sql` — External policy databases used as a discovery index (first: the EC-OECD STIP Compass survey, the data behind the
- `025_drop_retired_tables.sql` — Retired tables. No server code reads or writes these any more:
- `027_research_library.sql` — The public Research library (/research/library/ on the website, GET /v1/research/outputs).
- `028_verification.sql` — Intelligence Hub: source verification, verification history, monthly runs and the data archive.
- `046_entities.sql` — M1.7: canonical entities (brief §5, §8; data-architecture.md §2; docs/ENTITIES-AND-EVIDENCE.md).
- `047_evidence.sql` — M1.8: documents, passages and claims (brief §6, §7; data-architecture.md §4–§6; docs/ENTITIES-AND-EVIDENCE.md).
- `048_verification_dimensions.sql` — M1.9: record-level verification dimensions (brief §7; data-architecture.md §6; docs/VERIFICATION-DIMENSIONS.md).
- `049_record_versions.sql` — M1.11: record versions and publication states (data-architecture.md §7, §8.1; docs/RECORD-VERSIONS.md).
- `060_law_review.sql` — M2.6: Law & Standards primary-source review by an editor (docs/LAW-REVIEW.md; brief §4 dataset 3, §7, §8).
- `061_search_documents.sql` — M2.12: one search index over every public dataset (docs/SEARCH.md; brief §15 global search, §17 search).
- `066_observatory_scaffold.sql` — M3.0: the shared observatory scaffold (docs/OBSERVATORY-SCAFFOLD.md; data-architecture.md §10, §10.2).
- `080_change_detection.sql` — M4.8 change detection everywhere + M2.7 Law & Standards change monitoring (brief §4 dataset 3, §8, §19–21;
- `095_dedup.sql` — M4.9: one deduplication engine for all datasets (brief §4 dataset 4, §8, §27; docs/DEDUPLICATION.md).
- `135_standards_implementation.sql` — M3.17: Standards Implementation Tracker (brief §4.11; migration-plan Phase 3 rows M3.17–M3.20; docs/STANDARDS-IMPLEMENTATION.md).
- `140_accountability.sql` — M3.21: AI Accountability & Remedy Observatory (brief §4.9; data-architecture.md §10.2 row 9; docs/ACCOUNTABILITY-REMEDY.md).
- `175_relationships.sql` — M5.1 Typed relationships across every dataset (brief §5; docs/INTELLIGENCE.md §9).
- `190_legal_status_brief.sql` — M2.5 Law & Standards: the brief's legal status, DERIVED (docs/LAW-REVIEW.md §9; brief §4 dataset 3).
- `240_seo_public_keys.sql` — SEO programme WP-2 (docs/SEO-ARCHITECTURE.md §2.1, §2.2): a stable public address key for Law & Standards records,
- `269_public_developments.sql` — THE public rule for developments, in one place (final audit, 26 Nov 2026): a development is public only when it is
- `281_search_sources.sql` — aipolicy 2.0, Phase 2, WP2.3 — global search, part 1: one registry of search sources and the index columns for the
- `283_search_rebuild.sql` — aipolicy 2.0, Phase 2, WP2.3 — global search, part 3: the first fill of the new columns (arm, evidence class, record
- `286_ke_records.sql` — aipolicy 2.0, Phase 2, WP2.1 — the common record layer of the Knowledge Engine (docs/KNOWLEDGE-ENGINE.md §2;
- `288_ke_graph.sql` — aipolicy 2.0, Phase 2, WP2.2 — knowledge graph read support (docs/KNOWLEDGE-ENGINE.md §3–§4).
- `290_observatory_records.sql` — aipolicy 2.0, Phase 3, WP3.1 — the two record types the six intelligence observatories need that no database holds
- `310_observatory_developments.sql` — Observatories are products, not databases (owner decision of 1 Dec 2026; docs/OBSERVATORIES.md §0). An observatory
- `311_safety_commitments.sql` — AI Safety & Alignment Observatory, step 2 (owner decision of 1 Dec 2026: observatories are products with their own
- `312_safety_frameworks.sql` — AI Safety & Alignment Observatory, step 2 (docs/OBSERVATORIES.md §0, §25). A SAFETY FRAMEWORK VERSION is one published
- `313_strategic_measures.sql` — AI Geopolitics & Strategic Intelligence Observatory, step 2 (docs/OBSERVATORIES.md §0, §26). A STRATEGIC MEASURE is one
- `315_ai_risk_register.sql` — AI Risk Intelligence Observatory, tracker 1: the RISK REGISTER (owner decision of 1 Dec 2026: observatories are products
- `316_ai_security_incidents.sql` — AI Risk Intelligence Observatory, tracker 2: AI SECURITY INCIDENTS & ATTACKS (docs/OBSERVATORIES.md §29). Documented
- `317_ai_risk_assessments.sql` — AI Risk Intelligence Observatory, tracker 3: RISK ASSESSMENTS BY GOVERNMENTS (docs/OBSERVATORIES.md §29). Official
- `318_socioeconomic_evidence.sql` — AI Socioeconomic Impact Observatory, tracker 1: the EVIDENCE TRACKER (docs/OBSERVATORIES.md §30). Empirical studies of
- `319_socioeconomic_indicators_opinion.sql` — AI Socioeconomic Impact Observatory, trackers 2 and 3 (docs/OBSERVATORIES.md §30).
- `341_law_provision_matrix.sql` — AI Law Provision Matrix (owner decision of 1 Dec 2026; docs/LAW-PROVISION-MATRIX.md): major AI laws coded clause by
- `342_law_provision_recheck.sql` — AI Law Provision Matrix: when the Law & Standards record of a coded law changes, the cells that may no longer hold
- `355_governance_instruments_to_law_and_standards.sql` — Databases vs observatories: the dividing rule (owner decision of 1 Dec 2026, docs/architecture/DECISIONS.md): "anything that
- `361_target_status.sql` — "Last updated", staleness and the public update label per target (technical backbone review of 1 Dec 2026, G3, D9 and
- `362_record_contract_warn.sql` — The record contract, WARN MODE (technical backbone review of 1 Dec 2026, §1 "Record contract" and §7 item 11: start in
