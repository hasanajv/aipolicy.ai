# Intelligence Hub: verification of the research snapshot 2026-11

Report date: 17 November 2026. Method: [HUB-VERIFICATION.md](HUB-VERIFICATION.md). Tables too long for this file:
[HUB-VERIFICATION-APPENDIX-2026-11.md](HUB-VERIFICATION-APPENDIX-2026-11.md). Every source check and decision behind
the numbers: `api/data/snapshot-2026-11/verification/baseline-2026-11.json`.

## Summary

The research snapshot ("Global AI Policy Country Database, snapshot 2026-11") was coded on 16 November 2026 mostly
from search-result summaries. It was imported as 538 pending proposals: 389 records and 149 institutions. On
17 November 2026 every proposal and every source link was put through the verification engine. Nothing was approved,
published or edited.

- **Primary-source verification was completed for 53 of 389 records** (42 by the baseline run, 4 more when
  doubtful contradictions were rechecked, 7 more by hand in the flagged cases). One further record of 389 is verified
  by several independent sources.
- **335 of 389 records are not verified.** 109 could not be verified from the sources that were read, 101 rest on a
  single secondary source, 55 are partly verified, 48 had no retrievable source (40 blocked, 8 broken links), 19 are
  contradicted by a source and 3 are outdated.
- **34 of 149 institutions are verified** (22 against an official source, 12 by several independent sources).
  115 of 149 are not.
- **461 of 595 distinct source addresses were retrieved** in the baseline run. 134 of 595 were not: sites that refuse
  automated access, broken links, timeouts and errors.
- **457 of 538 proposals need a person** before anyone can rely on them.
- Three of the four priority cases were settled against official records (Kenya, Nigeria, Colorado). One could not be
  checked at all (Iran: no Iranian official site is reachable from this network).

A low verification count is the expected result for a dataset coded from search summaries. It is a statement about
the evidence, not a finding that the records are wrong.

## 1. What was actually done

| | |
|---|---|
| Date | 17 November 2026 (all times UTC) |
| Engine | `verify-engine 1.0` for the baseline run and the flagged cases; `verify-engine 1.1` (stricter contradiction guards) for the recheck |
| Database | a fresh PGlite database: all migrations, then `npm run hub:import-snapshot` (538 proposals), then the runs below |
| AI model | OpenAI `gpt-5-mini` (served as `gpt-5-mini-2025-08-07`), low reasoning effort, prompt `api/prompts/intel-verify.md` version `87efde0cb61d` |
| Identification | `aipolicy-research-verifier/1.0 (+https://aipolicy.ai/intelligence-hub/methodology/; source verification, low volume)` |
| Politeness | robots.txt honoured; one request per host at a time, at least 1.5 seconds apart; 25 second timeout; no retries |

Three runs are stored and exported:

| Run | Kind | Time | Subjects | Source checks | AI calls | AI cost |
|---|---|---|---|---|---|---|
| Baseline verification of research snapshot 2026-11 | baseline | 11:35 to 11:59 | 538 of 538 | 937 (595 distinct addresses) | 563 | US$1.617 |
| Flagged cases 2026-11 | manual | 12:01 to 12:03 | 13 | 25 | 0 | 0 |
| Recheck of subjects the baseline marked contradicted | recheck | 12:08 to 12:12 | 48 | 71 (66 distinct addresses) | 62 | US$0.183 |

Requests made: in the baseline, one page request for each of the 595 distinct addresses and one robots.txt request
per host (about 390); 46 of those pages were then opened in a browser. The recheck requested 66 addresses again
(5 in a browser) and the flagged cases 25. 625 AI calls were made; none failed. AI cost of the stored runs:
**US$1.80**. Two small trial runs on 14 and 30 proposals, made in throwaway databases while the engine was being
tuned, cost a further US$0.20; their results were discarded and are not in any figure here. Total AI spend: about
US$2.00 of the US$5 budget. The budget was not reached, so no source was left unassessed for cost.

What the engine did for each proposal: retrieved each cited source; stored the text; matched title, numbers and dates
in the text; sent the claims and at most about 12,000 characters of relevant passages to the model; checked every
quote the model returned against the stored text; discarded what could not be found; decided an outcome.
In the baseline, 162 verdicts were discarded because the model's quote was not word for word in the retrieved text.

What was **not** done: no login, no paywall, no CAPTCHA was passed. No source was marked as supporting anything
without its text being retrieved. No proposal field was changed. No proposal was approved or published.

## 2. Inventory before verification

| | Count |
|---|---|
| Jurisdiction rows in the snapshot files | 197 |
| Instrument rows in the snapshot files | 401 (354 in the five regional files, 47 in the international file) |
| Proposals created by the import | 538: 389 records and 149 institutions |
| Rows not imported | 25 not mappable (8 country groups, 10 bodies marked planned or not verified, 4 rows naming several bodies, 3 others); 12 skipped as duplicates; 646 membership rows (not a proposal type) |
| Source references on the proposals | 937: 491 on records, 446 on institutions |
| Distinct source addresses | 595, on 384 hosts |

**Duplicates.** The import skipped 12 rows as duplicates (the same country and title, or the same body named twice).
Verification found no further duplicate among the 538 proposals. It did find one pair that describes two sides of one
event: the Colorado AI Act (SB 24-205) and SB 26-189, which repealed and reenacted it.

**Records by type** (389): 68 laws, 63 national AI strategies, 62 guidelines, 52 bills, 37 regulations or decrees,
32 policy statements, 21 action plans, 18 declarations, 10 executive orders, 26 other (treaties, recommendations,
standards, partnerships, binding guidance).

