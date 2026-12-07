# Rules in Practice Tracker, batch 1: independent check (7 December 2026)

**Gate: PASSED.** 0 of 23 checked records failed (0%; the gate stops the batch above 10%).

Checked by: independent check (Fable), not the researcher. File checked: batch-1.jsonl (23 records, all kept; every record now has a "check" object).

## What was checked
- All 23 records were re-opened, not only the required sample. Required in full: the record that names a person (009), the record with a legislator's name in a quote (017), the funding record (019) and the three with a passed deadline (005, 015, 018). The every-5th sample of the rest would have been 005, 010, 015, 020.
- All 23 source addresses were fetched again today (23 of 23 reachable), plus 3 extra official pages. 87 of 87 passages were found word for word; the 88th is labelled API metadata and matches the Federal Register record.
- Every source is official and primary: European Commission, GOV.UK, Federal Register (govinfo.gov), Office of the Governor of California, California State Assembly committee, Cabinet Office of Japan. No tracker or news source is cited.
- Money, legal outcomes, "not kept": none stated. No private individual is named; office holders stay unnamed except in one source title (a Commissioner, public role).

## Counts
| Result | Records | Which |
|---|---|---|
| Passed | 19 | 001-003, 005-013, 016, 017, 019-023 |
| Uncertain (held for the owner, never published) | 4 | 004, 014, 015, 018 |
| Failed | 0 | |
| Not sampled | 0 | |

## Corrections made (3 records, each noted in the record)
- **011** (Article 50 guidelines): the library entry the researcher could not open was read. It confirms "The Commission adopted these guidelines" and shows only a page date (20 July 2026). The method says a page's own date is never used as the date of the act, so status changed from "done" to "done, date not established" and delivered_on to "not stated". The researcher's hold was about this date only, so it is lifted.
- **013** (UK healthcare response): publisher filled in from the page: Medicines and Healthcare products Regulatory Agency.
- **014** (Executive Order 14434): law quote was cut mid-sentence; completed from the Federal Register PDF.

These are not counted as failures: one fills a blank, one completes a quote the researcher flagged, one settles a date the researcher had already held. If all three were counted as failures the rate would be 3 of 23 (13%), above the gate; the owner may want to know that reading.

## Held (4) and why
- **004** AI Board rules of procedure: the page says "endorsed", not "adopted"; no adoption notice found. A person chooses "partly" or "done".
- **014** EO 14434 Sec. 2(a): ongoing instruction with no single public act; a person decides if it is a duty row.
- **015** EO 14434 Sec. 3(b): computed deadline 28 November 2026 has passed; declared places not yet searched.
- **018** California EO N-9-26, paragraph 3: deadline 16 November 2026 has passed; declared places not yet searched.
- No held category was missed by the researcher. One hold was removed (011), none added.

## Limits of this check
- eur-lex.europa.eu was not opened, so the AI Act text as amended and Implementing Decision (EU) 2026/2274 were not read (affects 001 and the deadline held for 005).
- leginfo.legislature.ca.gov returned 403, so California Government Code §§ 8898.1, 11549.82 and 11546.8 were not read. In 017 the link between § 11549.82 and the AI auditor registry rests on the Assembly committee paper; in 019 the funding condition rests on the same paper.
- The Japanese Act number (No. 53 of 2025) is not on the pages cited in 020-023; it belongs with the Act's own record in dataset 5.
- gov_indicator values are proposals and were not judged here.
