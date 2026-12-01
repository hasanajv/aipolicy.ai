# AI Enforcement & Litigation Tracker — codebook

**Codebook version 1.0.0** · written 2026-12-01 from the code · dataset id `enforcement` · record id `EN-` followed by 8–12 hexadecimal characters · public API `/v1/enforcement` · catalogue status `in_development`, listed in the public catalogue · public wording of the rules: **APPROVED**.

Machine-readable data dictionary: [`json/enforcement.json`](json/enforcement.json). Shared conventions (record states, sources, verification, dates, licence): [COMMON.md](COMMON.md).

Sources of truth: `api/src/modules/datasets/enforcement/definition.ts` (fields, vocabularies, checks), `api/src/modules/targets/registry.ts` (upkeep), the migrations listed in §12 (column types and database rules), and the catalogue row in `ds_datasets`.

## 1. Purpose and scope

Regulatory enforcement and court cases concerning AI systems, with official sources and procedural status. A living database, updated monthly.

Coverage, as the catalogue states it: A living database: it is updated every month, and new actions are added only after they have been checked against their official sources. It is not a complete list.

Under the dividing rule (owner decision of 1 Dec 2026, `docs/architecture/DECISIONS.md`), this dataset is a **database** — "the record of how AI is governed". Anything that is a legal or official governance instrument lives in a database, once; an observatory may show it only as a view that links back.

### Rules stated in the definition file (verbatim code comment)

```text
AI Regulatory Enforcement & Litigation Tracker (brief §4.8; M3.1; docs/ENFORCEMENT.md) — the first observatory built
 on the shared scaffold (src/modules/observatory). This file is configuration: vocabularies, fields, the dataset's own
 checklist items and the rule that derives what follows from the procedural status.

 THE RULE, in code and on every screen: an investigation is never a finding of wrongdoing. The procedural status says
 how far the matter has got; the finding says what a deciding body found. Where no body has decided (investigation,
 complaint), where the matter was settled, closed without a finding or the decision was overturned, the finding is
 "none" — set by `normalise` and enforced by the database (migration 067, enf_no_finding_without_decision).
 The texts that the public will read are DRAFTS until the owner approves them (methodology.wording = 'draft').
```

### Inclusion criteria (verbatim from code)

Methodology rules served with the dataset (`methodology.rules`):

- `not_a_finding` — An investigation is never a finding of wrongdoing. The procedural status says how far a matter has got; the finding says what a deciding body found. Where no body has decided, the finding is "No finding".
- `sanction` — An amount is shown as a sanction only where an authority or a court decided it, or a settlement was paid. A proposed or annulled amount is told in the outcome text, never as a figure.
- `position` — While a matter is not final, the record gives the respondent’s position, or says that no public statement was found in the sources consulted.
- `sources` — Every record cites at least one official source: the decision, the judgment, the filing or the authority’s own publication.
- `review` — Every record is checked against its sources before it is published. Nothing is published automatically, and no AI publishes anything.
- `separate` — The tracker is related to, but separate from, the AI Incident Map: a record is about the legal action, and links to an Incident Map case where both rest on the same source.

Keyword rule for collected items (`keywords`; a registered source may override it in `obs_dataset_sources.keywords`): "artificial intelligence", "AI", "A.I.", "algorithm", "algorithmic", "automated decision", "automated processing", "automated individual decision", "profiling", "machine learning", "facial recognition", "biometric", "chatbot", "generative", "large language model", "LLM", "ChatGPT", "deepfake", "scoring", "recommender", "intelligence artificielle", "algorithme", "künstliche Intelligenz", "KI", "Algorithmus", "inteligencia artificial", "algoritmo", "intelligenza artificiale", "kunstmatige intelligentie".

A collected item that matches the rule becomes a **candidate** only; a person decides inclusion (see §6).

### Out of scope, and what the dataset does not claim

