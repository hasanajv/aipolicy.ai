# "Who is affected" crosswalk: groups and sectors across aipolicy datasets

**DRAFT proposal, 1 December 2026.** Prepared for the lead engineer and the owner. Nothing in the repo or the databases was changed. Machine-readable version: `crosswalk.json` (same content, with every case id and rule).

## In plain words

- **Sectors are almost ready.** Three datasets hold real sector values today: the Incident Map (15 codes), the Algorithm Register (20 codes) and Law & Standards (17 codes, on 70 of 366 records). The hub already publishes a table of correspondences (`modules/intelligence/sectors.ts`). This proposal keeps it and changes four things (section 2). The observatories on the shared scaffold define a sector list, but **no record carries a sector yet** (impact assessments 0 of 273, evaluations 0 of 16, standards 0 of 41, accountability 33 of 33 "not stated").
- **Groups are not ready.** Only one dataset stores affected groups: the Incident Map, as **free text** (239 different wordings on 185 cases). Impact assessments and evaluations have the fields, but they are empty (0 of 273; 0 of 16). The Algorithm Register and the Enforcement tracker have no group field. The Provision Matrix has none either; groups appear only inside the text of cells.
- **What can be mapped safely today.** Of the 239 Incident Map wordings, 173 map clearly to one or more of 19 proposed group codes by written keyword rules; **66 need a person**. Almost every source sector code maps exactly, as an equivalent or as a clear sub-part; the exceptions are listed.
- **Enforcement has no sector and no group.** A lens can reach enforcement actions only through links (respondent, AI system, legal basis), which is roadmap workstream A.

## 1. Inventory: what is actually stored

Read on 1 December 2026 from a private, read-only copy of the scratch build database (`scratchpad/obs-sg/pg`; the copy was deleted) and from the vocabularies in the code. It is not the production database: counts may differ after integration.

| Dataset | Field | Kind | Stored today | Note |
|---|---|---|---|---|
| AI Incident Map | `affected_groups` | free text list (no vocabulary) | 239 distinct values on 185 cases (183 published); 234 values are used once |  |
| AI Incident Map | `protected_grounds` | controlled, 10 codes | none_stated 98, age 31, race_or_ethnicity 28, sex_or_gender 22, socioeconomic_status 21, nationality_or_migration_status 16, disability 15, other 7, religion 3 |  |
| AI Incident Map | `harm_types` | controlled, 10 codes | privacy_or_data_protection_violation 94, discrimination 45, denial_of_due_process 41, wrongful_denial_of_benefit_or_service 35, financial_loss_or_wrongful_debt 27, psychological_harm 22, loss_of_employment_or_opportunity 20, reputational_harm 19, wrongful_arrest_or_detention 15, physical_harm_or_death 13 | A vocabulary of harms, not of groups or sectors. Kept as it is; shown beside the lens, never mapped into it. |
| AI Incident Map | `sector` | controlled, 15 codes | consumer_and_platforms 39, policing_and_security 31, social_benefits 24, education 16, employment 15, finance_credit_insurance 11, health 10, transport_and_mobility 10, migration_and_borders 6, justice_and_courts 6, public_services 5, media_and_information 4, housing_and_planning 3, tax_and_revenue 3, other 2 |  |
| AI Incident Map | `people_affected` | free text (how many people) | 94 distinct values, 83 cases empty | Scale, not a group. |
| Impact Assessment Registry | `affected_groups_status / _text / _source` | quoted free text or "not stated" | 0 of 273 records carry a value (collectors never fill it; a person quotes the document) |  |
| Impact Assessment Registry | `consultation_status / _text` | quoted free text | 0 of 273 |  |
| Impact Assessment Registry | `sector` | controlled, 16 codes | 0 of 273 |  |
| Algorithm Register | `policy_area (the register's "domain")` | controlled, 20 codes, with basis | internal_administration 2155, not_coded 1404, health 867, statistics_and_research 836, policing_and_security 788, environment_and_energy 579, public_services_and_customer_contact 468, transport_and_mobility 457, education 419, social_benefits 394, economy_and_business 345, justice_and_courts 271, housing_and_planning 256, tax_and_revenue 256, culture_and_archives 118, employment 94, agriculture_and_food 45, migration_and_borders 44, defence 25 |  |
| Algorithm Register | `src_category` | source registers' own category strings | 648 distinct strings |  |
| Algorithm Register | `(affected groups)` | no field | none |  |
| Enforcement & Litigation Tracker | `(sector, affected groups)` | no field | none: 133 actions (75 published) have no sector and no group field. A sector can only come through links (respondent, AI system, legal framework). |  |
| Law & Standards (hub sector profiles) | `sectors` | controlled, 17 codes (intel_sectors) | public_administration 21, elections 19, defence 12, healthcare 8, employment 6, education 5, finance 4, energy_climate 4 | 70 of 366 records carry a sector. |
| Hub sector profiles | `crosswalk in modules/intelligence/sectors.ts` | 22 profile sectors | the existing, published table of correspondences; this proposal starts from it |  |
| Evaluations & Audits | `groups_text, population_text, sector` | quoted free text; sector controlled (17 codes) | 0 of 16 records carry any of them |  |
| Standards implementation | `sector` | controlled, 17 codes | 0 of 41 |  |
| Accountability & remedies | `sector_scope, sectors` | controlled, 14 codes | 33 records, all "sectors not stated" |  |
| Bias Registry (reports) | `sector, bias_basis, age_band, gender` | controlled (form instrument v3.0.0) | 0 reports |  |
| Socioeconomic evidence studies | `sectors` | free text list ("as stated") | 0 rows in this database |  |
| Research publications | `topics` | controlled, 49 topic codes | topics such as education (30), employment (6), public_services (11), welfare_state (14) | Topics of research, not sectors of use. Not mapped; a person decides whether the Evidence strand of the lens uses them. |
| AI Law Provision Matrix | `(no group or sector field)` | text of cells | 36 areas named in high_risk_categories cells; 48 cells whose text names a group |  |

## 2. Proposed controlled vocabulary: sectors

One list of 20 sectors. It is the hub's existing list with four changes: (1) "finance" and "insurance" become one code, because the Incident Map stores them together; (2) "housing", "tax" and "transport" take the wider names two databases already use; (3) "data protection and privacy" and "consumer protection" are treated as fields of law, not sectors, until a person decides; (4) each sector says which of the owner's eight industries it belongs to.

| Code | Label | Owner's lens | Note |
|---|---|---|---|
| `health` | Health | health |  |
| `finance_insurance` | Financial services, credit and insurance | finance | Merges the hub's current "finance" and "insurance": the Incident Map stores them as one code and no observatory record carries a sector yet. Needs the lead's decision (it changes modules/intelligence/sectors.ts). |
| `employment` | Employment | employment |  |
| `education` | Education | education |  |
| `welfare` | Welfare and social protection | public services |  |
| `tax` | Tax, revenue and customs | public services | Whether tax belongs in the "public services" lens is for the owner. |
| `housing_planning` | Housing and planning | public services | Named as the Incident Map and the Algorithm Register name it, so both map exactly. Whether housing belongs in the "public services" lens is for the owner. |
| `public_administration` | Public administration and services | public services | The Algorithm Register's "internal administration" (back-office systems) maps here but should not be counted in a lens about people affected by public services without a person's decision. |
| `policing_justice` | Policing and justice | policing and justice |  |
| `migration` | Migration and borders | migration |  |
| `media` | Media and information | media |  |
| `consumer_platforms` | Consumer services and online platforms | — | Whether this joins the "media" lens is for the owner. |
| `transport` | Transport and mobility | — |  |
| `defence` | Defence | — |  |
| `research` | Research and statistics | — |  |
| `elections` | Elections and democracy | — |  |
| `environment_energy` | Environment and energy | — |  |
| `agriculture` | Agriculture and food | — |  |
| `economy` | Economy and business | — |  |
| `culture` | Culture and archives | — |  |

Values that name no sector (other, not stated, not coded, general-purpose, cross-sector) are counted under no sector, as the hub does today.

## 3. Sector mapping tables

Relation: **exact** (same concept), **equivalent** (clearly the same under another name), **narrower (clear)** (the source code falls wholly inside the target), **for a person** (ambiguous: not mapped).

### incident-map.sector

im_cases.sector (api/src/incidents/constants.ts SECTORS). Stored: 185 cases (183 published).

| Source code | Records | Proposed sector | Relation | Note |
|---|---|---|---|---|
| `social_benefits` | 24 | `welfare` Welfare and social protection | equivalent |  |
| `employment` | 15 | `employment` Employment | exact |  |
| `tax_and_revenue` | 3 | `tax` Tax, revenue and customs | equivalent |  |
| `policing_and_security` | 31 | `policing_justice` Policing and justice | narrower (clear) |  |
| `justice_and_courts` | 6 | `policing_justice` Policing and justice | narrower (clear) |  |
| `migration_and_borders` | 6 | `migration` Migration and borders | exact |  |
| `health` | 10 | `health` Health | exact |  |
| `education` | 16 | `education` Education | exact |  |
| `transport_and_mobility` | 10 | `transport` Transport and mobility | exact |  |
| `housing_and_planning` | 3 | `housing_planning` Housing and planning | exact |  |
| `finance_credit_insurance` | 11 | `finance_insurance` Financial services, credit and insurance | exact |  |
| `consumer_and_platforms` | 39 | `consumer_platforms` Consumer services and online platforms | exact |  |
| `media_and_information` | 4 | `media` Media and information | exact |  |
| `public_services` | 5 | `public_administration` Public administration and services | narrower (clear) |  |
| `other` | 2 | — | no sector |  |

### algorithm-register.policy_area

