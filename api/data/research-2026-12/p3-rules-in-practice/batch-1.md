# Rules in Practice Tracker, Phase 3 round 1, batch 1: coverage note (7 December 2026)

Files: PLAN.md, existing.tsv (403 held delivery rows of the 91 held duties), batch-1.jsonl (23 candidate records), leads.jsonl (19 leads). Nothing was imported; no code, database or progress file was touched.

## Blocks done
- Block A (exceptions: status can still change, or a date before 5 February 2027): done in part. Covered: EU Union-level rows with new official notices (Articles 6(5), 27(5), 65(5), 96(1)); California SB 53 CalCompute report (due 1 January 2027); new dated duties of US Executive Order 14434 (computed deadline 28 November 2026) and California Executive Order N-9-26 (16 November 2026, 1 May 2027, 1 December 2027); consultations closing 8 and 15 January 2027. Not covered: the other open EU rows, the Member-State rows, and the Italy, Korea and Texas rows that are still "not yet checked" (listed in leads.jsonl).
- Block B (September to December 2026): done for the European Commission's AI pages (digital-strategy.ec.europa.eu AI topic list read back to the end of September 2026), GOV.UK (AI-titled publications since 1 September 2026, by search), the US Federal Register (rules and presidential documents naming "artificial intelligence" since 1 September 2026), the OMB memoranda list, the California Governor's order of 18 September 2026 and the Japanese Cabinet Office AI page. Not done: Korea, China (one CAC list page read, nothing AI-specific found), India, Australia, Singapore, Canada, Brazil, Switzerland, African Union members, EU Member States' own notices, US states other than California.
- Block C (January to August 2026): not started as a block. Two records from July 2026 are included because they were on pages read for Block B (EU Article 50 guidelines; Japan's second AI Basic Plan). Two Japan records from December 2025 are included for the same reason (one is in force today).

## Counts
- 23 records: EU 11, United States 6 (federal 2, California 4), Japan 4, United Kingdom 2.
- By block: 2026-Q4 19; 2026-Q3 2; 2025-Q4 2.
- By status: done 8; done, date not established 5; partly 4; not yet due 3; not yet checked 3.
- 7 records touch held duties (SD-eu-ai-act-006, -009, -025, -027, -028, -039 twice, SD-us-ca-sb53-006/007); two propose a status change ("no official notice found" to "partly": Articles 27(5) and 65(5)); 16 are new.
- Held for the owner (5): RIP-2026-12-004, -011, -014, -015, -018, each marked uncertain with the reason. No record names a private individual; office holders named by the sources in public roles were left out.
- Quotes: 88 quotes checked by program against the saved source texts; 87 match exactly, 1 is labelled as API metadata fields, not a passage.
- Money, legal outcomes, "not kept": none in this batch. No word judging a government is used; passed deadlines without a full search are "not yet checked", never "no official notice found".

## Complete back to
- Not complete for any full block. Honest date for charts: **complete back to 2026-12-07 only (no block finished)**. Within Block B, three sources are complete back to 1 September 2026: the Commission's AI topic list, the Federal Register search, and the GOV.UK AI-title search (search-based, so "as found", not exhaustive).

## Next round
1. Finish Block A: the remaining open EU rows and the Italy, Korea, Texas and Member-State rows; set the three "not yet checked" statuses after searching the declared places (whitehouse.gov, gov.ca.gov, govops.ca.gov, caloes.ca.gov).
2. Finish Block B for the jurisdictions not reached (list above), then Block C (January to August 2026: Korea decree and guidelines, the 2 August 2026 EU milestones, the AI Omnibus changes to deadlines, OMB and NSPM-11 deliveries, state rule-makings), then 2025 and earlier years one at a time.
3. Open the documents behind the pages read (Implementing Decision (EU) 2026/2274, the Annual Progress Report, the UK response documents, the Japanese plan and guideline texts and the Act's articles, California SB 813 and AB 1405).
4. Hand-offs: Executive Order 14434, California EO N-9-26, SB 813 and AB 1405 to dataset 5; two enforcement leads to dataset 1. Add "Super Intelligence" and "SI" to the US federal search rules (EO 14434 tells agencies to use these terms in place of "AI").

## Unreachable or unreadable sources (also in ../BLOCKED.md)
- www.federalregister.gov full-text pages: automated-access challenge; API and govinfo.gov PDF used instead.
- www.msit.go.kr press list: loaded by script, unreadable by plain request. eur-lex.europa.eu: blocked earlier today (see BLOCKED.md), so Official Journal acts were not opened.
- Guessed addresses that returned 404 (not blocks): cdt.ca.gov/calcompute, dir.texas.gov/artificial-intelligence, two digital-strategy.ec.europa.eu policy pages.

## Notes for the checker and the import
- Record shape: state-duties fields (docs/STATE-DUTIES-METHOD.md, tables sd_duties and sd_delivery) plus gov_indicator (docs/GOVERNANCE-IMPLEMENTATION.md) and standards_status (docs/STANDARDS-IMPLEMENTATION.md). "done_date_not_established" stands for the spec's "Done (date not established)"; "not_assessed" for "Not yet checked by aipolicy".
- For held EU duties the law quote stays with the held duty; the Act's text was not re-opened (law_quote "not stated" in these records).
- gov_indicator values are proposals for a person; all 41 indicators are still drafts.
- RIP-2026-12-010 (AI Office complaint tools) may overlap the Where to Turn dataset.