- It is not a complete list. It contains the actions we could trace to official sources we opened and read.
- A country with more records is not necessarily a country with more enforcement: it may publish more of its decisions.

## 2. Unit of observation

One row = one **action** (catalogue `record_unit`), stored as one row of `obs_records` (the shared columns) joined 1:1 to one row of `enf_actions` (the dataset's own columns) on `id`. The id is permanent: it is derived from the record's origin key (`obs_records.key`) and never changes. Each record carries its own ordered list of sources and, where the dataset defines event types, dated events (§4).

## 3. Fields

"Required" means required for publication (the server checklist blocks publication while it is empty). "Conditional" rules are quoted from the code. "Public" = served by the public API and the exports; internal fields never are. The **type** is the field kind of the definition and, in brackets, the PostgreSQL column type. Enumerated fields are exported as their **label**, not their code (CSV/Excel); the API returns the code and `<field>_label`.

| Field | Label | Type | Required | Public | Values | Meaning (from code) |
|---|---|---|---|---|---|---|
| `title` | Title | text (text), max 300 chars | yes | yes |  | Names the action: the authority or court, the respondent, the subject. |
| `summary` | Summary | long text (text), max 6000 chars | yes | yes |  | About the legal action in our own words, neutral; an allegation is written as an allegation. |
| `country` | Country | country code (text) | yes | yes |  | (schema note: ISO 3166-1 alpha-2, EU or INT) |
| `other_countries` | Other countries concerned | list of country codes (text[]) | no | yes |  |  |
| `jurisdiction` | Jurisdiction (narrower than the country) | text (text), max 200 chars | no | yes |  | (schema note: free text or ISO 3166-2 where narrower than the country) |
| `date_key` | Main date | partial date (text) | no | yes |  | Set from the decision date, else the opening date. (schema note: the record's main date (YYYY, YYYY-MM, YYYY-MM-DD)) |
| `action_type` | Type of action | code (one value) (text) | yes | yes | see §3.1 `action_type` |  |
| `procedural_status` | Procedural status | code (one value) (text) | yes | yes | see §3.1 `procedural_status` |  |
| `finding` | Finding | code (one value) (text) | yes | yes | see §3.1 `finding` | Set automatically where no body has decided. |
| `authority_name` | Authority or court | text (text), max 300 chars | yes | yes |  | (schema note: the authority or court as the source names it) |
| `authority_entity_id` | Authority (entity) | entity id (text) | no | yes |  | Link to the aipolicy entity register (role `authority`, entity types AUTH, INST, DEPT, ORG); the name as the source gives it is in `authority_name`. |
| `respondent_name` | Respondent | text (text), max 300 chars | yes | yes |  | (schema note: the organisation the action is against (or the defendant)) |
| `respondent_entity_id` | Respondent (entity) | entity id (text) | no | yes |  | Link to the aipolicy entity register (role `respondent`, entity types CO, ORG, AUTH, INST, DEPT); the name as the source gives it is in `respondent_name`. |
| `ai_system_name` | AI system | text (text), max 300 chars | no | yes |  |  |
| `ai_system_entity_id` | AI system (entity) | entity id (text) | no | yes |  | Link to the aipolicy entity register (role `ai_system`, entity types SYS, MOD); the name as the source gives it is in `ai_system_name`. |
| `legal_frameworks` | Legal framework | list of text values (text[]) | no | yes |  | As the decision cites it, e.g. "GDPR Art. 22". (schema note: as cited, e.g. "GDPR Art. 22", "FTC Act s. 5") |
| `legal_framework_entity_ids` | Legal framework (entities) | list of text values (text[]) | no | no (internal) |  | (schema note: LAW entities (ent_entities) where resolved) |
| `alleged_violation` | Alleged violation | long text (text), max 4000 chars | yes | yes |  |  |
| `opened_on` | Opened | partial date (text) | no | yes |  | (schema note: YYYY, YYYY-MM or YYYY-MM-DD) |
| `decided_on` | Decided | partial date (text) | conditional | yes |  | Applies to records with a decision (decided, under appeal, overturned, settled or closed). |
| `status_as_of` | Status as of | partial date (text) | yes | yes |  | The date on which a source last confirmed the procedural status. (schema note: the date the procedural status was last confirmed in a source) |
| `outcome` | Outcome | long text (text), max 4000 chars | conditional | yes |  | Applies to records with a decision (decided, under appeal, overturned, settled or closed). |
| `sanction_type` | Sanction or measure | code (one value) (text) | no | yes | see §3.1 `sanction_type` | Applies to records with a decision (decided, under appeal, overturned, settled or closed). |
| `sanction_amount` | Amount | number (numeric) | no | yes |  | Applies to records with a decision (decided, under appeal, overturned, settled or closed). |
| `sanction_currency` | Currency | currency code (text) | conditional | yes |  | Applies to records with a decision (decided, under appeal, overturned, settled or closed). |
| `remedy` | Remedy | long text (text), max 4000 chars | no | yes |  | Applies to records with a decision (decided, under appeal, overturned, settled or closed). |
| `appeal_status` | Appeal | code (one value) (text) | conditional | yes | see §3.1 `appeal_status` | Applies to records with a decision (decided, under appeal, overturned, settled or closed). |
| `appeal_note` | Appeal (details) | text (text), max 1000 chars | no | yes |  | Applies to records with a decision (decided, under appeal, overturned, settled or closed). |
| `final_status` | Final status | code (one value) (text) | yes | yes | see §3.1 `final_status` | Applies to records with a decision (decided, under appeal, overturned, settled or closed). |
| `official_decision_url` | Official decision | web address (text) | no | yes |  |  |
| `case_reference` | Case or decision number | text (text), max 300 chars | no | yes |  | (schema note: docket number, ECLI, decision number) |
| `respondent_position` | Position of the respondent | long text (text), max 4000 chars | conditional | yes |  | While nothing is final: what the respondent said, or "No public statement found in the sources consulted". (schema note: what the respondent said (required while nothing is final)) Applies to records not final (investigation, complaint, preliminary finding, under appeal). |

Conditional requirements (code of the definition):

- `decided_on`: `(r) => DECIDED.includes(status(r) ?? '')` — where DECIDED = [final_decision, under_appeal, overturned, settled, closed_without_finding]
- `outcome`: `(r) => DECIDED.includes(status(r) ?? '') || status(r) === 'preliminary_finding'` — where DECIDED = [final_decision, under_appeal, overturned, settled, closed_without_finding]
- `sanction_currency`: `(r) => r.sanction_amount != null`
- `appeal_status`: `(r) => DECIDED.includes(status(r) ?? '')` — where DECIDED = [final_decision, under_appeal, overturned, settled, closed_without_finding]
- `respondent_position`: `(r) => NOT_FINAL.includes(status(r) ?? '')` — where NOT_FINAL = [investigation, complaint, preliminary_finding, under_appeal]

Columns added by every export (CSV, Excel, JSON) of the dataset (`api/src/modules/observatory/public.ts` `exportRows`): `id`, `title`, `summary`, `country`, `date` (= `date_key`, where public), `sources_count` (number of sources), `official_source_url` (the first source whose type is an official type, §4), `licence` (licence of aipolicy's work), `source_licence` (licence of the source content, from the source registry), `published_at` (date first published), `updated_at` (date of the last public update), `url` (record page). A column with too few filled values in published records is left out of downloads by the completeness rule (`modules/publishing/field-visibility.ts`).

### 3.1 Allowed values

**`action_type`** — Type of action

| Code | Label | Definition |
|---|---|---|
| `regulatory` | Regulatory or supervisory action | An action by a regulator, a data protection authority, an equality body, a competition or consumer authority. |
| `litigation` | Court proceedings | A case before a court or tribunal. |
| `other` | Other proceedings | An inquiry, an ombudsman procedure or another formal proceeding. |

**`procedural_status`** — Procedural status

| Code | Label | Definition |
|---|---|---|
| `investigation` | Investigation | An authority has opened an investigation or an inquiry, or announced that it is examining the matter. Nothing has been decided. An investigation is not a finding of wrongdoing. |
| `complaint` | Complaint or lawsuit filed | A complaint has been lodged with an authority, or a case has been filed in court. The claims are allegations that have not been proven. |
| `preliminary_finding` | Preliminary finding | An authority has set out a preliminary view (for example a statement of objections or a notice of intent). It is not a final decision, and the respondent can answer it. |
| `final_decision` | Decision or judgment | An authority or a court has decided the matter, and the sources show no pending appeal at the date stated. |
| `under_appeal` | Decision under appeal | A decision or judgment has been given and is being challenged. It may be changed or set aside. |
| `overturned` | Overturned or annulled | An earlier decision was set aside by a court or a higher authority, and no later ruling has restored it. |
| `settled` | Settled | The matter was settled. A settlement is not a finding of wrongdoing. |
| `closed_without_finding` | Closed without a finding | The authority or court closed the matter without deciding whether there was a violation. |

**`finding`** — Finding

| Code | Label | Definition |
|---|---|---|
| `none` | No finding | No deciding body has found a violation or its absence (an investigation, a complaint, a settlement, a closure without a finding, or an overturned decision). |
| `preliminary_violation` | Preliminary finding of a violation (not final) | An authority has said, provisionally, that it considers there was a violation. The respondent can answer; nothing is final. |
| `violation` | Violation found | The deciding body found a violation of the law cited. |
| `no_violation` | No violation found or claim rejected | The deciding body found no violation, or rejected the claim. |
| `not_stated` | Decided; finding not stated in the sources | The matter was decided, but the sources consulted do not state whether a violation was found. |

**`sanction_type`** — Sanction or measure

| Code | Label | Definition |
|---|---|---|
| `fine` | Fine |  |
| `order` | Order to comply, stop or change |  |
| `ban` | Ban or suspension |  |
| `warning` | Warning |  |
| `reprimand` | Reprimand |  |
| `damages` | Damages or compensation |  |
| `settlement_payment` | Settlement payment |  |
| `other` | Other sanction or measure |  |
| `none` | No sanction |  |

**`appeal_status`** — Appeal

| Code | Label | Definition |
|---|---|---|
| `none_known` | No appeal known |  |
| `possible` | Appeal still possible |  |
| `lodged` | Appeal lodged |  |
| `decided` | Appeal decided |  |
| `not_applicable` | Not applicable |  |

**`final_status`** — Final status

| Code | Label | Definition |
|---|---|---|
| `pending` | Pending | The matter is not finally decided. |
| `final` | Final | As far as the sources show, the matter is finally decided. |
| `unknown` | Not known | The sources consulted do not show whether the matter is final. |

### 3.2 Date fields: precision and basis

Every date field of this dataset is stored as **text** holding a partial date: `YYYY`, `YYYY-MM` or `YYYY-MM-DD` (checked as a real calendar date on save). **Precision is the length of the value** (year, month or day); there is no separate precision column. A date is entered with the precision its source gives, never completed.

| Field | Label | What the date is (from code) | Basis recorded in |
|---|---|---|---|
| `date_key` | Main date | Set from the decision date, else the opening date. | not stored |
| `opened_on` | Opened | YYYY, YYYY-MM or YYYY-MM-DD | not stored |
| `decided_on` | Decided |  | not stored |
| `status_as_of` | Status as of | The date on which a source last confirmed the procedural status. | not stored |

How the main date `date_key` and other derived values are set (applied before every write; `normalise` in the definition):

```ts
function normalise(r: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  const s = status(r);
  if (s && NO_FINDING.includes(s)) out.finding = 'none';
  else if (s && r.finding && FINDINGS_ALLOWED[s] && !FINDINGS_ALLOWED[s]!.includes(r.finding)) out.finding = null;   // a person chooses again
  if (s && NOT_FINAL.includes(s)) out.final_status = 'pending';
  if (r.decided_on || r.opened_on) out.date_key = r.decided_on ?? r.opened_on;
  return out;
}
```

## 4. Sources, events and links of a record

Each record has an ordered list of sources (`obs_sources`; columns in [COMMON.md §3](COMMON.md#3-sources-of-a-record-obs_sources)). The **source type** uses this dataset's vocabulary:

| Code | Label | Definition |
|---|---|---|
| `official_decision` | Decision of the authority |  |
| `court_judgment` | Court judgment or order |  |
| `court_filing` | Court filing (complaint, petition) |  |
| `authority_announcement` | Announcement of the authority or court |  |
| `official_register` | Official register or case database |  |
| `official_report` | Official report |  |
| `respondent_statement` | Statement by the respondent |  |
| `press` | Press |  |
| `ngo_report` | Civil-society report |  |
| `research` | Research |  |
| `other` | Other |  |

Official source types (at least one source of these types is required to publish): `official_decision`, `court_judgment`, `court_filing`, `authority_announcement`, `official_register`, `official_report`.

Dated events (`obs_events`) use these event types:

| Code | Label | Definition |
|---|---|---|
| `opened` | Investigation opened |  |
| `complaint_filed` | Complaint or lawsuit filed |  |
| `preliminary_finding` | Preliminary finding |  |
| `hearing` | Hearing |  |
| `decision` | Decision or judgment |  |
| `appeal_lodged` | Appeal lodged |  |
| `appeal_decided` | Appeal decided |  |
| `settlement` | Settlement |  |
| `closed` | Closed |  |
| `other` | Other step |  |

Links to records of other datasets (`obs_links`) are proposed by a rule or a person and shown only once a person has confirmed them (COMMON.md §5).

## 5. Status vocabulary

Editorial state of every record (shared; COMMON.md §2): `candidate`, `in_review`, `published`, `unpublished`, `rejected`, `archived`. Only `published` records are public.

The dataset's own status field is **`procedural_status`** (Procedural status): a change of it is listed publicly as "status changed". Its values are in §3.1.

## 6. Verification and approval

Shared rule (COMMON.md §6): nothing is public unless it was approved and published under a recorded approval basis; collectors, seed steps and AI create candidates only. The server computes a checklist before approval; **blocking** items stop publication, **warnings** do not.

Shared checklist items (`modules/observatory/store.ts` `checklist`): `required` (every required field filled — blocking), `source` (at least one source — blocking), `official_source` (at least one official source, §4 — blocking), `reachable` (a source known to open — warning), `summary` (15–160 words — warning), `title` (at most 140 characters — warning), plus a short-quotation check for every field with a quotation limit.

Checklist items of this dataset (from the definition; texts as the admin shows them, passing / failing where both exist):

| Check | Kind | Text |
|---|---|---|
| `status_source` | blocking | The procedural status has its source / No source is marked as establishing the procedural status |
| `finding_rule` | blocking | The finding agrees with the procedural status / An investigation is never a finding of wrongdoing: the status "…" allows only: … |
| `sanction` | blocking | No sanction is shown for a matter that was not decided / An amount is recorded although nothing was decided (a proposed or annulled amount belongs in the outcome text) |
| `appeal_pending` | blocking | An appeal is recorded as lodged, but the status is "Decision or judgment" (no pending appeal) |
| `official_decision` | warning | The address of the official decision is not recorded |
| `wording` | warning | The title or summary uses words that state a finding (e.g. "fined", "violated") although nothing has been decided |
| `not_a_finding` | note | Shown publicly with the note: "Not decided. An investigation or a complaint is not a finding of wrongdoing." |

Rules enforced by the database on `enf_actions` (CHECK constraints, verbatim):

- `enf_actions_action_type_check`: `CHECK ((action_type = ANY (ARRAY['regulatory'::text, 'litigation'::text, 'other'::text])))`
- `enf_actions_appeal_status_check`: `CHECK ((appeal_status = ANY (ARRAY['none_known'::text, 'possible'::text, 'lodged'::text, 'decided'::text, 'not_applicable'::text])))`
- `enf_actions_final_status_check`: `CHECK ((final_status = ANY (ARRAY['pending'::text, 'final'::text, 'unknown'::text])))`
- `enf_actions_finding_check`: `CHECK ((finding = ANY (ARRAY['none'::text, 'preliminary_violation'::text, 'violation'::text, 'no_violation'::text, 'not_stated'::text])))`
- `enf_actions_procedural_status_check`: `CHECK ((procedural_status = ANY (ARRAY['investigation'::text, 'complaint'::text, 'preliminary_finding'::text, 'final_decision'::text, 'under_appeal'::text, 'overturned'::text, 'settled'::text, 'closed_without_finding'::text])))`
- `enf_actions_sanction_amount_check`: `CHECK (((sanction_amount IS NULL) OR (sanction_amount >= (0)::numeric)))`
- `enf_actions_sanction_currency_check`: `CHECK (((sanction_currency IS NULL) OR (sanction_currency ~ '^[A-Z]{3}$'::text)))`
- `enf_actions_sanction_type_check`: `CHECK ((sanction_type = ANY (ARRAY['fine'::text, 'order'::text, 'ban'::text, 'warning'::text, 'reprimand'::text, 'damages'::text, 'settlement_payment'::text, 'other'::text, 'none'::text])))`
- `enf_amount_has_currency`: `CHECK (((sanction_amount IS NULL) OR (sanction_currency IS NOT NULL)))`
- `enf_no_finding_without_decision`: `CHECK (((procedural_status IS NULL) OR (finding IS NULL) OR ((procedural_status = ANY (ARRAY['investigation'::text, 'complaint'::text, 'settled'::text, 'closed_without_finding'::text, 'overturned'::text])) AND (finding = 'none'::text)) OR ((procedural_status = 'preliminary_finding'::text) AND (finding = ANY (ARRAY['none'::text, 'preliminary_violation'::text, 'no_violation'::text]))) OR ((procedural_status = ANY (ARRAY['final_decision'::text, 'under_appeal'::text])) AND (finding = ANY (ARRAY['violation'::text, 'no_violation'::text, 'not_stated'::text])))))`
- `enf_sanction_only_when_decided`: `CHECK (((sanction_amount IS NULL) OR (procedural_status = ANY (ARRAY['final_decision'::text, 'under_appeal'::text, 'settled'::text]))))`

**Initial collection.** The records of the initial collection were published on 24 Nov 2026 by the owner's decision "Publish the initial collections after checking" (`docs/architecture/DECISIONS.md`, 24 Nov 2026), after an independent source check of every waiting record: 76 records published, 57 held for a person. They carry the approval basis `owner_decision` and the human-review dimension "bulk-published, not individually reviewed"; they are not labelled as individually reviewed by a person. Records added by later monthly runs are approved by a person (the run is `gated`).

Every published record also carries eight separate verification dimensions and a derived evidence class (COMMON.md §7). They are never combined into a score.

## 7. Update frequency and upkeep

| Setting (Target Registry) | Value |
|---|---|
| Kind | database |
| How items arrive | collector jobs `enforcement_collect_source` worked by the monthly-run step `enforcement-collect` |
| Default frequency | monthly |
| Monthly run can be started (`run`) | yes |
| Run items wait for the owner's approval of the run (`gated`) | yes |
| Stale after (frequency + grace) | 10 days of grace |
| Minimum precision of a verification campaign | 0.95 |
| First release still open (`firstReleaseOpen`, seed value) | no |
| Catalogue update frequency (`ds_datasets.update_frequency`) | monthly |
| A published record is "outdated" when its last check is older than | 183 days (`staleAfterDays`) |

## 8. Licence

aipolicy's own work in this dataset is licensed **Creative Commons Attribution 4.0 International (CC-BY-4.0)**, https://creativecommons.org/licenses/by/4.0/. Catalogue wording: "aipolicy's own work in this tracker (summaries, classifications, structure and codebook) is available under CC BY 4.0 — reuse with credit to aipolicy. Decisions, judgments and other official texts remain their authors'; see Sources."

Third-party text (quotations, source titles, abstracts, the source's own words) stays under its own terms and is quoted, not relicensed. Each export row states the source licence in `source_licence`.

## 9. Known limitations and coverage

- It is not a complete list. It contains the actions we could trace to official sources we opened and read.
- A country with more records is not necessarily a country with more enforcement: it may publish more of its decisions.
- An investigation is never a finding; investigation, complaint, preliminary finding, final decision, appeal and overturned are kept apart.

Open findings of the record-contract report (`docs/architecture/RECORD-CONTRACT-STATUS.md`, 1 Dec 2026, warn mode):

- enf_actions.decided_on: missing decided_on_precision, decided_on_basis
- enf_actions.opened_on: missing opened_on_precision, opened_on_basis
- enf_actions: no BEFORE DELETE guard
- enf_actions: history written by application code, not by a shared trigger
- obs_records.date_key: missing date_key_precision, date_key_basis
- enforcement: 42 published record(s) without a quoted source

## 10. Citation

Template (`ds_datasets.citation`; `{edition}` is "version …, data as of …" or "data as of …", `{accessed}` the day of access):

> aipolicy ({year}). AI Enforcement & Litigation Tracker, {edition}. A Swiss-based research project. https://aipolicy.ai/enforcement/ (accessed {accessed}).

Example: aipolicy (2026). AI Enforcement & Litigation Tracker, data as of 2026-12-01. A Swiss-based research project. https://aipolicy.ai/enforcement/ (accessed 2026-12-01).

Cite this codebook as: aipolicy (2026). AI Enforcement & Litigation Tracker — codebook, version 1.0.0. docs/codebooks/enforcement.md.

## 11. Trackers that read this dataset

No observatory tracker reads this dataset directly.

## 12. Version and changelog

| Version | Date | Change |
|---|---|---|
| 1.0.0 | 2026-12-01 | First published codebook, written from the definition, the migrations and the Target Registry as they stand on this date. |

A change of a field, a vocabulary or a rule in the code is a new codebook version (minor for additions, major for a change of meaning). Data-model history — migrations that create or change this dataset's tables:

- `066_observatory_scaffold.sql` — M3.0: the shared observatory scaffold (docs/OBSERVATORY-SCAFFOLD.md; data-architecture.md §10, §10.2).
- `067_enforcement.sql` — M3.1: AI Regulatory Enforcement & Litigation Tracker (brief §4.8; data-architecture.md §10.2 row 8; docs/ENFORCEMENT.md).
- `286_ke_records.sql` — aipolicy 2.0, Phase 2, WP2.1 — the common record layer of the Knowledge Engine (docs/KNOWLEDGE-ENGINE.md §2;
- `288_ke_graph.sql` — aipolicy 2.0, Phase 2, WP2.2 — knowledge graph read support (docs/KNOWLEDGE-ENGINE.md §3–§4).
- `290_observatory_records.sql` — aipolicy 2.0, Phase 3, WP3.1 — the two record types the six intelligence observatories need that no database holds
- `362_record_contract_warn.sql` — The record contract, WARN MODE (technical backbone review of 1 Dec 2026, §1 "Record contract" and §7 item 11: start in