algo_systems.policy_area (api/src/algorithms/constants.ts POLICY_AREAS); basis in policy_area_basis. Stored: 9,821 systems; 6,487 stated by the source register, 1,930 by keyword rule, 1,404 not coded.

| Source code | Records | Proposed sector | Relation | Note |
|---|---|---|---|---|
| `social_benefits` | 394 | `welfare` Welfare and social protection | equivalent |  |
| `employment` | 94 | `employment` Employment | exact |  |
| `tax_and_revenue` | 256 | `tax` Tax, revenue and customs | equivalent |  |
| `policing_and_security` | 788 | `policing_justice` Policing and justice | narrower (clear) |  |
| `justice_and_courts` | 271 | `policing_justice` Policing and justice | narrower (clear) |  |
| `migration_and_borders` | 44 | `migration` Migration and borders | exact |  |
| `health` | 867 | `health` Health | exact |  |
| `education` | 419 | `education` Education | exact |  |
| `transport_and_mobility` | 457 | `transport` Transport and mobility | exact |  |
| `environment_and_energy` | 579 | `environment_energy` Environment and energy | exact |  |
| `housing_and_planning` | 256 | `housing_planning` Housing and planning | exact |  |
| `public_services_and_customer_contact` | 468 | `public_administration` Public administration and services | narrower (clear) |  |
| `internal_administration` | 2155 | `public_administration` Public administration and services | narrower (clear) | Clear as a sector. FLAG for the lens: back-office systems (2,155) affect staff, not the public; a person decides whether the "public services" lens counts them. |
| `defence` | 25 | `defence` Defence | exact |  |
| `agriculture_and_food` | 45 | `agriculture` Agriculture and food | exact |  |
| `economy_and_business` | 345 | `economy` Economy and business | exact |  |
| `culture_and_archives` | 118 | `culture` Culture and archives | exact |  |
| `statistics_and_research` | 836 | `research` Research and statistics | equivalent |  |
| `other` | 0 | — | no sector |  |
| `not_coded` | 1404 | — | no sector |  |

A sector from a keyword rule alone is not counted until a person confirms it (owner, 24 Nov 2026). src_category holds 648 distinct source-register category strings in several languages; they are the input of policy_area and are not mapped a second time.

### law-and-standards.sectors

intel_records.sectors (table intel_sectors, 17 codes). Stored: 366 records, 70 with at least one sector; 8 of the 17 codes are in use.

| Source code | Records | Proposed sector | Relation | Note |
|---|---|---|---|---|
| `public_administration` | 21 | `public_administration` Public administration and services | equivalent |  |
| `social_protection` | 0 | `welfare` Welfare and social protection | equivalent |  |
| `employment` | 6 | `employment` Employment | equivalent |  |
| `healthcare` | 8 | `health` Health | equivalent |  |
| `education` | 5 | `education` Education | exact |  |
| `finance` | 4 | `finance_insurance` Financial services, credit and insurance | narrower (clear) |  |
| `criminal_justice` | 0 | `policing_justice` Policing and justice | narrower (clear) |  |
| `policing` | 0 | `policing_justice` Policing and justice | narrower (clear) |  |
| `migration` | 0 | `migration` Migration and borders | equivalent |  |
| `defence` | 12 | `defence` Defence | equivalent |  |
| `agriculture` | 0 | `agriculture` Agriculture and food | equivalent |  |
| `energy_climate` | 4 | `environment_energy` Environment and energy | equivalent | Label is "Energy and climate"; the hub already counts it here. |
| `transport` | 0 | `transport` Transport and mobility | equivalent |  |
| `media` | 0 | `media` Media and information | exact |  |
| `elections` | 19 | `elections` Elections and democracy | exact |  |
| `consumer` | 0 | — | **for a person** | "Consumer protection" is a field of law, not an industry. The hub counts it under consumer services and online platforms today; a person should confirm. |
| `data_protection` | 0 | — | **for a person** | "Data protection and privacy" is a field of law, not a sector. Proposed: no sector; a person decides (the hub keeps it as its own sector today). |

### impact-assessments.sector

ia_assessments.sector (definition.ts SECTOR, 16 codes). Stored: 273 assessments (192 published); 0 carry a sector.

| Source code | Records | Proposed sector | Relation | Note |
|---|---|---|---|---|
| `health` | 0 | `health` Health | exact |  |
| `welfare` | 0 | `welfare` Welfare and social protection | equivalent |  |
| `employment` | 0 | `employment` Employment | exact |  |
| `education` | 0 | `education` Education | exact |  |
| `migration` | 0 | `migration` Migration and borders | exact |  |
| `policing_justice` | 0 | `policing_justice` Policing and justice | exact |  |
| `finance` | 0 | — | **for a person** | The label is "Public finance", which is not financial services. The hub counts it under "finance" today. Proposed: a person decides between public administration and tax; do not count under financial services. |
| `tax` | 0 | `tax` Tax, revenue and customs | equivalent |  |
| `insurance` | 0 | `finance_insurance` Financial services, credit and insurance | narrower (clear) |  |
| `housing` | 0 | `housing_planning` Housing and planning | narrower (clear) |  |
| `public_administration` | 0 | `public_administration` Public administration and services | equivalent |  |
| `transport` | 0 | `transport` Transport and mobility | equivalent |  |
| `defence` | 0 | `defence` Defence | exact |  |
| `research` | 0 | `research` Research and statistics | equivalent |  |
| `other` | 0 | — | no sector |  |
| `not_stated` | 0 | — | no sector |  |

### evaluations.sector

evo_evaluations.sector (definition.ts SECTOR, 17 codes). Stored: 16 evaluations; 0 carry a sector.

| Source code | Records | Proposed sector | Relation | Note |
|---|---|---|---|---|
| `health` | 0 | `health` Health | exact |  |
| `welfare` | 0 | `welfare` Welfare and social protection | equivalent |  |
| `employment` | 0 | `employment` Employment | exact |  |
| `education` | 0 | `education` Education | exact |  |
| `migration` | 0 | `migration` Migration and borders | exact |  |
| `policing_justice` | 0 | `policing_justice` Policing and justice | exact |  |
| `finance` | 0 | — | **for a person** | The label is "Public finance", which is not financial services. The hub counts it under "finance" today. Proposed: a person decides between public administration and tax; do not count under financial services. |
| `tax` | 0 | `tax` Tax, revenue and customs | equivalent |  |
| `insurance` | 0 | `finance_insurance` Financial services, credit and insurance | narrower (clear) |  |
| `housing` | 0 | `housing_planning` Housing and planning | narrower (clear) |  |
| `public_administration` | 0 | `public_administration` Public administration and services | equivalent |  |
| `transport` | 0 | `transport` Transport and mobility | equivalent |  |
| `defence` | 0 | `defence` Defence | exact |  |
| `research` | 0 | `research` Research and statistics | equivalent |  |
| `general_purpose` | 0 | — | no sector |  |
| `other` | 0 | — | no sector |  |
| `not_stated` | 0 | — | no sector |  |

### standards-implementation.sector

std_adoptions.sector (definition.ts SECTOR, 17 codes). Stored: 41 records; 0 carry a sector.

| Source code | Records | Proposed sector | Relation | Note |
|---|---|---|---|---|
| `health` | 0 | `health` Health | exact |  |
| `welfare` | 0 | `welfare` Welfare and social protection | equivalent |  |
| `employment` | 0 | `employment` Employment | exact |  |
| `education` | 0 | `education` Education | exact |  |
| `migration` | 0 | `migration` Migration and borders | exact |  |
| `policing_justice` | 0 | `policing_justice` Policing and justice | exact |  |
| `finance` | 0 | — | **for a person** | The label is "Public finance", which is not financial services. The hub counts it under "finance" today. Proposed: a person decides between public administration and tax; do not count under financial services. |
| `tax` | 0 | `tax` Tax, revenue and customs | equivalent |  |
| `insurance` | 0 | `finance_insurance` Financial services, credit and insurance | narrower (clear) |  |
| `housing` | 0 | `housing_planning` Housing and planning | narrower (clear) |  |
| `public_administration` | 0 | `public_administration` Public administration and services | equivalent |  |
| `transport` | 0 | `transport` Transport and mobility | equivalent |  |
| `defence` | 0 | `defence` Defence | exact |  |
| `research` | 0 | `research` Research and statistics | equivalent |  |
| `cross_sector` | 0 | — | no sector |  |
| `other` | 0 | — | no sector |  |
| `not_stated` | 0 | — | no sector |  |

### accountability.sectors

acc_mechanisms.sectors + sector_scope (definition.ts SECTOR, 14 codes). Stored: 33 mechanisms; sector_scope = "not_stated" for all 33, no sector listed.

| Source code | Records | Proposed sector | Relation | Note |
|---|---|---|---|---|
| `health` | 0 | `health` Health | exact |  |
| `welfare` | 0 | `welfare` Welfare and social protection | equivalent |  |
| `employment` | 0 | `employment` Employment | exact |  |
| `education` | 0 | `education` Education | exact |  |
| `migration` | 0 | `migration` Migration and borders | exact |  |
| `policing_justice` | 0 | `policing_justice` Policing and justice | exact |  |
| `finance` | 0 | `finance_insurance` Financial services, credit and insurance | narrower (clear) | Label here is "Finance and credit". |
| `tax` | 0 | `tax` Tax, revenue and customs | equivalent |  |
| `insurance` | 0 | `finance_insurance` Financial services, credit and insurance | narrower (clear) |  |
| `housing` | 0 | `housing_planning` Housing and planning | narrower (clear) |  |
| `public_administration` | 0 | `public_administration` Public administration and services | equivalent |  |
| `transport` | 0 | `transport` Transport and mobility | equivalent |  |
| `online_platforms` | 0 | `consumer_platforms` Consumer services and online platforms | narrower (clear) |  |
| `other` | 0 | — | no sector |  |

