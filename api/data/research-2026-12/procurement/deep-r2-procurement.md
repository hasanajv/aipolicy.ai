# Procurement, research round 2: coverage note (8 Dec 2026)

Scope given: more portals and more search runs under the published search rules (`SEARCH-RULES-batch1.md`, `SEARCH-RULES-batch2.md`), with coverage written per portal and per notice kind (awards, tenders). Work order: newest first, in time blocks; things that can still change (open tenders) first. Nothing here is imported or independently checked yet.

## 1. Finding that needs a decision first: the UK is not complete

Batch 1 searched Find a Tender with the API filter `stages=award` and stated "UK complete back to 1 Jan 2024". **Tested on 8 Dec 2026, that filter leaves out notices published under the Procurement Act 2023** (legal basis 2023/54 in the data).

- Evidence: for 1 Dec 2026 the API returns 579 releases without a filter (313 award or contract notices, 91 tender notices) and only 48 with `stages=award` and 8 with `stages=tender`.
- This round read the period 7 Sep to 8 Dec 2026 again without the filter: 145 award-stage procurements matched a keyword and were not in batch 1. All 145 carry legal basis 2023/54.
- Consequence: for Find a Tender, batch 1 is complete only for notices under the older regulations. Award notices under the Procurement Act 2023 published before 7 Sep 2026 (they start around February 2025) have **not** been searched. Contracts Finder (batch 1) is not affected by this test.
- The go-live threshold "one jurisdiction complete for the period" should **not** be treated as met by the UK until the earlier blocks are harvested again without the stage filter. For the orchestrator and the owner: this is the one item from this round that changes an earlier claim.

## 2. Files

- `deep-r2-procurement.jsonl`: 549 candidate records (same format as batch 1 and 2). Order: open tenders first, then awards, newest block first.
- `deep-r2-procurement-excluded.jsonl`: 420 notices that matched a keyword, were read, and were left out, each with the reason. Nothing was deleted.
- `deep-r2-procurement-leads.jsonl`: 5 coverage pointers and 469 notices that matched a keyword and were **not** read (not records).

## 3. Coverage: search runs by portal and notice kind

| Portal | Notice kind | Search run | Block | Keyword matches read | Records (pass / held) | Left out |
|---|---|---|---|---|---|---|
| TED (EU, EEA) | tenders | TED Search API, notice types cn-standard, cn-social, cn-desg; the batch-2 phrase list; 418 notices returned, 409 passed the local re-test; the 112 with a deadline on or after 8 Dec 2026 were read | published 7 Sep to 8 Dec 2026, still open on 8 Dec 2026 | 112 | 52 (25 / 27) | 60 (43 by rule, 17 earlier notices of the same procedure) |
| TED (EU, EEA) | awards (result notices) | the batch-2 keyword search; reading done this round | published 1 Jan to 6 Sep 2026 | 616 | 385 (137 / 248) | 231 |
| Find a Tender (UK) | awards | OCDS API, **no stage filter**, all 30,981 releases updated in the block, tested locally with the batch-1 keyword list; 404 releases matched | updated 7 Sep to 8 Dec 2026 | 145 procurements not in batch 1 | 77 (43 / 34) | 68 |
| Find a Tender (UK) | tenders | same run; tender notices not cancelled, deadline on or after 8 Dec 2026 | same block, still open on 8 Dec 2026 | 18 | 3 (0 / 3) | 15 |
| AusTender (Australia, federal) | awards (contract notices) | **new portal.** OCDS API `findByDates/contractPublished`, every day in the block, all 49,471 releases; contract description tested locally | published 1 Mar to 8 Dec 2026 (two blocks: 7 Sep to 8 Dec, then 1 Mar to 6 Sep) | 78 contracts | 32 (13 / 19) | 46 |
| AusTender | tenders | not searched (open approaches to market are not in the API routes used) | | | | |
| USAspending, SAM.gov (US) | awards | no new run this round | unchanged from batch 2 | | | |
| Contracts Finder (UK) | awards | no new run this round | unchanged from batch 1 | | | |
| Total | | | | 969 | **549 (218 / 331)** | 420 |

"Complete back to", for notices that contain a search word, under the written rules:

- **TED awards: 1 January 2026** (was 7 Sep 2026). Known gap unchanged: notices that use only "KI", "IA", "AI" or "LLM".
- **TED tenders:** a snapshot of tenders open on 8 Dec 2026 that were published since 7 Sep 2026. Open tenders published earlier with a long deadline are not covered.
- **Find a Tender awards: 7 September 2026** with the corrected method. Before that date, see section 1.
- **Find a Tender tenders:** snapshot of tenders open on 8 Dec 2026, updated since 7 Sep 2026.
- **AusTender awards: 1 March 2026.**
- **US federal awards: 1 January 2026** (unchanged).

