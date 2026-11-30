# Analysis engine — methodology and indicator definitions (DRAFT for the owner)

**Status: DRAFT, awaiting the owner's approval.** Generated from `api/src/modules/analysis/definitions.ts` (engine version 1); do not edit by hand — change the definitions and regenerate with `npm run analysis:refresh -- --methodology`. Spec: aipolicy 2.0 Pillar 4 (4.1–4.6), Pillar 1 "Comparative capabilities", Part VIII. Nothing here is published on the website; the public wording of the Analysis arm belongs to the site and is shown to the owner separately.

- DRAFT wording; methodology awaiting the owner's approval.
- Computed from published records only, by written rules; no AI.
- Every number comes with the record ids or the counts behind it, the query version and the content hash of its inputs.
- Counts of records held by aipolicy, not measures of how often something happens: a change can be a change in coverage.
- Indicators are not predictions; relationships are not causal claims; no ranking is published.

## 1. AIPolicy Signals (query version signals@1)

A signal marks a significant development recorded in a published record. It is produced by a written rule, never by AI or a score, and always names the record that triggered it, the rule and the rule's version, the date of the event and the record's source address.

| Rule | Version | Area | Signal | Rule in words | Date used | Source |
|---|---|---|---|---|---|---|
| SIG-LAW-ADOPTED | 1 | regulation | New binding AI instrument adopted | Law & Standards record of kind "legal" (or an agreement of type "treaty") marked binding = yes, status adopted, in force or partially applicable, with a recorded adoption date. | the recorded adoption date | Law & Standards (published records) |
| SIG-LAW-IN-FORCE | 1 | regulation | Binding AI instrument entered into force | Law & Standards record of kind "legal" (or an agreement of type "treaty") marked binding = yes, status in force or partially applicable, with a recorded date of entry into force (or of application) on or before the reference date. | the recorded date of entry into force or application | Law & Standards (published records) |
| SIG-ENF-MAJOR | 1 | enforcement | Major enforcement decision | Enforcement record with a decision or settlement (final decision, settled, under appeal, overturned) and a sanction amount at or above the configured threshold of its own currency (no currency conversion; a currency without a threshold is listed as not assessed). | the recorded decision date (else the record date) | Enforcement & Litigation (published records) |
| SIG-INC-OUTCOME | 1 | incidents | Incident with a court or regulator outcome | Incident Map case whose legal status records an outcome by a court or a regulator: final court ruling, regulator decision, court ruling or regulator decision under appeal, claim rejected / no violation found, decision annulled. | the case's key date (ruling, decision or report) | AI Incident Map (published cases) |
| SIG-MODEL-NEW | 1 | technology | New AI model recorded | AI model record published, with a recorded announcement date. While the AI Models dataset is not public this rule finds nothing. | the recorded announcement date | AI Models (Frontier AI observatory; counted only once the dataset is published) |
| SIG-EVAL-NEW | 1 | safety | New safety or system evaluation published | Evaluation record published, with a recorded publication date of the evaluation report. | the recorded publication date (else the record date) | Evaluations (published records) |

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

## 6. Comparative tables, timelines, trend series; reproducibility

- **Country comparison data** (comparison@1): per jurisdiction with any published record, the counts of records per database and kind (binding instruments in force, national strategies, institutions, enforcement records and decisions, incidents and those with a court or regulator outcome, register entries, impact assessments, evaluations, accountability mechanisms, standards adoptions, Governance Implementation values), each with the record keys. Columns in a fixed order; jurisdictions in code order, never ranked.
- **Regulatory and enforcement timelines** (timelines@1): dated adoption and entry-into-force events of Law & Standards records and decisions of Enforcement & Litigation records, newest first, each with its record and source address.
- **Trend series** (trends@1): records per year of the event for ten series; the reference year is marked partial; records without a year are counted separately. A trend in records held is not a trend in events.
- **Published records only.** Every input joins the Knowledge Engine's public filter (`ke_public_records`); the Bias Registry is never read.
- **Reproducibility.** Each output is stored with its query version, the configuration it used, the reference month, the content hash (SHA-256) of exactly the inputs it read, and the record keys or counts behind every number. A refresh whose inputs hash to a stored result reuses it; the same inputs always give the same output.
- **No AI.** The one AI task (`analysis.summary`, a monthly written summary of these outputs for a person) is registered switched off and may never add a number, ranking, prediction or causal claim.

## 7. What needs the owner's approval

1. Each part above (the admin page "Analysis engine" lists every part with its version and content hash; a Super Administrator approves a part with a note).
2. Whether a ranking of the Global AI Governance Benchmark may ever be published (switch `benchmark_ranking`, OFF; it can only be switched on while the benchmark part is approved).
3. The thresholds and minimums (settings listed in each part; defaults shown).
4. Any public wording for the Analysis arm (none is published by this work).
