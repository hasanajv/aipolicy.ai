# aipolicy Registry — research data dictionary

Instrument `aipolicy-registry-report`, version `2.0.0-draft`. Generated from the codebook; do not edit by hand.

## How the data is collected

- Anonymous self-report via a 9-step web/app form; all items except those marked **required** are optional.
- Answers are stored as **codes**, not labels. Labels may be reworded between versions; codes are stable. A code is never reused for a different meaning.
- Options of items marked *randomised* are shown in random order (anchors such as "Unsure" stay last); the order shown is recorded in `<item>_presentation_order` so order effects can be modelled.
- Respondents are self-selected. The dataset describes **reported experiences**, not prevalence. Do not compute population rates from it.

## Missing-data codes

| Code | Meaning |
|---|---|
| `pnts` | Respondent chose 'Prefer not to say' |
| `dk` | Respondent chose 'Don't know' / 'Unsure' |
| `NA` | Item not shown (skip logic) |
| `(empty)` | Shown but left blank |

Multi-select items: `<item>_answered` = 0 means the respondent selected nothing; the indicator columns are then empty (not 0).

## Export protections

- One row per report; rows are shuffled. `research_id` is random and cannot be linked to a reporter's reference ID.
- Submission date is reduced to the month. No free text (story, notes, organisation, system, link) and no contact details are ever exported.
- k-anonymity (default k = 5) on country × age × gender: small cells are generalised to region (`k_generalised` = 1), then age and gender are suppressed (2), then country is suppressed (3).
- `scope=internal`: reports with research consent. `scope=external`: only reports whose author also consented to sharing with vetted researchers (`consent_share`). Every export is logged with its purpose.
- `possible_duplicate` = 1 when another report has an identical normalised story (keyed fingerprint).

## Items

### `sector` — Which sector did this happen in?

Step 1 (The basics) · single · **required**

| Code | Label | annexIII |
|---|---|---|
| `employment_recruitment` | Hiring & HR / Recruitment | III-4(a) |
| `employment_management` | Workplace performance / scoring | III-4(b) |
| `credit` | Credit & lending | III-5(b) |
| `insurance` | Insurance (health, auto, life) | III-5(c) |
| `health` | Healthcare — diagnosis / triage | III-5(a)/Art.6(1) |
| `justice` | Justice / sentencing / pre-trial | III-8(a) |
| `law_enforcement` | Policing / predictive policing | III-6 |
| `migration_border` | Immigration / visa / border | III-7 |
| `education` | Education — admissions / grading | III-3 |
| `public_services` | Welfare / tax / public services | III-5(a) |
| `housing` | Housing / rental / tenant screening |  |
| `biometrics` | Facial recognition / biometrics | III-1 |
| `advertising_moderation` | Advertising / content moderation |  |
| `generative_ai` | Generative AI — chatbot / image / voice | Art.50 |
| `other` | Other |  |

### `decision_outcome` — What happened as a result?

Step 1 (The basics) · single · **required**

| Code | Label |
|---|---|
| `denied` | Rejected or denied (application, claim, benefit) |
| `flagged` | Flagged for investigation or extra scrutiny |
| `worse_terms` | Given a worse price, rate, limit or ranking |
| `restricted` | Content, account or access restricted or removed |
| `authorities` | Reported, detained or investigated by authorities |
| `employment_action` | Dismissed, demoted or disciplined at work |
| `care_delayed` | Care, service or support delayed or denied |
| `other` | Other adverse outcome |

### `country` — Country where it happened

Step 1 (The basics) · single · **required**

| Code | Label | region |
|---|---|---|
| `AR` | Argentina | Latin America |
| `AU` | Australia | Oceania |
| `AT` | Austria | EU/EEA |
| `BD` | Bangladesh | Asia |
| `BE` | Belgium | EU/EEA |
| `BR` | Brazil | Latin America |
| `CA` | Canada | North America |
| `CL` | Chile | Latin America |
| `CN` | China | Asia |
| `CO` | Colombia | Latin America |
| `CZ` | Czechia | EU/EEA |
| `DK` | Denmark | EU/EEA |
| `EG` | Egypt | Africa |
| `FI` | Finland | EU/EEA |
| `FR` | France | EU/EEA |
| `DE` | Germany | EU/EEA |
| `GH` | Ghana | Africa |
| `GR` | Greece | EU/EEA |
| `HU` | Hungary | EU/EEA |
| `IN` | India | Asia |
| `ID` | Indonesia | Asia |
| `IE` | Ireland | EU/EEA |
| `IL` | Israel | Middle East |
| `IT` | Italy | EU/EEA |
| `JP` | Japan | Asia |
| `KE` | Kenya | Africa |
| `MY` | Malaysia | Asia |
| `MX` | Mexico | Latin America |
| `MA` | Morocco | Africa |
| `NL` | Netherlands | EU/EEA |
| `NZ` | New Zealand | Oceania |
| `NG` | Nigeria | Africa |
| `NO` | Norway | EU/EEA |
| `PK` | Pakistan | Asia |
| `PE` | Peru | Latin America |
| `PH` | Philippines | Asia |
| `PL` | Poland | EU/EEA |
| `PT` | Portugal | EU/EEA |
| `RO` | Romania | EU/EEA |
| `RU` | Russia | Europe (non-EU) |
| `SA` | Saudi Arabia | Middle East |
| `SG` | Singapore | Asia |
| `ZA` | South Africa | Africa |
| `KR` | South Korea | Asia |
| `ES` | Spain | EU/EEA |
| `SE` | Sweden | EU/EEA |
| `CH` | Switzerland | Europe (non-EU) |
| `TH` | Thailand | Asia |
| `TR` | Turkey | Europe (non-EU) |
| `UA` | Ukraine | Europe (non-EU) |
| `AE` | United Arab Emirates | Middle East |
| `GB` | United Kingdom | Europe (non-EU) |
| `US` | United States | North America |
| `VN` | Vietnam | Asia |
| `other` | Other / not listed |  |
| `pnts` | Prefer not to say |  |

