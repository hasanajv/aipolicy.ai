# Standards Implementation Tracker — codebook

**Codebook version 1.0.0** · written 2026-12-01 from the code · dataset id `standards-implementation` · record id `ST-` followed by 8–12 hexadecimal characters · public API `/v1/standards-implementation` · catalogue status `in_development`, listed in the public catalogue · public wording of the rules: **APPROVED**.

Machine-readable data dictionary: [`json/standards-implementation.json`](json/standards-implementation.json). Shared conventions (record states, sources, verification, dates, licence): [COMMON.md](COMMON.md).

Sources of truth: `api/src/modules/datasets/standards-implementation/definition.ts` (fields, vocabularies, checks), `api/src/modules/targets/registry.ts` (upkeep), the migrations listed in §12 (column types and database rules), and the catalogue row in `ds_datasets`.

## 1. Purpose and scope

Evidence of how AI-related standards are referenced in law, adopted and used, version by version, each with the official reference or the body that states it. A living database, updated monthly.

Coverage, as the catalogue states it: A living database: it is updated every month, and new records are added only after they have been checked against their sources. It is not a complete list.

Under the dividing rule (owner decision of 1 Dec 2026, `docs/architecture/DECISIONS.md`), this dataset is a **database** — "the record of how AI is governed". Anything that is a legal or official governance instrument lives in a database, once; an observatory may show it only as a view that links back.

### Rules stated in the definition file (verbatim code comment)

```text
Standards Implementation Tracker (brief §4.11; M3.17; docs/STANDARDS-IMPLEMENTATION.md) — the fifth observatory on the
 shared scaffold (src/modules/observatory). It complements the Global AI Law & Standards Database (dataset 3), which holds
 a standard as an instrument: this tracker holds the EVIDENCE of what happened to a standard version afterwards — a
 harmonised reference in the EU Official Journal, a reference in a law, an adoption by another standards body, official
 guidance, a public body stating that it applies the standard to a system, a certification or a declaration of conformity
 stated by a named body. This file is configuration: vocabularies, fields, the dataset's own checklist items and the values
 that follow by rule.

 THE RULES, in code, on every screen and in the database (migration 135):
   * A standard's publication is not its adoption; the body that publishes a standard does not "adopt" it by publishing it.
   * An adoption, application, certification or conformity claim only with a source that names the adopting body, and the
     source's own words quoted. It is never inferred that an organisation complies with or implements a standard.
   * A harmonised or referenced status in law only with the official reference (act, address, source); the link to the
     Law & Standards record of that law is proposed (two signals) and confirmed by a person.
   * Versions are separate: a record names the version its source states, or says the source does not state it.
   * Our own text never says that something "complies" or "conforms" (blocking item + database trigger).
   * No standard text is ever copied: only free public metadata and short passages of the evidence (laws, decisions,
     register entries) are recorded.
 The public texts are approved by the owner's instruction of 18 Nov 2026, evening (DECISIONS.md, Procurement decisions,
 item 1); listed by migration 136 (methodology.wording = 'approved').
```

### Inclusion criteria (verbatim from code)

Methodology rules served with the dataset (`methodology.rules`):

- `not_adoption` — A standard’s publication is not its adoption. The tracker records evidence of what happened to a standard after its publication — a reference in law, an adoption by another standards body, official guidance, a use stated by a public body, a certification or a declaration stated by a named body. The body that publishes a standard is never shown as adopting it by publishing it.
- `named_body` — An adoption, a use, a certification or a declaration of conformity is shown only with a source that names the body concerned, and with that source’s own words quoted. It is never inferred that an organisation complies with, or implements, a standard.
- `official_reference` — A harmonised or referenced status in law is shown only with the official reference: the act, its address and the source that shows it. Links to the Law & Standards record of that law are proposed by written rules that need two signals and are shown only after a person confirms them.
- `versions` — Versions are separate. A record concerns the version its source names; where the source names none, the record says so and is linked to no edition.
- `never_complies` — The tracker never says that something complies with or conforms to a standard. Where a body states that it applies a standard, holds a certificate or declared conformity, that is shown as its statement, quoted with its source.
- `no_text` — Standards are often sold by their publishers. The tracker records only free public metadata (reference, version, title, body, date) and short passages of the evidence; it never reproduces the text of a standard.
- `selection` — Candidates come from free public sources only — official acts in the EU Official Journal, the European Commission’s page on AI Act standardisation, algorithm registers whose entries name a standard, and free public pages of standards bodies read by a person — selected by written rules, without AI. Every candidate is checked against its sources before it is published; nothing is published automatically.

