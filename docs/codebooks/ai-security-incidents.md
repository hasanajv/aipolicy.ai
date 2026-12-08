# AI Security Incidents & Attacks — codebook

**Codebook version 1.0.0** · written 2026-12-01 from the code · dataset id `ai-security-incidents` · record id `SI-` followed by 8–12 hexadecimal characters · public API `/v1/ai-security-incidents` · catalogue status `in_development`, not yet listed in the public catalogue (the owner lists it when its wording is approved) · public wording of the rules: **DRAFT**.

Machine-readable data dictionary: [`json/ai-security-incidents.json`](json/ai-security-incidents.json). Shared conventions (record states, sources, verification, dates, licence): [COMMON.md](COMMON.md).

Sources of truth: `api/src/modules/datasets/ai-risk/definition.ts` (fields, vocabularies, checks), `api/src/modules/targets/registry.ts` (upkeep), the migrations listed in §12 (column types and database rules), and the catalogue row in `ds_datasets`.

## 1. Purpose and scope

DRAFT — wording for the owner's approval. Documented attacks on AI systems and misuse of AI systems, as developers' threat-intelligence reports, government security advisories and MITRE ATLAS case studies report them: date, actor as stated, technique, affected system, status, and the source's own words. Shown on the AI Risk Intelligence Observatory page; not a database of its own.

Coverage, as the catalogue states it: DRAFT — Reports of a written list of authoritative public sources, found by written rules. Not every attack: most are never reported publicly.

Under the dividing rule (owner decision of 1 Dec 2026, `docs/architecture/DECISIONS.md`), this dataset is an **observatory record type** — observatories "watch AI itself and its effects". Anything that is a legal or official governance instrument lives in a database, once; an observatory may show it only as a view that links back.

### Rules stated in the definition file (verbatim code comment)

```text
The record types of the AI Risk Intelligence Observatory's trackers (docs/OBSERVATORIES.md §29; migrations 315–317):
   * AI Risk Register statements (ai-risk-register, RR-…): a risk category's definition, or what an official assessment
     says about it, in the source's own words, with the evidence level those words support;
   * AI Security Incidents & Attacks (ai-security-incidents, SI-…): documented attacks on and misuse of AI systems, as
     authoritative public sources report them;
   * AI Risk Assessments by Governments (ai-risk-assessments, RA-…): official assessments and the risks they cover.
 All three live on the shared observatory scaffold (sources, claims, versions, verification, review, the monthly gate,
 search). Collectors create CANDIDATES; a person publishes. No AI anywhere. Public wording is DRAFT.
```

### Inclusion criteria (verbatim from code)

Methodology rules served with the dataset (`methodology.rules`):

- `sources` — DRAFT — Only authoritative public sources: developers' own threat reports on misuse of their systems, government security advisories, and MITRE ATLAS case studies of real-world incidents (exercises and research are left out).
- `as_stated` — DRAFT — Actor, technique and affected system are recorded as the source states them, with the source's own words; an attribution the source does not establish is marked "alleged".
- `not_incident_map` — DRAFT — Harms to identified people are cases of the AI Incident Map; a report already used there is not copied here.

Inclusion criteria of the tracker **Security incidents & attacks** (ai-risk observatory; `trackers/*.ts` `inclusion`):

- DRAFT — Only authoritative public sources: developers' own threat-intelligence reports on misuse of their systems (OpenAI, Anthropic, Microsoft, Google Threat Intelligence Group), government security advisories, and MITRE ATLAS case studies of type "Incident".
- DRAFT — A developer's post is proposed only when its title matches the written misuse rule (it reports misuse, an operation or a threat actor); for the Google threat-intelligence blog the title must also name AI. ATLAS exercises and research are left out.
- DRAFT — Never proposed twice: a monthly roll-up is left out when the same issuer published separate case pages that month, and a report already used by an ATLAS case study or as a source of an Incident Map case is not created again.