TED records by buyer country (437): Poland 101, Spain 81, Germany 47, Romania 43, Czechia 23, Greece 21, France 13, Bulgaria 12, Finland 12, Croatia 10, Italy 10, Portugal 9, Belgium 8 (includes EU bodies), Ireland 6, Lithuania 6, Slovakia, Estonia, Austria, Hungary, Latvia 4 each, Denmark 3, Norway, Luxembourg, Malta 2 each, and one each for Moldova, Slovenia, Sweden, Iceland, Switzerland, Cyprus. The country shares follow how notices are worded and how many small lots a country publishes; they are not a measure of AI buying.

## 4. Rules applied, and additions made this round

The batch-1 and batch-2 rules were applied unchanged (keyword net, codes recorded but not used to exclude, "the notice itself describes what is bought as an AI system", holds as `uncertain`, sole traders held with the name withheld). Additions, to be copied into the rules file by whoever maintains it:

1. **Tender notices** are a new record kind: `record_kind` = "tender notice (open for bids on the retrieval day)". A tender is not an award: no supplier, values are estimates. Its status will change; it must be re-read after the deadline.
2. **Several notices of one procedure** (same buyer and title, or same OCDS id): the newest is the record, the earlier ones are listed in the exclusions as "earlier notice of the same procedure".
3. **AusTender:** the English terms of batch 2 plus the whole words "AI", "LLM", "NLP", tested on the contract description only (the only free-text field). Amended contracts: the latest stated value is recorded and the first published value is given in `notes`.
4. **Find a Tender:** no stage filter; the notice kind is taken from the release tags.
5. **Find a Tender money:** where a notice gives only a gross amount (with VAT), `amount` is "not stated" and `amount_gross` carries the figure (13 records).

## 5. Records and holds

- **218 records pass** the rules: TED awards 137, TED tenders 25, Find a Tender awards 43, AusTender 13. They are candidates only, for the independent check.
- **324 records are held as "uncertain"**, each with the reason in `notes`. Main groups: AI is one part, lot or feature of a wider purchase; computing equipment for several uses; descriptions too short to tell; 39 TED result notices that closed without an award; mixed software and "AI services" contracts.
- **7 TED records are held as "named private individual"**: a winner is a sole trader named in the notice. The name is not in the record. In mixed-winner records the sole trader's name is replaced by a placeholder.
- No "bought but not registered" lead is claimed; `register_link` says "not checked" in every record.
- Contact names, e-mail addresses and phone numbers were not copied (checked by pattern: none in the file).
- 414 non-English records carry `translation` (English version of the AI quote, marked "translation: aipolicy"); the original quote is kept.
- 40 records state no value. Values are in the notice's own currency; many are framework ceilings or estimates. **Values must not be added up as spending.**
- Licence or terms are recorded in each record's source entry (TED reuse policy; UK Open Government Licence as in batch 1; AusTender data package: CC BY 3.0 AU).

## 6. Checks done by the researcher

- 39 records were fetched again from the official APIs (16 TED, 8 Find a Tender, 15 AusTender). Date, buyer, suppliers, value and quote matched in 38. One Find a Tender record showed a builder fault (a gross-only amount placed in `amount`); it was corrected in all 13 records with that pattern (rule 5 above).
- No record id and no notice id repeats, and none overlaps batch 1 or batch 2.
- Notices were read as title plus the passage around the matched words, not as full notices or attached documents. Where that was not enough, the record is held.

## 7. For the checker

- Company names that contain a person's surname (for example partnerships and family trusts registered under such a name) were kept as published company names. The checker should confirm this reading of the rule or hold them.
- TED and AusTender page links open script-driven or blocked pages from this environment; use `sources[0]` API addresses (AusTender: `findById/<CN>`; Find a Tender: `ocdsReleasePackages/<notice id>`; TED: search the publication number).
- TED reuse terms were not re-read on the day (stated in each record).
- A few `notes` fields join two sentences without a full stop between them; wording only.

## 8. Not done, and next round

1. Find a Tender: harvest again without the stage filter for every block before 7 Sep 2026, newest first (section 1). This is the first job.
2. TED awards 2025 (666 unread matches) and 2024 (378); USAspending 2025 (456) and 2024 (409); SAM.gov 2025 (60) and 2024 (52): still unread, listed in `batch-2-candidates-unread.jsonl`.
3. Unread matches from this round (in the leads file): 297 TED tender notices whose deadline had passed or was not stated; 98 Find a Tender planning notices; 70 Find a Tender tender notices closed or cancelled; 4 other.
4. AusTender before 1 Mar 2026, and AusTender open tenders.
5. More portals were tried and not reached (below). Canada, France (national) and Norway remain to do.
6. The TED abbreviation gap ("KI", "IA", "AI" alone) is unchanged.

## 9. Sources that could not be reached (also in `../BLOCKED.md`)

- `www.tenders.gov.au` notice pages: HTTP 403; the official API `api.tenders.gov.au` was used.
- `canadabuys.canada.ca`: the open-data file address tried returned HTTP 404 (address guessed; not a confirmed block).
- `data.boamp.fr`: no response.
- `api.doffin.no`: HTTP 401 (needs a key the project does not hold).
