# Inclusion rules: Commitments Tracker and Where to turn

Version 1, 8 Dec 2026. Read `COMMON.md` first. This adjudication group holds single promises (`ctr_promises`, public
ids `CT-`, research lines `cmt-…`) and complaint routes (`wtt_routes`, `WT-`). Sources of the existing method:
`docs/COMMITMENTS-TRACKER.md`, `docs/WHERE-TO-TURN.md`, owner decisions 11 and 17, content rule 1 (`CLAUDE.md`).

## Part 1. Commitments: what counts as a record

One record = one **single promise**: one organisation, one instrument, one act it said it would do, in its own words.

| # | Question | If no |
|---|---|---|
| K1 | Is there **no** published record of the same promise (organisation + instrument + item)? A research line on a published promise, including a new status for it, is merged into that record. A merge is always `reject` + `MERGE_AS_UPDATE` for the line, never "publish", even though its content goes live on the published record. | `DUPLICATE` / `MERGE_AS_UPDATE` |
| K2 | Is it a **promise**: the organisation says it will, commits to, shall, or plans or intends to do a stated act ("We plan to release an updated version within three months" counts)? Recognising a need, sharing a goal, describing current practice, or "may / could / will explore" does not. | `NOT_A_PROMISE` (final) |
| K3 | Were the promise's **exact words read in the instrument itself** (or its archive copy, C2)? A later document of the organisation that describes or changes the promise (a change log) may support the status, but not the promise's wording. | `SOURCE_NOT_OPENED` (re-admit when the instrument is read) |
| K4 | Is the organisation type known, and is the instrument on the list of commitment instruments (voluntary commitment, safety framework, summit declaration, other with a note)? | fix, else `OUT_OF_SCOPE` |
| K5 | Status: kept, partly kept, withdrawn, extended need the evidence's address and words; "not kept" also needs the owner's acceptance; a status that cannot be assessed (for example a period with no start date in the document) is "not yet assessed", which is never a reason to reject. | fix the status, never reject |

A research lead with no quoted promise is not a record (`LEAD_ONLY`).

## Part 2. Where to turn: what counts as a record

One record = one **route**: one country (or sub-national unit), one kind of decision, one authority, through which a
person can complain **today** about a decision made about them.

| # | Question | If no |
|---|---|---|
| W1 | Is there **no** published route for the same country or unit, kind of decision and authority? | `DUPLICATE` |
| W2 | Does at least one source for the route open (C1/C2): the authority's own page, the law, or an official proxy (decision 11)? A route built from the researcher's knowledge, with every field "not stated", is not a record. | `SOURCE_NOT_OPENED` (re-admit) |
| W3 | Is the route **operating today**: the legal basis it rests on is in force, and the authority currently accepts complaints? A right that applies from a future date, or an intake the authority says is suspended, is not shown (content rule 1: what cannot operate is not shown). | `NOT_YET_OPERATING` / `ROUTE_SUSPENDED` (re-admit on the date or when intake reopens) |
| W4 | Is **a way to complain** (complaint page, form, address or channel) confirmed from the authority's own page or an official proxy? A law that gives a right to complain, without the authority's channel, is not enough; nor is a channel that belongs to another body or purpose (for example a hotline for reporting illegal content). | `CHANNEL_NOT_CONFIRMED` (re-admit) |
| W5 | Does an opened source state **what the authority covers** (which organisations or decisions), so that the route does not send a reader to the wrong office? Where several authorities share a country (a federal authority and state authorities), the record states the federal authority's remit as the source states it. The route need not mention automated decisions: an authority competent for the kind of decision (data protection, equality, consumer, sector) is in scope; the record must say when its pages do not mention automated decisions. | `REMIT_NOT_STATED` (re-admit) |

## Boundary cases (from the 8 Dec 2026 disagreements)

