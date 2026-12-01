# Analysis engine — methodology and indicator definitions (DRAFT for the owner)

**Status: DRAFT, awaiting the owner's approval.** Generated from `api/src/modules/analysis/definitions.ts` (engine version 2); do not edit by hand — change the definitions and regenerate with `npm run analysis:refresh -- --methodology`. Spec: aipolicy 2.0 Pillar 4 (4.1–4.6), Pillar 1 "Comparative capabilities", Part VIII. The public wording of Research & Analysis belongs to the site (content/arms/analysis.json, DRAFT) and is listed for the owner in docs/WORDING-PACK-RESEARCH-ANALYSIS.md.

- DRAFT wording; methodology awaiting the owner's approval.
- Computed from published records only, by written rules; no AI.
- Every number comes with the record ids or the counts behind it, the query version and the content hash of its inputs.
- Counts of records held by aipolicy, not measures of how often something happens: a change can be a change in coverage.
- Indicators are not predictions; relationships are not causal claims; no ranking is published.

## 0. What is public (owner decisions of 1 Dec 2026)

Each public feature has an on/off switch the owner controls (admin "Analysis engine"); a feature that is off is not on the website and its public endpoint answers 404 `not_published`.

| Feature | Default | Why |
|---|---|---|
| Compare jurisdictions (`compare`) | ON | Counts and records of the published databases, each equal to the database's own list for the same filter; checked against those lists. |
| Timeline (`timeline`) | ON | Dated events of published records, each with its record and source. |
| Trends (`trends`) | ON | Records per year by the databases' own year; shown with the coverage caveat. |
| Signals (`signals`) | ON | Significant developments by written rules, each with its record, rule and source. |
| Early-warning indicators (`early_warning`) | OFF | Not defensible with today's data: the databases were collected in 2025–2026, so a rise between two windows mostly shows how far collection has got, not what happens. |
| Policy–technology gap (`policy_tech_gap`) | OFF | Not defensible with today's data: Law & Standards coverage is still growing, so a "gap" would mostly be a gap in collection. |
| Global AI Governance Benchmark (dimension values) (`benchmark`) | OFF | Too little data: few jurisdictions have enough components with a value (engine report: 17 scorable). |
| Governance effectiveness tables (`effectiveness`) | OFF | Too few jurisdictions per cell for a meaningful descriptive table. |

## 1. AIPolicy Signals (query version signals@2)

A signal marks a significant development recorded in a published record. It is produced by a written rule, never by AI or a score, and always names the record that triggered it, the rule and the rule's version, the date of the event and the record's source address.

| Rule | Version | Area | Signal | Rule in words | Date used | Source |
|---|---|---|---|---|---|---|
| SIG-LAW-ADOPTED | 1 | regulation | New binding AI instrument adopted | Law & Standards record of kind "legal" (or an agreement of type "treaty") marked binding = yes, status adopted, in force or partially applicable, with a recorded adoption date. | the recorded adoption date | Law & Standards (published records) |
| SIG-LAW-IN-FORCE | 1 | regulation | Binding AI instrument entered into force | Law & Standards record of kind "legal" (or an agreement of type "treaty") marked binding = yes, status in force or partially applicable, with a recorded date of entry into force (or of application) on or before the reference date. | the recorded date of entry into force or application | Law & Standards (published records) |
| SIG-ENF-MAJOR | 1 | enforcement | Major enforcement decision | Enforcement record with a decision or settlement (final decision, settled, under appeal, overturned) and a sanction amount at or above the configured threshold of its own currency (no currency conversion; a currency without a threshold is listed as not assessed). | the recorded decision date (else the record date) | Enforcement & Litigation (published records) |
| SIG-INC-OUTCOME | 1 | incidents | Incident with a court or regulator outcome | Incident Map case whose legal status records an outcome by a court or a regulator: final court ruling, regulator decision, court ruling or regulator decision under appeal, claim rejected / no violation found, decision annulled. | the case's key date (ruling, decision or report) | AI Incident Map (published cases) |
| SIG-MODEL-NEW | 1 | technology | New AI model recorded | AI model record published, with a recorded announcement date. While the AI Models dataset is not public this rule finds nothing. | the recorded announcement date | AI Models (Frontier AI observatory; counted only once the dataset is published) |
| SIG-EVAL-NEW | 1 | safety | New safety or system evaluation published | Evaluation record published, with a recorded publication date of the evaluation report. | the recorded publication date (else the record date) | Evaluations (published records) |
| SIG-OBS-DEV | 1 | observatories | Policy, strategy or evaluation development (observatories) | Published observatory development of kind framework or policy, strategy or investment, or evaluation, with a recorded event date. The source that reports it and its own words are shown with it. | the event date the source states | Observatory developments (published; shown on the observatory pages) |

- **Period.** A signal is listed when its event date is before the reference month; it is marked *recent* when the event falls in the last 12 complete months (setting `signal_recent_months`). Records without a usable date give no signal. A date known only to the year is kept, with its precision.
- **Major enforcement threshold** (setting `enforcement_thresholds`, in each currency, no conversion): EUR 1,000,000; USD 1,000,000; GBP 1,000,000; CHF 1,000,000; CAD 1,500,000; AUD 1,500,000; SEK 10,000,000; NOK 10,000,000; DKK 7,500,000; PLN 4,000,000; HUF 400,000,000; JPY 150,000,000; KRW 1,300,000,000; INR 80,000,000; BRL 5,000,000; CNY 7,000,000. A sanction in a currency without a threshold is listed as "not assessed".
- **Not a judgement.** A signal says that a record of this kind exists; it does not say that the development is good, bad or more important than others. Enforcement signals keep the record's procedural status (a decision under appeal is not final).

## 2. Early-warning indicators (query version early_warning@1)

**Every output is an indicator, never a prediction.** An indicator counts the published records with an event date in the last 12 complete months before the reference month (setting `ew_window_months`) and compares the count with the 12 months before that.