### bias-registry.sector

reports.sector (site/src/content/survey/report-instrument.json, version 3.0.0, 15 options). Stored: 0 reports stored.

| Source code | Records | Proposed sector | Relation | Note |
|---|---|---|---|---|
| `employment_recruitment` | 0 | `employment` Employment | narrower (clear) |  |
| `employment_management` | 0 | `employment` Employment | narrower (clear) |  |
| `credit` | 0 | `finance_insurance` Financial services, credit and insurance | narrower (clear) |  |
| `insurance` | 0 | `finance_insurance` Financial services, credit and insurance | narrower (clear) |  |
| `health` | 0 | `health` Health | equivalent |  |
| `justice` | 0 | `policing_justice` Policing and justice | narrower (clear) |  |
| `law_enforcement` | 0 | `policing_justice` Policing and justice | narrower (clear) |  |
| `migration_border` | 0 | `migration` Migration and borders | equivalent |  |
| `education` | 0 | `education` Education | equivalent |  |
| `housing` | 0 | `housing_planning` Housing and planning | narrower (clear) |  |
| `public_services` | 0 | — | **for a person** | Label is "Welfare / tax / public services": three target sectors (welfare, tax, public administration). Cannot be split without the report text. |
| `biometrics` | 0 | — | **for a person** | A technology, not a sector. Proposed: no sector; the Incident Map codes the same idea under system_type. |
| `advertising_moderation` | 0 | — | **for a person** | Could be consumer services and online platforms, or media. A person decides. |
| `generative_ai` | 0 | — | **for a person** | A technology, not a sector. Proposed: no sector. |
| `other` | 0 | — | no sector |  |

### Provision Matrix: areas named in "high-risk categories" cells

The Matrix has no sector field. These are the areas listed in the structured part of confirmed `high_risk_categories` cells. They can link a provision to a sector only after a person approves each link.

| Law | Article | Area as coded | Proposed sector | Relation | Note |
|---|---|---|---|---|---|
| EU AI Act | Article 6(1), (2); Annex III; Annex I | biometrics | — | **for a person** | A technology, not a sector. |
| EU AI Act | Article 6(1), (2); Annex III; Annex I | critical infrastructure | — | **for a person** | Spans energy, transport and other utilities. |
| EU AI Act | Article 6(1), (2); Annex III; Annex I | education and vocational training | `education` | equivalent |  |
| EU AI Act | Article 6(1), (2); Annex III; Annex I | employment and workers management | `employment` | equivalent |  |
| EU AI Act | Article 6(1), (2); Annex III; Annex I | essential private and public services | — | **for a person** | Spans welfare, financial services, health and public administration. |
| EU AI Act | Article 6(1), (2); Annex III; Annex I | law enforcement | `policing_justice` | narrower (clear) |  |
| EU AI Act | Article 6(1), (2); Annex III; Annex I | migration, asylum and border control | `migration` | equivalent |  |
| EU AI Act | Article 6(1), (2); Annex III; Annex I | administration of justice and democratic processes | — | **for a person** | Two targets: policing and justice, and elections and democracy. |
| Korea AI Basic Act | Article 2(4) | energy supply | `environment_energy` | narrower (clear) |  |
| Korea AI Basic Act | Article 2(4) | drinking water production | — | **for a person** | Water supply has no target code (utilities). |
| Korea AI Basic Act | Article 2(4) | health care provision and systems | `health` | equivalent |  |
| Korea AI Basic Act | Article 2(4) | medical devices and digital medical devices | `health` | narrower (clear) |  |
| Korea AI Basic Act | Article 2(4) | nuclear materials and facilities | — | **for a person** | Energy or security; no clear target. |
| Korea AI Basic Act | Article 2(4) | biometric analysis for criminal investigation or arrest | `policing_justice` | narrower (clear) |  |
| Korea AI Basic Act | Article 2(4) | judgements or evaluations with a significant effect on individual rights and duties, such as hiring and loan screening | — | **for a person** | Names two sectors as examples (employment, credit) of a wider class. |
| Korea AI Basic Act | Article 2(4) | operation of transport means, facilities and systems | `transport` | equivalent |  |
| Korea AI Basic Act | Article 2(4) | decisions of public bodies affecting the public (eligibility for public services, charges) | `public_administration` | equivalent |  |
| Korea AI Basic Act | Article 2(4) | student evaluation in early childhood, primary and secondary education | `education` | narrower (clear) |  |
| Korea AI Basic Act | Article 2(4) | other areas set by Presidential Decree | — | no sector |  |
| Colorado SB 26-189 | C.R.S. § 6-1-1701(3)(a), (5), (6) | education | `education` | exact |  |
| Colorado SB 26-189 | C.R.S. § 6-1-1701(3)(a), (5), (6) | employment | `employment` | exact |  |
| Colorado SB 26-189 | C.R.S. § 6-1-1701(3)(a), (5), (6) | residential real estate | `housing_planning` | narrower (clear) |  |
| Colorado SB 26-189 | C.R.S. § 6-1-1701(3)(a), (5), (6) | financial or lending services | `finance_insurance` | narrower (clear) |  |
| Colorado SB 26-189 | C.R.S. § 6-1-1701(3)(a), (5), (6) | insurance | `finance_insurance` | narrower (clear) |  |
| Colorado SB 26-189 | C.R.S. § 6-1-1701(3)(a), (5), (6) | health-care services | `health` | equivalent |  |
| Colorado SB 26-189 | C.R.S. § 6-1-1701(3)(a), (5), (6) | essential government services and public benefits | — | **for a person** | Two targets: public administration and welfare. |
| Utah AI Policy Act | Utah Code § 13-77-101(5) | collection of health, financial or biometric data | — | **for a person** | A kind of data, not a sector. |
| Utah AI Policy Act | Utah Code § 13-77-101(5) | financial advice or services | `finance_insurance` | narrower (clear) |  |
| Utah AI Policy Act | Utah Code § 13-77-101(5) | legal advice or services | — | **for a person** | Legal services have no target code. |
| Utah AI Policy Act | Utah Code § 13-77-101(5) | medical advice or services | `health` | narrower (clear) |  |
| Utah AI Policy Act | Utah Code § 13-77-101(5) | mental health advice or services | `health` | narrower (clear) |  |
| California CCPA regulations (ADMT, risk assessments, cybersecurity audits) | Cal. Code Regs. tit. 11, § 7001(ddd); § 7200(a) | financial or lending services | `finance_insurance` | narrower (clear) |  |
| California CCPA regulations (ADMT, risk assessments, cybersecurity audits) | Cal. Code Regs. tit. 11, § 7001(ddd); § 7200(a) | housing | `housing_planning` | narrower (clear) |  |
| California CCPA regulations (ADMT, risk assessments, cybersecurity audits) | Cal. Code Regs. tit. 11, § 7001(ddd); § 7200(a) | education enrollment or opportunities | `education` | narrower (clear) |  |
| California CCPA regulations (ADMT, risk assessments, cybersecurity audits) | Cal. Code Regs. tit. 11, § 7001(ddd); § 7200(a) | employment or independent contracting opportunities or compensation | `employment` | equivalent |  |
| California CCPA regulations (ADMT, risk assessments, cybersecurity audits) | Cal. Code Regs. tit. 11, § 7001(ddd); § 7200(a) | healthcare services | `health` | equivalent |  |

### Not mapped

- **Enforcement & Litigation Tracker:** no sector field.
- **Research publications `topics`:** topics of research (education, employment, public_services, welfare_state and others), not sectors of use. A person decides whether the Evidence strand uses them.
- **Socioeconomic evidence studies `sectors`:** free text "as stated"; no rows in this database.
- **Algorithm Register `src_category`:** 648 source strings; already the input of `policy_area`.

## 4. Proposed controlled vocabulary: groups

19 codes. Nine are the owner's list; the others are groups the stored data names often and that would otherwise be lost or forced into a wrong code. A record can carry several groups. A group is recorded only when the source states it.

| Code | Label | In the owner's list | Definition | Incident Map cases (clear mappings only) |
|---|---|---|---|---|
| `children` | Children and young people under 18 | yes | People the source calls children, minors, teenagers, juveniles or girls/boys. Not "students" unless the source also says they are minors. | 16 |
| `students` | Students and learners | yes | People in education or applying to it: school pupils, university and vocational students, exam candidates. | 14 |
| `workers` | Workers | yes | Employees, platform workers, drivers and couriers working for a company, teachers and staff, as workers. | 18 |
| `jobseekers` | Job applicants and jobseekers | added | People applying for work or registered as unemployed. Kept apart from workers: they have no employer yet. | 7 |
| `migrants` | Migrants, refugees and non-citizens | yes | Migrants, asylum seekers, refugees, visa applicants and holders, people described as non-citizens or foreign nationals. | 7 |
| `people_with_disabilities` | People with disabilities | yes | People the source describes as having a disability. | 6 |
| `women_girls` | Women and girls | yes | Women or girls named as the affected group. | 10 |
| `ethnic_minorities` | Ethnic and racial minorities | yes | Groups the source names by race or ethnicity (for example Black, Hispanic, Asian, Roma, Uyghur). | 8 |
| `older_people` | Older people | yes | People the source calls older, elderly or pensioners. An age threshold alone (40+, 55+) is not mapped without a person. | 4 |
| `patients` | Patients and people seeking care | yes | Patients, transplant candidates, people seeking health care. | 6 |
| `benefit_claimants` | Benefit claimants and recipients | added | People applying for or receiving social benefits, social assistance or welfare. | 20 |
| `low_income` | People on low incomes | added | Households or people the source describes as low-income or financially vulnerable. | 6 |
| `consumers_users` | Consumers and service users | added | Customers, shoppers, passengers, app and platform users, credit and insurance applicants as customers. | 38 |
| `tenants` | Tenants and housing applicants | added | Renters, rental applicants, housing-voucher holders. | 2 |
| `justice_involved` | Suspects, defendants and prisoners | added | People named as suspects, defendants, people arrested, in custody, in prison or on parole. | 6 |
| `court_users` | Parties to court proceedings | added | Litigants, opposing parties, counsel and courts affected in a proceeding. | 4 |
| `families_parents` | Parents and families | added | Parents, families or couples named as the affected group. | 6 |
| `general_public` | General public | added | Residents, people in public spaces, people whose images or data were collected at large. Not a protected group; kept so that such cases are not forced into another code. | 22 |
| `businesses` | Small businesses and sellers | added | Small businesses, sellers and companies named as affected. Not a group of persons; kept for completeness. | 5 |

