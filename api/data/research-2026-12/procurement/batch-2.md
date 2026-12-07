# Procurement, batch 2: coverage note (7 Dec 2026)

Scope given: EU (Tenders Electronic Daily, TED) and US federal (SAM.gov and USAspending), contract **awards**, 2024 to 2026, newest first. Search rules: `SEARCH-RULES-batch2.md` (written before the search; 16 rule changes logged at its end).

**Short version:** the keyword search was run for the whole period on all three portals. Reading every candidate (the step that decides whether a notice counts as AI) was finished for the newest blocks only. The dataset is therefore **complete back to 7 September 2026 for the EU** and **complete back to 1 January 2026 for US federal**, for award notices under the written rules. Older candidates are saved, unread, for the next round. Nothing here is imported or checked yet.

## Files

- `batch-2.jsonl`: 499 candidate records, newest first.
- `batch-2-excluded.jsonl`: 900 notices that matched a keyword and were left out, each with the reason (758 of them are one group: US spare-part names ending in ",AI").
- `batch-2-candidates-unread.jsonl`: 2,637 notices that matched a keyword in the older blocks and have **not** been read yet (the next round's work list).
- `SEARCH-RULES-batch2.md`: the rules and every change.

## What was covered

| Portal | How it was searched | Candidates in the blocks read | Records | Left out |
|---|---|---|---|---|
| TED (EU, EEA) | official TED Search API; 84 phrases in 25 languages on title and description fields; result notices only; whole period downloaded (33,441 notices returned, 1,874 passed the local re-test) | 214 (7 Sep to 7 Dec 2026) | 126 | 88 |
| USAspending | official API; 34 keyword queries; contracts and orders (types A to D), new awards only; 11,298 awards returned for 2024 to 2026, 1,239 matched on the description | 374 (start date in 2026) | 332 | 42 |
| SAM.gov | the public site's own search, exact phrase, award notices; 977 notices since 2024 fetched in full; 923 matched locally, 758 of them spare-part names | 53 (posted in 2026) | 41 | 12 (plus the 758 spare-part names, all years) |
| Total | | 641 | **499** | 142 (plus 758) |

TED records by buyer country (126): Spain 26, Poland 20, Germany 10, France 10, Romania 8, Czechia 8, Greece 7, Lithuania 6, Italy 5, Austria 5, Belgium 4 (includes EU bodies seated there), Hungary 3, Bulgaria 3, Finland 3, Portugal 2, Ireland 2, and one each for Luxembourg, Latvia, Slovenia, Denmark.

Classification codes (recorded, not used to exclude): TED, 82 of 126 records carry a CPV code in family 48 or 72. US, 178 of 373 records carry an IT code (NAICS 5112/5132/5182/5415 or an IT product/service code).

## Records and holds

- **377 records** pass the rules and are candidates for publishing under decision P after the independent check: TED 63, USAspending 284, SAM.gov 30.
- **118 records are held as "uncertain"** (never auto-published): TED 59, USAspending 48, SAM.gov 11. Each says why in `notes`. Main groups: AI is one part or one lot of a wider purchase; medical devices with an AI module; AI only in a product name (for example "Vector AI system", "Clearview AI software"); descriptions too short to tell; general "AI support services"; 18 TED result notices that closed without an award; 1 TED notice with no winner name in the data.
- **4 TED records are held as "named private individual"**: a winner is a sole trader named in the notice. The name is not in the record.
- No "bought but not registered" lead is claimed. `register_link` says "not checked in this batch" in every record.
- Contact names, e-mail addresses and phone numbers were not copied (checked: no e-mail address in the file).
- Money: every US record states an amount. USAspending "Award Amount" is the total obligated so far, not the ceiling; the base-and-all-options value is given beside it where the portal has it. 13 TED records state no value; TED values are in the notice's own currency (EUR, PLN, CZK, RON, HUF, BGN and others) and some are framework ceilings. **Values must not be added up as spending.**
- 11 SAM.gov records carry `possible_duplicate_of`: the same contract number is also a USAspending record in this batch. They are not merged.
- Non-English TED records carry `translation` (English version of the AI quote, marked "translation: aipolicy"). The original quote is kept.

## Checks done by the researcher

- 8 random TED records and 8 random USAspending records were fetched again from the official APIs: notice date and value (TED), amount and supplier (USAspending) matched in all 16.
- Candidates were read as title plus the passage around the matched words, not as full notices or attached documents. Where that was not enough, the record is held.

## What is missing, and why

1. **Older blocks not yet read** (keyword search done, reading not done; listed in `batch-2-candidates-unread.jsonl`): TED 1 Jan to 6 Sep 2026 (616 notices), TED 2025 (666), TED 2024 (378); USAspending 2025 (456) and 2024 (409); SAM.gov 2025 (60) and 2024 (52). Reason: the volume was larger than one helper could read in one round. Next round, same rules, newest block first (TED January to September 2026).
2. **TED notices that use only an abbreviation** ("KI", "IA", "AI", "LLM") and no full phrase from the list are not found: the TED search ignores two-letter words and matches "LLM" loosely. This matters most for German, French and Spanish notices. A fix for the next round is to download all result notices in CPV families 48 and 72 by date and test them locally, as batch 1 did for Find a Tender.
3. **Tender notices with no award yet**, prior information notices, and SAM.gov solicitations and sources-sought notices: next round.
4. **USAspending indefinite-delivery vehicles** (the umbrella contracts that orders are placed under) were not searched. US grants and other assistance are out of scope (not purchases).
5. **Short US descriptions.** USAspending descriptions are often a few words; AI bought under a description with no AI words cannot be found. Other-transaction agreements, classified awards and awards below the reporting threshold are not in the data. The count is a floor.
6. **SAM.gov keyed API**: no API key is held, so the public site's own search was used (logged in `BLOCKED.md`; not a network block). SAM.gov award notices are a small subset of awards; USAspending is the fuller source.
7. **Contract documents** attached to notices were not read. Procedure type is "not stated" for SAM.gov; notice date is "not stated" for USAspending (the portal gives signing and start dates).
8. **Terms of reuse** are recorded as generally published by each portal and were not re-read on the day; the checker should confirm them before the sources go into the source registry.
9. **Before 2024**: not searched.

## For the checker and the import

- Re-open 100%: almost every record states money. Use `sources[0].api_url` (TED: search the publication number; USAspending and SAM.gov: the per-record API address). The TED and SAM.gov page links are script-driven pages; the link check should confirm they open.
- `held_reason` is set on 122 records; they go to the review list unpublished.
- Honest charts: "complete back to" is **7 Sep 2026 (EU)** and **1 Jan 2026 (US federal)**. Go-live threshold ("one jurisdiction complete for the period") is **not** met by this batch for the EU or the US; the UK (batch 1) remains the complete one.
- For the source registry and the monthly update: the three official interfaces and the keyword lists are in the rules file.