- **Assessed** only when the current window holds at least 5 month-dated records (setting `ew_min_count`); otherwise "Not assessed: too few month-dated records".
- **Above its threshold** when the count rose by at least 50 % (setting `ew_change_threshold`), or when the previous window held no record; otherwise within its threshold.
- Records dated only to the year are not counted in a window (they are reported per indicator as "records without month").
- **Limitations.** A rise can come from more collection rather than more events; the most recent months are often under-recorded because sources publish late. Areas are those of spec Pillar 4.2.

| Indicator | Version | Area | What is counted | Date used | Source |
|---|---|---|---|---|---|
| EW-SAF-EVAL | 1 | safety | Evaluations of AI systems published: Published evaluation records. | publication date of the report | Evaluations |
| EW-SAF-MODEL-RISK | 1 | safety | AI models with a risk stated by a source: Published AI model records with at least one stated risk. | announcement date | AI Models (once published) |
| EW-GOV-STRAT | 1 | governance | National AI strategies and action plans adopted: Published policy records of type national AI strategy or action plan, status adopted. | adoption date | Law & Standards |
| EW-GOV-INST | 1 | governance | Institutions with AI responsibilities established: Published institutions with a recorded establishment date. | establishment date | Law & Standards (institutions) |
| EW-TEC-GENAI | 1 | technology | Public-sector uses of generative AI started: Published register entries with a USES_TECHNOLOGY edge to "Generative AI" (stated by the register itself). | start date the register states | Algorithm Register + knowledge graph |
| EW-TEC-MODEL | 1 | technology | AI models announced: Published AI model records. | announcement date | AI Models (once published) |
| EW-GEO-AGREE | 1 | geopolitics | International agreements on AI adopted: Published agreement records (treaties, declarations, partnerships, recommendations) with status adopted or in force. | adoption date | Law & Standards |
| EW-GEO-COMPUTE | 1 | geopolitics | Export-control, semiconductor and compute instruments: Published records whose title or summary matches the keyword rule "export control \| semiconductor \| chip \| compute \| supercomput \| data cent(re\|er)". | adoption date (else publication date) | Law & Standards |
| EW-SOC-INC | 1 | socioeconomic | Incidents in social sectors: Published cases in the sectors social benefits, employment, education, health, housing and planning, public services, tax and revenue. | key date of the case | AI Incident Map |
| EW-SOC-REG | 1 | socioeconomic | Public-sector algorithmic systems started (official registers): Published entries of kind official register. | start date the register states | Algorithm Register |
| EW-REG-BIND | 1 | regulation | Binding AI instruments adopted: Law & Standards record of kind "legal" (or an agreement of type "treaty") marked binding = yes, status adopted, in force or partially applicable. | adoption date | Law & Standards |
| EW-REG-BILL | 1 | regulation | AI bills introduced: Published legal records of type bill. | introduction date (else announcement date) | Law & Standards |
| EW-INC-CASE | 1 | incidents | Incidents documented: Published cases. | key date of the case | AI Incident Map |
| EW-INC-ENF | 1 | incidents | Enforcement decisions and settlements: Published enforcement records with a decision or settlement. | decision date | Enforcement & Litigation |

## 3. Global AI Governance Benchmark (dimension values) (query version benchmark@1)

A transparent comparative framework over the Governance Implementation indicators and facts read from published records. The dimensions are those of spec Pillar 4.3.

- **Coverage.** Coverage = components with a value ÷ components of the dimension (components coded "not applicable" are left out of both).
- **Dimension value.** Dimension value = the mean of the component values that have a value (0 to 1), given only when the share of the dimension's components with a value (coverage) is at least the configured minimum. Not a score of the quality of governance: a share of recorded elements. Minimum coverage: 0.5 (setting `benchmark_min_coverage`).
- **Population.** Jurisdictions: the countries and the EU of the countries table (jurisdictions in scope).
- **Weights.** All components of a dimension count equally; all dimensions count equally in the (unpublished) ranking. No weights are estimated.
- **Ranking.** No overall ranking is published. The code can order jurisdictions by the mean of their dimension values (only jurisdictions with values in at least the configured number of dimensions, ties share a rank) behind the switch "benchmark_ranking", which is OFF and can only be switched on by a Super Administrator while the benchmark methodology of the current definitions is approved. Minimum number of dimensions for the (unpublished) ordering: 6 (setting `benchmark_min_dimensions`).
- **Limitations.** Record facts can only be present (a record exists) or have no value, so where a dimension relies on them its value leans towards 1; the Governance Implementation indicators are still being collected for few jurisdictions; facts read from records reflect what the databases have collected.

### 3.1 Regulatory development

*Definition.* Whether the jurisdiction has adopted AI-specific binding rules, has draft rules under consideration, and has a national AI strategy.

| Component | Kind | Data source | Coding rule |
|---|---|---|---|
| GOV-LEG-01 — AI-specific binding law in force | indicator | Governance Implementation indicator GOV-LEG-01 (published observations) | Categorical: yes / participating = 1, observing = 0.5, no / not a member = 0. Count or amount: a stated value above 0 = 1, 0 = 0. "No evidence found" and "not collected" = no value (never coded 0); "not applicable" = left out of the component count. |
| GOV-LEG-02 — AI-specific bill or draft law under consideration | indicator | Governance Implementation indicator GOV-LEG-02 (published observations) | Categorical: yes / participating = 1, observing = 0.5, no / not a member = 0. Count or amount: a stated value above 0 = 1, 0 = 0. "No evidence found" and "not collected" = no value (never coded 0); "not applicable" = left out of the component count. |
| GOV-LEG-03 — National AI strategy adopted | indicator | Governance Implementation indicator GOV-LEG-03 (published observations) | Categorical: yes / participating = 1, observing = 0.5, no / not a member = 0. Count or amount: a stated value above 0 = 1, 0 = 0. "No evidence found" and "not collected" = no value (never coded 0); "not applicable" = left out of the component count. |
| LS-BINDING-IN-FORCE — Binding AI instrument in force recorded in Law & Standards | record fact | Law & Standards (published records) | At least one published Law & Standards record of kind "legal" (or an agreement of type "treaty") marked binding = yes with status in force or partially applicable, for the jurisdiction (an EU instrument counts for EU member states) = 1. No such record = no value: absence of a record is not evidence of absence, so a record fact is never coded 0. |
| LS-STRATEGY — National AI strategy recorded in Law & Standards | record fact | Law & Standards (published records) | At least one published policy record of type national AI strategy with status adopted = 1. No such record = no value: absence of a record is not evidence of absence, so a record fact is never coded 0. |