Not proposed as codes, because the data names them too rarely or not as a group: voters, protesters, taxpayers, religious groups, LGBTQ+ people, people with a health condition, survivors of violence, and "vulnerable groups" as laws use the term. They appear in the list for a person below.

## 5. Group mapping: Incident Map `affected_groups` (free text)

Method: written keyword rules read each stored wording; a hand decision, with its reason, corrects a rule where the wording is not clear. A wording may map to several groups. Three kinds of wording always go to a person: one individual described by a characteristic ("a Black man from …"), an alleged ground, and a group that is only implied (age thresholds, "migration background", Medicaid or Medicare members).

**Keyword rules**

| Group | The rule reads |
|---|---|
| Children and young people under 18 | minor(s), children, teenagers, juveniles, girls, schoolgirls |
| Students and learners | student(s), school-leavers, applicants to higher education |
| Workers | employee(s), workers, staff, riders, courier, teachers, named platform or taxi drivers |
| Job applicants and jobseekers | jobseekers, job applicants, unemployed, seeking/applying for jobs |
| Migrants, refugees and non-citizens | migrants, refugees, asylum seekers, visa applicants/holders, non-citizen applicants, non-UK nationals, visa overstayers |
| People with disabilities | disability, disabilities |
| Women and girls | women, girls, schoolgirls, widows |
| Ethnic and racial minorities | Black, Hispanic, Latino, Asian, Roma, Uyghurs |
| Older people | elderly, older, pensioners |
| Patients and people seeking care | patients, transplant candidates, seeking health care |
| Benefit claimants and recipients | benefit(s), welfare, social assistance, Universal Credit, social security claimants, income support, subsidised food, cash assistance, social bonus, Social Relief of Distress grant |
| People on low incomes | low-income, financially vulnerable |
| Consumers and service users | customer(s), consumer(s), users, shopper(s), passengers, credit (card) applicant, annual-pass holders |
| Tenants and housing applicants | tenants, rental applicants, renters |
| Suspects, defendants and prisoners | defendants, suspects, prison(ers), parole, custody, offenders |
| Parties to court proceedings | litigant(s), opposing party/parties, parties to a proceeding, judges |
| Parents and families | parents, families, couples |
| General public | residents, members of the public, people in public space, people whose images/photos appear online or were collected, pedestrian, bystanders, road users |
| Small businesses and sellers | small business(es), sellers, a company |

**For a person (66 wordings).** Nothing in this table is counted until decided. "Clear part" is what the rules map without doubt.

| Stored wording | Cases | Clear part | Question |
|---|---|---|---|
| a Black man from Paterson, New Jersey | 1 | — | One person described by race: does the case count under ethnic minorities? |
| a Black man living in Georgia | 1 | — | One person described by race: does the case count under ethnic minorities? |
| a Black man wrongly arrested in Detroit | 1 | — | One person described by race: does the case count under ethnic minorities? Arrested: suspects, defendants and prisoners? |
| a football supporter | 1 | — | No code stated. |
| a man matched to a watchlist image of another person | 1 | — | No code stated. |
| a peaceful solo protester | 1 | — | Protesters have no code. |
| a private individual in Norway | 1 | — | No code stated. |
| a radio host named in false chatbot output | 1 | — | No code stated. |
| a school principal falsely depicted | 1 | — | No code stated (a worker depicted in a deepfake). |
| a university student with a disability accused of AI-assisted plagiarism | 1 | Students and learners | One person described by disability: does the case count under people with disabilities? (students mapped). |
| a woman at a street festival | 1 | — | One person described by sex: does the case count under women? |
| a woman in Detroit arrested while pregnant | 1 | — | One person described by sex: does the case count under women? Arrested: suspects, defendants and prisoners? |
| a woman stopped in Copacabana | 1 | — | One person described by sex: does the case count under women? |
| adults with developmental disabilities on Idaho's Medicaid DD waiver | 1 | People with disabilities | Also Medicaid recipients: benefit claimants? |
| Apple Card applicants in New York (complainants alleged disadvantage to women) | 1 | Consumers and service users | Disadvantage to women was alleged, not found. |
| applicants for and holders of the Public Services Card | 1 | — | Users of a public service card: benefit claimants? general public? |
| applicants with non-Dutch or dual nationality | 1 | — | Nationality, not migration: migrants or ethnic minorities? |
| beneficiaries of Cigna-administered health plans | 1 | — | Insured persons: patients or consumers? |
| Black taxpayers | 1 | Ethnic and racial minorities | Taxpayers have no code (ethnic minorities mapped). |
| couples giving notice of marriage where one partner is not a British or Irish citizen | 1 | Parents and families | One partner is a non-citizen: migrants? (families mapped). |
| customers in neighbourhoods with large Black, Latino and Asian communities | 1 | Consumers and service users | The source describes neighbourhoods, not the customers themselves; ethnic minorities one step removed. |
| Earned Income Tax Credit claimants | 1 | — | A tax credit for low earners: low income, benefit claimants or taxpayers? |
| families reported to child protective services | 1 | Parents and families | Children are involved but the source names families as the affected group. |
| girls and young women aged 10 to 19 in low-income areas of Salta | 1 | Children and young people under 18, Women and girls | Ages 10 to 19 straddle 18: "children" holds for part of the group only. Low-income describes the areas, not the persons. |
| job applicants aged 40 and over | 1 | Job applicants and jobseekers | Age threshold 40+: older people? |
| job applicants alleging race and disability discrimination | 1 | Job applicants and jobseekers | Race and disability are the alleged grounds, not a stated description of the group. |
| job applicants: women aged 55 or older and men aged 60 or older | 1 | Job applicants and jobseekers | An age threshold (55+/60+): older people? Women are only part of the group. |
| Jordanian women married to non-Jordanian men | 1 | Women and girls | Affected through the husband's nationality: migrants? (women mapped). |
| Kenyan citizens and foreign residents registered in NIIMS | 1 | General public | "foreign residents" are part of the group: migrants? (general public mapped by "residents"). |
| Medicaid (TennCare) enrollees disenrolled since March 2019 | 1 | — | Medicaid is public health cover: benefit claimants or patients? |
| Medicaid home-care (ARChoices) beneficiaries with physical disabilities and frail elderly people | 1 | People with disabilities, Older people | Also Medicaid recipients: benefit claimants or patients? |
| Medicare Advantage enrollees (putative class) | 1 | — | Insured persons, most aged 65+: patients, older people or consumers? |
| non-affiliated taxi drivers | 1 | — | Self-employed drivers in competition with a platform: workers or businesses? |
| older claimants | 1 | Older people | "claimants" of what is not in the value: benefit claimants? Check the case (older people mapped). |
| Palestinian residents of Hebron's H2 area and of East Jerusalem | 1 | — | A national or ethnic group under occupation: ethnic minorities? (general public mapped by "residents"). |
| people assigned a risk score by Chicago Police | 1 | — | Scored by police, not necessarily suspects. |
| people depicted in generated images | 1 | — | No code stated (people depicted). |
| people depicted in generated nude images | 1 | — | No code stated (people depicted). |
| people in Gaza | 1 | — | No code; a population in an armed conflict. |
| people in Kenya who had their irises scanned | 1 | — | No code stated (data subjects). |
| people in non-traditional living arrangements | 1 | — | No code. |
| people listed in a marketing address database | 1 | — | No code stated (data subjects). |
| people stopped after camera alerts in São Paulo | 1 | — | Stopped by police: general public or suspects? |
| people whose data are held in police databases | 1 | — | No code stated (data subjects). |
| people whose photographs were uploaded by police officers | 1 | General public | Likely suspects or members of the public; not stated. |
| people with foreign backgrounds | 1 | — | Migration background is not the same as being a migrant. |
| people with or at risk of eating disorders | 1 | — | A health condition: patients? No code for people with a health condition. |
| people with unpaid fines | 1 | — | No code stated (debtors). |
| people without a national ID card | 1 | — | No code. |
| people wrongly matched to fugitive records | 1 | — | No code stated. |
| protesters | 1 | — | Protesters have no code. |
| rental applicants using housing vouchers | 1 | Tenants and housing applicants | Housing vouchers are a benefit: also benefit claimants? |
| school districts that bought the scanners | 1 | — | Public bodies as buyers; no code. |
| students receiving the away-from-home grant | 1 | Students and learners | A student grant: also benefit claimants? |
| students with a non-European migration background | 1 | Students and learners | Migration background is not the same as being a migrant (students mapped). |
| sub-postmasters and branch staff | 1 | Workers | Sub-postmasters were self-employed contractors: workers? (staff mapped). |
| survivors of domestic violence and other vulnerable groups represented by the plaintiffs | 1 | — | No code for survivors of violence or "vulnerable groups". |
| taxpayers and benefit applicants registered as possible fraudsters | 1 | Benefit claimants and recipients | Taxpayers have no code. |
| tenants with housing vouchers | 1 | Tenants and housing applicants | Housing vouchers are a benefit: also benefit claimants? |
| Texans pictured in photos uploaded to Facebook | 1 | — | People pictured, users or not: consumers or general public? |
| travellers entering Canada using Apple devices | 1 | — | Travellers at a border: migrants is not stated; consumers? |
| Uyghurs and other Turkic Muslims in Xinjiang | 1 | Ethnic and racial minorities | Also a religious group; religion has no group code. |
| visitors to UWV websites | 1 | — | UWV is the Dutch benefits agency: benefit claimants or jobseekers likely, not stated. |
| voters in New Hampshire who received the calls | 1 | — | Voters have no code. |
| widows receiving pensions | 1 | Women and girls | Pension recipients: benefit claimants and/or older people are likely but not stated. |
| women applying for technical jobs (potentially) | 1 | Job applicants and jobseekers, Women and girls | The source says "potentially". |