**Recorded status** (389): 199 adopted, 95 in force, 50 "drafted" (the snapshot's "proposed"), 23 in preparation,
12 partially applicable, 3 withdrawn, 2 repealed, 2 expired, 3 with no status.

**Source quality before any check.** The tier comes from the host of the link, not from the column the snapshot put
it in.

| Best link a record has | Records | of 389 |
|---|---|---|
| Tier 1, an official primary host | 182 | 182 of 389 |
| Tier 2, an international organisation | 33 | 33 of 389 |
| Tier 3, a reputable secondary source | 104 | 104 of 389 |
| Tier 4, anything else | 70 | 70 of 389 |

So 207 of 389 records had no official primary link at all before verification started. 176 records carry a link the
snapshot calls "official". For 17 of those 176 the host is not an official national one: 8 are pages of
international organisations (for example FAOLEX for the Kyrgyz Digital Code) and 9 are secondary sites (for example
lex.ao, a private legal database).

| Distinct addresses by tier | Addresses | of 595 |
|---|---|---|
| Tier 1 | 192 | 192 of 595 |
| Tier 2 | 40 | 40 of 595 |
| Tier 3 | 216 | 216 of 595 |
| Tier 4 | 147 | 147 of 595 |

**Missing dates.** 11 of 389 records have no date of any kind. 19 legal records are recorded as in force or
partially applicable without an entry-into-force date. 5 records are recorded as adopted without an adoption date.

**Institutions.** Each institution proposal cites the sources of its country row (between 1 and 4 links), not a source
chosen for that body. That is the main reason so few are verified.

## 3. Results

### 3.1 Records

Current state: the latest decision for each record, whichever run made it.

| Outcome | Records | of 389 | After the baseline run alone |
|---|---|---|---|
| Verified against an official primary source | 53 | 53 of 389 | 42 of 389 |
| Verified by several independent sources | 1 | 1 of 389 | 1 of 389 |
| Partially verified (existence supported; status or dates not) | 55 | 55 of 389 | 50 of 389 |
| Secondary source only | 101 | 101 of 389 | 94 of 389 |
| Contradicted by a source | 19 | 19 of 389 | 46 of 389 |
| Outdated | 3 | 3 of 389 | 2 of 389 |
| Unable to verify (sources read; they do not establish the record) | 109 | 109 of 389 | 104 of 389 |
| Access blocked (no source could be retrieved) | 40 | 40 of 389 | 42 of 389 |
| Broken link (no source exists at the address) | 8 | 8 of 389 | 8 of 389 |

Of the 53 records verified against a primary source, 7 still carry a "needs a person" flag because a reviewer's
manual check produced them. The list of the 53 is in appendix B.

The three confidences, baseline run, 389 records:

| Confidence | high | medium | low | none or not assessed |
|---|---|---|---|---|
| Existence | 91 | 23 | 110 | 165 |
| Status | 69 | 15 | 108 | 197 |
| Implementation | 0 | 37 | 55 | 297 not assessed |

Implementation is "not assessed" for 297 of 389 records. For the other 92 a source documents at least one concrete
step with a quote. That is evidence of a step, not an assessment of implementation.

By region file, baseline run:

| File | Records | Verified (primary) | Contradicted or outdated | Nothing retrieved |
|---|---|---|---|---|
| africa | 54 | 0 | 10 | 6 |
| americas | 76 | 11 | 6 | 8 |
| east_asia_pacific | 79 | 9 | 14 | 11 |
| europe | 75 | 18 | 8 | 7 |
| international | 35 | 3 | 0 | 6 |
| south_central_west_asia | 70 | 1 | 10 | 12 |

No African record was verified against a primary source in the baseline: 0 of 54. The African file cites almost no
official sites.

### 3.2 Institutions

| Outcome | Institutions | of 149 | After the baseline run alone |
|---|---|---|---|
| Verified against an official primary source | 22 | 22 of 149 | 21 of 149 |
| Verified by several independent sources | 12 | 12 of 149 | 12 of 149 |
| Partially verified | 7 | 7 of 149 | 6 of 149 |
| Secondary source only | 51 | 51 of 149 | 50 of 149 |
| Contradicted | 0 | 0 of 149 | 4 of 149 |
| Unable to verify | 55 | 55 of 149 | 54 of 149 |
| Access blocked | 2 | 2 of 149 | 2 of 149 |

For an institution, "verified" means only that a source names the body. Its role (lead body, supervisory authority,
safety institute) was checked as a separate claim and is mostly not confirmed. No status confidence is given for
institutions. The model read at most two sources per institution. Of the 446 source checks on institutions, 34 were
therefore recorded as retrieved but not assessed, and 141 were closed without the model because the body's name is
not in the retrieved text.

### 3.3 The recheck of contradictions

The baseline marked 50 subjects contradicted (46 records, 4 institutions). Reading them showed that the model
over-reports contradictions. Typical false alarms: the date of the web page read as the date of adoption; the date of
a later amendment on a consolidated text; a ministry named where the record names the government; a body's other
role. The engine was given stricter guards (version 1.1) and the 48 subjects not already investigated by hand were
fetched and assessed again. The baseline rows were kept; the recheck added new ones.

Result for those 48: 15 still contradicted, 1 outdated, 5 verified against a primary source (4 records and
1 institution), 7 partially verified, 11 secondary only, 9 unable to verify.

## 4. Sources

Baseline run, 595 distinct addresses.

| Access result | Addresses | of 595 |
|---|---|---|
| Retrieved (server answered) | 472 | 472 of 595 |
| of which readable text was obtained | 461 | 461 of 595 |
| Refused by robots.txt, or the site would not serve robots.txt | 66 | 66 of 595 |
| Error (connection reset, TLS failure, server error) | 26 | 26 of 595 |
| Anti-robot challenge | 12 | 12 of 595 |
| Not found (404 or 410) | 11 | 11 of 595 |
| Timeout | 7 | 7 of 595 |
| Access refused (HTTP 403 with no challenge) | 1 | 1 of 595 |

| Method | Addresses | Text obtained |
|---|---|---|
| Plain HTTP | 549 | 435 of 549 |
| Browser (only after an anti-robot answer or an empty page) | 46 | 26 of 46 |

The browser was shown a challenge for 12 of the 46 addresses and stopped there.

| Tier | Addresses | Text obtained | Not obtained |
|---|---|---|---|
| 1 | 192 | 124 | 68 |
| 2 | 40 | 33 | 7 |
| 3 | 216 | 173 | 43 |
| 4 | 147 | 131 | 16 |

Official sites are the hardest to read: text was not obtained for 68 of 192 tier-1 addresses, against 16 of 147
tier-4 addresses. Hosts that refused or failed most often: regulations.ai (14 addresses, robots.txt),
leginfo.legislature.ca.gov (4, anti-robot page for robots.txt), iso.org (4), industry.gov.au (3, timeout),
federalregister.gov, congress.gov, parl.ca, whitecase.com, pwc.com (2 each). The list is in appendix E.

What the 937 source checks concluded:

| Check outcome | Checks | of 937 |
|---|---|---|
| Supports | 249 | 249 of 937 |
| Partly supports | 143 | 143 of 937 |
| Does not support (read; not this instrument, or nothing stated) | 259 | 259 of 937 |
| Contradicts | 53 | 53 of 937 |
| Retrieved, not assessed | 45 | 45 of 937 |
| Access blocked | 124 | 124 of 937 |
| Broken link | 19 | 19 of 937 |
| Error or timeout | 45 | 45 of 937 |

PDFs: 29 of the 595 addresses are PDF documents. Text was extracted for 16. Three were retrieved but have no text
layer (scanned); they need OCR, which the Hub does not have. The other 10 were not retrieved.

### 4.1 Broken links

11 addresses returned 404 or 410. Replacements were not searched for, with one exception noted below.

| Address | Status | Cited by |
|---|---|---|
| https://www.gov.cn/zhengceku/202310/content_6908045.htm | 404 | CN Measures for Science and Technology Ethics Review (Trial) |
| https://meatechwatch.com/2026/08/13/algeria-adopts-inter-ministerial-ai-roadmap-focused-on-sovereign-models-compute-and-public-services/ | 404 | DZ Inter-ministerial roadmap |
| https://www.nippon.com/en/news/yjj2025122300289 | 404 | JP AI Basic Plan; JP AI Safety Institute; JP AI Strategic Headquarters |
| https://www.legal500.com/developments/?p=54310 | 404 | KZ Law No. 231-VIII |
| https://www.mbie.govt.nz/business-and-employment/economic-growth/digital-policy/new-zealands-strategy-for-artificial-intelligence | 404 | NZ Strategy for AI; NZ Responsible AI Guidance for Businesses |
| https://cms.law/en/per/publication/inteligencia-artificial-el-10-de-setiembre-vence-el-primer-plazo-de-adecuacion-a-la-ley-n.-31814-para-los-sectores-de-salud-educacion-justicia | 410 | PE Regulation of Law 31814 |
| https://www.pdpc.gov.sg/guidelines-and-consultation/2024/02/advisory-guidelines-on-use-of-personal-data-in-ai-recommendation-and-decision-systems | 404 | SG Advisory Guidelines on personal data in AI systems |
| https://aiverifyfoundation.sg/wp-content/uploads/2024/05/Model-AI-Governance-Framework-for-Generative-AI-May-2024-1-1.pdf | 404 | SG Model AI Governance Framework for Generative AI |
| https://www.smartnation.gov.sg/nais/ | 404 | SG National AI Strategy 2.0 and two Singapore institutions |
| https://www.government.nl/ministries/ministry-of-foreign-affairs/activities/reaim | 404 | REAIM 2023 Call to Action |
| https://www.legal500.com/developments/thought-leadership/legislative-updates-in-the-field-of-artificial-intelligence-and-personal-data-regulation-uzbekistan/ | 404 | UZ Ministry of Digital Technologies |

A twelfth address is broken in effect: the Serbian strategy page
(`https://www.srbija.gov.rs/tekst/en/151323/…`) answers 200 but redirects to the government home page.

### 4.2 Replacements found

Where a recorded official address redirected and the page at the new address was identified as the instrument, the
new address is proposed (not applied):

| Record | Recorded address | Address that answers |
|---|---|---|
| AT AI Service Desk at RTR | https://www.rtr.at/ | https://www.rtr.at/rtr/startseite.de.html |
| MN National Strategy for AI and Big Data | https://cabinet.gov.mn/en/?p=10843 | https://cabinet.gov.mn/en/10843.html |
| NZ Biometric Processing Privacy Code 2025 | https://www.privacy.org.nz/privacy-act-2020/codes-of-practice/biometric-processing-privacy-code/ | https://www.privacy.org.nz/privacy-principles/codes-of-practice/biometric-processing-privacy-code-2025/ |
| African Union Continental AI Strategy | https://au.int/documents/20240809/continental-artificial-intelligence-strategy | https://au.int/en/documents/20240809/continental-artificial-intelligence-strategy |

Official addresses found by hand for records that had none or a wrong one (section 6): Kenya AI Bill, Nigeria NDEEG
Bill, Poland AI Systems Act, Uzbekistan ZRU-1115, Türkiye advertising regulation, New York chatbot law, South Africa
withdrawal notice, the Netherlands Treaty Database entry for the Council of Europe convention. In all, 47 retrieved
addresses answered from a different address than the one recorded (appendix F).

## 5. Contradictions and proposed corrections

### 5.1 Contradictions in the current state

20 contradiction rows on 19 records (the two sources for the Mauritius guidelines share a line below). "Tier" is the
tier of the source. Each needs a person: some are real errors in the snapshot,
some are a different event with a different date, and three are still likely false alarms (marked).

| Record | Field | Recorded | Found | Source (tier) | Quote |
|---|---|---|---|---|---|
| AO Law No. 6/26 | adopted | 2026-08-04 | 2026-05-21 | lex.ao (4) | "Vista e aprovada pela Assembleia Nacional, em Luanda, aos 21 de Maio de 2026." |
| BF National AI Roadmap 2026-2030 | status | In preparation | approved 17 June 2026 | wearetech.africa (4) | "Government officials approved the National Artificial Intelligence Roadmap for 2026-2030 on Wednesday, June 17." |
| CH Federal Council decision on AI regulation | binding | not legally binding | legally binding measures | bakom.admin.ch (1) | "Legally binding measures (legislation)". likely false alarm: the page lists both kinds of measure |
| CN Interim Measures for Generative AI Services | adopted | 2023-07-10 | 2023-05-23 | cac.gov.cn (1) | "已经2023年5月23日国家互联网信息办公室2023年第12次室务会会议审议通过" |
| ES Draft Organic Law on AI | introduced | 2025-03-11 | 2026-06-12 | congreso.es (1) | "PROYECTOS DE LEY 12 de junio de 2026 Núm. 97-1". the date of the parliamentary bulletin; check which event the record means |
| ID Draft Presidential Regulation on AI ethics | announced | 2026-01-27 | 2026-07-27 | digitalpolicyalert.org (3) | "On 27 July 2026, the Ministry of Communication and Digital Affairs announced that the government has completed the drafting…" |
| Council of Europe AI convention | adopted | 2024-05-17 | 2024-09-05 | en.wikipedia.org (4) | "signed on 5 September 2024 in Vilnius, Lithuania.". false alarm: signature, not adoption (see 6.5) |
| JO AI Strategy and Implementation Plan 2023-2027 | adopted | 2023 | 2022-11 | dig.watch (3) | "The strategy was officially launched in November 2022 by the Ministry of Digital Economy and Entrepreneurship (MoDEE)." |
| KE AI Bill, 2026 | introduced | 2026-02-19 | 2026-04-02 | parliament.go.ke (1) | "Date of Publication: 19th February, 2026. Date of First Reading: 2nd April, 2026." |
| MU FAIR Guidelines for AI | adopted | 2026-04-10 | 2026-04-09 | undp.org (2) and comsuregroup.com (4) | "The launch ceremony, held in Phoenix on 9 April 2026…" |
| MU National AI Strategy 2025-2029 | adopted | 2026-04-10 | 2026-04-09 | undp.org (2) | same quote |
| MX Constitutional reform initiatives | introduced | 2025 | 2026 | itsitio.com (4) | "Una iniciativa presentada en abril en la Cámara de Diputados…" |
| NZ Biometric Processing Privacy Code 2025 | adopted | 2025-08 | 2025-07-21 | privacy.org.nz (1) | "The Biometric Processing Privacy Code 2025 (BPPC) was issued on 21 July 2025." |
| NZ Strategy for AI | adopted | 2025-07-08 | 2025-07-17 | idtechwire.com (4) | "Released on July 17, 2025, by the Ministry of Science, Innovation and Technology…" |
| OM Public Policy for Safe and Ethical Use of AI | adopted | 2025-05 | 2025-04-09 | blog.decree.om (4) | "The policy has already entered into force on 9 April 2025." |
| PE Law 31814 | adopted | 2023-07-05 | 2023-07-04 | busquedas.elperuano.pe (1) | "Dado en la Casa de Gobierno, en Lima, a los cuatro días del mes de julio del año dos mil veintitrés." |
| PL Act on AI Systems | adopted | 2026-07-24 | 2026-07-03 | api.sejm.gov.pl (1) | "z dnia 3 lipca 2026 r. o systemach sztucznej inteligencji" |
| TN National AI Strategy 2026-2030 (draft) | announced | 2026-05 | 2026-08-15 | mosaiquefm.net (4) | "2026/08/15 21:36 La Cheffe du Gouvernement… a présidé ce samedi… un Conseil ministériel restreint". likely false alarm: the date of a later meeting |
| US National Policy Framework for AI: Legislative Recommendations | status | In preparation | released 20 March 2026 | morganlewis.com (3) | "On March 20, 2026, the White House released its National Policy Framework for Artificial Intelligence: Legislative Recommendations" |

The 55 contradiction rows of the baseline run (on 50 subjects), including those the recheck dropped, are in appendix D.

### 5.2 Outdated

| Record | What a source says | Source | Quote |
|---|---|---|---|
| US Virginia HB 2094 (High-Risk AI Developer and Deployer Act; recorded as a bill with no status) | vetoed 24 March 2025; veto sustained 1 April 2025 | lis.virginia.gov (1) | "3/24/2025 Governor Vetoed by Governor 4/1/2025 House House sustained Governor's veto" |
| GR Law 4961/2022 | its AI governance provisions were replaced by Law 5321/2026 | oecd.ai (2) | "The law further replaces the AI governance provisions previously contained in Law 4961/2022." |
| JP Guideline for the procurement and use of generative AI in government | the linked page is not the current version | digital.go.jp (1) | "本ページは最新版のガイドラインではありません。" |

### 5.3 Corrected values proposed

Nothing was applied. A value is proposed only when a tier-1 source states it. An editor applies it in Verify after
reading the source.

| Record | Field | Recorded | Proposed | Source |
|---|---|---|---|---|
| CN Interim Measures for Generative AI Services | adopted | 2023-07-10 | 2023-05-23 (the date the text says it was approved; check which event the recorded date means) | https://www.cac.gov.cn/2023-07/13/c_1690898327029107.htm |
| KE AI Bill, 2026 | introduced | 2026-02-19 | 2026-04-02 (first reading; 19 February is publication) | parliament.go.ke Bill Digest |
| NZ Biometric Processing Privacy Code 2025 | adopted | 2025-08 | 2025-07-21 | privacy.org.nz |
| PE Law 31814 | adopted | 2023-07-05 | 2023-07-04 (the date of signature in the text; check which event the recorded date means) | busquedas.elperuano.pe |
| PL Act on AI Systems | adopted | 2026-07-24 | 2026-07-03 (the date of the Act; the snapshot gives 24 July as the signature) | api.sejm.gov.pl |
| ES Draft Organic Law on AI | introduced | 2025-03-11 | 2026-06-12, if the record means publication in the Congress bulletin | congreso.es |
| CH Federal Council decision | binding | not binding | do not apply: likely false alarm | bakom.admin.ch |
| Four official addresses | official_url | | see 4.2 | |

Proposed from the flagged cases, with their evidence in section 6: Türkiye advertising regulation in force
1 August 2026; Angola Law 6/26 approved 21 May 2026 (source is not official); Uzbekistan ZRU-1115 in force
21 January 2026; Kenya bill status "at Second Reading"; Colorado SB 26-189 effective 14 May 2026 with duties from
1 January 2027; New York chatbot law is S9051-B, Chapter 368 of 2026; Nigeria bill title "…Bill, 2025" and AI relation
"AI provisions in a wider law".

## 6. Special cases

Investigated by hand on 17 November 2026: official addresses were looked for with a web search, then opened with the
engine's own fetcher, and every quote below was verified by the engine against the text it retrieved. They are
recorded in the run "Flagged cases 2026-11": 25 source checks on 13 records, 20 with content retrieved, 5 not. No quote was
discarded. A search-result snippet was never used as evidence.

### 6.1 Kenya: Artificial Intelligence Bill, 2026

Snapshot: bill, "proposed", introduced 2026-02-19, sponsor Sen. Karen Nyamu; one outlet reports a committee rejection
on 16 October 2026; "plenary disposition not verified; may be effectively dead".

What the official record says:

- Senate Bill Digest, https://www.parliament.go.ke/sites/default/files/2026-04/Bill%20Digest%20-%20The%20Artificial%20Intelligence%20Bill%2C%20No.4%20of%202026.pdf :
  "THE ARTIFICIAL INTELLIGENCE BILL, 2026 SENATE BILLS NO. 4 OF 2026." · "Sponsor: Sen. Karen Nyamu." ·
  "Date of Publication: 19th February, 2026. Date of First Reading: 2nd April, 2026." · "Type of Bill: Ordinary Bill."
- Senate Bills Tracker as at 13 November 2026, https://www.parliament.go.ke/sites/default/files/2026-11/Bills%20Tracker%20updated%20as%20at%2013.11.2026.pdf :
  "The Artificial Intelligence Bill (Senate Bills No. 4 of 2026) Sen. Karen Nyamu, MP … Information, Communication and
  Technology Committee Report tabled on 07.10.2026 Bill at Second Reading Stage".

Finding: title, number and sponsor are confirmed. The bill was published on 19 February 2026 and read a first time on
2 April 2026. The committee report was tabled on 7 October 2026. On 13 November 2026 the bill was **at Second Reading
stage**. The official tracker records no withdrawal, no rejection and no plenary vote. The reported rejection is a
committee recommendation in a press report (Techweez, "The Standing Committee on Information, Communication, and
Technology rejected the Artificial Intelligence Bill, 2026"); the committee report itself was not found, so what it
recommends is not verified. The bill is not dead on the official record. The bills page of kenyalaw.org that was read does not list it.

Recommendation: keep as a pending bill, status "under legislative review"; correct the introduction date to
2 April 2026; add the committee report of 7 October 2026 as a milestone once its text is found.

### 6.2 Nigeria: National Digital Economy and E-Governance Bill

Snapshot: bill, "proposed", date 2024, scope "horizontal"; "verify assent status in the Official Gazette".

- Bill text on the National Assembly site, https://nass.gov.ng/documents/billdownload/11219.pdf : exact title
  "National Digital Economy and E-Governance Bill, 2025". Six chapters. "CHAPTER FIVE – REGULATION OF ARTIFICIAL
  INTELLIGENCE AND OTHER EMERGING TECHNOLOGIES" is one of them; the others cover objectives, "ELECTRONIC TRANSACTIONS,
  COMMUNICATIONS AND RECORDS", "DIGITAL GOVERNMENT", "CYBERSECURITY TRUST, AND INFORMATION SECURITY" and general
  provisions.
- National Assembly Library Trust Fund, https://naltf.gov.ng/digital-economy-egovernment-bill-ndpc-frameworks/
  (published 22 June 2026): "the National Digital Economy and E-Government Bill is in its final legislative stage".
- A headline "Tinubu Signs Bill On Digital Economy, E-Governance In Africa Into Law" (New Telegraph, 10 November 2025)
  is not evidence of assent; its text says "President Bola Tinubu will this week sign into law…".

Finding: it is a bill, dated 2025, not 2024. It is a general digital-governance bill with one AI chapter, not an AI
instrument. The latest official statement found (June 2026) puts it in its final legislative stage in the Senate. No
official record of passage or assent was found. The Official Gazette was not searched (no online gazette address
was found).

Recommendation: it does not belong in the core AI classification. Record it with AI relation "AI provisions in a
wider law" (a broader "AI-relevant" category), status pending, and do not count Nigeria as having a comprehensive
AI bill on the strength of it. If it is assented, record the AI chapter's obligations then, from the gazetted text.

### 6.3 Iran: reported "National AI Development Law"

Snapshot: law, "adopted", 2026-09, from one Persian-language report; "single source; adoption year inferred".

Every Iranian host tried answered with a connection reset from this network: rc.majlis.ir (laws database of the
parliament's research centre), rrk.ir (official gazette), dotic.ir (presidential legal portal), and also the cited
source zoomit.ir and irna.ir, dolat.ir, qavanin.ir, en.imna.ir. Three of these attempts are recorded as failed
checks. A web search found reports of the bill's general outline (May 2025) and of the article creating a National AI
Organization (October 2025), and nothing that reports final approval or notification.

Finding: **no primary evidence was obtained, and none could be from here.** The law's existence, text, number and
dates are unverified.

Recommendation: do not publish it as an adopted law. Record status "reported, unverified" (in the Hub: leave the
proposal pending with the note; status at most "under legislative review" on the evidence of the 2025 votes), and
have someone with access to rc.majlis.ir look for the notification.

### 6.4 Colorado: SB 24-205 and SB 26-189

Snapshot: SB 24-205 "repealed or withdrawn", never operative; SB 26-189 "adopted", signed 2026-05-14; sources
conflict on the effective date (1 January 2027 or 12 August 2026).

- https://leg.colorado.gov/bills/sb26-189 : "In 2024, the general assembly enacted Senate Bill 24-205, which created
  consumer protections in interactions with artificial intelligence systems. The act repeals and reenacts those
  provisions with new requirements regarding the use of automated decision-making technology in consequential
  decisions." · "05/14/2026 Governor Governor Signed" · "Session laws (1) Effective Date Chapter # Title Documents
  05/14/2026 131 Automated Decision-Making Technology" · "starting January 1, 2027, to provide a deployer of a covered
  ADMT" · "The attorney general must adopt rules to clarify these post-adverse outcome disclosure requirements by
  January 1, 2027."
- https://leg.colorado.gov/bills/sb24-205 : "05/17/2024 Signed Act".
- https://leg.colorado.gov/bills/sb25b-004 : "The act extends the effective date of the requirements of Senate Bill
  24-205 to June 30, 2026. APPROVED by Governor August 28, 2025".

Finding: SB 24-205 was signed on 17 May 2024, delayed to 30 June 2026 by SB 25B-004, and **repealed and reenacted**
by SB 26-189, signed on 14 May 2026. "Repealed" is accurate; "replaced" is more exact. On the official page the
session law (chapter 131) has the effective date **14 May 2026**, and the developer duties and the Attorney General's
rulemaking deadline are **1 January 2027**. 12 August 2026 does not appear on the official page. The enacted text
itself was not read: the site's robots.txt disallows downloads of bill files and session laws, and that was
respected. So the effective-date clause is quoted from the legislature's bill page, not from the act.

xAI litigation: no official court source was found or opened. The stay of enforcement and the intervention recorded
in the snapshot are **not verified**.

Recommendation: SB 26-189: status in force (effective 14 May 2026), obligations applicable from 1 January 2027; drop
12 August 2026 unless the enacted text shows it. SB 24-205: status superseded, linked to SB 26-189. Mark the
litigation note as unverified.

### 6.5 Other flagged rows that were investigated

| Case | Finding | Evidence |
|---|---|---|
| Council of Europe AI convention (CETS 225): entry into force and ratifications | **Not in force** on the record found. 21 signatories; two ratifications: EU 15 May 2026, Bosnia and Herzegovina 28 October 2026. Five are needed, three of them member states. The snapshot's "only ratification confirmed: EU" is out of date by one. The Council of Europe Treaty Office could not be read: it answers both plain requests and the browser with an anti-robot challenge. The evidence is the Netherlands government's treaty register, which is official but is not the depositary. The adoption date (17 May 2024) is not confirmed by a source that could be read; a Wikipedia line about the signature on 5 September 2024 is what makes the record show "contradicted". | https://treatydatabase.overheid.nl/en/Treaty/Details/013947_p.html : "Bosnia and Herzegovina 09-12-2025 28-10-2026 (R)" · "EU (European Union) 05-09-2024 15-05-2026 (R)". https://treatydatabase.overheid.nl/en/Treaty/Details/013947.html : "Date of conclusion 05-09-2024 Place of conclusion Vilnius"; the entry-into-force field is empty. |
| Poland: Act on AI Systems, dates | Official text found. Dz.U. 2026 poz. 1003, published 27 July 2026. The Act is dated **3 July 2026**, not 24 July. Art. 127: in force 14 days after publication, which gives 11 August 2026 as recorded; Art. 8-18 and chapters 3-5, 8 and 9 three months after publication, which gives 28 October 2026 as recorded. The government page cited by the snapshot is not reachable from this network. | https://api.sejm.gov.pl/eli/acts/DU/2026/1003/text.pdf : "Warszawa, dnia 27 lipca 2026 r. Poz. 1003" · "z dnia 3 lipca 2026 r. o systemach sztucznej inteligencji" · "Art. 127. Ustawa wchodzi w życie po upływie 14 dni od dnia ogłoszenia" |
| Republic of Korea: July 2026 amendment of the AI Basic Act | Confirmed. The current text is a partial amendment, Act No. 21311 of 20 January 2026, in force 21 July 2026. Its content was not read. The Enforcement Decree's current version is in force 20 August 2026 (Presidential Decree No. 36580 of 18 August 2026, amended by another act). | https://www.law.go.kr/법령/인공지능발전과신뢰기반조성등에관한기본법 : "[시행 2026. 7. 21.] [법률 제21311호, 2026. 1. 20., 일부개정]" |
| Uzbekistan: Law ZRU-1115 | Confirmed on the national legislation database: law of 21 January 2026, in force the same day. Whether the labelling duty is in the signed text was not checked. | https://lex.uz/uz/docs/8008401 : "Ўзбекистон Республикасининг Қонуни, 21.01.2026 йилдаги ЎРҚ-1115-сон" · "Kuchga kirish sanasi 21.01.2026" |
| Türkiye: advertising rule on AI-generated characters | Confirmed in the Official Gazette, No. 33297 of 1 July 2026. **Effective date found: 1 August 2026.** | https://www.resmigazete.gov.tr/eskiler/2026/07/20260701-9.htm : "MADDE 15- Bu Yönetmelik 1/8/2026 tarihinde yürürlüğe girer." · "yapay zekâ teknolojileri kullanılarak insandan ayırt edilemeyecek dijital karakterlere yer verilmesi halinde bu husus açık, anlaşılır ve ayırt edilebilir şekilde belirtilir" |
| New York: October 2026 chatbot law | Confirmed. It is S9051-B (same as A10379-C), signed 28 October 2026 as Chapter 368. The effective date is in the bill text, which was not read; nysenate.gov refuses automated access. | https://nyassembly.gov/leg/?default_fld=&leg_video=&bn=S09051&term=2025&Summary=Y&Actions=Y : "Prohibits artificial intelligence companions from using features which are considered unsafe for minors" · "10/28/2026 SIGNED CHAP.368" |
| South Africa: withdrawn draft policy | Confirmed. Gazetted 10 April 2026 (No. 54477, Notice 3880 of 2026), comments due 10 June 2026; withdrawal announced 26 April 2026. | https://www.gov.za/sites/default/files/gcis_document/202604/54477gen3880.pdf : "Draft South Africa National Artificial Intelligence (AI) Policy that was approved by Cabinet on 25 March 2026". https://www.sanews.gov.za/node/81049 : "Communications and Digital Technologies Minister Solly Malatsi has announced the withdrawal of the Draft National Artificial Intelligence (AI) Policy" |
| Angola: Law 6/26 | Text read on lex.ao, which is a private legal database, not an official site. Approved by the National Assembly on 21 May 2026, published 4 August 2026 (Diário da República I Série No. 146), in force on publication. It defines "deepfake" by reference to AI. The recorded adoption date is the publication date. Not verified against the official gazette. | https://lex.ao/docs/assembleia-nacional/2026/lei-n-o-6-26-de-04-de-agosto/ : "Vista e aprovada pela Assembleia Nacional, em Luanda, aos 21 de Maio de 2026." · "A presente Lei entra em vigor na data da sua publicação." |

### 6.6 Flagged, not investigated

A text search of the snapshot's notes for doubt markers ("[V:memory]", "not verified", "single source", "prior
knowledge", "conflict", "unclear", "aggregator" and similar) flags 322 rows: 180 instrument rows and 142 jurisdiction
rows. The full list, with each row's baseline outcome, is in appendix I and in
`api/data/snapshot-2026-11/verification/flagged-rows-2026-11.json`. 9 of the 180 flagged instrument rows were
investigated by hand above (13 records were investigated in all; four were not caught by the markers). The other
171 instrument rows and all 142 jurisdiction rows were **not investigated by hand**. They went through the baseline run
like every other row: of the 180 flagged instrument rows the baseline verified 9 against a primary source and left
167 unverified; 4 were not imported.

Named cases that were not settled:

| Case | State |
|---|---|
| Russia, Federal Law 243-FZ | Not investigated to evidence. sozd.duma.gov.ru answers with a connection reset from this network; publication.pravo.gov.ru and kremlin.ru do not resolve. The law firm page cited does not identifiably name the law. Unable to verify. |
| Vietnam, decree number | Not investigated to evidence. vanban.chinhphu.vn is not reachable from this network. The tracker page cited does not identifiably name the decree. Unable to verify; the number "142/2026/ND-CP" stays unconfirmed. |
| Illinois SB 315 | Not investigated. ilga.gov fails TLS verification through this network's proxy, and verification was not disabled. One law firm page supports it: secondary source only. Signing date unverified. |
| Kyrgyzstan, Digital Code date | Not settled. The official database cbd.minjust.gov.kg is reachable only through the browser and the Code's page was not located. FAOLEX and 24.kg disagree on the signing date (31 July or 4 August 2025). Partially verified; in-force date unverified. |
| Saudi Arabia, Responsible AI Policy | Not investigated to evidence. A search found no report of a final policy; a law firm briefing of 4 November 2026 still calls it a draft. No official page was opened. Secondary source only. |
| Oman, decree 61/2026 | Not investigated to evidence. The snapshot row is Royal Decree 50/2026 (AI special zone). A search suggests 61/2026 is the cybercrime law, which has AI provisions; no official text was opened. Not a record in the snapshot. |
| Armenia, broadcast labelling law | Not investigated. The one source redirects to a page that does not identifiably describe the law. Unable to verify. |
| Angola, draft AI law | Not investigated. One advisory-firm review partly supports it; whether the National Assembly approved it in general is unverified. |
| Morocco, alleged AI law | There is no such row. The snapshot has two Moroccan bills (a "Digital X.0" framework law that is only announced, and a 2024 bill for a national AI agency). Each rests on one secondary source. Not investigated further. |
| Israel, alleged "AI Basic Act" | There is no such row among the five Israeli records, and none was imported. Not investigated. |
| Korea, Enforcement Decree, July 2026 revision | Partly settled as a by-product: law.go.kr shows the current decree in force 20 August 2026. The reported 14/21 July revision was not looked for. |
| Colorado, xAI litigation | No official court source found. Unverified. |

## 7. Everything unresolved

- 335 of 389 records and 115 of 149 institutions are not verified. The counts by reason are in section 3.
- 48 records had no retrievable source (40 blocked, 8 broken). For these nothing at all is known beyond the snapshot.
- 19 contradicted and 3 outdated records need a decision on each row in section 5.
- For 12 records the baseline found no source that confirms the status and one that describes an earlier stage than
  recorded (appendix H).
  Either the source is older than the status or the record is wrong. Examples: Cameroon's strategy and Lesotho's AI
  policy, listed by the OECD as "Proposed or under development" while recorded as adopted; Mongolia's strategy,
  recorded as adopted, which the government page describes as a draft presented to the Cabinet; Germany's KI-MIG,
  recorded as in force, which the Bundestag page read shows as a bill (Gesetzentwurf).
- Iran: nothing verified, nothing verifiable from this network.
- The Council of Europe convention's entry into force rests on a national treaty register, not on the depositary.
- The enacted text of Colorado SB 26-189 was not read.
- The 142 flagged jurisdiction rows (regulatory approach, feature flags, data protection law names) were not checked
  at all. The engine verifies instruments and bodies, not country-level coding.
- The 646 membership rows of the international file were not imported and not checked.
- Institution roles (lead body, supervisor, safety institute) are mostly unconfirmed even where the body's existence
  is verified.

## 8. Limitations

- **A model read the sources.** Every quote is verified word for word, but the model's judgement that a quote supports
  a claim is not. 136 of 937 baseline checks were on text the engine took to be in another language than English
  (54 Spanish, 30 French, 15 Chinese, 6 Arabic, 6 Portuguese, 25 others) and say so in their reason. A reviewer who
  reads the language should confirm those.
- **The model over-reports contradictions and paraphrases quotes.** 162 verdicts were discarded for a quote that is
  not in the text. Of 50 subjects the baseline marked contradicted, the recheck with stricter guards kept 15 of 48.
  Some false alarms remain (three are marked in 5.1). A contradiction is a prompt for a person, not a finding.
- **Passages, not whole documents.** At most about 12,000 characters go to the model. In a long law the status or a
  date may sit outside the selected passages, and the check then says "not stated".
- **PDFs.** 3 scanned PDFs have no text layer and could not be read. There is no OCR.
- **Sites that refused.** 66 addresses were refused by robots.txt or by a site that would not serve its robots.txt,
  12 showed an anti-robot challenge, and none was pushed further. The browser read 26 of the 46 pages it was given.
  In the baseline a site that refused robots.txt to a plain request was treated as closed without asking the browser
  for robots.txt; that step was added afterwards, so a rerun may read a few more official sites.
- **Network.** Russian government sites, Iranian sites, gov.pl and vanban.chinhphu.vn reset the connection from this
  network. ilga.gov fails TLS verification through the proxy. A run from another network would do better.
- **Tiers are a host list.** An official site that is not on the list is graded tier 4. One was found after the run
  (legisquebec.gouv.qc.ca) and added; the baseline rows keep the tier they were given.
- **Character sets.** The baseline read every page as UTF-8. A page in another character set (windows-1254,
  windows-1251) came out garbled, and a check on it will have said "not stated". This was found on the Turkish
  Official Gazette and fixed before the flagged cases were recorded. How many baseline checks it affected was not
  counted.
- **A source speaks for its date.** A 2024 bill page cannot show a 2026 repeal. The engine treats an earlier stage
  as a note, which avoids false contradictions and can also hide a real one.
- **Instruction-like text.** 9 checks on 8 pages were flagged. On inspection none is an attack: three are ordinary
  phrases that match the pattern ("system prompt" in an executive order, "as an AI model" in a law firm note) and
  five were flagged by the model. The flag only adds a note for a person.
- **Timing.** Everything was read on one day. Pages change; a rerun can differ.
- **Engine changes during the day.** The baseline is engine 1.0. The recheck and later fixes are 1.1. Rows record
  which engine made them.

## 9. What a person must still decide

1. Whether to publish any record that is not verified against a primary source, and with what label. The engine
   recommends nothing here; 335 of 389 records are in that position.
2. Each of the 20 contradiction rows and 3 outdated records: correct the record, keep it, or reject it.
3. Each proposed correction in 5.3 and section 6. None has been applied.
4. Nigeria's bill: accept the recommendation to classify it as AI-relevant rather than as an AI instrument.
5. Iran's law: accept the recommendation not to publish it as adopted.
6. Kenya's bill: status "under legislative review" and the corrected date.
7. Colorado: status and dates of SB 26-189, and whether to read the enacted text by hand.
8. The Council of Europe convention: whether the Dutch register is enough to record "not in force", or to wait for
   the Treaty Office chart.
9. The 12 records where a source shows an earlier stage than recorded.
10. Who reads the non-English sources behind verified records.
11. Whether to rerun from a network that can reach the sites that refused this one, and whether to add OCR.
12. The 142 flagged jurisdiction rows and the membership rows, which no part of this work checked.

## 10. How to reproduce

```
cd api
npm run migrate && npm run hub:import-snapshot
npm run hub:import-verification      # loads the three stored runs, with their original timestamps
npm run hub:verify                   # or run it again from scratch (see HUB-VERIFICATION.md)
```

The evidence text of this run (533 files) is in `api/storage/evidence/` on the machine that ran it and is not
committed. The check rows keep the address, the hash of the body and the quotes.