### 3.2 Institutional capacity

*Definition.* Whether bodies with AI responsibilities exist and are resourced: a competent authority, coordination, stated staff and budget, a public AI safety or testing institute, public research funding.

| Component | Kind | Data source | Coding rule |
|---|---|---|---|
| GOV-INS-01 — Competent authority for AI designated in law | indicator | Governance Implementation indicator GOV-INS-01 (published observations) | Categorical: yes / participating = 1, observing = 0.5, no / not a member = 0. Count or amount: a stated value above 0 = 1, 0 = 0. "No evidence found" and "not collected" = no value (never coded 0); "not applicable" = left out of the component count. |
| GOV-INS-03 — Coordination mechanism between authorities on AI | indicator | Governance Implementation indicator GOV-INS-03 (published observations) | Categorical: yes / participating = 1, observing = 0.5, no / not a member = 0. Count or amount: a stated value above 0 = 1, 0 = 0. "No evidence found" and "not collected" = no value (never coded 0); "not applicable" = left out of the component count. |
| GOV-RCP-01 — Staff working on AI supervision (as stated) | indicator | Governance Implementation indicator GOV-RCP-01 (published observations) | Categorical: yes / participating = 1, observing = 0.5, no / not a member = 0. Count or amount: a stated value above 0 = 1, 0 = 0. "No evidence found" and "not collected" = no value (never coded 0); "not applicable" = left out of the component count. |
| GOV-RCP-02 — Budget for AI supervision (as stated) | indicator | Governance Implementation indicator GOV-RCP-02 (published observations) | Categorical: yes / participating = 1, observing = 0.5, no / not a member = 0. Count or amount: a stated value above 0 = 1, 0 = 0. "No evidence found" and "not collected" = no value (never coded 0); "not applicable" = left out of the component count. |
| GOV-RES-01 — Public research funding programme dedicated to AI | indicator | Governance Implementation indicator GOV-RES-01 (published observations) | Categorical: yes / participating = 1, observing = 0.5, no / not a member = 0. Count or amount: a stated value above 0 = 1, 0 = 0. "No evidence found" and "not collected" = no value (never coded 0); "not applicable" = left out of the component count. |
| GOV-RES-02 — Public institute for AI safety, testing or evaluation | indicator | Governance Implementation indicator GOV-RES-02 (published observations) | Categorical: yes / participating = 1, observing = 0.5, no / not a member = 0. Count or amount: a stated value above 0 = 1, 0 = 0. "No evidence found" and "not collected" = no value (never coded 0); "not applicable" = left out of the component count. |
| LS-INSTITUTION — Institution with AI responsibilities recorded in Law & Standards | record fact | Law & Standards (published institutions) | At least one published institution of the jurisdiction = 1. No such record = no value: absence of a record is not evidence of absence, so a record fact is never coded 0. |

### 3.3 Implementation

*Definition.* Evidence that rules and standards are applied in practice: standards referenced and applied, published statements on AI use, recorded standards adoption.

| Component | Kind | Data source | Coding rule |
|---|---|---|---|
| GOV-STD-01 — Technical standard for AI referenced in law or an official act | indicator | Governance Implementation indicator GOV-STD-01 (published observations) | Categorical: yes / participating = 1, observing = 0.5, no / not a member = 0. Count or amount: a stated value above 0 = 1, 0 = 0. "No evidence found" and "not collected" = no value (never coded 0); "not applicable" = left out of the component count. |
| GOV-STD-03 — Public body states it applies a standard to an AI system | indicator | Governance Implementation indicator GOV-STD-03 (published observations) | Categorical: yes / participating = 1, observing = 0.5, no / not a member = 0. Count or amount: a stated value above 0 = 1, 0 = 0. "No evidence found" and "not collected" = no value (never coded 0); "not applicable" = left out of the component count. |
| GOV-PST-02 — Public bodies publish statements on their AI use | indicator | Governance Implementation indicator GOV-PST-02 (published observations) | Categorical: yes / participating = 1, observing = 0.5, no / not a member = 0. Count or amount: a stated value above 0 = 1, 0 = 0. "No evidence found" and "not collected" = no value (never coded 0); "not applicable" = left out of the component count. |
| SI-ADOPTION — Standards adoption recorded | record fact | Standards Implementation (published records) | At least one published record of the jurisdiction = 1. No such record = no value: absence of a record is not evidence of absence, so a record fact is never coded 0. |

### 3.4 Enforcement

*Definition.* Powers to obtain information and to sanction, and recorded decisions and sanctions concerning AI systems.

| Component | Kind | Data source | Coding rule |
|---|---|---|---|
| GOV-RCP-03 — Power to obtain information from providers or deployers of AI | indicator | Governance Implementation indicator GOV-RCP-03 (published observations) | Categorical: yes / participating = 1, observing = 0.5, no / not a member = 0. Count or amount: a stated value above 0 = 1, 0 = 0. "No evidence found" and "not collected" = no value (never coded 0); "not applicable" = left out of the component count. |
| GOV-ENF-01 — Power to sanction breaches of AI rules | indicator | Governance Implementation indicator GOV-ENF-01 (published observations) | Categorical: yes / participating = 1, observing = 0.5, no / not a member = 0. Count or amount: a stated value above 0 = 1, 0 = 0. "No evidence found" and "not collected" = no value (never coded 0); "not applicable" = left out of the component count. |
| GOV-ENF-02 — Final decision by a regulator or court concerning an AI system published | indicator | Governance Implementation indicator GOV-ENF-02 (published observations) | Categorical: yes / participating = 1, observing = 0.5, no / not a member = 0. Count or amount: a stated value above 0 = 1, 0 = 0. "No evidence found" and "not collected" = no value (never coded 0); "not applicable" = left out of the component count. |
| GOV-ENF-03 — Sanctions imposed under AI-specific law (as stated) | indicator | Governance Implementation indicator GOV-ENF-03 (published observations) | Categorical: yes / participating = 1, observing = 0.5, no / not a member = 0. Count or amount: a stated value above 0 = 1, 0 = 0. "No evidence found" and "not collected" = no value (never coded 0); "not applicable" = left out of the component count. |
| EN-DECISION — Enforcement decision recorded | record fact | Enforcement & Litigation (published records) | At least one published record of the jurisdiction with a decision or settlement = 1. No such record = no value: absence of a record is not evidence of absence, so a record fact is never coded 0. |
| IM-OUTCOME — Incident with a court or regulator outcome recorded | record fact | AI Incident Map (published cases) | At least one published case of the jurisdiction whose legal status records a court or regulator outcome = 1. No such record = no value: absence of a record is not evidence of absence, so a record fact is never coded 0. |