### `timing` — When did this happen?

Step 1 (The basics) · single

| Code | Label | value |
|---|---|---|
| `dk` | Don't recall exactly |  |
| `lt_1m` | Within the last month | 1 |
| `1_6m` | 1–6 months ago | 2 |
| `6_12m` | 6–12 months ago | 3 |
| `1_2y` | 1–2 years ago | 4 |
| `gt_2y` | More than 2 years ago | 5 |

### `channel` — How did you deal with the organisation?

Step 1 (The basics) · single · *new in v2*

| Code | Label |
|---|---|
| `online` | Online form, website or app |
| `bot` | Chatbot or automated phone line |
| `staff` | In person or by phone with staff |
| `post_email` | By post or email |
| `none` | Not at all — it happened without my involvement |
| `dk` | Don't recall |

### `ai_involvement` — How do you know AI or automation was involved?

Step 2 (Was this AI?) · single · **required**

| Code | Label |
|---|---|
| `told` | I was told a system / algorithm made or supported the decision |
| `strong_suspicion` | I strongly suspect it — speed, no human contact, generic wording |
| `unsure` | I'm not sure, but something felt automated |
| `human_with_tool` | A human made the call, but used an AI tool or score |

### `confidence` — How confident are you that AI or automation was involved?

Step 2 (Was this AI?) · single

| Code | Label | value |
|---|---|---|
| `5` | Very confident | 5 |
| `4` | Fairly confident | 4 |
| `3` | Somewhat | 3 |
| `2` | Not very | 2 |
| `dk` | Don't know |  |

### `disclosure` — Were you told that an automated system was used?

Step 2 (Was this AI?) · single · *new in v2*

| Code | Label |
|---|---|
| `before` | Yes — before the decision |
| `after` | Yes — but only afterwards |
| `on_request` | Only after I asked |
| `no` | No |
| `dk` | Don't know |

### `explanation` — Were you given reasons for the decision?

Step 2 (Was this AI?) · single · *new in v2*

| Code | Label |
|---|---|
| `specific` | Yes — specific reasons about my case |
| `generic` | Yes — but only a generic or standard reply |
| `none` | No reasons were given |
| `refused` | I asked, and was refused |
| `not_asked` | I didn't ask |

### `role` — Your role in this report

Step 3 (About you) · single

| Code | Label |
|---|---|
| `pnts` | Prefer not to say |
| `self` | I was personally affected |
| `family` | A family member / someone I care for was affected |
| `insider` | I'm an employee / whistleblower of the organisation |
| `journalist_researcher` | I'm a journalist / researcher |
| `representative` | I'm a lawyer / advocate representing someone |

### `age` — Your age

Step 3 (About you) · single

| Code | Label |
|---|---|
| `pnts` | Prefer not to say |
| `u18` | Under 18 |
| `18_24` | 18–24 |
| `25_34` | 25–34 |
| `35_44` | 35–44 |
| `45_54` | 45–54 |
| `55_64` | 55–64 |
| `65_plus` | 65+ |

### `gender` — Your gender

Step 3 (About you) · single

| Code | Label |
|---|---|
| `pnts` | Prefer not to say |
| `female` | Female |
| `male` | Male |
| `nonbinary_other` | Non-binary / other |

### `org` — Company or organisation

Step 4 (The system) · text · free text, never exported

### `system` — App or system name

Step 4 (The system) · text · free text, never exported

### `link` — Link to the platform, app or page

Step 4 (The system) · text · free text, never exported

### `system_type` — What did the system do, as far as you can tell?

Step 4 (The system) · multi · *new in v2*

| Code | Label |
|---|---|
| `scoring` | Scored, ranked or rated me |
| `biometric_id` | Checked my identity, face or voice |
| `risk_fraud` | Flagged me as a fraud or risk |
| `moderation` | Filtered or moderated content |
| `generative` | Generated text, images or answers |
| `dk` | Don't know |

### `bias_basis` — What do you think this was about?

Step 5 (The bias & harm) · multi · **required** · randomised · GDPR Art. 9 special-category data