<details><summary>Clear mappings (173 wordings)</summary>

| Stored wording | Cases | Groups | Basis |
|---|---|---|---|
| a company defrauded | 1 | Small businesses and sellers | rule "company defrauded" → businesses |
| a consumer seeking a mobile phone contract | 1 | Consumers and service users | rule "consumer" → consumers_users |
| a courier working for a food-delivery platform | 1 | Workers | rule "courier" → workers |
| a credit applicant | 1 | Consumers and service users | rule "credit applicant" → consumers_users |
| a credit card applicant | 1 | Consumers and service users | rule "credit card applicant" → consumers_users |
| A level and GCSE students in England in 2020 | 1 | Students and learners | rule "students" → students |
| a litigant whose lawyers filed fabricated authorities | 1 | Parties to court proceedings | rule "litigant" → court_users |
| a minor user of a companion chatbot and his family | 1 | Children and young people under 18, Parents and families | rule "minor" → children; hand: "his family" is stated. |
| a minor user of a general-purpose chatbot and his family | 1 | Children and young people under 18, Parents and families | rule "minor" → children; hand: "his family" is stated. |
| a pedestrian in San Francisco | 1 | General public | rule "pedestrian" → general_public |
| a pedestrian in Tempe | 1 | General public | rule "pedestrian" → general_public |
| a shopper wrongly flagged as a suspected shoplifter | 1 | Consumers and service users | rule "shopper" → consumers_users |
| a small business and its officers | 1 | Small businesses and sellers | rule "small business" → businesses |
| a student sitting online exams | 1 | Students and learners | rule "student" → students |
| an airline customer | 1 | Consumers and service users | rule "customer" → consumers_users |
| an employee deceived by impersonation | 1 | Workers | rule "employee" → workers |
| annual-pass holders of a wildlife park | 1 | Consumers and service users | rule "annual-pass holders" → consumers_users |
| apartment renters in the United States | 1 | Tenants and housing applicants | rule "renters" → tenants |
| applicants for Medicaid and other welfare benefits in Indiana | 1 | Benefit claimants and recipients | rule "welfare" → benefit_claimants |
| applicants for temporary parental benefit | 1 | Benefit claimants and recipients, Parents and families | rule "benefit" → benefit_claimants; hand: parental benefit is claimed by parents. |
| applicants for the electricity social bonus | 1 | Benefit claimants and recipients | rule "social bonus" → benefit_claimants |
| applicants to higher education | 1 | Students and learners | rule "applicants to higher education" → students |
| asylum seekers and migrants living in reception facilities | 1 | Migrants, refugees and non-citizens | rule "asylum seekers" → migrants |
| bank customers calling customer service | 1 | Consumers and service users | rule "customers" → consumers_users |
| Black and Hispanic rental applicants | 1 | Ethnic and racial minorities, Tenants and housing applicants | rule "Black" → ethnic_minorities; rule "rental applicants" → tenants |
| Black and Hispanic student-loan applicants | 1 | Ethnic and racial minorities, Consumers and service users | rule "Black" → ethnic_minorities; hand: "student" belongs to "student-loan"; the people are credit applicants. |
| Black defendants | 1 | Ethnic and racial minorities, Suspects, defendants and prisoners | rule "Black" → ethnic_minorities; rule "defendants" → justice_involved |
| Black homeowners insured by State Farm (putative class) | 1 | Ethnic and racial minorities, Consumers and service users | rule "Black" → ethnic_minorities; hand: insured homeowners are insurance customers. |
| Black kidney transplant candidates | 1 | Ethnic and racial minorities, Patients and people seeking care | rule "Black" → ethnic_minorities; rule "transplant candidates" → patients |
| Black patients | 1 | Ethnic and racial minorities, Patients and people seeking care | rule "Black" → ethnic_minorities; rule "patients" → patients |
| Black, Hispanic and Asian prisoners | 1 | Ethnic and racial minorities, Suspects, defendants and prisoners | rule "Black" → ethnic_minorities; rule "prisoners" → justice_involved |
| call-centre employees | 1 | Workers | rule "employees" → workers |
| ChatGPT users in Italy | 1 | Consumers and service users | rule "users" → consumers_users |
| children able to access the service | 1 | Children and young people under 18 | rule "children" → children |
| children and teenagers using companion chatbots | 1 | Children and young people under 18 | rule "children" → children |
| children and teenagers using Meta's platforms | 1 | Children and young people under 18 | rule "children" → children |
| children depicted in abuse material | 1 | Children and young people under 18 | rule "children" → children |
| children depicted in manipulated images | 1 | Children and young people under 18 | rule "children" → children |
| consumers applying for credit | 1 | Consumers and service users | rule "consumers" → consumers_users |
| consumers on the platform | 1 | Consumers and service users | rule "consumers" → consumers_users |
| consumers searching for hotel rooms | 1 | Consumers and service users | rule "consumers" → consumers_users |
| consumers using comparison shopping | 1 | Consumers and service users | rule "consumers" → consumers_users |
| consumers who subscribed to the service | 1 | Consumers and service users | rule "consumers" → consumers_users |
| criminal defendants assessed with risk scores | 1 | Suspects, defendants and prisoners | rule "defendants" → justice_involved |
| current and former welfare recipients | 1 | Benefit claimants and recipients | rule "welfare" → benefit_claimants |
| customers completing in-store surveys | 1 | Consumers and service users | rule "customers" → consumers_users |
| customers entering 28 Kmart stores | 1 | Consumers and service users | rule "customers" → consumers_users |
| customers entering stores in Victoria and New South Wales | 1 | Consumers and service users | rule "customers" → consumers_users |
| customers entering the stores | 1 | Consumers and service users | rule "customers" → consumers_users |
| customers of a clothing store | 1 | Consumers and service users | rule "customers" → consumers_users |
| DeepSeek users in Italy | 1 | Consumers and service users | rule "users" → consumers_users |
| depositors of rural banks in Henan | 1 | Consumers and service users | hand: depositors are bank customers. |
| drivers and other road users | 1 | General public | rule "road users" → general_public; hand: "users" belongs to "road users". |
| elderly pensioners | 1 | Older people | rule "elderly" → older_people |
| employees on medical, pregnancy or family leave | 1 | Workers | rule "employees" → workers |
| employees with disabilities | 1 | Workers, People with disabilities | rule "employees" → workers; rule "disabilities" → people_with_disabilities |
| enrollees with disabilities | 1 | People with disabilities | rule "disabilities" → people_with_disabilities |
| Facebook users excluded from seeing housing advertisements | 1 | Consumers and service users | rule "users" → consumers_users |
| Facebook users in Illinois | 1 | Consumers and service users | rule "users" → consumers_users |
| financially vulnerable fine debtors | 1 | People on low incomes | rule "financially vulnerable" → low_income |
| food-delivery riders | 3 | Workers | rule "riders" → workers |
| Hello Digit app customers charged overdraft fees | 1 | Consumers and service users | rule "customers" → consumers_users |
| hospital patients whose records were summarised | 1 | Patients and people seeking care | rule "patients" → patients |
| hospitalised adult patients | 1 | Patients and people seeking care | rule "patients" → patients |
| Illinois residents whose photos were in the Clearview database | 1 | General public | rule "residents" → general_public |
| International Baccalaureate diploma students in 2020 | 1 | Students and learners | rule "students" → students |
| international students and other visa holders who took the TOEIC test | 1 | Students and learners, Migrants, refugees and non-citizens | rule "students" → students; rule "visa holders" → migrants |
| job seekers receiving income support | 1 | Job applicants and jobseekers, Benefit claimants and recipients | rule "job seekers" → jobseekers; rule "income support" → benefit_claimants |
| jobseekers registered with AMS | 1 | Job applicants and jobseekers | rule "jobseekers" → jobseekers |
| jobseekers with care duties | 1 | Job applicants and jobseekers | rule "jobseekers" → jobseekers |
| jobseekers with disabilities | 1 | Job applicants and jobseekers, People with disabilities | rule "jobseekers" → jobseekers; rule "disabilities" → people_with_disabilities |
| judges falsely named as authors of fake opinions | 1 | Parties to court proceedings | rule "judges" → court_users |
| Kakao Pay users in South Korea | 1 | Consumers and service users | rule "users" → consumers_users |
| leisure centre employees | 1 | Workers | rule "employees" → workers |
| litigants whose cases contained false authorities | 1 | Parties to court proceedings | rule "litigants" → court_users |
| low-income earners | 1 | People on low incomes | rule "low-income" → low_income |
| low-income households | 1 | People on low incomes | rule "low-income" → low_income |
| low-income households applying for cash assistance | 1 | Benefit claimants and recipients, People on low incomes | rule "cash assistance" → benefit_claimants; rule "low-income" → low_income |
| low-income households entitled to subsidised food | 1 | Benefit claimants and recipients, People on low incomes | rule "subsidised food" → benefit_claimants; rule "low-income" → low_income |
| low-income households entitled to subsidised food grain | 1 | Benefit claimants and recipients, People on low incomes | rule "subsidised food" → benefit_claimants; rule "low-income" → low_income |
| members of the public at events and in public places in South Wales | 1 | General public | rule "members of the public" → general_public |
| members of the public passing live facial recognition deployments | 1 | General public | rule "members of the public" → general_public |
| metro passengers | 1 | Consumers and service users | rule "passengers" → consumers_users |
| migrants and refugees | 1 | Migrants, refugees and non-citizens | rule "migrants" → migrants |
| minors | 3 | Children and young people under 18 | rule "minors" → children |
| minors whose irises were scanned | 1 | Children and young people under 18 | rule "minors" → children |
| newly tenured school teachers | 1 | Workers | rule "teachers" → workers |
| non-citizen applicants | 1 | Migrants, refugees and non-citizens | rule "non-citizen applicants" → migrants |
| non-UK nationals | 1 | Migrants, refugees and non-citizens | rule "non-UK nationals" → migrants |
| Ola drivers | 1 | Workers | rule "Ola drivers" → workers |
| older jobseekers | 1 | Job applicants and jobseekers, Older people | rule "jobseekers" → jobseekers; rule "older" → older_people |
| older Medicare Advantage members needing post-acute care | 1 | Older people, Patients and people seeking care | rule "older" → older_people; hand: "needing post-acute care" = people seeking care. |
| older persons | 1 | Older people | rule "older" → older_people |
| online sellers on competing marketplaces | 1 | Small businesses and sellers | rule "sellers" → businesses |
| opposing parties and the court | 1 | Parties to court proceedings | rule "opposing parties" → court_users |
| opposing party and counsel in family litigation | 1 | Parties to court proceedings | rule "opposing party" → court_users |
| other users and families in coordinated cases | 1 | Consumers and service users, Parents and families | rule "users" → consumers_users; rule "families" → families_parents |
| parents claiming childcare benefit | 1 | Benefit claimants and recipients, Parents and families | rule "benefit" → benefit_claimants; rule "parents" → families_parents |
| parents with disabilities | 1 | People with disabilities, Parents and families | rule "disabilities" → people_with_disabilities; rule "parents" → families_parents |
| parties to a family-law proceeding | 1 | Parties to court proceedings | rule "parties to" → court_users |
| passengers of São Paulo metro Line 4 | 1 | Consumers and service users | rule "passengers" → consumers_users |
| people designated 'Chronic Offenders' by the LAPD | 1 | Suspects, defendants and prisoners | rule "Offenders" → justice_involved |
| people identified as suspects in riot investigations | 1 | Suspects, defendants and prisoners | rule "suspects" → justice_involved |
| people in Australia whose photos were online | 1 | General public | rule "whose photos were" → general_public; hand: same wording family as "people whose photos appear online". |
| people in Canada whose images were scraped from the internet | 1 | General public | rule "whose images were" → general_public; hand: same wording family as "people whose images appear online". |
| people in federal prison custody | 1 | Suspects, defendants and prisoners | rule "prison" → justice_involved |
| people in France whose photos appear online | 1 | General public | rule "whose photos appear" → general_public |
| people in Italy whose images appear online | 1 | General public | rule "whose images appear" → general_public |
| people in public spaces in Trento | 1 | General public | rule "people in public spaces" → general_public |
| people in the Netherlands whose photos appear online | 1 | General public | rule "whose photos appear" → general_public |
| people located in Greece whose images appear online | 1 | General public | rule "whose images appear" → general_public |
| people moving through public space in Buenos Aires | 1 | General public | rule "people moving through public space" → general_public |
| people released from prison or on parole | 1 | Suspects, defendants and prisoners | rule "prison" → justice_involved |
| people who overstayed visas | 1 | Migrants, refugees and non-citizens | rule "overstayed visas" → migrants |
| people whose images were in the Clearview database searched by the RCMP | 1 | General public | rule "whose images were" → general_public |
| people with disabilities | 2 | People with disabilities | rule "disabilities" → people_with_disabilities |
| public school teachers in Houston | 1 | Workers | rule "teachers" → workers |
| rail passengers | 1 | Consumers and service users | rule "passengers" → consumers_users |
| recipients of family and social benefits | 1 | Benefit claimants and recipients | rule "benefits" → benefit_claimants |
| recipients of financial social assistance | 1 | Benefit claimants and recipients | rule "social assistance" → benefit_claimants |
| recipients of social assistance in Nissewaard | 1 | Benefit claimants and recipients | rule "social assistance" → benefit_claimants |
| recipients of social assistance in Rotterdam | 1 | Benefit claimants and recipients | rule "social assistance" → benefit_claimants |
| recipients of social benefits | 1 | Benefit claimants and recipients | rule "benefits" → benefit_claimants |
| recipients of unemployment (WW) benefit | 1 | Benefit claimants and recipients, Job applicants and jobseekers | rule "benefit" → benefit_claimants; hand: recipients of unemployment benefit are unemployed people. |
| registered unemployed people | 1 | Job applicants and jobseekers | rule "unemployed" → jobseekers |
| Replika users in Italy | 1 | Consumers and service users | rule "users" → consumers_users |
| residents designated 'prolific offenders', including juveniles, and their families | 1 | Children and young people under 18, Suspects, defendants and prisoners, Parents and families | rule "juveniles" → children; rule "offenders" → justice_involved; rule "families" → families_parents; hand: "residents" here are the people designated, not the public at large. |
| residents of Chicago districts covered by ShotSpotter sensors | 1 | General public | rule "residents" → general_public |
| residents of Hyderabad stopped and photographed by police | 1 | General public | rule "residents" → general_public |
| residents of neighbourhoods selected for SyRI projects | 1 | General public | rule "residents" → general_public |
| residents of Xinjiang generally | 1 | General public | rule "residents" → general_public |
| Rite Aid customers falsely matched to a watchlist | 1 | Consumers and service users | rule "customers" → consumers_users |
| Roma | 1 | Ethnic and racial minorities | rule "Roma" → ethnic_minorities |
| school students and staff | 1 | Students and learners, Workers | rule "students" → students; rule "staff" → workers |
| school-leavers applying to higher education | 1 | Students and learners | rule "school-leavers" → students |
| schoolgirls depicted in manipulated images | 2 | Children and young people under 18, Women and girls | rule "schoolgirls" → children; rule "schoolgirls" → women_girls |
| secondary school students | 1 | Students and learners | rule "students" → students |
| small-business owners relying on the advice | 1 | Small businesses and sellers | rule "small-business owners" → businesses |
| social benefit recipients | 1 | Benefit claimants and recipients | rule "benefit" → benefit_claimants |
| social security claimants | 1 | Benefit claimants and recipients | rule "social security claimants" → benefit_claimants |
| staff of the facilities | 1 | Workers | rule "staff" → workers |
| students and staff of the school | 1 | Students and learners, Workers | rule "students" → students; rule "staff" → workers |
| students taking remotely proctored exams | 1 | Students and learners | rule "students" → students |
| supermarket customers | 1 | Consumers and service users | rule "customers" → consumers_users |
| supermarket employees | 1 | Workers | rule "employees" → workers |
| supermarket shoppers | 1 | Consumers and service users | rule "shoppers" → consumers_users |
| third-party sellers | 1 | Small businesses and sellers | rule "sellers" → businesses |
| TikTok users in Illinois | 1 | Consumers and service users | rule "users" → consumers_users |
| TikTok users in the United States | 1 | Consumers and service users | rule "users" → consumers_users |
| tipped workers | 1 | Workers | rule "workers" → workers |
| two bystanders struck by the vehicle | 1 | General public | rule "bystanders" → general_public |
| Uber drivers | 1 | Workers | rule "Uber drivers" → workers |
| UK residents whose images appear online | 1 | General public | rule "residents" → general_public |
| unemployed adults applying for the Social Relief of Distress grant | 1 | Job applicants and jobseekers, Benefit claimants and recipients | rule "unemployed" → jobseekers; rule "Social Relief of Distress" → benefit_claimants |
| unemployment insurance claimants | 1 | Benefit claimants and recipients, Job applicants and jobseekers | hand: unemployment insurance is a benefit paid to unemployed people. |
| Universal Credit claimants requesting advances | 1 | Benefit claimants and recipients | rule "Universal Credit" → benefit_claimants |
| university students seeking jobs | 1 | Students and learners, Job applicants and jobseekers | rule "students" → students; rule "seeking jobs" → jobseekers |
| university students sitting remote exams | 1 | Students and learners | rule "students" → students |
| upper secondary school students | 1 | Students and learners | rule "students" → students |
| US residents whose photos were included in Clearview's database | 1 | General public | rule "residents" → general_public |
| users of the Ever photo app | 1 | Consumers and service users | rule "users" → consumers_users |
| users of the Tim Hortons mobile app in Canada | 1 | Consumers and service users | rule "users" → consumers_users |
| visa applicants to the United Kingdom | 1 | Migrants, refugees and non-citizens | rule "visa applicants" → migrants |
| visitors to Cadillac Fairview shopping malls in Canada | 1 | Consumers and service users | hand: mall visitors are shoppers. |
| vocational (mbo) students | 1 | Students and learners | rule "students" → students |
| warehouse employees | 1 | Workers | rule "employees" → workers |
| women | 2 | Women and girls | rule "women" → women_girls |
| women and girls depicted in non-consensual images | 1 | Children and young people under 18, Women and girls | rule "girls" → children; rule "women" → women_girls |
| women and girls in Iran | 1 | Children and young people under 18, Women and girls | rule "girls" → children; rule "women" → women_girls |
| women depicted in fabricated sexual images, including university alumni | 1 | Women and girls | rule "women" → women_girls |
| women depicted in manipulated images | 1 | Women and girls | rule "women" → women_girls |
| women depicted in non-consensual deepfake images | 1 | Women and girls | rule "women" → women_girls |
| women seeking health care | 1 | Women and girls, Patients and people seeking care | rule "women" → women_girls; rule "seeking health care" → patients |