### 3.5 Transparency

*Definition.* Disclosure duties and practice for public-sector AI: registers, disclosure duties, published procurement information.

| Component | Kind | Data source | Coding rule |
|---|---|---|---|
| GOV-PST-01 — Duty for public bodies to disclose their use of AI | indicator | Governance Implementation indicator GOV-PST-01 (published observations) | Categorical: yes / participating = 1, observing = 0.5, no / not a member = 0. Count or amount: a stated value above 0 = 1, 0 = 0. "No evidence found" and "not collected" = no value (never coded 0); "not applicable" = left out of the component count. |
| GOV-REG-01 — Official public register of AI systems (national or Union level) | indicator | Governance Implementation indicator GOV-REG-01 (published observations) | Categorical: yes / participating = 1, observing = 0.5, no / not a member = 0. Count or amount: a stated value above 0 = 1, 0 = 0. "No evidence found" and "not collected" = no value (never coded 0); "not applicable" = left out of the component count. |
| GOV-REG-02 — Official public register of AI systems (sub-national level) | indicator | Governance Implementation indicator GOV-REG-02 (published observations) | Categorical: yes / participating = 1, observing = 0.5, no / not a member = 0. Count or amount: a stated value above 0 = 1, 0 = 0. "No evidence found" and "not collected" = no value (never coded 0); "not applicable" = left out of the component count. |
| GOV-REG-04 — Legal obligation to record systems in a public register | indicator | Governance Implementation indicator GOV-REG-04 (published observations) | Categorical: yes / participating = 1, observing = 0.5, no / not a member = 0. Count or amount: a stated value above 0 = 1, 0 = 0. "No evidence found" and "not collected" = no value (never coded 0); "not applicable" = left out of the component count. |
| GOV-PRC-02 — Award of an AI-related public contract published | indicator | Governance Implementation indicator GOV-PRC-02 (published observations) | Categorical: yes / participating = 1, observing = 0.5, no / not a member = 0. Count or amount: a stated value above 0 = 1, 0 = 0. "No evidence found" and "not collected" = no value (never coded 0); "not applicable" = left out of the component count. |
| GOV-PRC-03 — Contract text for an AI system published | indicator | Governance Implementation indicator GOV-PRC-03 (published observations) | Categorical: yes / participating = 1, observing = 0.5, no / not a member = 0. Count or amount: a stated value above 0 = 1, 0 = 0. "No evidence found" and "not collected" = no value (never coded 0); "not applicable" = left out of the component count. |
| AR-OFFICIAL — Entries from an official register held by the Algorithm Register | record fact | Algorithm Register (published entries of kind official register) | At least one published official-register entry of the jurisdiction = 1. No such record = no value: absence of a record is not evidence of absence, so a record fact is never coded 0. |

### 3.6 Accountability

*Definition.* Rights and routes to contest automated decisions, independent oversight bodies, participation of civil society.

| Component | Kind | Data source | Coding rule |
|---|---|---|---|
| GOV-CMP-01 — Right to explanation, human review or to contest an automated decision | indicator | Governance Implementation indicator GOV-CMP-01 (published observations) | Categorical: yes / participating = 1, observing = 0.5, no / not a member = 0. Count or amount: a stated value above 0 = 1, 0 = 0. "No evidence found" and "not collected" = no value (never coded 0); "not applicable" = left out of the component count. |
| GOV-CMP-02 — Complaint route documented by an official body | indicator | Governance Implementation indicator GOV-CMP-02 (published observations) | Categorical: yes / participating = 1, observing = 0.5, no / not a member = 0. Count or amount: a stated value above 0 = 1, 0 = 0. "No evidence found" and "not collected" = no value (never coded 0); "not applicable" = left out of the component count. |
| GOV-CMP-03 — Complaints about AI reported by a competent body | indicator | Governance Implementation indicator GOV-CMP-03 (published observations) | Categorical: yes / participating = 1, observing = 0.5, no / not a member = 0. Count or amount: a stated value above 0 = 1, 0 = 0. "No evidence found" and "not collected" = no value (never coded 0); "not applicable" = left out of the component count. |
| GOV-IND-01 — Independent body with a mandate over public-sector AI use | indicator | Governance Implementation indicator GOV-IND-01 (published observations) | Categorical: yes / participating = 1, observing = 0.5, no / not a member = 0. Count or amount: a stated value above 0 = 1, 0 = 0. "No evidence found" and "not collected" = no value (never coded 0); "not applicable" = left out of the component count. |
| GOV-IND-02 — Audit or review of public-sector AI published by an independent body | indicator | Governance Implementation indicator GOV-IND-02 (published observations) | Categorical: yes / participating = 1, observing = 0.5, no / not a member = 0. Count or amount: a stated value above 0 = 1, 0 = 0. "No evidence found" and "not collected" = no value (never coded 0); "not applicable" = left out of the component count. |
| GOV-IND-03 — Data protection authority with powers over automated decisions | indicator | Governance Implementation indicator GOV-IND-03 (published observations) | Categorical: yes / participating = 1, observing = 0.5, no / not a member = 0. Count or amount: a stated value above 0 = 1, 0 = 0. "No evidence found" and "not collected" = no value (never coded 0); "not applicable" = left out of the component count. |
| GOV-PAR-01 — Public consultation held on an AI law or strategy | indicator | Governance Implementation indicator GOV-PAR-01 (published observations) | Categorical: yes / participating = 1, observing = 0.5, no / not a member = 0. Count or amount: a stated value above 0 = 1, 0 = 0. "No evidence found" and "not collected" = no value (never coded 0); "not applicable" = left out of the component count. |
| GOV-PAR-02 — Standing advisory body on AI that includes civil society | indicator | Governance Implementation indicator GOV-PAR-02 (published observations) | Categorical: yes / participating = 1, observing = 0.5, no / not a member = 0. Count or amount: a stated value above 0 = 1, 0 = 0. "No evidence found" and "not collected" = no value (never coded 0); "not applicable" = left out of the component count. |
| AC-MECHANISM — Accountability or remedy mechanism recorded | record fact | Accountability & Remedy (published records) | At least one published record of the jurisdiction = 1. No such record = no value: absence of a record is not evidence of absence, so a record fact is never coded 0. |