| Code | Label |
|---|---|
| `race_ethnicity` | Race / ethnicity |
| `gender_sex` | Gender / sex |
| `age` | Age |
| `disability` | Disability |
| `nationality_migration` | Nationality / immigration status |
| `religion_belief` | Religion / belief |
| `socioeconomic` | Socio-economic / class |
| `sexual_orientation` | Sexual orientation |
| `language_accent` | Language / accent |
| `health` | Health status |
| `criminal_record` | Criminal record |
| `dk` | Unsure / unclear |

### `identifies` — Do you share the characteristic(s) you selected?

Step 5 (The bias & harm) · single · GDPR Art. 9 special-category data · *new in v2*

| Code | Label |
|---|---|
| `yes` | Yes |
| `perceived` | No — I was treated as if I did |
| `na` | Not applicable — I'm reporting for someone else |
| `pnts` | Prefer not to say |

### `severity` — How severe was the impact on you?

Step 5 (The bias & harm) · single · **required**

| Code | Label | value |
|---|---|---|
| `1` | Minor inconvenience | 1 |
| `2` | Some frustration or delay | 2 |
| `3` | Material impact (money, time, opportunity) | 3 |
| `4` | Serious harm (job, housing, health, safety) | 4 |
| `5` | Life-altering / irreversible | 5 |

### `harm_types` — What kind of harm was it?

Step 5 (The bias & harm) · multi · *new in v2*

| Code | Label |
|---|---|
| `financial` | Money lost or extra cost |
| `opportunity` | Lost job, income or opportunity |
| `access` | Lost access to a service or benefit |
| `health_safety` | Health or safety |
| `psychological` | Stress or emotional harm |
| `reputation` | Reputation |
| `legal` | Legal trouble |
| `privacy` | Privacy intrusion |
| `none` | None of these |

### `people_affected` — Roughly how many others do you think were affected?

Step 5 (The bias & harm) · single

| Code | Label | value |
|---|---|---|
| `just_me` | Just me | 1 |
| `handful` | A handful | 2 |
| `dozens` | Dozens | 3 |
| `hundreds` | Hundreds | 4 |
| `thousands_plus` | Thousands or more | 5 |
| `dk` | Don't know |  |

### `human_review` — Was human review available?

Step 6 (Evidence & recourse) · single

| Code | Label |
|---|---|
| `dk` | Don't know |
| `yes` | Yes — a human looked at it |
| `offered_not_done` | Offered but never happened |
| `no` | No — fully automated |

### `challenge` — Did you challenge or appeal the decision?

Step 6 (Evidence & recourse) · single · *new in v2*

| Code | Label |
|---|---|
| `no` | No |
| `no_route` | I tried, but couldn't find how |
| `pending` | Yes — still waiting |
| `overturned` | Yes — the decision was changed |
| `upheld` | Yes — the decision stood |

### `evidence` — Evidence you have

Step 6 (Evidence & recourse) · multi

| Code | Label |
|---|---|
| `screenshots` | Screenshots |
| `correspondence` | Emails / letters |
| `decision_document` | Official decision document |
| `recording` | Recording (audio/video) |
| `witness` | Witness account |
| `none_yet` | None yet |

### `desired_outcomes` — What outcome would you want, if any?

Step 6 (Evidence & recourse) · multi

| Code | Label |
|---|---|
| `correction` | Correction of the decision |
| `disclosure` | Public disclosure of the practice |
| `policy_change` | Policy or regulatory change |
| `compensation` | Compensation for harm |
| `apology` | An apology / acknowledgement |
| `record_only` | Just wanted this on record |

### `story` — What happened?

Step 7 (Your story) · longtext · **required** · free text, never exported

### `comparator` — Do you know of someone in a similar situation who got a different result?

Step 7 (Your story) · single · *new in v2*

| Code | Label |
|---|---|
| `yes` | Yes |
| `no` | No |
| `dk` | Don't know |

### `additional_notes` — Anything else we should know? (optional)

Step 7 (Your story) · longtext · free text, never exported

## Consents

| Column | Wording |
|---|---|
| `consent_research` | aipolicy may store this report securely for research into AI bias and discrimination. |
| `consent_publish` | aipolicy may publish an anonymised, aggregated summary in research, statistics or media. No identifying details, ever. |
| `consent_share` | aipolicy may share a coded, de-identified version of my answers — never my story or contact details — with vetted university researchers under a data-use agreement. |
| `consent_quote` | aipolicy may quote short passages from my story, with anything identifying removed. |
| `consent_contact` | aipolicy may contact me if a journalist, regulator or researcher is investigating a similar case (requires contact details). |

The SHA-256 (first 16 hex) of the exact consent wording is stored with each report as `consent_text_hash`.

## Analyst notes

- `sector_annex_iii` is the EU AI Act Annex III point the sector most often falls under. It is an aid for grouping, not a legal classification of the system involved.
- `severity` is an ordinal 1–5 self-rating; treat as ordinal, not interval.
- `confidence_value`, `timing_value` and `people_affected_value` are ordinal; `dk` maps to empty.
- v1 reports (`instrument_version` = 1) are mapped onto v2 codes; items introduced in v2 are empty for them.