</details>

## 6. Group mapping: grounds, the Bias Registry form, the Provision Matrix

### Incident Map `protected_grounds`

A protected ground is a characteristic, not a group: "sex or gender" covers cases about men, "age" covers children and older people. Only "disability" is clearly equivalent to a group. The others are related, never counted as the group without the case's own affected_groups.

| Ground | Cases | Group | Relation | Note |
|---|---|---|---|---|
| `disability` | 15 | People with disabilities | equivalent | The ground protects people with disabilities. |
| `race_or_ethnicity` | 28 | — | **for a person** | Related to ethnic and racial minorities; the ground does not say which group. |
| `sex_or_gender` | 22 | — | **for a person** | Related to women and girls; covers any sex or gender. |
| `age` | 31 | — | **for a person** | Children or older people: the ground does not say which. |
| `nationality_or_migration_status` | 16 | — | **for a person** | Related to migrants; nationality alone is not migration. |
| `religion` | 3 | — | **for a person** | No group code for religion. |
| `socioeconomic_status` | 21 | — | **for a person** | Related to people on low incomes and benefit claimants. |
| `sexual_orientation` | 0 | — | **for a person** | No group code; 0 cases use it. |
| `other` | 7 | — | no group |  |
| `none_stated` | 98 | — | no group |  |