| Case | Why it was hard | Decision under these rules |
|---|---|---|
| cmt-2026-12-r2-029 (Microsoft) and r2-035 (Meta) | Both judges merged the line into the published record as a status update; A labelled it reject, B publish | K1: a merge is `reject` + `MERGE_AS_UPDATE`. A labelling disagreement only. |
| CT-8102F38A, Meta Frontier AI Framework v1 "stop development" | Version 1 did not open (HTTP 500); version 2's change log says the critical threshold changed from "Stop" to "Develop with Mitigations" | K3: the promise's words were not read in v1. **Reject `SOURCE_NOT_OPENED`**, re-admit with the archive copy of v1; the change log then supports "withdrawn". |
| cmt-2026-12-r2-037, xAI "release an updated version of the draft policy within three months" | B: a plan, not a commitment, with no date in the document | K2: "We plan to release" names a stated act, so it is a promise. K5: no start date in the document, so "not yet assessed". **Publish**. |
| WT-1EFF65CE, Colorado Attorney General under SB 26-189 | The right applies from 1 January 2027 | W3: not in force today. **Reject `NOT_YET_OPERATING`**, re-admit on 1 January 2027. |
| WT-A0D3E4C5, Belgian Data Protection Authority | Intake temporarily suspended, no reopening date | W3: **Reject `ROUTE_SUSPENDED`**, re-admit when intake reopens. |
| WT-B3CB8D30, Cyberspace Administration of China | Law quoted (PIPL Arts 24, 60, 65); the only channel on file, 12377, belongs to the illegal-content reporting centre | W4: **Reject `CHANNEL_NOT_CONFIRMED`**. |
| WT-B433F8E5, OAIC (Australia) | oaic.gov.au answered 403; only the Privacy Act's headings on complaints were read | W4: a legal basis without a channel. **Reject `CHANNEL_NOT_CONFIRMED`**. |
| WT-099FC71E, BfDI (Germany) | The contact page has a stored copy of 7 Dec; no source read states which organisations the BfDI supervises, while most complaints go to the 16 state authorities | W5: **Reject `REMIT_NOT_STATED`**, re-admit once the BfDI's remit is quoted (federal public bodies, telecommunications and postal companies, as its own page says). |
| WT-B37DE097, New York State Division of Human Rights | The complaint page opened for A (200), not for B (403); it does not mention automated decisions | C1: opened. W4 and W5 pass (equality body for discriminatory decisions). **Publish**, saying the page does not mention automated decisions. |

## Reason codes added by this dataset

| Code | Test | Re-admit? |
|---|---|---|
| `NOT_A_PROMISE` | K2 | no |
| `LEAD_ONLY` | Part 1 | yes, when a promise is quoted |
| `NOT_YET_OPERATING` | W3 | yes, on the date |
| `ROUTE_SUSPENDED` | W3 | yes, when intake reopens |
| `CHANNEL_NOT_CONFIRMED` | W4 | yes |
| `REMIT_NOT_STATED` | W5 | yes |

## Disagreements of 8 Dec 2026

The judges finished this group while this work was under way (re-checked at the end). They agreed on 158 of 168 items
(94.0%): 8 A publish / B reject, 2 the other way. Causes:

| Cause | Items |
|---|---|
| Whether a route that cannot be used today is shown (not yet in force, intake suspended), or lacks a confirmed channel or remit | 5 |
| Labelling of merges (both judges merged; one called it publish) | 2 |
| Access (one judge opened, the other got 400 or 403) | 3 (overlap) |
| What a promise is, and where its words must be read | 2 |

