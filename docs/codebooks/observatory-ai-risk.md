# AI Risk Intelligence Observatory — tracker codebook

**Codebook version 1.0.0** · written 2026-12-01 from the code · observatory key `ai-risk` · catalogue id `ai-risk-observatory` (status `in_development`, not yet listed in the public catalogue) · stage `active`.

Machine-readable: [`json/observatory-ai-risk.json`](json/observatory-ai-risk.json). Source of truth: `api/src/modules/observatories/trackers/` (`registry.ts`, `safety-geopolitics.ts`, `risk-socioeconomic.ts`, `types.ts`, `query.ts`). Shared conventions: [COMMON.md](COMMON.md).

## 1. Purpose and scope

DRAFT — Which AI risks are documented, which are potential and which are speculative — kept apart, each in an official source's own words.

An observatory is a monitoring service with its own sources and trackers ("what is changing, what does it mean"); it is not a database. Under the dividing rule (owner decision of 1 Dec 2026), a legal or official governance instrument lives in a database once; an observatory shows it only as a view that links back. A tracker is **defined, not programmed**: it reads one record type of the shared scaffold (or, for a database view, an SQL view), with a written scope rule, fields with codebooks, filters, sorts, charts and notes. No AI is used anywhere in a tracker; ordering is never a ranking (`trackers/types.ts`).

Datasets this observatory shows (Target Registry): [`ai-models`](ai-models.md), [`research-publications`](research-publications.md), [`ai-risk-register`](ai-risk-register.md), [`ai-security-incidents`](ai-security-incidents.md), [`ai-risk-assessments`](ai-risk-assessments.md).

## 2. Trackers

