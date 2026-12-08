# AI Enforcement & Litigation Tracker: research round 2, Americas / Asia-Pacific / rest (8 Dec 2026)

Files: deep-r2-enforcement-world.jsonl (25 records), deep-r2-enforcement-world-leads.jsonl (19 lines: 11 leads, 2 updates for batch-1 records, 6 read-and-excluded).

## Counts
- Records: 25. Country: US 19, Australia 3, Korea 2, Canada 1.
- By block: 2026-Q4 4, 2026-Q3 0, 2026-Q2 7, 2026-Q1 2, 2025-Q4 2, 2025-Q3 5, 2025-Q2 3, 2025-Q1 1, 2024 1.
- By status: investigation 7, settled 7, decision 5, complaint 4, preliminary finding 1, overturned 1. Held (held_reason): 0.
- Money stated (checker re-opens 100%): 4 (accessiBe USD 1 million; Click Profit judgments USD 13.6 million + 7.3 million, partly suspended; LivCor USD 7 million; Worldcoin Korea KRW 725 million + 379 million).
- Legal outcome or "violation" (checker re-opens 100%): OPC OpenAI findings; eSafety formal warning; Worldcoin Korea; Rytr set aside; all settlements.
- No record repeats batch 1 or a published case. Related but different actions are named in each record's notes (Grok, OpenAI state suits, RealPage, Worldcoin, Character.AI).
- Quote check done by script: 142 quotes compared with the saved source text; all match after three were corrected (Texas petition line breaks; one hidden character; one release that had not been opened and now is).

## Listings read (own listing of the authority, titles read in full for the period)
- US FTC press releases: every title from 7 Dec 2026 back to June 2023 (900 titles); every AI-related release of 2025-2026 opened. COMPLETE for 2025-2026.
- Texas Attorney General releases: 7 Dec 2026 back to 13 Oct 2025 (host reachable today).
- New York Attorney General: press list pages 0-30 (2026 and most of 2025); California Attorney General: news pages 0-20; Colorado, Arizona, Pennsylvania, Florida, Utah: 8-15 list pages each; Virginia, Minnesota, Michigan: first page only.
- CFPB newsroom (28 newest items) and EEOC newsroom (479 titles): no AI matter found by title.
- SEC press-release and litigation-release feeds (1 Oct - 7 Dec 2026 only): no AI matter by title.
- US DOJ press API, title search "artificial intelligence" and "OpenAI" (2025-2026): criminal fraud and export cases only (leads); the OpenAI/Statsig settlement was read and excluded (hiring, not an AI system).
- Canada OPC: news list and "investigations into businesses" list (current pages).
- Australia eSafety Commissioner: 214 media-release titles (all pages); AI items opened. ACCC: feed of 20 newest (15 Oct - 4 Dec 2026), no AI enforcement.
- Korea PIPC English press list: 140 titles, 25 Jun 2024 - 3 Dec 2026; AI items opened.

## Complete back to
- US FTC: complete back to 1 January 2025 (titles read back to June 2023, but 2023-2024 AI matters were not written up: Sitejabber, NGL, FloatMe, Automators, Rytr 2024 order, generative-AI partnerships 6(b)).
- Korea PIPC (English list) and Australia eSafety: complete back to 1 January 2025 for matters visible by title.
- Everything else in this scope: NOT complete for any period. The dataset as a whole still cannot be called complete back to any date; charts over time should not use this round to show a trend.

## Not done this round (next-round scope, in this order)
1. 2026-Q4 open matters: Character.AI bankruptcy court record (ombudsman order, auction result); remaining state suits against OpenAI of 14 Oct 2026 (Iowa, Arkansas, Idaho, Kansas, Montana, Nebraska) and Oregon's of 17 Nov; court's own RealPage order (M.D.N.C.).
2. US court rulings in AI cases (copyright and training-data cases, Workday, chatbot product-liability cases): none read this round; court records via the courts' own sites.
3. Not read at all: Brazil ANPD (news list address returned no item links with a plain request), Japan PPC (English news archive showed no items), Singapore PDPC (decision list loaded by script), China CAC, India (hosts blocked earlier), Australia OAIC (blocked), Canada Competition Bureau, US state privacy agencies (CPPA list reachable, not read), SEC before October 2026, EEOC by case text rather than title, Massachusetts, Illinois, Washington, New Jersey attorneys general.
4. Then 2024 and earlier, one year per block (FTC 2023-2024 titles already listed above).
5. For the checker: open the documents marked "not opened" in notes (Virginia complaint PDF, OPC full findings, FTC order PDFs, Ascend and FBA Machine full releases, eSafety October 2025 findings); confirm the Worldcoin Korea total (title says KRW 1.14 billion, amounts add to 1.104 billion).

## Limits
- Read with direct page requests from the shell; texts are the pages' own HTML or PDF text. Release pages were read in full where the record says so; where only the first part was read the notes say it.
- State attorney general releases are a party's own account of a lawsuit: every such record is marked alleged and unproven, with the respondent's position "not stated" unless the release gives it. Court records were not read, except the Texas petition (PDF published by the Attorney General).
- Individuals named by official sources as defendants (company owners, a chief executive, an accused person) are given by role, never by name; quotes were cut so that no private person's name appears.

## Could not be reached or read (also in ../BLOCKED.md)
- www.oaic.gov.au (403, again), www.atg.wa.gov (403), www.ncdoj.gov (403), www.doj.nh.gov (403), nmdoj.gov (403), www.mass.gov (403, again), www.wvago.gov (no response), ag.ky.gov (401), www.pipc.go.kr (some requests dropped; retried successfully).
- Not blocks: www.ftc.gov/feeds/press-release.xml (404; the HTML press list was used), www.pdpc.gov.sg and www.gov.br/anpd lists (loaded by script), illinoisattorneygeneral.gov and arkansasag.gov (404 on guessed list addresses), www.courtlistener.com API (401, needs a key), www.sec.gov press list (403 once, then reachable with a year filter; not read further).
