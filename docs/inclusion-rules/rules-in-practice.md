# Inclusion rules: Rules in Practice Tracker (duties on the state, deliveries, governance observations)

Version 1, 8 Dec 2026. Read `COMMON.md` first. This adjudication group holds duties on the state (`sd_duties`), their
delivery rows and versions (`sd_delivery`, `sd_delivery_version`), research lines proposing duties or facts
(`research_line`), Governance Implementation observations (`gov_observations`) and a standards adoption
(`std_adoptions`). Sources of the existing method: `docs/STATE-DUTIES-METHOD.md` (section 3, the four tests),
`docs/codebooks/governance-implementation.md`, `docs/GOVERNANCE-IMPLEMENTATION.md`,
`api/data/research-2026-12/p3-rules-in-practice/SEARCH-RULES.md`.

## Part 1. Duties on the state: what counts as a record

One duty = one **provision** of a law (or executive order) that obliges a government body to do **one act that leaves an
official public trace**. Each later fulfilment of the same provision (a revised plan, the next periodic report) is a new
**version** of that duty's delivery row, never a second duty.

A research line becomes a duty only through these tests, with the law's text quoted verbatim from an opened official
text (the judge supplies the quote if the line lacks it).

| # | Question | If no |
|---|---|---|
| D1 | Is there **no** published duty for the same provision (law + article/section)? If there is, is the line's fact a new fulfilment or status of it? Then it is a version or a fact on that row. | `DUPLICATE` / `MERGE_AS_UPDATE` |
| D2 | Is the law's own text opened and quoted, with "shall"/"must" (or the same in its language) addressed to a government body? A ministry or agency page, a government response or an announcement is not the law's text. | `NO_LEGAL_DUTY` |
| D3 | Is the act a **single act with an official public trace**: something the government publishes or announces, a designation or rule in a gazette, a report laid before parliament or published, a body set up by an act, a facility opened? **No** for: a standing instruction with no single act (use certain words, cooperate); a submission to the head of state or government, a minister or the Governor that the text does not require to be published; a classified product; a framework negotiated in private with companies. | `NOT_PUBLIC_ACT` (final) |
| D4 | Is it a duty on the government, not on parliament to pass a law, and not an application date of the law itself? | `NO_LEGAL_DUTY` |

## Part 2. Delivery rows and research leads

| # | Question | If no |
|---|---|---|
| P1 | Does the status shown meet the evidence the method requires (done: official source with words and date; no official notice found: a record of every declared place searched; otherwise "not yet checked" or "not yet due")? A passed deadline without a full search is "not yet checked", never "no official notice found". | fix the status, never reject |
| P2 | A research lead that is evidence for a delivery row or a related fact on a duty: is its source opened (C1/C2) and does it add a fact not already on the row (a date, a step, a part delivered)? A lead whose fact is already on the row from an equal or stronger source is closed as `MERGE_AS_UPDATE` (its address may be added as a second source). | `MERGE_AS_UPDATE` / `SOURCE_NOT_OPENED` |

## Part 3. Governance observations: what counts as a record

One observation = one **indicator value for one jurisdiction and year**, with a source that supports that value under the
indicator's definition. Indicator definitions used in the disagreements:

- **GOV-LEG-03 National AI strategy adopted = yes** when an opened official source shows a national AI (or data and AI)
  strategy, plan or policy that the national government adopted, approved or **published as its own strategy**: by the head
  of state or government, the cabinet, a ministry, or a government agency or department publishing it on the government's
  behalf. Who drafted it (an expert committee, consultants) does not matter. **No** for a text published as a draft, for
  consultation, or as an expert proposal that the government has not published as its strategy.

| # | Question | If no |
|---|---|---|
| G1 | Does the observation rest on a published Law & Standards record that is still published (not withdrawn)? | `WITHDRAWN_BASIS` (final) |
| G2 | Does an opened source support the coded value under the indicator's definition? The repair search (C3) is mandatory: the government's own page replaces a source that does not name the instrument. A count must be re-counted against the live source. | `SOURCE_DOES_NOT_SUPPORT` / `COUNT_MISMATCH` (re-admit) |
| G3 | Is the status shown by an official, current source (not a draft or pending item reported as adopted)? | `STATUS_UNSUPPORTED` (re-admit) |

## Boundary cases (from the 8 Dec 2026 disagreements)