| Tracker | Reads | View | Scope (in words) |
|---|---|---|---|
| [Risk register](#tracker-register) | `ai-risk-register` / `arr_statements` | table | Every AI Risk Register statement: definitions and assessment statements from a curated list of official assessments, each re-checked word for word against its source every month. |
| [Security incidents & attacks](#tracker-incidents) | `ai-security-incidents` / `asi_incidents` | table | Every AI Security Incidents item: MITRE ATLAS case studies of type "Incident", developer threat reports whose title matches the written misuse rule, and curated government advisories. |
| [Official risk assessments](#tracker-assessments) | `ai-risk-assessments` / `ara_assessments` | table | Every AI Risk Assessments item: a curated list of official assessments, each re-checked against its official page every month; new assessments are added by a person. |

<a id="tracker-register"></a>
### Tracker: Risk register (`register`)

DRAFT — A catalogue of AI risk categories. For each: how an official source defines it, what official assessments say about it in their own words, and the evidence level those words support — documented events, potential risk or speculative scenario — kept apart. Related Incident Map cases are counted and linked, never copied.

**Unit of observation:** one item = one record of `ai-risk-register` (one statement), read from `arr_statements`. Field-level codebook of the underlying records: [ai-risk-register.md](ai-risk-register.md).

**Scope rule.** Every AI Risk Register statement: definitions and assessment statements from a curated list of official assessments, each re-checked word for word against its source every month.

**Inclusion criteria (verbatim from code):**

- DRAFT — Sources: official national or international assessments and frameworks (governments, public agencies, international bodies, government-mandated scientific reports). Company blogs, press articles and opinion pieces are not sources of the register.
- DRAFT — A statement is included only when it names one register category explicitly and its words are still on the official source (checked every month).
- DRAFT — One definition per category; assessment statements only where the words support an evidence level by the written rule.

**Item title:** `o.title` · **Item date:** `t.source_date`

The item date is a partial date (`YYYY`, `YYYY-MM` or `YYYY-MM-DD`); its precision is its length (COMMON.md §7).

**Fields** (SQL expressions are constants over `o` = `obs_records` and `t` = the item table; "codebook" names the list of allowed values):

| Key | Label | Kind | Codebook | Note shown with the value | Value (SQL) |
|---|---|---|---|---|---|
| `quote` | In the source's words | text |  | Quoted exactly from the source. | `t.quote` |
| `category` | Risk category | enum | own list |  | `t.category` |
| `role` | Kind of statement | enum | own list |  | `t.role` |
| `how` | The document | enum | own list |  | `CASE t.role WHEN 'definition' THEN 'defines' ELSE 'assesses' END` |
| `date_basis` | How the source date is known | text |  |  | `t.source_date_basis` |
| `level` | Evidence level | enum | own list | What the source's words support, by the written rule; decided by the person who approves the statement. Not a measure of likelihood or severity. | `t.evidence_level` |
| `source` | Source | text |  |  | `t.source_title` |
| `publisher` | Publisher | text |  |  | `t.source_publisher` |
| `date` | Date of the source | date |  |  | `t.source_date` |
| `locator` | Where in the source | text |  |  | `t.locator` |
| `licence` | Licence of the source | text |  |  | `t.source_licence` |
| `assessment` | Assessment (risk-assessments tracker) | text |  |  | `(SELECT a.title FROM obs_records a WHERE a.id = t.assessment_id)` |
| `incident_map` | AI Incident Map cases (published) in this category | number |  | Counted by the written harm mapping (every Incident Map case counts as malfunctions and failures; discrimination; privacy and data protection). The cases stay in the Incident Map: follow the link. | `(SELECT count(*)::int FROM im_cases c WHERE c.state = 'published' AND (CASE t.category WHEN 'incidents_failures' THEN true WHEN 'privacy' THEN c.harm_types && A…` |
| `incident_map_url` | Open the Incident Map cases | url |  |  | `CASE t.category WHEN 'incidents_failures' THEN '/registry/incident-map/cases/' WHEN 'privacy' THEN '/registry/incident-map/cases/?harm=privacy_or_data_protectio…` |
| `source_url` | Source address | url |  |  | `t.source_url` |

Allowed values of **`category`** (Risk category):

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

Allowed values of **`role`** (Kind of statement):

| Code | Label | Definition |
|---|---|---|
| `definition` | Definition | How an official source defines the risk category. |
| `assessment` | Assessment | What an official assessment says about the risk, with the evidence level its words support. |

Allowed values of **`how`** (The document):

| Code | Label | Definition |
|---|---|---|
| `defines` | Defines | The official document defines the risk category. |
| `assesses` | Assesses | The official document says what is known about the risk (with an evidence level). |

Allowed values of **`level`** (Evidence level):

| Code | Label | Definition |
|---|---|---|
| `documented_events` | Documented events | The source reports, in its own words, that the harm or misuse has occurred (incidents, observed use, measured real-world effects). |
| `potential_risk` | Potential risk | The source says AI can or could cause it — from capabilities, tests or laboratory evidence — without reporting that it has occurred in the real world. |
| `speculative_scenario` | Speculative scenario | The source presents it as a hypothesised or future scenario, or says experts disagree whether it is possible. Never shown as a fact. |

Columns shown: `quote`, `category`, `level`, `source`, `date`. Filters: `category` (enum), `level` (enum), `role` (enum). Sorts: Category (A–Z); Date of the source (newest first) (default `category`). Sorts are by date, name or title — never by a benchmark, a count or a score.

**Notes shown beside the tracker:**

- DRAFT — Documented events: the source says the harm or misuse has occurred. Potential risk: it can or could occur, without real-world occurrence reported. Speculative scenario: a hypothesised scenario, or experts disagree whether it is possible. A speculative scenario is never shown as a fact.
- DRAFT — A category's level on the cards is the strongest level among its approved statements (documented events, then potential risk, then speculative scenario) — a written rule over what is shown, never a score.

**Evidence class:** computed for every item by the Knowledge Engine rule (COMMON.md §6.5).

**Upkeep:**

| Upkeep | Value |
|---|---|
| Path | collector_and_manual |
| Sources | int-ai-risk-curated-sources |
| Expected review load | 0–6 statements a month (when an official assessment is published); every statement re-checked automatically; about 30 minutes a month |
| When a source breaks | A source that cannot be read, or whose quoted words changed, is noted in the collection run and shown in the admin's source health; the statement is not proposed again until a person checks it. The page states the date of the last check. |
| Maintained by | An analyst of the observatories (admin: AI Risk Intelligence observatory → Approvals; AI Risk Register → Records), who adds statements of new assessments to ai-risk/curated.ts or in the admin. |
| Point-in-time collection | compiled 2026-12-01; stale after 120 days |

<a id="tracker-incidents"></a>
### Tracker: Security incidents & attacks (`incidents`)

DRAFT — Documented attacks on AI systems and misuse of AI systems, as authoritative public sources report them: developers' threat reports on operations they disrupted, government security advisories and MITRE ATLAS case studies of real-world incidents. Date, actor as stated, technique, affected system and status, with the source's words.

**Unit of observation:** one item = one record of `ai-security-incidents` (one incident report), read from `asi_incidents`. Field-level codebook of the underlying records: [ai-security-incidents.md](ai-security-incidents.md).

**Scope rule.** Every AI Security Incidents item: MITRE ATLAS case studies of type "Incident", developer threat reports whose title matches the written misuse rule, and curated government advisories.

**Inclusion criteria (verbatim from code):**

- DRAFT — Only authoritative public sources: developers' own threat-intelligence reports on misuse of their systems (OpenAI, Anthropic, Microsoft, Google Threat Intelligence Group), government security advisories, and MITRE ATLAS case studies of type "Incident".
- DRAFT — A developer's post is proposed only when its title matches the written misuse rule (it reports misuse, an operation or a threat actor); for the Google threat-intelligence blog the title must also name AI. ATLAS exercises and research are left out.
- DRAFT — Never proposed twice: a monthly roll-up is left out when the same issuer published separate case pages that month, and a report already used by an ATLAS case study or as a source of an Incident Map case is not created again.

**Item title:** `o.title` · **Item date:** `t.reported_on`

The item date is a partial date (`YYYY`, `YYYY-MM` or `YYYY-MM-DD`); its precision is its length (COMMON.md §7).

**Fields** (SQL expressions are constants over `o` = `obs_records` and `t` = the item table; "codebook" names the list of allowed values):

| Key | Label | Kind | Codebook | Note shown with the value | Value (SQL) |
|---|---|---|---|---|---|
| `quote` | In the source's words | text |  | Quoted from the report (for a developer's report, its title). | `t.source_quote` |
| `issuer` | Reported by | text |  |  | `t.issuer` |
| `kind` | Kind of source | enum | own list |  | `t.source_kind` |
| `date` | Reported | date |  |  | `t.reported_on` |
| `year` | Year reported | enum |  |  | `left(t.reported_on, 4)` |
| `activity_date` | Activity (as the source dates it) | date |  |  | `t.activity_date` |
| `actor` | Actor (as stated) | text |  |  | `t.actor_stated` |
| `actor_type` | Kind of actor | enum | own list | As the source attributes it; an attribution the source does not establish is marked alleged. | `t.actor_type` |
| `techniques` | Techniques | enum_list | own list | Proposed by written rules from the source (for ATLAS, from the techniques the case study employs); checked by a person. | `t.techniques` |
| `categories` | Risk categories | enum_list | own list |  | `t.categories` |
| `system` | Affected AI system (as stated) | text |  |  | `t.affected_system` |
| `status` | Status | enum | own list |  | `t.status` |
| `atlas` | MITRE ATLAS case study | text |  |  | `t.atlas_id` |
| `date_basis` | How the dates are known | text |  | Dates are kept at the precision the source gives (a year, a month or a day). | `t.date_basis` |
| `evidence_status` | How the source knows | enum | `observatory-developments`.`evidence_status` |  | `CASE t.source_kind WHEN 'developer_threat_report' THEN 'announced_by_actor' WHEN 'government_advisory' THEN 'official_record' ELSE 'reported_by_third_party' END` |
| `source_url` | Source | url |  |  | `t.source_url` |

Allowed values of **`kind`** (Kind of source):

| Code | Label | Definition |
|---|---|---|
| `developer_threat_report` | Developer's threat report | A developer's own report on malicious use of its AI systems (e.g. operations it disrupted). |
| `government_advisory` | Government advisory | A public security advisory or announcement of a government body (a CERT, a police or security agency). |
| `atlas_case_study` | MITRE ATLAS case study | A real-world incident case study of the MITRE ATLAS knowledge base (exercises and research are left out). |

Allowed values of **`actor_type`** (Kind of actor):

| Code | Label | Definition |
|---|---|---|
| `state_linked` | State-linked (as stated) | The source attributes the activity to actors linked to a state. |
| `criminal` | Criminal (as stated) | The source describes the actors as criminals or financially motivated. |
| `commercial` | Commercial (as stated) | The source attributes it to a company or a commercial operation (e.g. influence-for-hire). |
| `researcher` | Researcher or disclosed tester | The activity was carried out and disclosed by a researcher (a real system was affected). |
| `not_stated` | Not stated | The source does not say who the actor is. |

Allowed values of **`techniques`** (Techniques):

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

Allowed values of **`categories`** (Risk categories):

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

Allowed values of **`status`** (Status):

| Code | Label | Definition |
|---|---|---|
| `confirmed_by_source` | Reported as having happened | The source reports the activity as having happened (e.g. it detected and disrupted it). Not independently verified by aipolicy. |
| `alleged` | Alleged | The source reports an allegation or an attribution it does not establish. |
| `pending` | Pending | Under investigation according to the source. |

Allowed values of **`evidence_status`** (How the source knows):

| Code | Label | Definition |
|---|---|---|
| `announced_by_actor` | Announced by the actor | The organisation that did it says so itself (its newsroom, blog or official account). Not independently verified. |
| `official_record` | Official record | A public body's own record (a register, a gazette, an official decision). |
| `reported_by_third_party` | Reported by a third party | Reported by a source other than the actor (press, research, an evaluator). |
| `scheduled_by_organiser` | Scheduled by its organiser | An upcoming event as its organiser's official page states it; dates can change. |

Columns shown: `quote`, `issuer`, `date`, `actor_type`, `techniques`, `status`. Filters: `kind` (enum), `actor_type` (enum), `techniques` (enum_list), `categories` (enum_list), `status` (enum). Sorts: Reported (newest first); Reported by (A–Z) (default `date`). Sorts are by date, name or title — never by a benchmark, a count or a score.

**Notes shown beside the tracker:**

- DRAFT — What the source reports, with its words. "Reported as having happened" means the source says so (e.g. it disrupted the operation); aipolicy does not verify it independently.
- DRAFT — Counts are counts of public reports, not of attacks. Harms to identified people are cases of the AI Incident Map and are not repeated here.

**Evidence class:** computed for every item by the Knowledge Engine rule (COMMON.md §6.5).

**Upkeep:**

| Upkeep | Value |
|---|---|
| Path | collector_and_manual |
| Sources | int-mitre-atlas-data, openai, anthropic, microsoft-ai, google-gtig-blog, int-ai-risk-curated-sources |
| Expected review load | 3–10 reports a month (ATLAS releases, developers' case pages); government advisories added by a person; about 45 minutes a month |
| When a source breaks | A source that fails (an ATLAS release that cannot be read, a feed that answers an error) is recorded in the collection run and shown in the admin's source health with its last success; nothing is created from it. The page shows the date of the last collection. |
| Maintained by | An analyst of the observatories (admin: AI Risk Intelligence observatory → Approvals; AI Security Incidents & Attacks → Records). The analyst completes actor, technique and system from the report before publishing. |

<a id="tracker-assessments"></a>
### Tracker: Official risk assessments (`assessments`)

DRAFT — Official national and international assessments of AI risks: who issued them, when, what kind of document, and which risk categories they cover. What each says about a risk is in the risk register, in its own words.

**Unit of observation:** one item = one record of `ai-risk-assessments` (one assessment), read from `ara_assessments`. Field-level codebook of the underlying records: [ai-risk-assessments.md](ai-risk-assessments.md).

**Scope rule.** Every AI Risk Assessments item: a curated list of official assessments, each re-checked against its official page every month; new assessments are added by a person.

**Inclusion criteria (verbatim from code):**

- DRAFT — A national or international assessment, threat assessment, risk framework or declaration issued by a government, a public agency, an international body or a government-mandated scientific panel, that assesses AI risks in its own text.
- DRAFT — Included with at least one register statement quoted from it; re-checked against its official page every month.

**Item title:** `o.title` · **Item date:** `t.published_on`

The item date is a partial date (`YYYY`, `YYYY-MM` or `YYYY-MM-DD`); its precision is its length (COMMON.md §7).

**Fields** (SQL expressions are constants over `o` = `obs_records` and `t` = the item table; "codebook" names the list of allowed values):

| Key | Label | Kind | Codebook | Note shown with the value | Value (SQL) |
|---|---|---|---|---|---|
| `title` | Assessment | text |  |  | `o.title` |
| `issuer` | Issued by | text |  |  | `t.issuer` |
| `issuer_type` | Kind of issuer | enum | own list |  | `t.issuer_type` |
| `type` | Kind of document | enum | own list |  | `t.document_type` |
| `type_label` | Kind of document (name) | text |  |  | `CASE t.document_type WHEN 'risk_assessment' THEN 'Risk assessment' WHEN 'national_risk_register' THEN 'National risk register' WHEN 'threat_assessment' THEN 'Th…` |
| `scope` | National or international | enum | own list |  | `CASE WHEN t.issuer_type IN ('national_government','government_agency') THEN 'national' ELSE 'international' END` |
| `date` | Published | date |  |  | `t.published_on` |
| `risks` | Risks assessed | enum_list | own list | The categories of its assessment statements in the risk register. | `t.risks_covered` |
| `defined` | Risks defined | enum_list | own list | The categories it defines (its definition statements in the risk register). | `t.risks_defined` |
| `date_basis` | How the date is known | text |  |  | `t.date_basis` |
| `quote` | In the document's words | text |  |  | `t.source_quote` |
| `licence` | Licence | text |  |  | `t.licence_stated` |
| `source_url` | Official page | url |  |  | `t.source_url` |
| `evidence_status` | How the source knows | enum | `observatory-developments`.`evidence_status` |  | `'official_record'` |

Allowed values of **`issuer_type`** (Kind of issuer):

| Code | Label | Definition |
|---|---|---|
| `national_government` | National government | A government or ministry. |
| `government_agency` | Government agency | A public agency (a standards body, a cyber security agency, a safety institute). |
| `international_body` | International body | An international or intergovernmental organisation or a group of governments. |
| `intergovernmental_report` | Intergovernmental scientific report | A scientific report mandated by governments (e.g. the International AI Safety Report). |

Allowed values of **`type`** (Kind of document):

| Code | Label | Definition |
|---|---|---|
| `risk_assessment` | Risk assessment |  |
| `national_risk_register` | National risk register |  |
| `threat_assessment` | Threat assessment |  |
| `scientific_report` | Scientific report |  |
| `risk_framework` | Risk framework or profile |  |
| `declaration` | Declaration |  |

Allowed values of **`scope`** (National or international):

| Code | Label | Definition |
|---|---|---|
| `national` | National (a government or its agency) |  |
| `international` | International (an international body or panel) |  |

Allowed values of **`risks`** (Risks assessed):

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

Allowed values of **`defined`** (Risks defined):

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

Allowed values of **`evidence_status`** (How the source knows):

| Code | Label | Definition |
|---|---|---|
| `announced_by_actor` | Announced by the actor | The organisation that did it says so itself (its newsroom, blog or official account). Not independently verified. |
| `official_record` | Official record | A public body's own record (a register, a gazette, an official decision). |
| `reported_by_third_party` | Reported by a third party | Reported by a source other than the actor (press, research, an evaluator). |
| `scheduled_by_organiser` | Scheduled by its organiser | An upcoming event as its organiser's official page states it; dates can change. |

Columns shown: `title`, `issuer`, `date`, `type`, `risks`, `defined`. Filters: `issuer_type` (enum), `type` (enum), `risks` (enum_list). Sorts: Published (newest first); Issued by (A–Z) (default `date`). Sorts are by date, name or title — never by a benchmark, a count or a score.

**Notes shown beside the tracker:**

- DRAFT — Official documents only. aipolicy lists what they cover; it does not grade assessments or their conclusions.

**Evidence class:** computed for every item by the Knowledge Engine rule (COMMON.md §6.5).

**Upkeep:**

| Upkeep | Value |
|---|---|
| Path | collector_and_manual |
| Sources | int-ai-risk-curated-sources, int-ai-safety-report, eu-enisa |
| Expected review load | 0–2 a month; about 20 minutes a month |
| When a source breaks | An official page that cannot be read, or whose quoted words changed, is noted in the collection run and the admin's source health; the page states the date of the last check. |
| Maintained by | An analyst of the observatories (admin: AI Risk Intelligence observatory → Approvals; AI Risk Assessments → Records). |
| Point-in-time collection | compiled 2026-12-01; stale after 120 days |

## 3. Key questions, charts and headline figures

Each observatory answers a few key questions with charts and figures computed by written rules — no AI, no scores, no rankings. Rules and methods are DRAFT wording.

**DRAFT — Which AI risk categories rest on documented events, and which on potential risks or speculative scenarios?** (`risk-evidence-levels`)

Method: DRAFT — Each official statement is classified by a written rule (documented events / potential risk / speculative scenario) and the classification is confirmed by the person who approves it. The matrix counts statements per category and level; a category's level is the strongest level among its statements. No AI, no score. Charts: `risk_matrix`; figures: `documented_categories`, `speculative_share`.

**DRAFT — What misuse of AI systems and attacks on them are documented, by whom, and with which techniques?** (`risk-misuse`)

Method: DRAFT — Public reports of authoritative sources, coded by written rules (actor as the source attributes it; techniques from the report or the ATLAS case study) and checked by a person. Counts are of reports, not of attacks. Charts: `incidents_tech_actor`, `incidents_by_year`; figures: `incident_reports`, `state_linked`.

**DRAFT — Which risks do official assessments cover, and how has that changed over time?** (`risk-assessments`)

Method: DRAFT — What a document covers is read from its quoted statements in the register: the categories it defines and those it assesses; the timeline places each document at its publication date. Charts: `assessments_timeline`, `assessments_coverage`; figures: `assessments`.

### Charts

| Chart | Label | Kind | Tracker | Rule |
|---|---|---|---|---|
| `risk_matrix` | Risk register: what official assessments document, by category and evidence level | matrix | register | DRAFT — One row per risk category, one column per evidence level: each cell counts the assessment statements of the register whose words support that level (documented events: the source says it has happened; potential risk: it can or could happen; speculative scenario: hypothesised, or experts disagree). A count of quoted statements — not a measure of likelihood or severity, never a score. |
| `incidents_by_year` | Security incident reports over time, by risk category | matrix | incidents | DRAFT — One row per risk category, one column per year the report was published (every year in the range, empty years shown): the number of reports of the tracker (a report can name several categories). Counts of public reports, not of attacks. |
| `incidents_tech_actor` | Techniques of documented misuse, by kind of actor | matrix | incidents | DRAFT — One row per technique, one column per kind of actor as the source attributes it: the number of reports (a report can name several techniques). Counts of public reports, not of attacks; attributions are the sources' own. |
| `assessments_timeline` | Official risk assessments over time | dots | assessments | DRAFT — Each official assessment is one dot at its publication date, on the row of its kind of document, coloured by whether a national or an international body issued it. |
| `assessments_coverage` | Which risks official documents define and assess | matrix | register | DRAFT — One row per risk category: the statements of official documents in the register that define it, and those that assess it (say what is known about it, with an evidence level). A framework such as NIST AI 600-1 defines categories without assessing them. A count of quoted statements, not of importance. |

### Headline figures

| Figure | Label | Kind | Tracker | Rule (basis) |
|---|---|---|---|---|
| `documented_categories` | Categories with documented events | distinct | register | DRAFT — Risk categories with at least one official statement that the harm or misuse has occurred (of the 12 categories of the register). |
| `speculative_share` | Statements describing speculative scenarios | share | register | DRAFT — Assessment statements whose source presents the risk as a hypothesised scenario or says experts disagree, out of all assessment statements. |
| `incident_reports` | Security incident reports | count | incidents | DRAFT — Reports of misuse of and attacks on AI systems from developers, governments and MITRE ATLAS (counts of reports, not of attacks). |
| `state_linked` | Reports naming state-linked actors | share | incidents | DRAFT — As the reporting source attributes it. |
| `assessments` | Official assessments | count | assessments | DRAFT — National and international official assessments of AI risks in the tracker. |

Related databases (links and counts only, never their records): AI Incident Map (`incident-map`); AI Enforcement & Litigation Tracker (`enforcement`); AI Accountability & Remedy Database (`accountability`).

## 4. Status, verification and approval

Items are records of the datasets named above; their states, checklist and approval follow those datasets' codebooks and COMMON.md §6. The observatory publishes nothing of its own. The first release of the observatory trackers may be approved under the "aipolicy first release — AI-checked" account only for items that passed an independent AI check against the official source; every monthly update afterwards is approved by a person.

## 5. Update frequency

The observatory view itself has no collector (Target Registry kind `observatory_view`, collector derived from ai-models, research-publications, ai-risk-register, ai-security-incidents, ai-risk-assessments); its figures are recomputed from the published items. Catalogue update frequency: `monthly`. Each tracker's upkeep is given above.

## 6. Licence

CC BY 4.0 for aipolicy's own work (tracker definitions, codes, counts and charts). Catalogue wording: "aipolicy's own work (selection rules, classifications, tables). Sources keep their own terms." Quoted words of developers, governments and publishers stay under their own terms (COMMON.md §8).

## 7. Known limitations and coverage

- DRAFT — Documented events, potential risks and speculative scenarios are kept apart by written rules per database or by a person; never by AI.
- DRAFT — Counts are counts of records we hold, not measures of how often a risk occurs.
- DRAFT — Documented events: the source says the harm or misuse has occurred. Potential risk: it can or could occur, without real-world occurrence reported. Speculative scenario: a hypothesised scenario, or experts disagree whether it is possible. A speculative scenario is never shown as a fact.
- DRAFT — A category's level on the cards is the strongest level among its approved statements (documented events, then potential risk, then speculative scenario) — a written rule over what is shown, never a score.
- DRAFT — Counts are counts of public reports, not of attacks. Harms to identified people are cases of the AI Incident Map and are not repeated here.

## 8. Citation

Template: AIPolicy ({year}). AI Risk Intelligence Observatory, {edition}. https://aipolicy.ai/observatories/ai-risk/ (accessed {accessed}).

Example: AIPolicy (2026). AI Risk Intelligence Observatory, data as of 2026-12-01. https://aipolicy.ai/observatories/ai-risk/ (accessed 2026-12-01).

Cite this codebook as: AIPolicy (2026). AI Risk Intelligence Observatory — tracker codebook, version 1.0.0. docs/codebooks/observatory-ai-risk.md.

## 9. Version and changelog

| Version | Date | Change |
|---|---|---|
| 1.0.0 | 2026-12-01 | First published tracker codebook, written from the tracker registry as it stands on this date. |