Keyword rule for collected items (`keywords`; a registered source may override it in `obs_dataset_sources.keywords`): "harmonised standard", "harmonised standards", "implementing decision", "standard", "standards".

A collected item that matches the rule becomes a **candidate** only; a person decides inclusion (see §6).

### Out of scope, and what the dataset does not claim

- It is not a complete list of standards adoptions. Most uses of standards are not published, and certificates are often not public.
- A country or body with more records is not necessarily one that uses standards more: it may publish more, or publish in the places we read.
- The tracker describes statements and official acts. It does not check certificates, audit implementations or assess whether anything meets a standard.

## 2. Unit of observation

One row = one **piece of implementation evidence** (catalogue `record_unit`), stored as one row of `obs_records` (the shared columns) joined 1:1 to one row of `std_adoptions` (the dataset's own columns) on `id`. The id is permanent: it is derived from the record's origin key (`obs_records.key`) and never changes. Each record carries its own ordered list of sources and, where the dataset defines event types, dated events (§4).

## 3. Fields

"Required" means required for publication (the server checklist blocks publication while it is empty). "Conditional" rules are quoted from the code. "Public" = served by the public API and the exports; internal fields never are. The **type** is the field kind of the definition and, in brackets, the PostgreSQL column type. Enumerated fields are exported as their **label**, not their code (CSV/Excel); the API returns the code and `<field>_label`.

| Field | Label | Type | Required | Public | Values | Meaning (from code) |
|---|---|---|---|---|---|---|
| `title` | Title | text (text), max 300 chars | yes | yes |  | Who states what about which standard version, e.g. "Sample body — use of Sample Standard 1:2024 stated in its register entry". |
| `summary` | Summary | long text (text), max 6000 chars | yes | yes |  | In our own words: who states what about which version of which standard, where and when. Never "X complies with / conforms to / implements the standard"; say "the register entry states that …" and quote the source. |
| `country` | Country (of the body or law) | country code (text) | yes | yes |  | EU for Union acts, INT for international bodies. (schema note: ISO 3166-1 alpha-2, EU or INT) |
| `other_countries` | Other countries concerned | list of country codes (text[]) | no | yes |  |  |
| `jurisdiction` | Region or municipality | text (text), max 200 chars | no | yes |  | (schema note: free text or ISO 3166-2 where narrower than the country) |
| `date_key` | Main date | partial date (text) | no | yes |  | Set from the date the source gives for the reference, adoption or use. (schema note: the record's main date (YYYY, YYYY-MM, YYYY-MM-DD)) |
| `standard_reference` | Standard (as the source names it) | text (text), max 300 chars | yes | yes |  | Verbatim, e.g. "EN 18286:2026", "NIST AI RMF 1.0", "ISO 42001". (schema note: as the source writes it, e.g. "EN 18286:2026", "NIST AI RMF 1.0", "ISO 42001") |
| `standard_id` | Catalogue entry (one version) | text (text), max 80 chars | no | yes |  | The catalogue entry of the version the source states (std_standards). Left empty when the source does not state the version. (schema note: the catalogue version (only with the version stated)) |
| `standard_title` | Title of the standard | text (text), max 600 chars | no | yes |  | The official title (free public metadata). Never the text of the standard. |
| `standard_body` | Body that publishes the standard | text (text), max 300 chars | yes | yes |  | (schema note: the body that publishes the standard) |
| `standard_kind` | Kind of standard | code (one value) (text) | yes | yes | see §3.1 `standard_kind` |  |
| `standard_scope` | AI-specific or general | code (one value) (text) | yes | yes | see §3.1 `standard_scope` |  |
| `version_status` | Version: stated? | code (one value) (text) | yes | yes | see §3.1 `version_status` | Versions are separate. Stated only when the source names it. |
| `standard_version` | Version (as stated) | text (text), max 60 chars | conditional | yes |  |  |
| `version_source` | Version: source | web address (text) | conditional | yes |  |  |
| `standard_published_on` | Standard published on (by its body) | partial date (text) | no | yes |  | The standard’s own publication date. A publication is not an adoption. |
| `text_access` | Access to the standard’s text | code (one value) (text) | yes | yes | see §3.1 `text_access` |  |
| `evidence_type` | Kind of evidence | code (one value) (text) | yes | yes | see §3.1 `evidence_type` |  |
| `evidence_basis` | Kind: basis | code (one value) (text) | conditional | yes | see §3.1 `evidence_basis` |  |
| `adoption_status` | What the source states | code (one value) (text) | yes | yes | see §3.1 `adoption_status` | Only what a source states, with the body it names. Never inferred; a plan is not an adoption; a publication is not an adoption. |
| `recognition_kind` | Recognition in law | code (one value) (text) | conditional | yes | see §3.1 `recognition_kind` |  |
| `official_reference` | Official reference (the act) | long text (text), max 1000 chars | conditional | yes |  | The act as the official text titles it, e.g. "Commission Implementing Decision (EU) 2026/2274 …". (schema note: e.g. "Commission Implementing Decision (EU) 2026/2274") |
| `official_reference_url` | Official reference: address | web address (text) | conditional | yes |  |  |
| `official_reference_source` | Official reference: source | web address (text) | conditional | yes |  |  |
| `adopting_body_name` | Body that adopts, references, applies or certifies (as the source names it) | text (text), max 300 chars | conditional | yes |  | Only as a source names it. Never assumed from the organisation the evidence concerns. |
| `adopting_body_entity_id` | That body (entity) | entity id (text) | no | yes |  | Link to the aipolicy entity register (role `adopting_body`, entity types AUTH, INST, DEPT, ORG, CO); the name as the source gives it is in `adopting_body_name`. |
| `adopting_body_kind` | Kind of body | code (one value) (text) | no | yes | see §3.1 `adopting_body_kind` |  |
| `adopter_source` | That body: source | web address (text) | conditional | yes |  |  |
| `adopter_basis` | That body: basis | code (one value) (text) | conditional | yes | see §3.1 `adopter_basis` |  |
| `evidence_text` | The source’s own words | long text (text), max 1500 chars | conditional | yes |  | A short passage of the evidence (the law, the decision, the register entry), verbatim. Never the text of a standard. |
| `evidence_source` | The source’s own words: source | web address (text) | conditional | yes |  |  |
| `certification_body_name` | Certifying body (as stated) | text (text), max 300 chars | conditional | yes |  |  |
| `certificate_reference` | Certificate reference (as stated) | text (text), max 300 chars | no | yes |  |  |
| `certification_source` | Certification: source | web address (text) | conditional | yes |  |  |
| `organisation_name` | Organisation the evidence concerns (as named) | text (text), max 300 chars | no | yes |  | For example the public body whose register entry names the standard. Not an adoption claim by itself. |
| `organisation_entity_id` | Organisation (entity) | entity id (text) | no | yes |  | Link to the aipolicy entity register (role `organisation`, entity types AUTH, INST, DEPT, ORG, CO); the name as the source gives it is in `organisation_name`. |
| `system_name` | System concerned (as named) | text (text), max 300 chars | no | yes |  |  |
| `system_entity_id` | System (entity) | entity id (text) | no | yes |  | Link to the aipolicy entity register (role `ai_system`, entity types SYS, MOD); the name as the source gives it is in `system_name`. |
| `effective_on` | Date (as stated) | partial date (text) | no | yes |  | The date the source gives for the reference, adoption, use or certificate. (schema note: the date the source gives for the adoption, reference or application) |
| `effective_source` | Date: source | web address (text) | conditional | yes |  |  |
| `sector` | Sector | code (one value) (text) | no | yes | see §3.1 `sector` |  |
| `status_as_of` | Status as of | partial date (text) | yes | yes |  | The date on which a source last confirmed the evidence. |
| `selection_basis` | Selection rule (internal) | text (text), max 1000 chars | no | no (internal) |  | (schema note: internal: which rule created a candidate) |

Conditional requirements (code of the definition):

- `standard_version`: `(r) => r.version_status === 'stated'`
- `version_source`: `(r) => r.version_status === 'stated'`
- `evidence_basis`: `(r) => !!r.evidence_type && r.evidence_type !== 'not_stated'`
- `recognition_kind`: `r=>["stated_referenced","stated_required"].includes(r.adoption_status)`
- `official_reference`: `(r) => !!r.recognition_kind`
- `official_reference_url`: `(r) => !!r.recognition_kind`
- `official_reference_source`: `(r) => !!r.recognition_kind`
- `adopting_body_name`: `(r) => CLAIMS_NEEDING_ADOPTER(r.adoption_status)`
- `adopter_source`: `(r) => !!(r.adopting_body_name || r.adopting_body_kind)`
- `adopter_basis`: `(r) => !!r.adopting_body_name`
- `evidence_text`: `(r) => CLAIMS_NEEDING_ADOPTER(r.adoption_status)`
- `evidence_source`: `(r) => !!r.evidence_text`
- `certification_body_name`: `(r) => r.adoption_status === 'stated_certified'`
- `certification_source`: `(r) => !!(r.certification_body_name || r.certificate_reference)`
- `effective_source`: `(r) => !!r.effective_on`

Columns added by every export (CSV, Excel, JSON) of the dataset (`api/src/modules/observatory/public.ts` `exportRows`): `id`, `title`, `summary`, `country`, `date` (= `date_key`, where public), `sources_count` (number of sources), `official_source_url` (the first source whose type is an official type, §4), `licence` (licence of aipolicy's work), `source_licence` (licence of the source content, from the source registry), `published_at` (date first published), `updated_at` (date of the last public update), `url` (record page). A column with too few filled values in published records is left out of downloads by the completeness rule (`modules/publishing/field-visibility.ts`).

### 3.1 Allowed values

**`standard_kind`** — Kind of standard

| Code | Label | Definition |
|---|---|---|
| `international_standard` | International standard (for example ISO, IEC, ISO/IEC) |  |
| `european_standard` | European standard (CEN, CENELEC, ETSI) |  |
| `harmonised_standard` | Harmonised European standard | A European standard drafted on a request of the European Commission whose reference is published in the Official Journal. |
| `national_standard` | National standard |  |
| `framework_or_guidance` | Framework or guidance document of a public body (for example the NIST AI RMF) |  |
| `technical_specification` | Technical specification |  |
| `technical_report` | Technical report |  |
| `web_standard` | Web standard (for example a W3C Recommendation) |  |
| `other` | Other |  |
| `not_stated` | Not stated |  |

**`standard_scope`** — AI-specific or general

| Code | Label | Definition |
|---|---|---|
| `ai_specific` | AI-specific standard |  |
| `general_standard` | General standard applied to an AI system | A standard that is not specific to AI (for example on accessibility, information security or risk management) named by a source for an AI or algorithmic system. |

**`version_status`** — Version: stated?

| Code | Label | Definition |
|---|---|---|
| `stated` | Stated by the source | The source names the version (for example the year of the edition). The record concerns that version only. |
| `not_stated` | Not stated by the source | The source does not name the version. The record is not linked to any one edition. |

**`text_access`** — Access to the standard’s text

| Code | Label | Definition |
|---|---|---|
| `paid` | Text sold by its publisher | The standard’s own text is sold. The tracker records only free public metadata and never reproduces it. |
| `free` | Text free to read | The publisher makes the text available free of charge. The tracker links to it and does not reproduce it. |
| `not_stated` | Access to the text not stated |  |

**`evidence_type`** — Kind of evidence

| Code | Label | Definition |
|---|---|---|
| `legal_recognition` | Recognition in law | A law or an official act references the standard: a harmonised-standard reference published in the Official Journal, a reference in a law or regulation, a requirement or a presumption. |
| `national_adoption` | Adoption by another standards body | A national or regional standards body adopts the standard as its own (for example an international standard adopted as a European or national standard). |
| `public_sector_application` | Use stated by a public body | A public body states, for example in its algorithm register entry, that a standard is used for a system. |
| `policy_reference` | Reference in policy | A government strategy, policy or procurement rule refers to the standard. |
| `implementation_guidance` | Official implementation guidance | A public body publishes guidance on implementing the standard. |
| `certification_scheme` | Certification or accreditation scheme | A certification or accreditation scheme is set up for the standard. |
| `certification_stated` | Certification stated | A named body states that a certificate against the standard was issued. The tracker does not check certificates. |
| `conformity_declared` | Declaration of conformity stated | A named body states that it declared conformity with the standard. A declaration is a statement of that body, not a finding. |
| `other` | Other evidence |  |
| `not_stated` | Kind not stated |  |

**`evidence_basis`** — Kind: basis

| Code | Label | Definition |
|---|---|---|
| `stated_by_source` | Stated by the source |  |
| `keyword_rule` | Keyword rule (not confirmed by a person) | Assigned by a written rule on the source text; a person has not confirmed it. |
| `person` | Classified by a person |  |

**`adoption_status`** — What the source states

| Code | Label | Definition |
|---|---|---|
| `stated_referenced` | Referenced in law (as the official act states) | An official act references the standard. Shown only with the official reference. |
| `stated_required` | Required by law (as the official act states) | A law makes the standard mandatory. Shown only with the official reference. |
| `stated_adopted` | Adopted (as the adopting body states) | A standards body or a public body states that it adopted the standard. |
| `stated_recommended` | Recommended (as the body states) |  |
| `stated_applied` | Use stated by the body | The body states that it uses or applies the standard. The tracker does not check how, or whether the system meets it. |
| `stated_certified` | Certification stated | A named body states that a certificate was issued; shown with the certifying body. |
| `stated_conformity_declared` | Conformity declared by the body (its own statement) |  |
| `stated_planned` | Planned (as the body states) | A plan or an intention. A plan is not an adoption. |
| `stated_withdrawn` | Withdrawn or replaced (as the body states) |  |
| `not_determined` | No claim recorded yet | A person has not yet recorded what the source states. |

**`recognition_kind`** — Recognition in law

| Code | Label | Definition |
|---|---|---|
| `harmonised_reference_published` | Harmonised-standard reference published in the Official Journal | The Official Journal publishes the reference of a harmonised standard. The law says what follows from that; the tracker does not say that anyone complies. |
| `referenced_in_law` | Referenced in a law or regulation |  |
| `mandatory_by_law` | Made mandatory by a law or regulation |  |
| `presumption_or_safe_harbour` | Basis of a legal presumption or defence | The law attaches a presumption, a defence or a safe harbour to following the standard. What follows is decided by the law and the courts. |
| `recommended_in_official_guidance` | Recommended in official guidance |  |

**`adopting_body_kind`** — Kind of body

| Code | Label | Definition |
|---|---|---|
| `standards_body` | International or regional standards body |  |
| `national_standards_body` | National standards body |  |
| `legislature` | Legislature |  |
| `government` | Government or executive (for example the European Commission) |  |
| `regulator` | Regulator or supervisory authority |  |
| `public_body` | Other public body |  |
| `certification_body` | Certification body |  |
| `accreditation_body` | Accreditation body |  |
| `company` | Company |  |
| `other` | Other |  |

**`adopter_basis`** — That body: basis

| Code | Label | Definition |
|---|---|---|
| `stated_by_source` | Named by the source |  |
| `person` | Checked by a person in the source |  |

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
| `cross_sector` | Not one sector |  |
| `other` | Other |  |
| `not_stated` | Not stated |  |

### 3.2 Date fields: precision and basis

Every date field of this dataset is stored as **text** holding a partial date: `YYYY`, `YYYY-MM` or `YYYY-MM-DD` (checked as a real calendar date on save). **Precision is the length of the value** (year, month or day); there is no separate precision column. A date is entered with the precision its source gives, never completed.

| Field | Label | What the date is (from code) | Basis recorded in |
|---|---|---|---|
| `date_key` | Main date | Set from the date the source gives for the reference, adoption or use. | not stored |
| `standard_published_on` | Standard published on (by its body) | The standard’s own publication date. A publication is not an adoption. | not stored |
| `effective_on` | Date (as stated) | The date the source gives for the reference, adoption, use or certificate. | not stored |
| `status_as_of` | Status as of | The date on which a source last confirmed the evidence. | not stored |

How the main date `date_key` and other derived values are set (applied before every write; `normalise` in the definition):

```ts
function normalise(r: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  const d = r.effective_on ?? r.standard_published_on;
  if (r.effective_on) out.date_key = r.effective_on; else if (!r.date_key && d) out.date_key = d;
  if (!r.adoption_status) out.adoption_status = 'not_determined';
  if (!r.text_access) out.text_access = 'not_stated';
  return out;
}
```

## 4. Sources, events and links of a record

Each record has an ordered list of sources (`obs_sources`; columns in [COMMON.md §3](COMMON.md#3-sources-of-a-record-obs_sources)). The **source type** uses this dataset's vocabulary:

| Code | Label | Definition |
|---|---|---|
| `official_journal` | Official journal or gazette (an official act) |  |
| `legislation` | Law, regulation or bill (official text) |  |
| `official_register` | Official register or open-data record (algorithm register, inventory) |  |
| `authority_publication` | Publication of a public body |  |
| `regulator_publication` | Publication of a regulator or supervisory authority |  |
| `standards_body_publication` | Free public page of a standards body (catalogue entry, news) | Metadata only: the standard’s own text is never copied. |
| `certification_register` | Public register of certificates or accreditations |  |
| `organisation_statement` | Statement of the organisation itself | The organisation describes its own use, certification or declaration. |
| `law_and_standards_record` | aipolicy Law & Standards record |  |
| `press` | Press |  |
| `other` | Other |  |

Official source types (at least one source of these types is required to publish): `official_journal`, `legislation`, `official_register`, `authority_publication`, `regulator_publication`, `standards_body_publication`, `certification_register`, `organisation_statement`.

Dated events (`obs_events`) use these event types:

| Code | Label | Definition |
|---|---|---|
| `standard_published` | Standard published (by its body; not an adoption) |  |
| `act_adopted` | Official act adopted |  |
| `reference_published` | Reference published |  |
| `adopted` | Adopted (as stated) |  |
| `applied_from` | Applied from (as stated) |  |
| `certificate_issued` | Certificate issued (as stated) |  |
| `withdrawn` | Withdrawn or replaced |  |
| `other` | Other step |  |

Links to records of other datasets (`obs_links`) are proposed by a rule or a person and shown only once a person has confirmed them (COMMON.md §5).

## 5. Status vocabulary

Editorial state of every record (shared; COMMON.md §2): `candidate`, `in_review`, `published`, `unpublished`, `rejected`, `archived`. Only `published` records are public.

The dataset's own status field is **`adoption_status`** (What the source states): a change of it is listed publicly as "status changed". Its values are in §3.1.

## 6. Verification and approval

Shared rule (COMMON.md §6): nothing is public unless it was approved and published under a recorded approval basis; collectors, seed steps and AI create candidates only. The server computes a checklist before approval; **blocking** items stop publication, **warnings** do not.

Shared checklist items (`modules/observatory/store.ts` `checklist`): `required` (every required field filled — blocking), `source` (at least one source — blocking), `official_source` (at least one official source, §4 — blocking), `reachable` (a source known to open — warning), `summary` (15–160 words — warning), `title` (at most 140 characters — warning), plus a short-quotation check for every field with a quotation limit.

Checklist items of this dataset (from the definition; texts as the admin shows them, passing / failing where both exist):

| Check | Kind | Text |
|---|---|---|
| `never_complies` | blocking | The title and summary do not say that anything complies with or conforms to a standard / Our own words say that something complies with or conforms to a standard |
| `claim_recorded` | blocking | What the source states is recorded, with the body it names / No claim recorded yet: record what the source states (referenced, adopted, use stated, certification stated \u2026) with the body it names, or reject the candidate |
| `no_inferred_adoption` | blocking | No adoption, use or certification in our own words beyond what a source states / The title or summary reports an adoption, a use or a certification, but no claim stated by a source is recorded |
| `publication_not_adoption` | blocking | The body that publishes the standard is recorded as adopting or applying it: a standard’s publication is not its adoption / A claim rests on evidence other than the standard’s own publication |
| `adopter_source` | blocking | No adopting body recorded (never assumed) / The body has the source that names it / The adopting body needs a source, cited on the record, that names it |
| `evidence_quoted` | blocking | No claim recorded / The source’s own words are quoted, with the source on the record / Quote the source’s own words, from a source cited on the record |
| `official_reference` | blocking | No recognition in law recorded / The recognition in law has its official reference among the sources / A harmonised or referenced status in law needs the official reference (the act and its address) among the sources |
| `version_source` | blocking | Version not stated by the source (the record is linked to no edition) / The stated version has its source / The stated version needs its source, cited on the record |
| `certification_source` | blocking | No certification recorded / The certification has its source / A certification needs the source that states it, cited on the record |
| `status_source` | blocking | The evidence has its primary source / No official act, law, register entry or publication is marked as establishing the evidence |
| `not_standard_text` | warning | The quotation comes from a standards body’s site |
| `type_rule` | warning | The kind of evidence was assigned by a written rule |
| `attribution` | warning | The summary reports an adoption or a use without saying who states it |
| `planned` | warning | A plan is recorded: it is shown as a plan, never as an adoption |
| `notes` | note | Shown publicly with the note: "…" |

Rules enforced by the database on `std_adoptions` (CHECK constraints, verbatim):

- `std_adopter_has_its_source`: `CHECK ((((adopting_body_name IS NULL) AND (adopting_body_entity_id IS NULL) AND (adopting_body_kind IS NULL)) OR (adopter_source IS NOT NULL)))`
- `std_adoptions_adopter_basis_check`: `CHECK ((adopter_basis = ANY (ARRAY['stated_by_source'::text, 'person'::text])))`
- `std_adoptions_adopting_body_kind_check`: `CHECK ((adopting_body_kind = ANY (ARRAY['standards_body'::text, 'national_standards_body'::text, 'legislature'::text, 'government'::text, 'regulator'::text, 'public_body'::text, 'certification_body'::text, 'accreditation_body'::text, 'company'::text, 'other'::text])))`
- `std_adoptions_adoption_status_check`: `CHECK ((adoption_status = ANY (ARRAY['stated_referenced'::text, 'stated_required'::text, 'stated_adopted'::text, 'stated_recommended'::text, 'stated_applied'::text, 'stated_certified'::text, 'stated_conformity_declared'::text, 'stated_planned'::text, 'stated_withdrawn'::text, 'not_determined'::text])))`
- `std_adoptions_evidence_basis_check`: `CHECK ((evidence_basis = ANY (ARRAY['stated_by_source'::text, 'keyword_rule'::text, 'person'::text])))`
- `std_adoptions_evidence_type_check`: `CHECK ((evidence_type = ANY (ARRAY['legal_recognition'::text, 'national_adoption'::text, 'public_sector_application'::text, 'policy_reference'::text, 'implementation_guidance'::text, 'certification_scheme'::text, 'certification_stated'::text, 'conformity_declared'::text, 'other'::text, 'not_stated'::text])))`
- `std_adoptions_recognition_kind_check`: `CHECK ((recognition_kind = ANY (ARRAY['harmonised_reference_published'::text, 'referenced_in_law'::text, 'mandatory_by_law'::text, 'presumption_or_safe_harbour'::text, 'recommended_in_official_guidance'::text])))`
- `std_adoptions_sector_check`: `CHECK ((sector = ANY (ARRAY['health'::text, 'welfare'::text, 'employment'::text, 'education'::text, 'migration'::text, 'policing_justice'::text, 'finance'::text, 'tax'::text, 'insurance'::text, 'housing'::text, 'public_administration'::text, 'transport'::text, 'defence'::text, 'research'::text, 'cross_sector'::text, 'other'::text, 'not_stated'::text])))`
- `std_adoptions_standard_kind_check`: `CHECK ((standard_kind = ANY (ARRAY['international_standard'::text, 'european_standard'::text, 'harmonised_standard'::text, 'national_standard'::text, 'framework_or_guidance'::text, 'technical_specification'::text, 'technical_report'::text, 'web_standard'::text, 'other'::text, 'not_stated'::text])))`
- `std_adoptions_standard_scope_check`: `CHECK ((standard_scope = ANY (ARRAY['ai_specific'::text, 'general_standard'::text])))`
- `std_adoptions_text_access_check`: `CHECK ((text_access = ANY (ARRAY['paid'::text, 'free'::text, 'not_stated'::text])))`
- `std_adoptions_version_status_check`: `CHECK ((version_status = ANY (ARRAY['stated'::text, 'not_stated'::text])))`
- `std_certification_with_certifier`: `CHECK ((((adoption_status <> 'stated_certified'::text) OR ((certification_body_name IS NOT NULL) AND (certification_source IS NOT NULL))) AND (((certification_body_name IS NULL) AND (certificate_reference IS NULL)) OR (certification_source IS NOT NULL))))`
- `std_claim_names_its_adopter`: `CHECK (((adoption_status = 'not_determined'::text) OR ((adopting_body_name IS NOT NULL) AND (adopter_source IS NOT NULL) AND (evidence_text IS NOT NULL) AND (evidence_source IS NOT NULL))))`
- `std_date_has_its_source`: `CHECK (((effective_on IS NULL) OR (effective_source IS NOT NULL)))`
- `std_publication_is_not_adoption`: `CHECK ((((adoption_status = 'not_determined'::text) OR ((evidence_type IS NOT NULL) AND (evidence_type <> 'not_stated'::text))) AND (NOT ((adoption_status = ANY (ARRAY['stated_adopted'::text, 'stated_applied'::text, 'stated_certified'::text, 'stated_conformity_declared'::text])) AND (adopting_body_name IS NOT NULL) AND (standard_body IS NOT NULL) AND (aip_fold(btrim(adopting_body_name)) = aip_fold(btrim(standard_body)))))))`
- `std_quote_is_short`: `CHECK (((evidence_text IS NULL) OR ((evidence_source IS NOT NULL) AND (length(evidence_text) <= 1500))))`
- `std_recognition_with_official_reference`: `CHECK ((((recognition_kind IS NULL) AND (adoption_status <> ALL (ARRAY['stated_referenced'::text, 'stated_required'::text]))) OR ((recognition_kind IS NOT NULL) AND (official_reference IS NOT NULL) AND (official_reference_url IS NOT NULL) AND (official_reference_source IS NOT NULL))))`
- `std_version_stated_with_source`: `CHECK ((((version_status IS DISTINCT FROM 'stated'::text) AND (standard_version IS NULL) AND (standard_id IS NULL)) OR ((version_status = 'stated'::text) AND (standard_version IS NOT NULL) AND (version_source IS NOT NULL))))`

Database triggers on `std_adoptions`: `std_versions_separate` (`std_versions_separate`).

**Initial collection.** The records of the initial collection were published on 24 Nov 2026 by the owner's decision "Publish the initial collections after checking" (`docs/architecture/DECISIONS.md`, 24 Nov 2026), after an independent source check of every waiting record: 40 records published, 1 held for a person. They carry the approval basis `owner_decision` and the human-review dimension "bulk-published, not individually reviewed"; they are not labelled as individually reviewed by a person. Records added by later monthly runs are approved by a person (the run is `gated`).

Every published record also carries eight separate verification dimensions and a derived evidence class (COMMON.md §7). They are never combined into a score.

## 7. Update frequency and upkeep

| Setting (Target Registry) | Value |
|---|---|
| Kind | database |
| How items arrive | collector jobs `standards_collect_source` worked by the monthly-run step `standards-collect` |
| Default frequency | monthly |
| Monthly run can be started (`run`) | yes |
| Run items wait for the owner's approval of the run (`gated`) | yes |
| Stale after (frequency + grace) | 10 days of grace |
| Minimum precision of a verification campaign | 0.95 |
| First release still open (`firstReleaseOpen`, seed value) | no |
| Catalogue update frequency (`ds_datasets.update_frequency`) | monthly |
| A published record is "outdated" when its last check is older than | 365 days (`staleAfterDays`) |

## 8. Licence

aipolicy's own work in this dataset is licensed **Creative Commons Attribution 4.0 International (CC-BY-4.0)**, https://creativecommons.org/licenses/by/4.0/. Catalogue wording: "aipolicy's own work in this tracker (summaries, classifications, structure and codebook) is available under CC BY 4.0 — reuse with credit to aipolicy. Standards remain their publishers' and are never reproduced; laws, decisions and register entries keep their own terms; see Sources."

Third-party text (quotations, source titles, abstracts, the source's own words) stays under its own terms and is quoted, not relicensed. Each export row states the source licence in `source_licence`.

## 9. Known limitations and coverage

- It is not a complete list of standards adoptions. Most uses of standards are not published, and certificates are often not public.
- A country or body with more records is not necessarily one that uses standards more: it may publish more, or publish in the places we read.
- The tracker describes statements and official acts. It does not check certificates, audit implementations or assess whether anything meets a standard.
- Standards texts are not reproduced unless licensed (metadata and short quotations only).

Open findings of the record-contract report (`docs/architecture/RECORD-CONTRACT-STATUS.md`, 1 Dec 2026, warn mode):

- std_adoptions.standard_published_on: missing standard_published_on_precision, standard_published_on_basis
- std_adoptions.effective_on: missing effective_on_precision, effective_on_basis
- std_adoptions: no BEFORE DELETE guard
- std_adoptions.adopter_basis: text, not aip_date_basis
- std_adoptions.evidence_basis: text, not aip_date_basis
- std_adoptions: history written by application code, not by a shared trigger
- obs_records.date_key: missing date_key_precision, date_key_basis

## 10. Citation

Template (`ds_datasets.citation`; `{edition}` is "version …, data as of …" or "data as of …", `{accessed}` the day of access):

> aipolicy ({year}). Standards Implementation Tracker, {edition}. A Swiss-based research project. https://aipolicy.ai/standards-implementation/ (accessed {accessed}).

Example: aipolicy (2026). Standards Implementation Tracker, data as of 2026-12-01. A Swiss-based research project. https://aipolicy.ai/standards-implementation/ (accessed 2026-12-01).

Cite this codebook as: aipolicy (2026). Standards Implementation Tracker — codebook, version 1.0.0. docs/codebooks/standards-implementation.md.

## 11. Trackers that read this dataset

No observatory tracker reads this dataset directly.

## 12. Version and changelog

| Version | Date | Change |
|---|---|---|
| 1.0.0 | 2026-12-01 | First published codebook, written from the definition, the migrations and the Target Registry as they stand on this date. |

A change of a field, a vocabulary or a rule in the code is a new codebook version (minor for additions, major for a change of meaning). Data-model history — migrations that create or change this dataset's tables:

- `135_standards_implementation.sql` — M3.17: Standards Implementation Tracker (brief §4.11; migration-plan Phase 3 rows M3.17–M3.20; docs/STANDARDS-IMPLEMENTATION.md).
- `286_ke_records.sql` — aipolicy 2.0, Phase 2, WP2.1 — the common record layer of the Knowledge Engine (docs/KNOWLEDGE-ENGINE.md §2;
- `290_observatory_records.sql` — aipolicy 2.0, Phase 3, WP3.1 — the two record types the six intelligence observatories need that no database holds
- `362_record_contract_warn.sql` — The record contract, WARN MODE (technical backbone review of 1 Dec 2026, §1 "Record contract" and §7 item 11: start in