### Bias Registry report form

0 reports stored. age and gender describe the person reporting; they describe the affected person only when role = "self". bias_basis is a ground, as in the Incident Map.

| Form value | Group | Relation | Note |
|---|---|---|---|
| `bias_basis:disability` | People with disabilities | equivalent |  |
| `bias_basis:race_ethnicity` | — | **for a person** | Ground, not group. |
| `bias_basis:gender_sex` | — | **for a person** | Ground, not group. |
| `bias_basis:age` | — | **for a person** | Children or older people. |
| `bias_basis:nationality_migration` | — | **for a person** | Ground, not group. |
| `bias_basis:religion_belief` | — | **for a person** | No group code. |
| `bias_basis:socioeconomic` | — | **for a person** | Ground, not group. |
| `bias_basis:sexual_orientation` | — | **for a person** | No group code. |
| `bias_basis:language_accent` | — | **for a person** | No group code. |
| `bias_basis:health` | — | **for a person** | Health status is not "patients". |
| `bias_basis:criminal_record` | — | **for a person** | Related to suspects, defendants and prisoners; not the same. |
| `bias_basis:dk` | — | no group |  |
| `age:u18 (with role=self)` | Children and young people under 18 | exact |  |
| `age:65_plus (with role=self)` | — | **for a person** | Maps to older people only if the vocabulary sets a threshold of 65; see decision 8. 55_64 is not mapped. |
| `gender:female (with role=self)` | Women and girls | equivalent |  |

### Impact assessments and evaluations

`affected_groups_text` (impact assessments) and `groups_text` / `population_text` (evaluations) are quotations from the document. All are empty today. When a person fills them, the same keyword rules can propose groups and a person confirms each one. No mapping exists yet because no value exists.

### Provision Matrix: cells whose text names a group

The Matrix has no group field. A keyword scan of the notes, quotations and structured lists of confirmed cells found 48 cell-and-group pairs. They are **candidates only**: a person decides whether the provision protects the group (many "consumer" mentions say who the law applies to, not a protection).