| Case | Why it was hard | Decision under these rules |
|---|---|---|
| gov_observations:79 France and :98 Saudi Arabia, GOV-LEG-03 = yes | The cited scanner page does not name the strategy; B opened the government's own pages (DGE; SDAIA), A could not reach them | C1 + G2: the official pages are in the fetch log and support the value. **Publish with fixes** (source replaced). |
| gov_observations:84 Italy, GOV-LEG-03 = yes | The official page says the Strategia Italiana per l'IA 2024-2026 was "elaborated by a committee of experts to support the Government"; A: an expert text, not an adoption; B: published by the Government's agency | Definition: published by a government department as Italy's strategy; the drafter does not matter. **Publish with fixes**, noting the expert committee. |
| RIP-2026-12-014, EO 14434 Sec. 2(a): use "Super Intelligence" in official correspondence | A: a duty with no deadline; B: a standing instruction with no single act | D3: standing instruction. **Reject `NOT_PUBLIC_ACT`**. |
| RIP-2026-12-015 (EO 14434 Sec. 3(b)), RIP-2026-12-018 (California EO N-9-26 para. 3) | Submissions to the President or the Governor that need not be public; A coded them "not assessed" | D3: no official public trace required. **Reject `NOT_PUBLIC_ACT`**. |
| RIP-R2-012, EO 14409 Sec. 3: classified benchmarking process and a voluntary framework with developers | Same | D3: classified product and a privately negotiated framework. **Reject `NOT_PUBLIC_ACT`**. |
| RIP-2026-12-020, Japan's second AI Basic Plan (14 July 2026) | A: a new version of the Article 18 duty already published (first plan); B: a new duty, done | D1: same provision. **Reject `MERGE_AS_UPDATE`**; the second plan becomes a delivery version of the Article 18 row. |
| RIP-R2-019, Korea Enforcement Decree approved by the State Council on 20 January 2026 | A: not needed (the row was fixed from law.go.kr) and the ministry page did not open for A; B opened it | C1: the release is in the fetch log. P2: it adds the State Council approval date, not on the row. **Publish** as a related fact of sd_delivery:388. |

## Reason codes added by this dataset

| Code | Test | Re-admit? |
|---|---|---|
| `NO_LEGAL_DUTY` | D2, D4 | yes, if the law's text is found |
| `NOT_PUBLIC_ACT` | D3 | no |
| `WITHDRAWN_BASIS` | G1 | no |
| `COUNT_MISMATCH` | G2 | yes |

## Disagreements of 8 Dec 2026

Judges A and B agreed on 373 of 382 items (97.6%; B finished after this work started, so the rate was re-checked at the
end). Of the 9 disagreements, 5 were A reject / B publish and 4 the other way. Causes:

| Cause | Items |
|---|---|
| Definition of a duty: "a single act that can be seen in public" left open whether a non-public submission, a classified product or a standing instruction counts | 4 |
| Access: one judge opened an official page the other could not reach | 3 |
| Definition of GOV-LEG-03 "adopted" | 1 |
| Unit: a later fulfilment of a published duty | 1 |