### 3.7 Risk assessment

*Definition.* Required and published impact assessments, oversight, logging duties and prohibited practices.

| Component | Kind | Data source | Coding rule |
|---|---|---|---|
| GOV-IAS-01 — Required impact assessment of AI systems used by public bodies | indicator | Governance Implementation indicator GOV-IAS-01 (published observations) | Categorical: yes / participating = 1, observing = 0.5, no / not a member = 0. Count or amount: a stated value above 0 = 1, 0 = 0. "No evidence found" and "not collected" = no value (never coded 0); "not applicable" = left out of the component count. |
| GOV-IAS-02 — Requirement to publish the impact assessment or its summary | indicator | Governance Implementation indicator GOV-IAS-02 (published observations) | Categorical: yes / participating = 1, observing = 0.5, no / not a member = 0. Count or amount: a stated value above 0 = 1, 0 = 0. "No evidence found" and "not collected" = no value (never coded 0); "not applicable" = left out of the component count. |
| GOV-IAS-03 — Completed impact assessment published | indicator | Governance Implementation indicator GOV-IAS-03 (published observations) | Categorical: yes / participating = 1, observing = 0.5, no / not a member = 0. Count or amount: a stated value above 0 = 1, 0 = 0. "No evidence found" and "not collected" = no value (never coded 0); "not applicable" = left out of the component count. |
| GOV-OVR-01 — Human oversight required for high-risk AI or automated decisions | indicator | Governance Implementation indicator GOV-OVR-01 (published observations) | Categorical: yes / participating = 1, observing = 0.5, no / not a member = 0. Count or amount: a stated value above 0 = 1, 0 = 0. "No evidence found" and "not collected" = no value (never coded 0); "not applicable" = left out of the component count. |
| GOV-OVR-02 — Record-keeping or logging requirements for AI systems | indicator | Governance Implementation indicator GOV-OVR-02 (published observations) | Categorical: yes / participating = 1, observing = 0.5, no / not a member = 0. Count or amount: a stated value above 0 = 1, 0 = 0. "No evidence found" and "not collected" = no value (never coded 0); "not applicable" = left out of the component count. |
| GOV-OVR-03 — Prohibited AI practices defined in law | indicator | Governance Implementation indicator GOV-OVR-03 (published observations) | Categorical: yes / participating = 1, observing = 0.5, no / not a member = 0. Count or amount: a stated value above 0 = 1, 0 = 0. "No evidence found" and "not collected" = no value (never coded 0); "not applicable" = left out of the component count. |
| IA-PUBLISHED — Impact assessment recorded | record fact | Impact Assessments (published records) | At least one published record of the jurisdiction = 1. No such record = no value: absence of a record is not evidence of absence, so a record fact is never coded 0. |

### 3.8 Public-sector AI governance

*Definition.* Rules for automated decision-making by public bodies, AI-specific procurement rules and a central unit for public-sector AI.

| Component | Kind | Data source | Coding rule |
|---|---|---|---|
| GOV-LEG-04 — Rules on automated decision-making by public bodies in law | indicator | Governance Implementation indicator GOV-LEG-04 (published observations) | Categorical: yes / participating = 1, observing = 0.5, no / not a member = 0. Count or amount: a stated value above 0 = 1, 0 = 0. "No evidence found" and "not collected" = no value (never coded 0); "not applicable" = left out of the component count. |
| GOV-PRC-01 — AI-specific procurement rules for public buyers | indicator | Governance Implementation indicator GOV-PRC-01 (published observations) | Categorical: yes / participating = 1, observing = 0.5, no / not a member = 0. Count or amount: a stated value above 0 = 1, 0 = 0. "No evidence found" and "not collected" = no value (never coded 0); "not applicable" = left out of the component count. |
| GOV-INS-02 — Central government unit responsible for public-sector AI | indicator | Governance Implementation indicator GOV-INS-02 (published observations) | Categorical: yes / participating = 1, observing = 0.5, no / not a member = 0. Count or amount: a stated value above 0 = 1, 0 = 0. "No evidence found" and "not collected" = no value (never coded 0); "not applicable" = left out of the component count. |

### 3.9 International cooperation

*Definition.* Participation in international AI standardisation and agreements.

| Component | Kind | Data source | Coding rule |
|---|---|---|---|
| GOV-STD-02 — National standards body participates in international AI standardisation | indicator | Governance Implementation indicator GOV-STD-02 (published observations) | Categorical: yes / participating = 1, observing = 0.5, no / not a member = 0. Count or amount: a stated value above 0 = 1, 0 = 0. "No evidence found" and "not collected" = no value (never coded 0); "not applicable" = left out of the component count. |

## 4. Governance effectiveness: descriptive relationships (query version effectiveness@1)

**Correlation, not causation: these tables describe how often two recorded facts occur together. They do not show that one causes the other; differences in data collection between jurisdictions alone can produce them. No statistical test is applied; the numbers are small.**

Each relationship is a two-by-two table: jurisdictions with and without a recorded governance element, and how many of each have a recorded outcome. The engine reports counts, shares and the difference between the two shares, with the jurisdiction codes in every cell. No causal language is used and no statistical test is applied.

