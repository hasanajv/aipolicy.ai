# Rules in Practice Tracker, deep research round 2: independent check (8 December 2026)

**Gate: PASSED.** 0 of 22 records failed (0%; the gate holds the batch above 5%).

Checked by: independent check (Fable), not the researcher. File checked: deep-r2-rules-in-practice.jsonl (22 records, all kept; every record now has a "check" object). Nothing was imported; no code, database or progress file was touched.

## What was checked
- Every record (22 of 22, no sampling). All 24 source addresses were fetched again today and all 24 answered. Extra official pages opened: the ministry's text copy of the Korean release, the three GOV.UK documents, the enrolled text of Texas Senate Bill 1964, the tenth AI Board meeting news item, the Commission's AI Board page, the FTC policy statements list and the Federal Register search service.
- Quotes: all 128 quoted passages in the researcher's file (source quotes, evidence quotes, law quotes and field quotes, counted per field) were found word for word (white space and quote marks normalised). The Korean passages match the ministry's text; the English is marked as aipolicy's translation.
- Every source is official and primary: Official Journal (Publications Office), European Commission, Federal Register (govinfo.gov), U.S. Department of Justice, legislation.gov.uk, GOV.UK, Korea's Ministry of Science and ICT, Colorado Attorney General, Texas Department of Information Resources, Texas Legislature Online. No tracker or news source is cited.
- Computed deadlines rechecked: 10 January 2026, 11 March 2026 (three records), 2 July 2026, 1 August 2026, 18 December 2025, 18 March 2026 (two records). All correct.
- No private individual is named in any record. Office holders, press contacts and a contact e-mail address that appear in the sources are left out.
- Money, legal outcomes, allegations, "not kept": none.
- Duplicates: checked against batch-1.jsonl, existing.tsv, leads.jsonl and the published data (publish3/data-src). Two overlaps found and handled (001 and 021, below).

## Counts
| Result | Records | Which |
|---|---|---|
| Passed | 12 | 001, 004, 005, 006, 007, 010, 014, 015, 016, 017, 018, 019 |
| Uncertain (held, not to be published) | 10 | 002, 003, 008, 009, 011, 012, 013, 020, 021, 022 |
| Failed | 0 | |
| Not sampled | 0 | |

## Held (10) and why
- **Not in scope (4, added by this check):**
  - 002: the amending Regulation (EU) 2026/1744 is a law, already in Law & Standards; its new dates are already in the held duties.
  - 003: a date set by the law and a duty on providers; no act owed by a public body.
  - 013: a request for comments by an advisory agency (ACUS); nothing is applied or delivered. May suit the Policy Pipeline Observatory.
  - 021: the Colorado Chatbot Safety Act "does not require rulemaking" (the page's words), and the adoption of 19 November 2026 is already held under SD-us-co-sb26-189-001 and -002 with the same evidence.
- **Status rests on an announcement (1, added by this check):** 020, Korea's grace period: the release announces the support desk and says the guidelines "are to be published"; neither was confirmed.
- **Researcher's holds kept (5):** 008, 009, 011, 012 (deadline passed, declared places not read), 022 (Texas: "partly" rests on the agency page alone).
- The facts in all ten held records were confirmed against their sources; they are held for scope or status, not for errors.

## Corrections made (3 records, each noted in the record)
- **014**: "law" field completed. The notice also cites the National Artificial Intelligence Initiative Act of 2020 and Executive Order 14179; one supporting quote added.
- **019**: "articles" field. The release also names decree articles 23 and 25 to 27.
- **022**: the bill text was read. The programme is Government Code § 2054.706 (added by Senate Bill 1964, effective 1 September 2025); § 2054.0525 only defines who is eligible. Law, articles, law quote, two quotes and one source added; hold reason updated.
- These fill blanks or complete a field and are not counted as failures. If all three were counted, the rate would be 3 of 22 (14%), above the gate; the owner may want to know that reading.

## Notes for the import and the owner
- **001** is the same act as research record RIP-2026-12-001 (batch 1). It supplies that record's dates (decision of 12 October 2026, Official Journal of 14 October 2026) and must be merged into it, not shown as a second row.
- The researcher's coverage note says Executive Orders 14365 and 14409 are not yet in the Law & Standards list. Both, and Regulation (EU) 2026/1744, appear in the published data (core.json), so no hand-off is needed for them.
- **010**: "partly" confirmed. The Federal Register and the FTC's own policy statements list show only the proposed statement, no final one.
- **015 to 017**: the documents say "Presented to Parliament" with a month only (December 2025, March 2026). The exact day of laying is not established; the delivery date used is the GOV.UK publication date.
- **009**, lead only: a "BEAD Supplemental Deployment Policy Notice" (September 2026) is listed on broadbandusa.ntia.gov. It was not read.
- **021**: the Colorado page gives two different accounts of when House Bill 26-1263 was signed (May 2026 and 1 July 2026). The bill itself was not read.

## Limits of this check
- eur-lex.europa.eu was not used; the Official Journal texts were read at the Publications Office.
- Not opened: the two PDFs of record 006, the Colorado adopted rules, the Korean decree text, commerce.gov, ntia.gov, cisa.gov, treasury.gov, fcc.gov.
- The U.S. Department of Justice memorandum is a scan; only its clean passages were compared.
- gov_indicator values and the hand-off suggestions were not judged.
- A copy of the file as it was before this check is in the scratchpad: /tmp/claude-0/-home-user-aipolicy-ai/f7e7793b-d6d6-5cd2-b4c4-a4a8f9e3c5f6/scratchpad/ripcheck-r2/deep-r2.before-check.jsonl