Scope of that tracker, in words: Every AI Security Incidents item: MITRE ATLAS case studies of type "Incident", developer threat reports whose title matches the written misuse rule, and curated government advisories.

Keyword rule for collected items (`keywords`; a registered source may override it in `obs_dataset_sources.keywords`): "malicious use", "threat", "misuse", "influence operation".

A collected item that matches the rule becomes a **candidate** only; a person decides inclusion (see §6).

### Out of scope, and what the dataset does not claim

- DRAFT — Counts are counts of public reports, not of attacks: most attacks are never reported, and reporting depends on who looks.

## 2. Unit of observation

One row = one **incident report** (catalogue `record_unit`), stored as one row of `obs_records` (the shared columns) joined 1:1 to one row of `asi_incidents` (the dataset's own columns) on `id`. The id is permanent: it is derived from the record's origin key (`obs_records.key`) and never changes. Each record carries its own ordered list of sources and, where the dataset defines event types, dated events (§4).

## 3. Fields

"Required" means required for publication (the server checklist blocks publication while it is empty). "Conditional" rules are quoted from the code. "Public" = served by the public API and the exports; internal fields never are. The **type** is the field kind of the definition and, in brackets, the PostgreSQL column type. Enumerated fields are exported as their **label**, not their code (CSV/Excel); the API returns the code and `<field>_label`.

| Field | Label | Type | Required | Public | Values | Meaning (from code) |
|---|---|---|---|---|---|---|
| `title` | Title (our neutral words) | text (text), max 300 chars | yes | yes |  | E.g. "OpenAI — report on malicious uses of AI (2025-06)". Never a ranking or an alarm. |
| `country` | Country of the issuer | country code (text) | no | yes |  | (schema note: ISO 3166-1 alpha-2, EU or INT) |
| `date_key` | Main date | partial date (text) | no | yes |  | (schema note: the record's main date (YYYY, YYYY-MM, YYYY-MM-DD)) |
| `source_kind` | Kind of source | code (one value) (text) | yes | yes | see §3.1 `source_kind` |  |
| `issuer` | Issuer (as named) | text (text), max 300 chars | yes | yes |  | (schema note: as the source names itself) |
| `activity_date` | Date of the activity (as the source gives it) | partial date (text) | no | yes |  |  |
| `reported_on` | Date of the report | partial date (text) | yes | yes |  |  |
| `actor_stated` | Actor (as stated) | text (text), max 400 chars | no | yes |  | (schema note: the actor as the source describes it) |
| `actor_type` | Kind of actor (as stated) | code (one value) (text) | yes | yes | see §3.1 `actor_type` |  |
| `techniques` | Techniques | list of text values (text[]) | yes | yes | codes, see §3.1 `techniques` |  |
| `affected_system` | Affected AI system (as stated) | text (text), max 400 chars | no | yes |  | (schema note: the AI system as the source names it) |
| `categories` | Risk categories (register codebook) | list of text values (text[]) | yes | yes | codes, see §3.1 `categories` |  |
| `status` | Status | code (one value) (text) | yes | yes | see §3.1 `status` |  |
| `source_url` | Source | web address (text) | yes | yes |  |  |
| `source_publisher` | Publisher of the source | text (text), max 300 chars | no | yes |  |  |
| `source_quote` | The source's own words | long text (text), max 1500 chars | yes | yes |  |  |
| `atlas_id` | MITRE ATLAS case study id | text (text), max 20 chars | no | yes |  |  |
| `date_basis` | How the dates are known (and their precision) | text (text), max 400 chars | no | yes |  | (schema note: how the dates are known and their precision (YYYY, YYYY-MM or a day, as the source gives them)) |
| `selection_basis` | Selection basis (internal) | text (text) | no | no (internal) |  |  |

Columns added by every export (CSV, Excel, JSON) of the dataset (`api/src/modules/observatory/public.ts` `exportRows`): `id`, `title`, `summary`, `country`, `date` (= `date_key`, where public), `sources_count` (number of sources), `official_source_url` (the first source whose type is an official type, §4), `licence` (licence of aipolicy's work), `source_licence` (licence of the source content, from the source registry), `published_at` (date first published), `updated_at` (date of the last public update), `url` (record page). A column with too few filled values in published records is left out of downloads by the completeness rule (`modules/publishing/field-visibility.ts`).

### 3.1 Allowed values

**`source_kind`** — Kind of source

| Code | Label | Definition |
|---|---|---|
| `developer_threat_report` | Developer's threat report | A developer's own report on malicious use of its AI systems (e.g. operations it disrupted). |
| `government_advisory` | Government advisory | A public security advisory or announcement of a government body (a CERT, a police or security agency). |
| `atlas_case_study` | MITRE ATLAS case study | A real-world incident case study of the MITRE ATLAS knowledge base (exercises and research are left out). |

**`actor_type`** — Kind of actor (as stated)

| Code | Label | Definition |
|---|---|---|
| `state_linked` | State-linked (as stated) | The source attributes the activity to actors linked to a state. |
| `criminal` | Criminal (as stated) | The source describes the actors as criminals or financially motivated. |
| `commercial` | Commercial (as stated) | The source attributes it to a company or a commercial operation (e.g. influence-for-hire). |
| `researcher` | Researcher or disclosed tester | The activity was carried out and disclosed by a researcher (a real system was affected). |
| `not_stated` | Not stated | The source does not say who the actor is. |

**`status`** — Status

| Code | Label | Definition |
|---|---|---|
| `confirmed_by_source` | Reported as having happened | The source reports the activity as having happened (e.g. it detected and disrupted it). Not independently verified by aipolicy. |
| `alleged` | Alleged | The source reports an allegation or an attribution it does not establish. |
| `pending` | Pending | Under investigation according to the source. |

**`techniques`** — Techniques (list; each value is a code of `TECHNIQUES`)

| Code | Label | Definition |
|---|---|---|
| `phishing_social_engineering` | Phishing and social engineering |  |
| `malware_development` | Malware development |  |
| `influence_operation` | Influence operation |  |
| `fraud_scam` | Fraud or scam |  |
| `reconnaissance` | Reconnaissance |  |
| `vulnerability_research` | Vulnerability research |  |
| `prompt_injection` | Prompt injection |  |
| `jailbreak` | Jailbreak |  |
| `data_poisoning` | Data poisoning |  |
| `model_extraction` | Model or data extraction |  |
| `evasion` | Evasion of an AI model |  |
| `supply_chain` | AI supply-chain compromise |  |
| `deepfake_impersonation` | Deepfake or voice impersonation |  |
| `impersonation` | Impersonation | ATLAS "Impersonation": posing as a trusted person or organisation (not necessarily with synthetic media). |
| `financial_harm` | Financial harm | ATLAS "Financial Harm": an impact on the victim, not a technique of fraud. |
| `automated_intrusion` | Automated intrusion (AI agent) |  |
| `other` | Other |  |

**`categories`** — Risk categories (register codebook) (list; each value is a code of `RISK_CODES`)

| Code | Label | Definition |
|---|---|---|
| `cyber_risk` | Cybersecurity risks | AI used to carry out or assist cyberattacks, and attacks on AI systems themselves. |
| `bio_chem_misuse` | Biological and chemical misuse risks | AI that eases access to knowledge or capabilities for biological or chemical weapons. |
| `autonomous_systems_risk` | Autonomous systems and loss of control | AI systems acting outside human control or oversight, including hypothesised loss-of-control scenarios. |
| `misinformation_manipulation` | Misinformation and manipulation | AI-generated content used to deceive or to influence beliefs and behaviour. |
| `harmful_content_fraud` | Fraud and harmful synthetic content | AI-generated content used for fraud, extortion, impersonation or abuse (e.g. deepfakes). |
| `algorithmic_discrimination` | Algorithmic discrimination | Unfair or unequal treatment produced or amplified by AI systems. |
| `privacy` | Privacy and data protection | Leakage, misuse or inference of personal data through AI systems. |
| `power_concentration` | Concentration of AI power | Concentration of market, economic or political power through AI. |
| `critical_infrastructure` | Critical infrastructure risks | AI-related risks to energy, water, transport, health, finance and other essential services. |
| `labour_displacement` | Labour-market disruption | Displacement of work and changes in employment and wages caused by AI. |
| `incidents_failures` | Malfunctions and failures | Harm from AI systems that fail or behave unreliably (e.g. fabricated information). |
| `systemic_risk` | AI-related systemic risks | Risks to systems as a whole (financial, social, political) from the spread of AI. |

### 3.2 Date fields: precision and basis

Every date field of this dataset is stored as **text** holding a partial date: `YYYY`, `YYYY-MM` or `YYYY-MM-DD` (checked as a real calendar date on save). **Precision is the length of the value** (year, month or day); there is no separate precision column. A date is entered with the precision its source gives, never completed.

| Field | Label | What the date is (from code) | Basis recorded in |
|---|---|---|---|
| `date_key` | Main date |  | `date_basis` |
| `activity_date` | Date of the activity (as the source gives it) |  | `date_basis` |
| `reported_on` | Date of the report |  | `date_basis` |

How the main date `date_key` and other derived values are set (applied before every write; `normalise` in the definition):

```ts
normalise: (r) => ({ ...(r.reported_on ? { date_key: r.reported_on } : {}) })
```

Date shapes enforced by the database:

- `asi_incidents_activity_date_check`: `CHECK (((activity_date IS NULL) OR (activity_date ~ '^\d{4}(-\d{2}(-\d{2})?)?$'::text)))`
- `asi_incidents_reported_on_check`: `CHECK (((reported_on IS NULL) OR (reported_on ~ '^\d{4}(-\d{2}(-\d{2})?)?$'::text)))`

## 4. Sources, events and links of a record

Each record has an ordered list of sources (`obs_sources`; columns in [COMMON.md §3](COMMON.md#3-sources-of-a-record-obs_sources)). The **source type** uses this dataset's vocabulary:

| Code | Label | Definition |
|---|---|---|
| `official_report` | Official report or assessment |  |
| `official_page` | Official page of a public body |  |
| `developer_report` | Developer's own report |  |
| `knowledge_base` | Public knowledge base (e.g. MITRE ATLAS) |  |
| `other` | Other |  |

Official source types (at least one source of these types is required to publish): `official_report`, `official_page`, `developer_report`.

This dataset defines no event types.

Links to records of other datasets (`obs_links`) are proposed by a rule or a person and shown only once a person has confirmed them (COMMON.md §5).

## 5. Status vocabulary

Editorial state of every record (shared; COMMON.md §2): `candidate`, `in_review`, `published`, `unpublished`, `rejected`, `archived`. Only `published` records are public.

The dataset's own status field is **`status`** (Status): a change of it is listed publicly as "status changed". Its values are in §3.1.

## 6. Verification and approval

Shared rule (COMMON.md §6): nothing is public unless it was approved and published under a recorded approval basis; collectors, seed steps and AI create candidates only. The server computes a checklist before approval; **blocking** items stop publication, **warnings** do not.

Shared checklist items (`modules/observatory/store.ts` `checklist`): `required` (every required field filled — blocking), `source` (at least one source — blocking), `official_source` (at least one official source, §4 — blocking), `reachable` (a source known to open — warning), `summary` (15–160 words — warning), `title` (at most 140 characters — warning), plus a short-quotation check for every field with a quotation limit.

Checklist items of this dataset (from the definition; texts as the admin shows them, passing / failing where both exist):

| Check | Kind | Text |
|---|---|---|
| `techniques_known` | blocking | The techniques use the codebook |
| `categories_known` | blocking | The risk categories use the register's codebook |
| `coded` | blocking | Kind of actor, at least one technique and one risk category are coded from the source |
| `attribution` | warning | An attribution the source does not establish is "alleged". Harms to identified people belong in the AI Incident Map, not here. |

Rules enforced by the database on `asi_incidents` (CHECK constraints, verbatim):

- `asi_categories_known`: `CHECK ((categories <@ ARRAY['cyber_risk'::text, 'bio_chem_misuse'::text, 'autonomous_systems_risk'::text, 'misinformation_manipulation'::text, 'harmful_content_fraud'::text, 'algorithmic_discrimination'::text, 'privacy'::text, 'power_concentration'::text, 'critical_infrastructure'::text, 'labour_displacement'::text, 'incidents_failures'::text, 'systemic_risk'::text]))`
- `asi_incidents_activity_date_check`: `CHECK (((activity_date IS NULL) OR (activity_date ~ '^\d{4}(-\d{2}(-\d{2})?)?$'::text)))`
- `asi_incidents_actor_type_check`: `CHECK ((actor_type = ANY (ARRAY['state_linked'::text, 'criminal'::text, 'commercial'::text, 'researcher'::text, 'not_stated'::text])))`
- `asi_incidents_atlas_id_check`: `CHECK (((atlas_id IS NULL) OR (atlas_id ~ '^AML\.CS\d{4}$'::text)))`
- `asi_incidents_reported_on_check`: `CHECK (((reported_on IS NULL) OR (reported_on ~ '^\d{4}(-\d{2}(-\d{2})?)?$'::text)))`
- `asi_incidents_source_kind_check`: `CHECK ((source_kind = ANY (ARRAY['developer_threat_report'::text, 'government_advisory'::text, 'atlas_case_study'::text])))`
- `asi_incidents_status_check`: `CHECK ((status = ANY (ARRAY['confirmed_by_source'::text, 'alleged'::text, 'pending'::text])))`
- `asi_quote_length`: `CHECK (((source_quote IS NULL) OR ((length(btrim(source_quote)) >= 10) AND (length(btrim(source_quote)) <= 1500))))`
- `asi_techniques_known`: `CHECK ((techniques <@ ARRAY['phishing_social_engineering'::text, 'malware_development'::text, 'influence_operation'::text, 'fraud_scam'::text, 'reconnaissance'::text, 'vulnerability_research'::text, 'prompt_injection'::text, 'jailbreak'::text, 'data_poisoning'::text, 'model_extraction'::text, 'evasion'::text, 'supply_chain'::text, 'deepfake_impersonation'::text, 'impersonation'::text, 'financial_harm'::text, 'automated_intrusion'::text, 'other'::text]))`

Database triggers on `asi_incidents`: `asi_quoted` (`asi_quoted`).

**First release.** By the owner decision of 1 Dec 2026 ("First-release approval delegated to the lead engineer"), the first release of the observatory trackers may be approved under the dedicated account "aipolicy first release — AI-checked" (approval basis `first_release_ai_checked`), only for items that passed an independent AI check against the official source (source fetched, quotation found word for word, date and facts confirmed). Items that fail stay in review for a person. Every monthly update after the first release is approved by a person; the database refuses an AI approval for a run item, an already-published item, or after `first_release_open` is false (record contract rule 5).

Every published record also carries eight separate verification dimensions and a derived evidence class (COMMON.md §7). They are never combined into a score.

## 7. Update frequency and upkeep

| Setting (Target Registry) | Value |
|---|---|
| Kind | tracker |
| How items arrive | collector jobs `ai_risk_collect_source` worked by the monthly-run step `observatory-datasets-collect` |
| Default frequency | monthly |
| Monthly run can be started (`run`) | yes |
| Run items wait for the owner's approval of the run (`gated`) | yes |
| Stale after (frequency + grace) | 10 days of grace |
| Minimum precision of a verification campaign | 0.95 |
| First release still open (`firstReleaseOpen`, seed value) | yes |
| Catalogue update frequency (`ds_datasets.update_frequency`) | monthly |
| A published record is "outdated" when its last check is older than | 730 days (`staleAfterDays`) |

Update policy, as the catalogue states it: DRAFT — Collected once a month inside the monthly update (MITRE ATLAS releases; the developers' report listings by a written title rule); a person checks and completes every candidate before publication.

Upkeep of the tracker **Security incidents & attacks** (ai-risk):

| Upkeep | Value |
|---|---|
| Path | collector_and_manual |
| Sources (registry ids) | int-mitre-atlas-data, openai, anthropic, microsoft-ai, google-gtig-blog, int-ai-risk-curated-sources |
| Expected review load | 3–10 reports a month (ATLAS releases, developers' case pages); government advisories added by a person; about 45 minutes a month |
| When a source breaks | A source that fails (an ATLAS release that cannot be read, a feed that answers an error) is recorded in the collection run and shown in the admin's source health with its last success; nothing is created from it. The page shows the date of the last collection. |
| Maintained by | An analyst of the observatories (admin: AI Risk Intelligence observatory → Approvals; AI Security Incidents & Attacks → Records). The analyst completes actor, technique and system from the report before publishing. |

## 8. Licence

aipolicy's own work in this dataset is licensed **Creative Commons Attribution 4.0 International (CC-BY-4.0)**, https://creativecommons.org/licenses/by/4.0/. Catalogue wording: "aipolicy's own work (selection, classification, structure). Quoted words and published values remain their authors' and keep their own terms; see each source."

Third-party text (quotations, source titles, abstracts, the source's own words) stays under its own terms and is quoted, not relicensed. Each export row states the source licence in `source_licence`.

## 9. Known limitations and coverage

- DRAFT — Counts are counts of public reports, not of attacks: most attacks are never reported, and reporting depends on who looks.
- DRAFT — An item is what its source reports, quoted; attributions are the source's own and marked as alleged where the source does not establish them. Counts are counts of reports, not of attacks.

Open findings of the record-contract report (`docs/architecture/RECORD-CONTRACT-STATUS.md`, 1 Dec 2026, warn mode):

- asi_incidents.activity_date: missing activity_date_precision, activity_date_basis
- asi_incidents.reported_on: missing reported_on_precision, reported_on_basis
- asi_incidents: no BEFORE DELETE guard
- asi_incidents.date_basis: text, not aip_date_basis
- asi_incidents: history written by application code, not by a shared trigger
- obs_records.date_key: missing date_key_precision, date_key_basis

## 10. Citation

Template (`ds_datasets.citation`; `{edition}` is "version …, data as of …" or "data as of …", `{accessed}` the day of access):

> AIPolicy ({year}). AI Security Incidents & Attacks, {edition}. https://aipolicy.ai/observatories/ai-risk/ (accessed {accessed}).

Example: AIPolicy (2026). AI Security Incidents & Attacks, data as of 2026-12-01. https://aipolicy.ai/observatories/ai-risk/ (accessed 2026-12-01).

Cite this codebook as: AIPolicy (2026). AI Security Incidents & Attacks — codebook, version 1.0.0. docs/codebooks/ai-security-incidents.md.

## 11. Trackers that read this dataset

- **Security incidents & attacks** (ai-risk observatory, view `table`) — codebook: [observatory-ai-risk.md](observatory-ai-risk.md#tracker-incidents)


## 12. Version and changelog

| Version | Date | Change |
|---|---|---|
| 1.0.0 | 2026-12-01 | First published codebook, written from the definition, the migrations and the Target Registry as they stand on this date. |

A change of a field, a vocabulary or a rule in the code is a new codebook version (minor for additions, major for a change of meaning). Data-model history — migrations that create or change this dataset's tables:

- `316_ai_security_incidents.sql` — AI Risk Intelligence Observatory, tracker 2: AI SECURITY INCIDENTS & ATTACKS (docs/OBSERVATORIES.md §29). Documented
- `362_record_contract_warn.sql` — The record contract, WARN MODE (technical backbone review of 1 Dec 2026, §1 "Record contract" and §7 item 11: start in