### REL-LAW-ENF (version 1) — Binding AI law in force and recorded enforcement

- *Governance element:* Binding AI instrument in force: a published Law & Standards record of kind "legal" (or an agreement of type "treaty") marked binding = yes in force or partially applicable for the jurisdiction (an EU instrument counts for EU member states), or Governance Implementation GOV-LEG-01 = yes.
- *Recorded outcome:* At least one published Enforcement & Litigation record with a decision or settlement, or an Incident Map case with a court or regulator outcome, for the jurisdiction.
- *Jurisdictions analysed:* Jurisdictions in scope with at least one published Law & Standards record (so that the law side can be read).
- *Caveat:* Most recorded enforcement applies general law (data protection, consumer, anti-discrimination), not AI-specific law.
- *Caveat:* A recorded decision reflects what the databases have collected so far, not every decision taken.

### REL-INST-ENF (version 1) — Recorded AI institution and recorded enforcement

- *Governance element:* At least one published Law & Standards institution of the jurisdiction, or Governance Implementation GOV-INS-01 = yes.
- *Recorded outcome:* As REL-LAW-ENF.
- *Jurisdictions analysed:* As REL-LAW-ENF.
- *Caveat:* Institution records are partly AI-researched and not individually reviewed (evidence class shown in the Knowledge Engine).

### REL-LAW-IA (version 1) — Binding AI law in force and published impact assessments

- *Governance element:* As REL-LAW-ENF.
- *Recorded outcome:* At least one published Impact Assessments record for the jurisdiction.
- *Jurisdictions analysed:* As REL-LAW-ENF.
- *Caveat:* Impact assessments are collected from public registers and publications; jurisdictions without such a register are under-represented.

## 5. Policy–technology gap (query version policy_tech_gap@1)

A gap here is a gap in what the databases record: technology records (register entries, incidents, models) without a recorded instrument on the same topic. It is not a finding that a jurisdiction has no rules; Law & Standards coverage is still growing. Topic matching uses written keyword rules on titles and summaries.

- **Technology side**, per jurisdiction and topic: Algorithm Register entries whose register states a technology of the topic (USES_TECHNOLOGY edges of the knowledge graph; keyword-rule codes are not used), Incident Map cases of the topic's system types, and AI model records once the AI Models dataset is published. A pair is listed when it has at least 3 such records (setting `gap_min_technology_records`).
- **Regulatory side**: Law & Standards records of the jurisdiction (and, for EU member states, of the EU) whose title or summary matches the topic's keyword rule, split into binding instruments in force and other records; and any binding AI instrument in force whatever its topic.
- **Status** (first that applies):
  - `topic_binding_recorded`: A binding instrument on the topic in force is recorded.
  - `general_binding_only`: A binding AI instrument in force is recorded, none specific to the topic.
  - `non_binding_only`: Only non-binding instruments on the topic recorded, and no binding AI instrument in force.
  - `no_instrument_recorded`: No instrument recorded: no Law & Standards record on the topic and no binding AI instrument in force recorded for the jurisdiction.

| Topic | Version | Register technologies | Incident system types | AI models | Keyword rule on titles and summaries |
|---|---|---|---|---|---|
| generative_ai — Generative AI and general-purpose models | 1 | Generative AI | generative_ai | yes | `generative\|foundation model\|general[- ]purpose ai\|general[- ]purpose model\|large language model\|\bllm\|chatbot\|deepfake\|synthetic (media\|content)` |
| biometrics_vision — Biometrics and computer vision | 1 | Computer vision | facial_or_biometric_recognition | no | `biometric\|facial recognition\|face recognition\|remote identification\|computer vision\|surveillance` |
| automated_decisions — Automated decision-making and scoring | 1 | Rule-based, Mixed (rules and learning), Robotic process automation, Statistical model | eligibility_or_entitlement_decision, risk_scoring_or_fraud_detection, credit_or_insurance_scoring, automated_debt_or_enforcement, predictive_policing_or_justice_risk | no | `automated decision\|automated individual decision\|algorithmic\|profiling\|scoring\|public sector` |
| language_processing — Natural language processing | 1 | Natural language processing | content_recommendation_or_moderation | no | `natural language\|language model\|content moderation\|recommender\|recommendation system` |
| employment_ai — AI in employment and worker management | 1 | — | hiring_or_worker_management | no | `employment\|worker\|workplace\|hiring\|recruit\|labou?r` |
| autonomous_systems — Autonomous vehicles and robots | 1 | — | autonomous_vehicle_or_robot | no | `autonomous\|self-driving\|automated driving\|driverless\|robot\|drone\|unmanned` |

## 6. Research & Analysis tools: Compare jurisdictions, Timeline, Trends; reproducibility

**The rule that matters most.** Every number of these tools is the number the database's own list shows for the same filter. Each comparison row is defined by that filter (the list page it links to and the public endpoint it is checked against), and the jurisdiction is matched as the database matches it:

- Law & Standards: the jurisdiction recorded on the record (an EU instrument is the EU's; for a member state it is shown apart, "applies via the EU", never added to its own count); a state, province or city law counts under its country and is shown with the unit its record names, and the count says how many are national and how many subnational (comparison@4).
- Institutions: the country recorded on the institution.
- Global Algorithm Register: the jurisdiction of the source register (regional and city entries count under their country).
- AI Incident Map, Enforcement & Litigation, Impact Assessments, Evaluations, Standards Implementation, Accountability, observatory developments: the record's country or one of its other countries (the same rule as the database's own country filter).

### 6.1 Country comparison data — "Compare jurisdictions" (comparison@5)

One to four jurisdictions side by side; rows grouped by topic; columns in the order the reader chose (never ranked). Each cell gives the count, a link to the database's list with the same filter, and up to five of the records behind it (newest first), each linked to its record page and its source. A cell with no record reads: "No published record (absence of records is not absence of activity)".

