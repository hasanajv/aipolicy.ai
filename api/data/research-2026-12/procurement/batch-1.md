# Procurement, batch 1: coverage note (7 Dec 2026)

Scope: United Kingdom, contract **awards** published 1 Jan 2024 to 7 Dec 2026 on Contracts Finder and Find a Tender, newest first. Search rules: `SEARCH-RULES-batch1.md` (written before the search; nine rule changes logged at its end).

Files: `batch-1.jsonl` (458 candidate records, newest first; not imported, not checked yet), `batch-1-excluded.jsonl` (698 notices that matched a keyword but were left out, each with the reason), `batch-1-leads.md` (what could not be confirmed and what is left for the next round).

## What was covered

| Portal | How it was searched | Notices matching a keyword | Records | Left out |
|---|---|---|---|---|
| Contracts Finder | official search API, 35 keyword queries, status "Awarded", six half-year windows; 909 distinct notices returned, 841 matched the keyword list on title or description | 841 | 359 | 482 |
| Find a Tender | official OCDS API, every award-stage release updated Jan 2024 to 7 Dec 2026 downloaded month by month (50,869 releases) and tested locally | 319 releases | 99 (one per procurement; earlier notices of the same procurement are listed inside the record) | 216 releases; 4 more were earlier notices folded into a record |
| Total | | | **458** | **698** |

By notice year: 2026: 152; 2025: 152; 2024: 154. The period is complete back to 1 January 2024 for award notices under these rules.

Every notice was read (title, description and matched words) before it was kept or left out. Left out, by reason: generic IT or AI only in passing 231; advice, strategy, staffing or project support 112; training, apprenticeships, events 100; other meaning of the letters (Rural Payments Agency, "LLM" road schemes and law degrees, avian influenza, "regenerative") 84; research about AI 72; robotic process automation with no AI words 61; speech recognition or dictation with no AI words 35; outside the period 3.

Classification codes: 334 records carry a CPV code in family 48 (software) or 72 (IT services); 124 do not (health, research, security, business services). Codes were recorded, not used to exclude.

## Records and holds

- **349 records** pass the rules and are candidates for publishing under decision P after the independent check.
- **109 records are held, all as "uncertain"** (never auto-published). Main groups: ambient voice technology with no AI words in the notice; only a title or product name mentions AI; predictive analytics with no AI words; AI Security Institute research and support contracts; chat bots or virtual agents as one part of a wider service; frameworks where AI-assisted work is one lot; 10 Contracts Finder records where the portal shows the publishing account instead of the buyer (one of them a person's name, not copied); 3 Find a Tender notices that closed without an award.
- No "bought but not registered" lead is claimed. A name match against the register snapshot of November 2026 gave no reliable match, so `register_link` says "not checked in this batch" in every record.
- No supplier is a named private individual as far as the names show. Buyer contact names and e-mail addresses were not copied. Find a Tender descriptions sometimes name award decision makers; the stored quotes are cut to the first 600 characters and none of the 458 was seen to contain such a list, but the checker should confirm.
- Money: every Contracts Finder record has the award's value as stated (355 single-award records; 4 records with several suppliers carry one value per award). 14 Find a Tender records state no value. Values are as the buyers typed them; some are framework ceilings, some are 0 or 1. They must not be added up as spending.
- Buyer level: Find a Tender states the buyer type and it is copied as stated. Contracts Finder states none; the level there is our own classification from the buyer's name and is marked so (37 records "not stated").

## Checks done by the researcher

- 24 random records were fetched again from the portal API and compared: title, supplier, value, AI quote and notice number matched in all 24.
- 32 records carry `possible_duplicate_of` (same buyer, near-identical title, within three months): mostly the same award on both portals, or a notice published twice. They are not merged.

## What is missing, and why

1. **Tender notices with no award yet** (open or closed opportunities, pipeline and planning notices). Next round, same rules.
2. **Notice pages could not be opened** (HTTP 403 from this environment on both portals; logged in `BLOCKED.md`). All fields come from the portals' official APIs. Contract documents attached to notices were not read. The Contracts Finder record links are built from the notice id and need the link check.
3. **Contract period on Find a Tender**: the data package gives it for almost no notice, so it is "not stated" there even where the notice page may show it.
4. **Awards published only elsewhere** (Public Contracts Scotland, Sell2Wales, eTendersNI, eSourcing NI) are in only when they also reached Find a Tender. Below-threshold awards never published on either portal cannot be found.
5. **AI bought without AI words** (for example a call-off whose notice says only "G-Cloud 14 call-off") is not found by any keyword rule. The count is a floor.
6. **Before 2024**: not searched. Next blocks, newest first: 2023, then 2022 (Find a Tender starts in January 2021; Contracts Finder goes back to 2015).
7. Plain summaries are a fixed sentence built from buyer, title and supplier, marked "summary: aipolicy". They can be rewritten by hand at review.

## For the checker and the import

- Re-open 100% (every record states money). Fetch `sources[0].api_url`; the page link may answer 403 from here.
- `held_reason` is set on 109 records; they go to the review list unpublished.
- Go-live threshold: the UK is complete for 2024 to 2026 for awards under the written rules; the rules still need publishing in the methodology.
