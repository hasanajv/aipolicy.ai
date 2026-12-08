# aipolicy AI Accountability Index: method (pilot, version 1.1, 8 Dec 2026)

**Question:** *When AI is used on people here, can it be seen, tested, challenged and corrected?*

Written first (Monday prompt of 7 Dec 2026, Phase 6), following the OECD/JRC *Handbook on Constructing Composite
Indicators* (2008): theoretical framework, data selection, missing data, normalisation, weighting and aggregation,
robustness and sensitivity, links back to the data, presentation. The public methodology page
(`/research/index/method/`, text in `site/src/content/accountability-index.json`) says the same in shorter words. The code
is `api/src/modules/accountability-index/` (indicators.ts holds every coding rule; this file's tables are generated from it).
Operations (admin, monthly step, switch, challenges) are in `docs/ACCOUNTABILITY-INDEX.md`.

Label: **"Pilot edition"** until a full annual edition is published. Built for peer review; never described as audited or
peer-reviewed.

## 1. Units
- A **jurisdiction**: a country (ISO 3166-1 alpha-2), the **EU as its own unit** (code EU), and **US states as a separate
  table** (codes US-XX), ranked only among themselves.
- Pilot scope: the jurisdictions that meet the data threshold (§4). The threshold is never lowered to reach a number.

## 2. Data: the platform's own published records only
- A record counts only when it is **published on the platform** and its database's public pages are live (`ds_datasets.public`),
  or, for the AI Law Provision Matrix and Duties on the state, when that database's own public switch is on. Anything held,
  unpublished, rejected or in a hidden database is not used; the edition lists every source not used and why.
- Governance Implementation values count only for **approved** indicators and **confirmed** observations. "No evidence
  found" is **not recorded**, never 0 (owner decision, 8 Dec 2026).
- **Incidents are context, never part of the score.** More documented incidents often reflect more transparency.
- No AI is used to code, estimate or fill anything.

## 3. Indicators: coding and normalisation
- 28 indicators in 6 pillars (4–5 per pillar; D3 "Remedies documented" was removed in version 1.1 because it could only be 1 or not recorded). Each is **yes/no (1/0) or a level on 0..1**, never a raw count that favours
  big countries (counts are turned into "at least one" or a share).
- When several sources code one indicator, the **highest** level among published records is used (one published record
  showing the practice is enough evidence that it exists).
- Every value keeps up to 25 evidence records (database, record id, title, public page, official source), so every score
  links down to the indicator and to the records behind it.
- **Missing data never counts as zero:** "not recorded" lowers coverage, not the score.
- **Version 1.1 (8 Dec 2026), owner decisions of 8 Dec 2026 (`docs/prompts/OWNER-DECISIONS-2026-12-08.md`, item 1) and
  Phase 6 check findings 8, 12, 14, 20, 22, 23:**
  - *No evidence means not recorded, never 0.* A search that found nothing is not recorded. A provision coded "absent" in
    one law is not recorded either: the jurisdiction's other laws may not be coded yet (finding 14). A 0 needs a published
    record that states the absence (an official source saying "no", a duty due with no official notice found, a complaint
    route reported unavailable).
  - *EU law for every member state.* An EU regulation applies directly, so its coded provisions (recognised by the ELI
    address `eur-lex.europa.eu/eli/reg/…`) count for each of the 27 member states' Rules pillar as well as for the EU, marked
    "via EU law" in the evidence. Directives (which need national law first) are not carried over.
  - *United States: federal measures only.* Federal laws, federal agencies and federal courts count for the unit US.
    State laws, state agencies (e.g. a state attorney general) and state courts count for their state (US-states table),
    never for the unit US; local laws (e.g. New York City Local Law 144) count for no unit. Registers of US states and
    cities do not count for the unit US (V1, V2). The US entry lists state and local laws beside its score as
    "subnational activity" (count and links: published Law & Standards records of the US, not federal, coded in the AI
    Law Provision Matrix). A trailing note in brackets in a jurisdiction ("Oregon (state court)") is ignored when the
    state is read.
  - *One fact, one indicator* (finding 8): GOV-IND-02 counts for T1 only (not T2); GOV-ENF-02 for E1 only (no "no evidence"
    zeros for E1–E3); Remedy records for D2 only (not D1). Shares need at least 3 records: P2 and P4 at least 3 due,
    assessed duties; E3 at least 3 decided records; fewer is not recorded.
  - *No dead indicators* (finding 12): P5 has a real "no" (GOV-STD-01 "no" from an official source); D3 was removed.
  - *Quotes travel with the evidence* (finding 22): every evidence link carries the quoted passage of its source where one
    is recorded (matrix cells, duties, Governance observations, first quoted source of a record), else "no quote recorded".
  - *Data today* (findings 20, 29): each edition stores, per indicator, how many jurisdictions have a value
    (`indicator_coverage`); the method page shows it. Indicators whose Governance Implementation sources have no confirmed
    observation yet are on the monthly research list (`docs/ACCOUNTABILITY-INDEX.md`).
- **Phase 6 check, applied 8 Dec 2026 (Phase 8):** a recorded search with "no evidence found" is **not recorded** until the
  owner decides how it counts (switch `NO_EVIDENCE_COUNTS_AS_ZERO` in indicators.ts, now off). V1 codes only a register found
  (not a "none found" coverage check); V2 uses only registers whose source lists an impact-assessment field. Records naming a
  jurisdiction in words ("Connecticut", "European Union") are mapped to their unit (`UNIT_OF_NAME`). A regulator or court
  "decided" a case only with a final decision, a settlement or a decision under appeal. The tables in §9 are regenerated from the code.

## 4. Threshold
A jurisdiction is scored only when **at least 80% of the indicators in every pillar** are recorded (rounded up: 4 of 5,
4 of 4). Otherwise it shows "not enough evidence to score yet", with how many indicators are recorded and the missing
indicators per pillar. The threshold is never lowered to reach a number of scored jurisdictions.

## 5. Weighting and aggregation
- Pillar score = mean of its recorded indicators × 100.
- Index = **equal-weight arithmetic mean of the six pillars** (0–100).
- **Paper vs practice gap** = pillar 1 (Rules) − mean of pillars 2–6, shown as its own figure (positive: rules ahead of practice).

## 6. Robustness and sensitivity
- 10 weightings (equal; practice first: Rules at half weight; visible and tested systems at double weight; enforcement and
  redress at double weight; six leave-one-pillar-out) × 2 aggregations (arithmetic; geometric on score+1, so a weak pillar
  is not fully offset by a strong one) = **20 scenarios**.
- Ranks are competition ranks (ties share the rank). The published rank is the equal/arithmetic one, **shown with its range**
  across the 20 scenarios ("between 4th and 7th"), never as a falsely precise single rank.
- **Internal consistency:** Cronbach's alpha per pillar over the jurisdictions with every indicator of that pillar recorded
  (not computed with fewer than 3 such jurisdictions, or when the totals do not vary); 0.7 or more reads "hang together
  well", 0.5–0.7 "moderately", below 0.5 "weakly". Reported, not used to drop indicators in the pilot.

## 7. Editions, versions and changes over time
- One dated edition per month (`aai_editions`), versioned; a published edition is never changed (database trigger).
  A correction or a rejected record changes the **next** edition, and its "what changed and why" lists the records that
  moved each value.
- Published scores go into `ts_points` (series `accountability-index`, measures `score` and `pillar_<id>`, breakdown
  jurisdiction), so every jurisdiction gets an index time series. "When it happened" and "what our record shows" follow the
  Phase 4 rules: the series shows what our published records showed at each edition.

## 8. Corrections, right of reply, firewall
- "Challenge a score": a contact form topic, logged in admin (Research → Index). An accepted challenge is corrected in the
  records and logged publicly with its date.
- **Firewall:** Advisory never advises any government on its own score.

## 9. Indicators and coding rules

### Pillar 1. Rules

Measures: Binding rules on transparency, human oversight, the right to contest, prohibited uses and impact assessment. Coded from: AI Law & Standards (article-by-article view: AI Law Provision Matrix); Governance Implementation (de jure, confirmed).

| Id | Indicator | Question | Coding rule | Source database | Not recorded | Sources (switch that must be on) |
|---|---|---|---|---|---|---|
| R1 | Transparency towards people affected | Does binding law require that people are told when AI is used on them? | Highest level among the published Provision Matrix cells "transparency towards users" of the jurisdiction's coded laws in force (present 1, partly 0.5); otherwise a confirmed Governance Implementation value of GOV-PST-01 (yes 1, no 0). An EU regulation counts for every EU member state (via EU law); a US state law counts for its state, not for the United States, and a US local law (such as a New York City law) counts for no unit. A provision missing from one coded law is not recorded (other laws may not be coded yet). | AI Law & Standards (AI Law Provision Matrix); Governance Implementation | Not recorded when no published record of the sources gives a level, including where a search found no evidence. Not recorded is never counted as 0: it lowers coverage, not the score. | AI Law Provision Matrix, transparency towards users (published cells of laws in force: present 1, partly 0.5; EU regulations also for each member state, via EU law) (its public switch on); Governance Implementation GOV-PST-01 "Duty for public bodies to disclose their use of algorithmic or AI systems" (confirmed; yes 1, an official source stating no 0; no evidence found: not recorded) (dataset `governance-implementation` public) |
| R2 | Human oversight | Does binding law require human oversight of AI systems? | Highest level among the published Provision Matrix cells "human oversight" of the coded laws in force; otherwise GOV-OVR-01 (yes 1, no 0). An EU regulation counts for every EU member state (via EU law); a US state law counts for its state, not for the United States, and a US local law (such as a New York City law) counts for no unit. A provision missing from one coded law is not recorded (other laws may not be coded yet). | AI Law & Standards (AI Law Provision Matrix); Governance Implementation | Not recorded when no published record of the sources gives a level, including where a search found no evidence. Not recorded is never counted as 0: it lowers coverage, not the score. | AI Law Provision Matrix, human oversight (published cells of laws in force: present 1, partly 0.5; EU regulations also for each member state, via EU law) (its public switch on); Governance Implementation GOV-OVR-01 "Human oversight required for high-risk or automated decisions" (confirmed; yes 1, an official source stating no 0; no evidence found: not recorded) (dataset `governance-implementation` public) |
| R3 | Right to explanation or to contest | Does binding law give people a right to an explanation, to contest, or to redress? | Highest level among the published Provision Matrix cells "right to explanation", "complaint mechanism" and "redress" of the coded laws in force; otherwise GOV-CMP-01 (yes 1, no 0). An EU regulation counts for every EU member state (via EU law); a US state law counts for its state, not for the United States, and a US local law (such as a New York City law) counts for no unit. A provision missing from one coded law is not recorded (other laws may not be coded yet). | AI Law & Standards (AI Law Provision Matrix); Governance Implementation | Not recorded when no published record of the sources gives a level, including where a search found no evidence. Not recorded is never counted as 0: it lowers coverage, not the score. | AI Law Provision Matrix, right to explanation, complaint mechanism, redress (published cells of laws in force: present 1, partly 0.5; EU regulations also for each member state, via EU law) (its public switch on); Governance Implementation GOV-CMP-01 "Right to explanation, human review or to contest an automated decision in law" (confirmed; yes 1, an official source stating no 0; no evidence found: not recorded) (dataset `governance-implementation` public) |
| R4 | Prohibited uses | Does binding law prohibit some uses of AI? | Highest level among the published Provision Matrix cells "prohibited practices" of the coded laws in force; otherwise GOV-OVR-03 (yes 1, no 0). An EU regulation counts for every EU member state (via EU law); a US state law counts for its state, not for the United States, and a US local law (such as a New York City law) counts for no unit. A provision missing from one coded law is not recorded (other laws may not be coded yet). | AI Law & Standards (AI Law Provision Matrix); Governance Implementation | Not recorded when no published record of the sources gives a level, including where a search found no evidence. Not recorded is never counted as 0: it lowers coverage, not the score. | AI Law Provision Matrix, prohibited practices (published cells of laws in force: present 1, partly 0.5; EU regulations also for each member state, via EU law) (its public switch on); Governance Implementation GOV-OVR-03 "Prohibited AI practices defined in law" (confirmed; yes 1, an official source stating no 0; no evidence found: not recorded) (dataset `governance-implementation` public) |
| R5 | Impact assessment required | Does binding law require an impact assessment before AI is used? | Highest level among the published Provision Matrix cells "impact assessment" of the coded laws in force; otherwise GOV-IAS-01 (yes 1, no 0). An EU regulation counts for every EU member state (via EU law); a US state law counts for its state, not for the United States, and a US local law (such as a New York City law) counts for no unit. A provision missing from one coded law is not recorded (other laws may not be coded yet). | AI Law & Standards (AI Law Provision Matrix); Governance Implementation | Not recorded when no published record of the sources gives a level, including where a search found no evidence. Not recorded is never counted as 0: it lowers coverage, not the score. | AI Law Provision Matrix, impact assessment (published cells of laws in force: present 1, partly 0.5; EU regulations also for each member state, via EU law) (its public switch on); Governance Implementation GOV-IAS-01 "Required impact assessment of algorithmic or AI systems used by public bodies" (confirmed; yes 1, an official source stating no 0; no evidence found: not recorded) (dataset `governance-implementation` public) |

### Pillar 2. Rules in practice

Measures: Regulator designated; deadlines met; guidance issued; duties on the state fulfilled. Coded from: Rules in Practice Tracker (duties on the state, standards implementation); Governance Implementation (confirmed).

| Id | Indicator | Question | Coding rule | Source database | Not recorded | Sources (switch that must be on) |
|---|---|---|---|---|---|---|
| P1 | Regulator designated | Has the body the law requires been designated? | For published "authority designation" duties whose deadline has passed: delivered (on time, late, or as reported by the European Commission) 1, partly 0.5, no official notice found 0; the highest over the unit's duties. Otherwise GOV-INS-01 (yes 1, no 0). | Rules in Practice Tracker (duties on the state); Governance Implementation | Not recorded when no published record of the sources gives a level, including where a search found no evidence. Not recorded is never counted as 0: it lowers coverage, not the score. Duties not yet due and duties not yet assessed are not counted. | Duties on the state: authority designation, due and assessed (its public switch on); Governance Implementation GOV-INS-01 "Competent authority for AI designated in law" (confirmed; yes 1, an official source stating no 0; no evidence found: not recorded) (dataset `governance-implementation` public) |
| P2 | Deadlines met | Of the duties on the state that are due, what share was delivered on time? | Share of the unit's published, due and assessed duties delivered on time ("done"); delivered late, partly (with a recorded delivery date) or no official notice found count 0; "as reported by the European Commission" and "partly" without a delivery date are left out (their timing is not stated). Needs at least 3 such duties; fewer: not recorded. | Rules in Practice Tracker (duties on the state) | Not recorded when no published record of the sources gives a level, including where a search found no evidence. Not recorded is never counted as 0: it lowers coverage, not the score. A unit with no due, assessed duty is not recorded. | Duties on the state: share delivered on time (its public switch on) |
| P3 | Guidance issued | Has the guidance or implementing rules the law requires been issued? | For published "guidance" and "implementing rules" duties that are due: delivered 1, partly 0.5, no official notice found 0; the highest over the unit's duties. | Rules in Practice Tracker (duties on the state) | Not recorded when no published record of the sources gives a level, including where a search found no evidence. Not recorded is never counted as 0: it lowers coverage, not the score. | Duties on the state: guidance and implementing rules, due and assessed (its public switch on) |
| P4 | Duties on the state fulfilled | Of all duties on the state that are due, how much has been delivered? | Average over the unit's published, due and assessed duties: delivered (on time, late, or as reported by the European Commission) 1, partly 0.5, no official notice found 0. Needs at least 3 such duties; fewer: not recorded. | Rules in Practice Tracker (duties on the state) | Not recorded when no published record of the sources gives a level, including where a search found no evidence. Not recorded is never counted as 0: it lowers coverage, not the score. | Duties on the state: share delivered (its public switch on) |
| P5 | Technical standard referenced | Is a technical standard for AI referenced in law or an official act? | A published Standards Implementation record with an official reference and a kind of recognition 1; otherwise GOV-STD-01 (yes 1; an official source stating no 0). | Rules in Practice Tracker (standards implementation); Governance Implementation | Not recorded when no published record of the sources gives a level, including where a search found no evidence. Not recorded is never counted as 0: it lowers coverage, not the score. | Standards implementation: standard referenced in law or an official act (dataset `standards-implementation` public); Governance Implementation GOV-STD-01 "Technical standard for AI referenced in law or an official act" (confirmed; yes 1, an official source stating no 0; no evidence found: not recorded) (dataset `governance-implementation` public) |

### Pillar 3. Visible systems

Measures: Official algorithm register exists and is populated; impact assessments published; AI procurement findable. Coded from: Global Algorithm Register; Impact Assessment Registry; Procurement; Governance Implementation (confirmed).

| Id | Indicator | Question | Coding rule | Source database | Not recorded | Sources (switch that must be on) |
|---|---|---|---|---|---|---|
| V1 | Official algorithm register exists and is populated | Can the public look up which AI and algorithmic systems public bodies use? | An official register at national or Union level 1, whether or not the Global Algorithm Register holds its entries yet (linked to the register); regional or local registers only 0.5 (registers of US states and cities do not count for the United States). Otherwise GOV-REG-01 (yes 1, no 0). aipolicy's own search that found no register is not recorded. | Global Algorithm Register; Governance Implementation | Not recorded when no published record of the sources gives a level, including where a search found no evidence. Not recorded is never counted as 0: it lowers coverage, not the score. | Global Algorithm Register: official registers held; Global Algorithm Register coverage list: official national register found (with its address); Governance Implementation GOV-REG-01 "Official public register of algorithmic or AI systems at national or Union level" (confirmed; yes 1, an official source stating no 0; no evidence found: not recorded) (dataset `governance-implementation` public) |
| V2 | Register entries say whether an impact assessment was made | Do the register entries tell the public whether the system was assessed? | Share of the jurisdiction's held official-register entries whose impact-assessment field is stated (not "not stated"), only for registers that publish an impact-assessment field (for the United States, federal registers only). Where no such register is held, the indicator does not apply and is not recorded. | Global Algorithm Register | Not recorded when no published record of the sources gives a level, including where a search found no evidence. Not recorded is never counted as 0: it lowers coverage, not the score. | Global Algorithm Register: share of entries stating an impact assessment |
| V3 | Impact assessments published | Has at least one completed AI impact assessment been published? | A published Impact Assessment Registry record of a completed assessment whose document or summary is published 1; otherwise GOV-IAS-03 (yes 1). | Impact Assessment Registry (Global Algorithm Register); Governance Implementation | Not recorded when no published record of the sources gives a level, including where a search found no evidence. Not recorded is never counted as 0: it lowers coverage, not the score. | Impact Assessment Registry: completed assessment published (dataset `impact-assessments` public); Governance Implementation GOV-IAS-03 "Completed impact assessment published" (confirmed; yes 1, an official source stating no 0; no evidence found: not recorded) (dataset `governance-implementation` public) |
| V4 | AI procurement findable | Can the public find what AI public bodies buy? | A published procurement record of an AI contract award or tender, linked to its official notice, 1; otherwise GOV-PRC-02 (yes 1, an official source stating no 0). | Public AI Procurement Database; Governance Implementation | Not recorded when no published record of the sources gives a level, including where a search found no evidence. Not recorded is never counted as 0: it lowers coverage, not the score. | Public AI Procurement Database: published contract or tender (dataset `public-procurement` public); Governance Implementation GOV-PRC-02 "Award of an AI-related public contract published" (confirmed; yes 1, an official source stating no 0; no evidence found: not recorded) (dataset `governance-implementation` public) |
| V5 | Public bodies publish statements on their AI use | Do public bodies tell the public how they use AI? | GOV-PST-02: yes 1, an official source stating no 0. | Governance Implementation | Not recorded when no published record of the sources gives a level, including where a search found no evidence. Not recorded is never counted as 0: it lowers coverage, not the score. | Governance Implementation GOV-PST-02 "Public bodies publish statements on their AI use" (confirmed; yes 1, an official source stating no 0; no evidence found: not recorded) (dataset `governance-implementation` public) |

### Pillar 4. Tested systems

Measures: Independent evaluations or audits published. Coded from: AI Evaluation & Audit Database; Governance Implementation (confirmed).

| Id | Indicator | Question | Coding rule | Source database | Not recorded | Sources (switch that must be on) |
|---|---|---|---|---|---|---|
| T1 | Independent evaluation or audit published | Has an independent evaluation or audit of an AI system been published? | A published Evaluation & Audit record whose source states the evaluator is independent 1; otherwise GOV-IND-02 (yes 1, an official source stating no 0). | AI Evaluation & Audit Database; Governance Implementation | Not recorded when no published record of the sources gives a level, including where a search found no evidence. Not recorded is never counted as 0: it lowers coverage, not the score. | Evaluation & Audit: independent evaluation published (dataset `evaluations` public); Governance Implementation GOV-IND-02 "Audit or review of public-sector AI published by an independent body" (confirmed; yes 1, an official source stating no 0; no evidence found: not recorded) (dataset `governance-implementation` public) |
| T2 | A public-sector system evaluated | Has an evaluation or audit of an AI system used by a public body been published? | A published Evaluation & Audit record of a public-sector algorithm 1. (GOV-IND-02 counts for T1 only: one fact, one indicator.) | AI Evaluation & Audit Database | Not recorded when no published record of the sources gives a level, including where a search found no evidence. Not recorded is never counted as 0: it lowers coverage, not the score. | Evaluation & Audit: public-sector system evaluated (dataset `evaluations` public) |
| T3 | Public body for AI testing | Is there a public institute for AI safety, testing or evaluation? | GOV-RES-02: yes 1, no 0. | Governance Implementation | Not recorded when no published record of the sources gives a level, including where a search found no evidence. Not recorded is never counted as 0: it lowers coverage, not the score. | Governance Implementation GOV-RES-02 "Public institute for AI safety, testing or evaluation" (confirmed; yes 1, an official source stating no 0; no evidence found: not recorded) (dataset `governance-implementation` public) |
| T4 | Independent oversight of public-sector AI | Does an independent body have a mandate over how public bodies use AI? | GOV-IND-01: yes 1, no 0. | Governance Implementation | Not recorded when no published record of the sources gives a level, including where a search found no evidence. Not recorded is never counted as 0: it lowers coverage, not the score. | Governance Implementation GOV-IND-01 "Independent body with a mandate over public-sector AI use" (confirmed; yes 1, an official source stating no 0; no evidence found: not recorded) (dataset `governance-implementation` public) |

### Pillar 5. Enforcement

Measures: At least one regulator or court decision on AI; decisions published. Coded from: AI Enforcement & Litigation Tracker; AI Law Provision Matrix; Governance Implementation (confirmed).

| Id | Indicator | Question | Coding rule | Source database | Not recorded | Sources (switch that must be on) |
|---|---|---|---|---|---|---|
| E1 | Regulator decision on AI | Has a regulator decided at least one case concerning AI? | A published Enforcement record of a regulatory action with a decision date and a final decision, a settlement or a decision under appeal 1; otherwise GOV-ENF-02 (yes 1). | AI Enforcement & Litigation Tracker; Governance Implementation | Not recorded when no published record of the sources gives a level, including where a search found no evidence. Not recorded is never counted as 0: it lowers coverage, not the score. | Enforcement: regulatory decision (dataset `enforcement` public); Governance Implementation GOV-ENF-02 "Final decision by a regulator or court concerning an AI system published" (confirmed; yes 1, an official source stating no 0; no evidence found: not recorded) (dataset `governance-implementation` public) |
| E2 | Court decision on AI | Has a court decided at least one case concerning AI? | A published Enforcement record of litigation with a decision date and a final decision, a settlement or a decision under appeal 1. | AI Enforcement & Litigation Tracker | Not recorded when no published record of the sources gives a level, including where a search found no evidence. Not recorded is never counted as 0: it lowers coverage, not the score. | Enforcement: court decision (dataset `enforcement` public) |
| E3 | Decisions published in full | Are the decisions published with their official text? | Share of the unit's published, decided Enforcement records that link the official decision text (a press release or a third-party copy is not the official text). Needs at least 3 decided records; fewer: not recorded. | AI Enforcement & Litigation Tracker | Not recorded when no published record of the sources gives a level, including where a search found no evidence. Not recorded is never counted as 0: it lowers coverage, not the score. | Enforcement: share of decisions with the official decision text (dataset `enforcement` public) |
| E4 | Power to sanction | Can breaches of AI rules be sanctioned? | Highest level among the published Provision Matrix cells "penalties" of the coded laws in force; otherwise GOV-ENF-01 (yes 1, no 0). An EU regulation counts for every EU member state (via EU law); a US state law counts for its state, not for the United States, and a US local law (such as a New York City law) counts for no unit. A provision missing from one coded law is not recorded (other laws may not be coded yet). | AI Law Provision Matrix; Governance Implementation | Not recorded when no published record of the sources gives a level, including where a search found no evidence. Not recorded is never counted as 0: it lowers coverage, not the score. | AI Law Provision Matrix, penalties (published cells of laws in force: present 1, partly 0.5; EU regulations also for each member state, via EU law) (its public switch on); Governance Implementation GOV-ENF-01 "Power to sanction breaches of AI rules" (confirmed; yes 1, an official source stating no 0; no evidence found: not recorded) (dataset `governance-implementation` public) |
| E5 | Sanction imposed | Has a sanction been imposed in a case concerning AI? | A published Enforcement record with a final decision and a sanction other than "none" 1; otherwise GOV-ENF-03 (a stated number above 0: 1; 0 stated: 0). | AI Enforcement & Litigation Tracker; Governance Implementation | Not recorded when no published record of the sources gives a level, including where a search found no evidence. Not recorded is never counted as 0: it lowers coverage, not the score. | Enforcement: sanction imposed (dataset `enforcement` public); Governance Implementation GOV-ENF-03 "Sanctions imposed under AI-specific law (as stated)" (confirmed; yes 1, an official source stating no 0; no evidence found: not recorded) (dataset `governance-implementation` public) |

### Pillar 6. Redress

Measures: A working complaint route for automated decisions; remedies documented. Coded from: Where to turn; AI Remedy Database (Accountability & Remedy); Governance Implementation (confirmed).

| Id | Indicator | Question | Coding rule | Source database | Not recorded | Sources (switch that must be on) |
|---|---|---|---|---|---|---|
| D1 | Complaint route documented | Is there an official complaint route that covers automated decisions? | A published Where to turn route 1; otherwise GOV-CMP-02 (yes 1, an official source stating no 0). (Remedy records count for D2 only: one fact, one indicator.) | Where to turn; Governance Implementation | Not recorded when no published record of the sources gives a level, including where a search found no evidence. Not recorded is never counted as 0: it lowers coverage, not the score. | Where to turn: published route (dataset `where-to-turn` public); Governance Implementation GOV-CMP-02 "Complaint route documented by an official body" (confirmed; yes 1, an official source stating no 0; no evidence found: not recorded) (dataset `governance-implementation` public) |
| D2 | Route working in practice | Is a route for challenging automated decisions known to work? | A published Remedy record whose practical status is "observed in use" 1, "documented procedure" 0.5, "reported unavailable" 0; the highest over the unit's records. | AI Remedy Database | Not recorded when no published record of the sources gives a level, including where a search found no evidence. Not recorded is never counted as 0: it lowers coverage, not the score. | Remedy: practical status (dataset `accountability` public) |
| D4 | Complaints reported | Does a competent body report complaints about AI or automated decisions? | GOV-CMP-03: a stated number above 0: 1; 0 stated: 0. | Governance Implementation | Not recorded when no published record of the sources gives a level, including where a search found no evidence. Not recorded is never counted as 0: it lowers coverage, not the score. | Governance Implementation GOV-CMP-03 "Complaints about AI or automated decisions reported by a competent body" (confirmed; yes 1, an official source stating no 0; no evidence found: not recorded) (dataset `governance-implementation` public) |
| D5 | Data protection authority with powers over automated decisions | Is there an authority that can act on automated decisions about people? | GOV-IND-03: yes 1, no 0. | Governance Implementation | Not recorded when no published record of the sources gives a level, including where a search found no evidence. Not recorded is never counted as 0: it lowers coverage, not the score. | Governance Implementation GOV-IND-03 "Data protection authority with powers over automated decisions" (confirmed; yes 1, an official source stating no 0; no evidence found: not recorded) (dataset `governance-implementation` public) |