| Proposed group | Law | Provision | Article | Word found | Text around it |
|---|---|---|---|---|---|
| Children and young people under 18 | China Algorithmic Recommendation Provisions | `prohibited_practices` (present) | Articles 8, 14, 15, 18(2), 21 | minors | …ly and unfair competition (Art. 15)", "pushing harmful information to minors or inducing minors’ internet addiction (Art. 18)", "unreasonable diff… |
| Children and young people under 18 | China Interim Measures for Anthropomorphic AI Interaction Services | `impact_assessment` (absent) | — | minors | …which covers handling of users’ extreme situations and protection of minors and the elderly, is coded under conformity assessment.   ""… |
| Children and young people under 18 | China Interim Measures for Anthropomorphic AI Interaction Services | `prohibited_practices` (present) | Article 8; Article 14(1); Article 10(2) | minors | …activities in providing the service, and a ban on certain services to minors. （五）过度迎合用户、诱导情感依赖或者沉迷，损害用户真实人际关系的； (5) excessively catering to users… |
| Children and young people under 18 | China Interim Measures for Anthropomorphic AI Interaction Services | `redress` (partial) | Article 21; Article 14(3); Article 16(3); Article 19 | minor | …User appeals to the provider, including against being identified as a minor (Article 14(3)); options to copy and delete interaction data (Article… |
| Children and young people under 18 | EU AI Act | `prohibited_practices` (present) | Article 5(1), (1a), (1b) (as amended 2026) | child | …te or sexually explicit material of an identifiable person) and (bb) (child sexual abuse material), applying from 2 December 2026. The following… |
| Children and young people under 18 | California SB 243 (companion chatbots) | `accuracy_security` (partial) | Bus. & Prof. Code § 22602(b)(1), (c)(3); § 22603(d) | minors | …d harms only (self-harm content; sexually explicit material for known minors), and “evidence-based methods for measuring suicidal ideation” (§ 226… |
| Children and young people under 18 | California SB 243 (companion chatbots) | `prohibited_practices` (absent) | — | minors | …ires reasonable measures against sexually explicit material for known minors: conditions and safeguards, not bans. A ban on toys that include a co… |
| Children and young people under 18 | California SB 243 (companion chatbots) | `risk_tiers` (absent) | — | minor | …chatbots). Extra duties apply where the operator knows the user is a minor (§ 22602(c)); that is a class of user, not of AI. § 22602(c) is remov… |
| Children and young people under 18 | California SB 243 (companion chatbots) | `transparency_users` (present) | Bus. & Prof. Code § 22602(a), (c)(1), (c)(2) | minors | …For users the operator knows are minors: disclosure that they are interacting with AI and a reminder at least… |
| Children and young people under 18 | Texas TRAIGA (HB 149) | `prohibited_practices` (present) | Bus. & Com. Code §§ 552.052–552.057 | child | …e against a protected class (§ 552.056)", "sexually explicit content, child pornography and unlawful deep fakes (§ 552.057)"]}… |
| Consumers and service users | China Algorithmic Recommendation Provisions | `prohibited_practices` (present) | Articles 8, 14, 15, 18(2), 21 | consumer | …differential treatment in prices and other transaction terms based on consumer characteristics (Art. 21)"]}… |
| Consumers and service users | California CCPA regulations (ADMT, risk assessments, cybersecurity audits) | `data_governance` (partial) | Cal. Code Regs. tit. 11, § 7150(b)(6); § 7153(a) | consumers | …the quality of training data. Processing the personal information of consumers, which the business intends to use to train an ADMT for a significant… |
| Consumers and service users | California CCPA regulations (ADMT, risk assessments, cybersecurity audits) | `high_risk_categories` (present) | Cal. Code Regs. tit. 11, § 7001(ddd); § 7200(a) | consumer | …The term is “significant decision”. Advertising to a consumer is not a significant decision (§ 7001(ddd)(6)). “Significant decision… |
| Consumers and service users | California CCPA regulations (ADMT, risk assessments, cybersecurity audits) | `impact_assessment` (present) | Cal. Code Regs. tit. 11, § 7150(a), (b)(3); § 7152(a) | consumers | …Called a “risk assessment”: it weighs risks to consumers’ privacy against benefits. Using ADMT for a significant decision, and… |
| Consumers and service users | California CCPA regulations (ADMT, risk assessments, cybersecurity audits) | `redress` (present) | Cal. Code Regs. tit. 11, § 7221(a), (b)(1) | consumers | …is required from 1 January 2027 (§ 7200(b)). A business must provide consumers with the ability to opt-out of the use of ADMT to make a significant… |
| Consumers and service users | California CCPA regulations (ADMT, risk assessments, cybersecurity audits) | `right_explanation` (present) | Cal. Code Regs. tit. 11, § 7222(a), (b) | consumer | …e the specific purpose, the logic of the ADMT and the outcome for the consumer, including how the output was used (§ 7222(b)). Trade secrets and sec… |
| Consumers and service users | California CCPA regulations (ADMT, risk assessments, cybersecurity audits) | `risk_management` (partial) | Cal. Code Regs. tit. 11, § 7155(a)(2), (3); § 7152(a)(5), (6) | consumers | …ars, update within 45 days of a material change), limited to risks to consumers’ privacy. Not a standing risk management system. The assessment itsel… |
| Consumers and service users | California CCPA regulations (ADMT, risk assessments, cybersecurity audits) | `territorial_scope` (absent) | — | consumers | …Not found in the regulations. Who is a “business” and which consumers are covered is set by the statute (Civil Code § 1798.140), which was… |
| Consumers and service users | California CCPA regulations (ADMT, risk assessments, cybersecurity audits) | `transparency_users` (present) | Cal. Code Regs. tit. 11, § 7220(a), (b)(2) | consumers | …uses ADMT as set forth in section 7200, subsection (a), must provide consumers with a Pre-use Notice.  ""… |
| Consumers and service users | Colorado SB 26-189 | `application_dates` (present) | Section 5(2), (3) of the Act; C.R.S. § 6-1-1706(3)(f) | consumer | …t": "Attorney general’s rules on post-adverse outcome disclosures and consumer rights", "date": "2027-01-01"}, {"what": "Applies to consequential de… |
| Consumers and service users | Colorado SB 26-189 | `data_governance` (absent) | — | consumers | …ning data to deployers (§ 6-1-1702(1)(b)), coded under documentation; consumers may ask for correction of personal data (§ 6-1-1705), coded under red… |
| Consumers and service users | Colorado SB 26-189 | `territorial_scope` (present) | C.R.S. § 6-1-1701(4)(b), (7), (8)(a) | consumers | …the definitions (developer and deployer “doing business in Colorado”; consumers who are Colorado residents or whose opportunity in Colorado is evalua… |
| Consumers and service users | Colorado SB 26-189 | `transparency_users` (present) | C.R.S. § 6-1-1704(1), (2) | consumer | …May be met by a prominent public notice at points of consumer interaction (§ 6-1-1704(2)). Prior to a deployer using a covered ADMT… |
| Consumers and service users | Texas TRAIGA (HB 149) | `complaint_mechanism` (present) | Bus. & Com. Code § 552.102 | consumer | …mechanism on the attorney general's Internet website through which a consumer may submit a complaint under this chapter to the attorney general.  "… |
| Consumers and service users | Texas TRAIGA (HB 149) | `impact_assessment` (absent) | — | consumers | …ust include “a benefit assessment that addresses potential impacts on consumers, privacy, and public safety” (§ 553.052(b)(2)); that applies to sandb… |
| Consumers and service users | Texas TRAIGA (HB 149) | `transparency_users` (partial) | Bus. & Com. Code § 552.051(b), (f) | consumers | …available an artificial intelligence system intended to interact with consumers shall disclose to each consumer, before or at the time of interaction… |
| Consumers and service users | Utah AI Policy Act | `gpai_obligations` (absent) | — | consumers | …s such. Chapter 77 binds those who use generative AI to interact with consumers; that is coded under transparency to users.   ""… |
| Consumers and service users | Utah AI Policy Act | `prohibited_practices` (absent) | — | consumer | …ed. § 13-77-102 provides that use of generative AI is no defence to a consumer protection violation.   ""… |
| Consumers and service users | Utah AI Policy Act | `territorial_scope` (absent) | — | consumer | …state” (§ 13-72-401(1)); the disclosure duties attach to suppliers in consumer transactions and to regulated occupations without a territorial rule.… |
| Consumers and service users | Utah AI Policy Act | `transparency_users` (present) | Utah Code § 13-77-103(1)(a), (2) | consumer | …Two duties: on a clear request in consumer transactions; and up front, without a request, for regulated occupati… |
| Job applicants and jobseekers | Korea AI Basic Act | `high_risk_categories` (present) | Article 2(4) | hiring | …significant effect on an individual’s rights and obligations, such as hiring and loan screening {"term": "고영향 인공지능 (high-impact AI)", "areas": ["e… |
| Job applicants and jobseekers | California CCPA regulations (ADMT, risk assessments, cybersecurity audits) | `accuracy_security` (partial) | Cal. Code Regs. tit. 11, § 7221(b)(2)(B), (b)(3)(B) | hiring | …ion for two exceptions to the opt-out right (admission, acceptance or hiring decisions; allocation of work and compensation). The cybersecurity au… |
| Job applicants and jobseekers | California CCPA regulations (ADMT, risk assessments, cybersecurity audits) | `redress` (present) | Cal. Code Regs. tit. 11, § 7221(a), (b)(1) | hiring | …overturn the decision (§ 7221(b)(1)); no opt-out is owed for certain hiring, admission and work-allocation uses (§ 7221(b)(2), (3)). No retaliati… |
| Migrants, refugees and non-citizens | EU AI Act | `high_risk_categories` (present) | Article 6(1), (2); Annex III; Annex I | migration | …gement", "essential private and public services", "law enforcement", "migration, asylum and border control", "administration of justice and democrati… |
| Older people | China Interim Measures for Anthropomorphic AI Interaction Services | `impact_assessment` (absent) | — | elderly | …andling of users’ extreme situations and protection of minors and the elderly, is coded under conformity assessment.   ""… |
| Patients and people seeking care | Italy Law 132/2025 on AI | `accuracy_security` (partial) | Art. 7(6); Art. 3(6) | patient | …ified and updated in order to minimise the risk of errors and improve patient safety. ""… |
| Patients and people seeking care | Italy Law 132/2025 on AI | `transparency_users` (present) | Art. 11(2); Art. 7(3); Art. 13(2) | patient | …Sector duties: employers towards workers (Article 11(2)); the patient’s right to be informed that AI technologies are used (Article 7(3));… |
| Students and learners | Korea AI Basic Act | `high_risk_categories` (present) | Article 2(4) | student | …es affecting the public (eligibility for public services, charges)", "student evaluation in early childhood, primary and secondary education", "oth… |
| vulnerable groups (no code) | EU AI Act | `prohibited_practices` (present) | Article 5(1), (1a), (1b) (as amended 2026) | vulnerabilities | …["subliminal, manipulative or deceptive techniques (a)", "exploiting vulnerabilities (b)", "non-consensual intimate or sexually explicit material (ba)", "… |
| vulnerable groups (no code) | Korea AI Basic Act Enforcement Decree | `ai_definition` (absent) | — | vulnerable | …ence; the definitions are in Article 2 of the Act. It defines the “AI-vulnerable groups” of Article 3(5) of the Act (Article 1-2).   ""… |
| vulnerable groups (no code) | Korea AI Basic Act Enforcement Decree | `impact_assessment` (partial) | Article 28(1), (2) | vulnerable | …contain: the persons or groups likely to be affected (with regard to vulnerable groups), the fundamental rights concerned, social and economic effect… |
| vulnerable groups (no code) | Korea AI Basic Act | `application_dates` (present) | Addenda (Act No. 20676), Article 1 proviso; Addenda (Act No. 21311); Articles 15 and 15-2 (application-date marks) | vulnerable | …amended provisions (including the second sentence of Article 35(1) on vulnerable groups) taking effect six months after promulgation. A further amendm… |
| vulnerable groups (no code) | Korea AI Basic Act | `impact_assessment` (partial) | Article 35(1) | vulnerable | …amendment the assessment must take account of the characteristics of vulnerable groups. Public bodies are to give priority to products and services t… |
| Workers | EU AI Act | `high_risk_categories` (present) | Article 6(1), (2); Annex III; Annex I | workers | …infrastructure", "education and vocational training", "employment and workers management", "essential private and public services", "law enforcemen… |
| Workers | EU AI Act | `prohibited_practices` (present) | Article 5(1), (1a), (1b) (as amended 2026) | at work | …ed scraping for facial recognition databases (e)", "emotion inference at work and in education (f)", "biometric categorisation by sensitive charact… |
| Workers | Italy Law 132/2025 on AI | `transparency_users` (present) | Art. 11(2); Art. 7(3); Art. 13(2) | employers | …Sector duties: employers towards workers (Article 11(2)); the patient’s right to be informed t… |
| Workers | California SB 53 | `complaint_mechanism` (partial) | Bus. & Prof. Code § 22757.13(a) | employees | …e public, rather than a complaint procedure about violations. Covered employees may also report to the Attorney General (Labor Code § 1107.1). The Of… |
| Workers | California SB 53 | `redress` (partial) | Labor Code § 1107.1(f), (h) | employees | …Remedies exist only for covered employees (whistleblower protection: civil action, injunctive relief). No remed… |

## 7. Decisions needed

1. **Finance and insurance as one sector?** It changes the hub's current list. The alternative keeps two codes and leaves the Incident Map's 11 "finance, credit and insurance" cases under finance only.
2. **"Public finance" in three observatory lists** (impact assessments, evaluations, standards) is counted under "finance" by the hub today. It should move to public administration or tax, or the label should change.
3. **Internal administration** (2,155 register systems): in or out of the "public services" lens?
4. **Tax, housing, consumer platforms:** which of the owner's eight industries, if any, do they join?
5. **"Consumer protection" and "data protection" in Law & Standards:** sectors or fields of law?
6. **Ten added group codes:** keep all, or only the owner's nine plus "other, as stated"?
7. **One person described by a characteristic** (7 wordings): does such a case count under the group?
8. **Older people:** which age threshold, if any, maps without the word "older"?
9. **The 66 wordings and the Matrix candidates** go to a review queue. A controlled `affected_group_codes` field beside the free text would store the approved result; the free text stays as the record's own words.
10. **Fill the empty fields first.** A lens over impact assessments or evaluations has nothing to show until a person quotes the affected groups from the documents.

## Limits

- Read from a scratch build database, not production. Counts are those of 1 December 2026.
- The keyword rules read English wordings written by aipolicy's collectors, not the sources themselves. A wording can understate what the source says.
- Counts by group are counts of cases whose wording names the group. They are not rates and say nothing about groups the sources do not name.
- No mapping here has been approved. First release needs the independent check; later changes need a person.


## Lead decisions (1 Dec 2026, delegated by the owner)
1. Finance and insurance: one sector "Finance and insurance" (matches the Incident Map code).
2. "Public finance" (tax, budgets) is relabelled and counted under "Public services — public finance", not under finance.
3. "Internal administration" register systems are shown as their own category and excluded from the default public-services lens (toggle to include).
4. "Consumer protection" and "data protection" are fields of law, not sectors; they move to a "field of law" facet.
5. Keep all 19 group codes (the owner's nine plus ten frequent in the data).
6. A case about one individual counts under a group only when its sources frame the harm as affecting that group; otherwise it is recorded as an individual case with the stated characteristic, not counted in group totals.