| Item | A | B | A's reason (shortened) | B's reason (shortened) | Cause |
|---|---|---|---|---|---|
| CT-8102F38A: Meta — Meta Frontier AI Framework (first version) (META-v1-stop): In the first … | publish | reject | Re-opened Meta's Advanced AI Scaling Framework v2 PDF. Its own change log says the initial version is dated February 3, 2025 and that in v2 (April 7, 2026) the 'Critical threshold changed from "Stop" to "Develop with … | Meta's version 2 PDF (ai.meta.com static resource) returned HTTP 400 on 8 Dec 2026 and could not be re-opened. The only quote is a change-log line in version 2, not the wording of the promise in version 1, and version 1 was never … | Source type: promise wording only from a later change log; access (HTTP 400 for B) |
| WT-099FC71E: Federal Commissioner for Data Protection and Freedom of Information (BfDI) (DE) | publish | reject | Re-opened the EDPB members list (BfDI listed for Germany, poststelle@bfdi.bund.de) and the BfDI contact page as captured on 7 Dec (complaint form PDF; the page blocks automated access today). Under GDPR Art. 77(1) a person may … | The BfDI contact page answered HTTP 403 on 8 Dec 2026 and could not be re-opened. The record does not establish which organisations the BfDI supervises; most complaints about companies and state bodies go to the 16 state … | Scope of the route: authority's remit not stated (federal vs state authorities); access |
| WT-1EFF65CE: Colorado Attorney General (Colorado Department of Law) (US, Colorado) | publish | reject | Re-opened the Colorado bill page for SB26-189, coag.gov/ai and coag.gov/file-complaint; all quotes found. The bill summary says 'The attorney general is directed to enforce the act through the Colorado Consumer Protection Act', … | Re-opened the bill page (leg.colorado.gov/bills/sb26-189), coag.gov/ai and the complaint page. The route rests on SB26-189, which applies only from 1 January 2027; the complaint page does not name this law. A route that is not … | Date boundary: legal basis not in force until 1 Jan 2027 |
| WT-A0D3E4C5: Belgian Data Protection Authority (APD-GBA) (BE) | publish | reject | Re-opened the Belgian DPA page: intake is shown as temporarily suspended, with no reopening date. The authority is on the EDPB list and is Belgium's data protection route under GDPR Art. 77. Publishing the closure is accurate and … | Re-opened the APD-GBA complaint page 8 Dec 2026: it still says complaints temporarily cannot be lodged ('il ne sera temporairement plus possible d'introduire une plainte'). A route that is closed is not shown as a working route. … | Status: complaint intake suspended |
| WT-B37DE097: New York State Division of Human Rights (US, New York) | publish | reject | Re-opened dhr.ny.gov/complaint (it answered 200 on 8 Dec): 'free, and you do not need an attorney to submit a report or file a complaint' and the three-year limit for acts on or after February 15, 2024 confirmed word for word. … | dhr.ny.gov/complaint answered HTTP 403 on 8 Dec 2026 and could not be re-opened; the checker could not confirm the channel sentence word for word either. Cannot publish without re-opening the source. Re-research via an official … | Access (200 for A, 403 for B); route not mentioning automated decisions |
| WT-B3CB8D30: Cyberspace Administration of China (CAC) (CN) | publish | reject | Re-opened the PIPL text on cac.gov.cn: Art. 24 (automated decision-making must be transparent and fair; a person may refuse decisions made solely by automated means that significantly affect them), Art. 60 (the national … | Law quotes (PIPL Arts 24 and 65) re-opened on cac.gov.cn and npc.gov.cn and found, but the complaint channel is not confirmed: the only channel on file, 12377, belongs to the Illegal and Harmful Information Reporting Centre, and … | Channel not confirmed (hotline of another body) |
| WT-B433F8E5: Office of the Australian Information Commissioner (OAIC) (AU) | publish | reject | OAIC site answered 403 again. Proxy per decision 11: the Privacy Act 1988 on the Federal Register of Legislation was re-opened; its contents list 'Division 5—Complaints ... 23A Individual may complain about a breach of a … | Only a Privacy Act heading could be re-opened; oaic.gov.au answered 403. Channel, scope and procedure are all 'not stated', and the quoted heading alone does not establish how a person complains. Too thin to publish; re-research. | Thin record: legal basis without a channel; access |
| cmt-2026-12-r2-029: Microsoft: Update the framework to keep pace with new developments. (summary: … | reject | publish | Not a new record: same promise as published CT-6FA7F485 (research line cmt-2026-12-b2-115). Re-opened both Microsoft PDFs: Version 1 has 'We will update our framework to keep pace with new developments.' and the February 2026 … | Re-opened both Microsoft PDFs 8 Dec 2026: Version 1 has 'We will update our framework to keep pace with new developments.' and the February 2026 file's change log reads 'February 2026 One year update following finalization of the … | Labelling: both merged into the published record, one called it publish |
| cmt-2026-12-r2-035: Meta: Update the framework at least every twelve months. (summary: aipolicy) | reject | publish | Not a new record: same promise as published CT-56B14DC3 (cmt-2026-12-b2-066). Re-opened Meta v2 (7 April 2026) and v2.1: 'or at least every twelve months, whichever is sooner' is in both, and v2.1 is dated in its change log … | Re-opened both Meta files 8 Dec 2026: the promise wording ('or at least every twelve months, whichever is sooner') is in Version 2 and Version 2.1; Version 2 is dated April 7, 2026 and Version 2.1 'October 2, 2026 (Meta v2.1)'. … | Labelling: both merged into the published record, one called it publish |
| cmt-2026-12-r2-037: xAI: Release an updated version of the draft policy within three months. … | publish | reject | Re-opened xAI's draft (data.x.ai/2025.02.20-RMF-Draft.pdf): 'We plan to release an updated version of this policy within three months.' is in it word for word. A public statement of intent by a frontier developer, in scope. The … | Re-opened both xAI files: the draft says 'We plan to release an updated version of this policy within three months.' but gives no date of its own; 2025-02-20 comes only from the file name. Without a document date the three-month … | Definition of a promise ('we plan to'); status not assessable |

## Test of these rules

Method as in `enforcement.md` (`tests/commitments-wtt-evidence.jsonl`, `tests/commitments-wtt-results.json`).

| | Items | Two passes agree | Match the earlier agreed decision |
|---|---|---|---|
| Disagreement set | 10 | 10 (100%): 2 publish (New York DHR, xAI), 8 reject | (no tie-break yet) |
| Agreed controls | 4 | 4 (100%) | 4 of 4 |

Agreement estimate for the whole group: before 94.0% (158/168); with these rules about 98-99%.