| Group | Row | Rule | Database list (same filter) |
|---|---|---|---|
| Laws, strategies and policies | AI laws and regulations that apply (v1) | Law & Standards records of kind "legal" of the jurisdiction with a status of the explorer's "in force" group (in_force, partially_applicable, fully_applicable, amended). | `/intelligence-hub/regulations/?country={code}&status=in_force,partially_applicable,fully_applicable,amended` |
| Laws, strategies and policies | Adopted, not yet applying (v1) | Law & Standards records of kind "legal" of the jurisdiction with status adopted or published. | `/intelligence-hub/regulations/?country={code}&status=adopted,published` |
| Laws, strategies and policies | In the pipeline (announced, drafts, bills) (v1) | Law & Standards records of kind "legal" of the jurisdiction with a status of the explorer's "draft" group (announced, under_consultation, drafted, introduced, under_review). | `/intelligence-hub/regulations/?country={code}&status=announced,under_consultation,drafted,introduced,under_review` |
| Laws, strategies and policies | EU laws and regulations that apply (via the EU) (v1) | For an EU member state only: the EU's own records counted in "AI laws and regulations that apply". Shown apart and never added to the member state's own count. | `/intelligence-hub/regulations/?country=EU&status=in_force,partially_applicable,fully_applicable,amended` |
| Laws, strategies and policies | National AI strategy adopted (v1) | Law & Standards records of kind "policy", type national AI strategy, status adopted. | `/intelligence-hub/policies/?country={code}&subtype=national_ai_strategy&status=adopted` |
| Laws, strategies and policies | Strategies and policies (all) (v1) | Law & Standards records of kind "policy" of the jurisdiction, any type and status (strategies, action plans, guidelines, policy statements). | `/intelligence-hub/policies/?country={code}` |
| Institutions | Institutions with an AI mandate (v1) | Published Law & Standards institutions (regulators, AI offices, ministries, committees …) of the country. | `/intelligence-hub/institutions/?country={code}` |
| Enforcement and cases | Enforcement and litigation actions (v1) | Published Enforcement & Litigation records; jurisdiction: the record's country or one of its other countries. | `/enforcement/?country={code}` |
| Enforcement and cases | Decisions and settlements (v1) | Of those, records whose procedural status records a decision or settlement (final_decision, settled, under_appeal, overturned). The latest is shown by its decision date. | `/enforcement/?country={code}&procedural_status=final_decision,settled,under_appeal,overturned` |
| Enforcement and cases | Documented AI incidents (v1) | Published AI Incident Map cases; jurisdiction: the case's country or one of its other countries. | `/registry/incident-map/cases/?country={code}` |
| Enforcement and cases | Incidents with a court or regulator outcome (v1) | Of those, cases whose legal status records an outcome by a court or regulator (final_court_ruling, regulator_decision, court_ruling_under_appeal, regulator_decision_under_appeal, claim_rejected_or_no_violation_found, decision_annulled). | `/registry/incident-map/cases/?country={code}&status=final_court_ruling,regulator_decision,court_ruling_under_appeal,regulator_decision_under_appeal,claim_rejected_or_no_violation_found,decision_annulled` |
| Public-sector algorithms | Algorithms in official public registers (v1) | Global Algorithm Register entries of kind "official register" (published by a government's own register), not withdrawn; jurisdiction of the source register. | `/intelligence-hub/algorithm-register/systems/?country={code}&kind=official_register` |
| Public-sector algorithms | Public-sector algorithms recorded (all sources) (v1) | All Global Algorithm Register entries of the jurisdiction (official registers, disclosures, inventories …), not withdrawn. | `/intelligence-hub/algorithm-register/systems/?country={code}` |
| Assessments, evaluations and standards | Published impact assessments (v1) | Published AI Impact Assessments records; jurisdiction: the record's country or one of its other countries. | `/impact-assessments/?country={code}` |
| Assessments, evaluations and standards | Published evaluations and audits (v1) | Published AI System Evaluation & Audit records; jurisdiction: the record's country or one of its other countries. | `/evaluations/?country={code}` |
| Assessments, evaluations and standards | Standards implementation records (v1) | Published Standards Implementation records (adoptions, certifications, recognitions); jurisdiction: the record's country or one of its other countries. | `/standards-implementation/?country={code}` |
| Assessments, evaluations and standards | Accountability and remedy mechanisms (v1) | Published AI Accountability & Remedy records; jurisdiction: the record's country or one of its other countries. | `/accountability/?country={code}` |
| Governance indicators | Governance indicator values confirmed (v1) | Governance Implementation observations with a value that are confirmed — by a named reviewer, or by the owner's decision for the initial collection — for approved indicators (the latest period of each indicator is shown). | `/governance-implementation/jurisdiction/?code={code}` |
| From the observatories | Export-control and chip-policy records (v1) | Law & Standards records of the jurisdiction whose title or summary matches the AI Geopolitics observatory's written keyword rules for "AI export controls" or "semiconductor and compute policy" (taxonomy version 1, modules/observatories/taxonomy.ts). The words that matched are shown. | records linked one by one |
| From the observatories | Observatory developments (v1) | Dated developments the observatories follow (strategies, frameworks, investments, compute announcements, evaluations …), published, of the jurisdiction (country or other countries), with the source that reports them. | `/observatories/` |
| From the observatories | Research publications (first affiliation in the jurisdiction) (v1) | Published Research Publications records; jurisdiction: the country of the first stated affiliation (the record's country) or one of its other countries. A count of what the written topic queries found — not a measure of a country's research. Shown only when the database has published records. | `/research-publications/?country={code}` |

### 6.2 Regulatory and enforcement timelines — "Timeline" (timelines@2)

Dated events of every database and of the observatories, newest first, each with its record page and source. Filters: jurisdictions (with "EU instruments that apply" for a member state, marked as such), a group of countries, kinds of event, years, words in the title. A date known only to the year is shown as the year and placed after the dated events of that year. Records without a usable date are not placed; they are counted by kind under the timeline. The same record, event and date appear once.

| Event | Rule |
|---|---|
| Introduced or announced | Law & Standards record with a recorded date of introduction (else of announcement). |
| Adopted | Law & Standards record with a recorded adoption date. |
| In force or applies | Law & Standards record with a recorded date of entry into force (else of application). |
| Adopted and in force | De-duplication: when a record's adoption and entry-into-force dates are the same day, one event is shown, not two. |
| Institution established | Law & Standards institution with a recorded establishment date. |
| Enforcement decision | Enforcement record whose procedural status is final_decision, settled, under_appeal, overturned, at its decision date (else the record date). |
| Enforcement action recorded | Other Enforcement records (complaint, investigation, preliminary finding …) at the record date. |
| AI incident | Incident Map case at its key date (ruling, decision or report); a case with a court or regulator outcome says so. |
| Impact assessment published | Impact Assessment record at its publication date (else assessment date, else record date). |
| Evaluation published | Evaluation record at the report's publication date (else the record date). |
| Standard adopted or effective | Standards Implementation record at its effective date (else the record date). |
| Accountability mechanism | Accountability & Remedy record at its record date. |
| Observatory development | Published observatory development, at the event date its source states. |
| AI model announced | AI Models record (once that dataset is published) at its announcement date. |

### 6.3 Trend series — "Trends" (trends@4)

**A change in coverage is not a change in prevalence: these are records aipolicy has published so far, by the year of the event. Collection of the databases started in 2025–2026 and reaches back unevenly; the current year is incomplete.**

Records per year, one series per kind, for all jurisdictions, up to four jurisdictions or a group of countries (a record that names several of them counts once). The year is the one the database itself uses for its year filter, so each bar equals the database's list for that year. The current year is marked partial. Two groups are counted apart and are not placed on the chart: records without a year (`records_without_year`) and records dated after the reference year (`records_after_reference_year`). A series marked "shown only when the database has published records" is left out while it has none.

| Series | Year used | Database list for one year |
|---|---|---|
| AI laws and regulations adopted | year of the recorded adoption date (records of kind "legal") | `/v1/intel/records?kind=legal&year_adopted={year}` |
| AI laws and regulations entering into force | year of the recorded date of entry into force (records of kind "legal") | `/v1/intel/records?kind=legal&year_in_force={year}` |
| National AI strategies adopted | year of the recorded adoption date (national AI strategies, any status) | `/v1/intel/records?kind=policy&subtype=national_ai_strategy&year_adopted={year}` |
| Institutions established | year of the recorded establishment date | — |
| Enforcement and litigation actions | the record's year as the database defines it | `/v1/enforcement/records?year_from={year}&year_to={year}` |
| Documented AI incidents | the year of the incident as recorded on the case | `/v1/incidents/cases?year_from={year}&year_to={year}` |
| Impact assessments | the record's year as the database defines it | `/v1/impact-assessments/records?year_from={year}&year_to={year}` |
| Evaluations and audits | the record's year as the database defines it | `/v1/evaluations/records?year_from={year}&year_to={year}` |
| Standards implementation records | the record's year as the database defines it | `/v1/standards-implementation/records?year_from={year}&year_to={year}` |
| Observatory developments | the year of the event date the source states | — |
| Research publications | the record's year as the database defines it (the publication date); shown only when the database has published records | `/v1/research-publications/records?year_from={year}&year_to={year}` |

### 6.4 Integration with the observatories (read-only)

- **Observatory developments** (record type of migration 310, owned by the observatories): a development is used exactly when it is public on the observatory pages: `obs_records.state = 'published'`, dataset `observatory-developments` neither planned nor retired (the observatories' own public rule, `modules/observatories/trackers/query.ts`, `SERVED_STATUS_SQL`). The dataset is not listed as a database, so it is not in `ke_public_records`. Used: observatory, kind, event date, country and other countries, title, source address and publisher, evidence status. They appear in Compare ("Observatory developments"), on the Timeline ("Observatory development") and in Signals (rule SIG-OBS-DEV), always with their source.
- **Observatory topic rules**: the comparison row "Export-control and chip-policy records" applies the AI Geopolitics observatory's written keyword rules (`modules/observatories/taxonomy.ts`, version 1: topics export_controls and semiconductors_compute_policy) to the titles and summaries of published Law & Standards records.
- **Research Publications** (IA decision of 1 Dec 2026): the dataset is not listed in the Databases index (`ds_datasets.public = false`; it is shown through the AI Research observatory's paper tracker and its own page `/research-publications/`), so it is not in `ke_public_records`. Its published records are read by the same public rule as its own list (`obs_records.state = 'published'`, dataset neither planned nor retired). They are searchable (migration 365) and are counted in Compare (row "Research publications") and Trends (series "Research publications") only while at least one record is published; with none, the row and the series are left out.
- **Tracker items on the shared record layer** (AI Models) are read through `ke_public_records`: nothing is counted until the owner lists that dataset. National AI strategies come from Law & Standards (the geopolitics observatory draws them from there too).
- Nothing here writes to the observatories, and no observatory record is re-listed as a database record.

### 6.5 Common rules

- **Published records only.** Every database input joins the Knowledge Engine's public filter (`ke_public_records`); the Bias Registry is never read. "Published" is the record's state, with a recorded approval. It does not mean that a person reviewed each record one by one: the initial collections of five databases were published by the owner's decision of 24 Nov 2026 after an independent source check, the first release of the observatories' trackers may be approved after an independent AI check, and monthly updates are approved by a person (DECISIONS, 1 Dec 2026, "Truthful verification wording").
- **Reproducibility.** Each output is stored with its query version, the configuration it used, the reference month, the content hash (SHA-256) of exactly the inputs it read, and the record keys or counts behind every number. A refresh whose inputs hash to a stored result reuses it; the same inputs always give the same output.
- **No AI.** The one AI task (`analysis.summary`, a monthly written summary of these outputs for a person) is registered switched off and may never add a number, ranking, prediction or causal claim.

## 7. What needs the owner's approval

1. Each part above (the admin page "Analysis engine" lists every part with its version and content hash; a Super Administrator approves a part with a note).
2. Whether a ranking of the Global AI Governance Benchmark may ever be published (switch `benchmark_ranking`, OFF; it can only be switched on while the benchmark part is approved).
3. The thresholds and minimums (settings listed in each part; defaults shown).
4. The public wording of Research & Analysis (docs/WORDING-PACK-RESEARCH-ANALYSIS.md).
5. Whether any of the switched-off features should ever be published (switches in the admin page; OFF by default).