| Item | A | B | A's reason (shortened) | B's reason (shortened) | Cause |
|---|---|---|---|---|---|
| gov_observations:79: GOV-LEG-03 National AI strategy adopted — FR 2026: yes | reject | publish | The cited evidence (CMS scanner) does not name the French national AI strategy, and the government's own pages could not be re-opened on 8 Dec 2026 (economie.gouv.fr and info.gouv.fr return HTTP 403). The instrument is well … | GOV-LEG-03 FR = yes is true but the cited CMS page does not name the strategy. Re-opened the government's own page (Direction générale des Entreprises): 'le Gouvernement a lancé en 2018 une stratégie nationale pour l'intelligence … | Access: B opened the government page, A got 403 (source repair) |
| gov_observations:84: GOV-LEG-03 National AI strategy adopted — IT 2026: yes | reject | publish | The cited evidence (CMS scanner) does not name the strategy. The official page re-opened on 8 Dec 2026 (innovazione.gov.it, 22 Jul 2024) says the 'Strategia Italiana per l'Intelligenza Artificiale 2024-2026' text 'è stato … | GOV-LEG-03 IT = yes: the cited CMS page does not name the strategy, but AgID's own news page (22 July 2024) confirms publication of the full 'Strategia Italiana per l'Intelligenza Artificiale 2024-2026', drafted by an expert … | Definition: 'adopted' vs published by the government, drafted by experts |
| gov_observations:98: GOV-LEG-03 National AI strategy adopted — SA 2026: yes | reject | publish | The cited evidence (CMS scanner) does not name the National Strategy for Data and AI, and SDAIA's site does not answer from this session (8 Dec 2026). No openable source supports the record; re-collect from SDAIA's publication. | GOV-LEG-03 SA = yes is true; the cited CMS page does not name it. Re-opened SDAIA's own NSDAI page: 'The strategy approval of the Custodian of the Two Holy Mosques King Salman bin Abdulaziz Al Saud was issued on July 17, 2020.' … | Access: B opened SDAIA's page, A could not (source repair) |
| RIP-2026-12-014: Executive Order 14434: agencies to use "Super Intelligence" and "SI" in place … | publish | reject | Publish as a new duty, status not_assessed. Law quote verbatim in Executive Order 14434 of September 29, 2026 (FR Doc. 2026-20321, govinfo PDF re-opened 8 Dec 2026): 'Sec. 2. Implementation. (a) To the maximum extent permitted by … | Federal Register text re-opened (EO 14434, Sec. 2(a), 91 FR 63129): quote confirmed. It is a standing terminology instruction with no single public act to deliver (inclusion rule 3), so it cannot be tracked as a delivery. Useful … | Definition: 'single act seen in public' (standing instruction) |
| RIP-2026-12-015: Executive Order 14434, Sec. 3(b): proposed legislative language on a federal … | publish | reject | Publish as a new duty, status not_assessed (the submission goes to the President and need not be public). Law quote verbatim in Executive Order 14434 of September 29, 2026 (FR Doc. 2026-20321, govinfo PDF re-opened 8 Dec 2026), … | Federal Register text re-opened (EO 14434, Sec. 3(b)): 'Within 60 days ... shall submit' confirmed; computed date 28 Nov 2026 is right. But the act is a submission to the President that is not expected to be public (inclusion … | Definition: 'single act seen in public' (non-public submission) |
| RIP-2026-12-018: California EO N-9-26: recommendations on AI safety law amendments due to the … | publish | reject | Publish as a new duty, status not_assessed (recommendations go to the Governor's office and need not be public; deadline 16 Nov 2026 has passed, so the row reads 'not yet checked', never 'no official notice found'). Law quote … | EO N-9-26 PDF re-opened: paragraph 3 (recommendations to the Governor by 16 Nov 2026) confirmed. The act is a submission to the Governor's office that need not be public (inclusion rule 3); the deadline has passed and no search … | Definition: 'single act seen in public' (non-public submission) |
| RIP-2026-12-020: Japan: second AI Basic Plan adopted by Cabinet decision (14 July 2026) | reject | publish | Duplicate: the duty is Article 18 of the Japanese AI Promotion Act (adopt and publish the AI Basic Plan), published under RIP-2026-12-021 (first plan, Cabinet decision 23 Dec 2025). The second plan (Cabinet decision 14 Jul 2026, … | In scope: the AI Promotion Act (Act No. 53 of 2025) Art. 18 requires the Government to set the AI Basic Plan; re-opened e-Gov text supplies the missing law quote. Cabinet Office page re-opened: '令和８年７月14日 閣議決定' for the current … | Unit: later fulfilment of a published duty vs new duty |
| RIP-R2-012: Executive Order 14409, Sec. 3: classified benchmarking process and voluntary … | publish | reject | Publish as a new duty, status not_assessed (deadline 1 Aug 2026 = 60 days from 2 Jun 2026; the benchmarking process is classified, so delivery may never be publicly shown and the row must not later be read as absence). Law quote … | EO 14409 Sec. 3 re-opened and confirmed, but the core product is a classified benchmarking process and the framework is negotiated with developers; no public act is expected (inclusion rule 3), so delivery cannot be shown or … | Definition: 'single act seen in public' (classified product) |
| RIP-R2-019: Korea AI Basic Act: Enforcement Decree approved by the State Council on 20 … | reject | publish | Not needed as a separate record and its source cannot be re-opened (MSIT press page returns HTTP 400 on 8 Dec 2026). The fact it supports is now recorded on sd_delivery:388 from the official law.go.kr text of the Enforcement … | Evidence for sd_delivery:388 (Korea Enforcement Decree). MSIT press release re-opened, including its attached text: '26년 1월 20일 국무회의 의결을 거쳐, 26년 1월 22일부터 인공지능 기본법이 시행된다.' The Decree was approved by the State Council on 20 Jan … | Access (HTTP 400 for A) and redundancy of a lead whose fact is on the row |

## Test of these rules

Method as in `enforcement.md` (`tests/rules-in-practice-evidence.jsonl`, `tests/rules-in-practice-results.json`).

| | Items | Two passes agree | Match the earlier agreed decision |
|---|---|---|---|
| Disagreement set | 9 | 9 (100%): 4 publish (France, Italy, Saudi Arabia, Korea lead), 5 reject | (no tie-break yet) |
| Agreed controls | 4 | 4 (100%) | 4 of 4 |

Agreement estimate for the whole group: before 97.6% (373/382); with these rules about 99%. The 270 Member-State
placeholder rows (agreed publish as "not yet checked") are mechanical and carry no inclusion risk.
