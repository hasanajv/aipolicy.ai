# Phase 10 research: independent check (7 December 2026)

Checked by: independent check (Fable). The checker did not write the research files.
Result in one line: the facts hold; four values were corrected, two rows stay held, and one file fails the gate on one field (where the platform holds the fact), not on its facts.

## How the check was done
- All 27 source addresses were fetched again by the checker on 7 December 2026 (all answered), plus one new official page (leg.colorado.gov, SB 26-189).
- Every quote in the five files (340) was searched in the fresh copies, ignoring spaces: 340 found, 0 missing. After the corrections: 352 quotes, 0 missing.
- All 43 records were re-opened, not a sample: 9 corrections, 11 bills, 10 comparison rows (45 researched cells), 6 debates (42 events, positions and dates), 7 key-text cards (40 sentences). Nothing was left as "not sampled" except cells that hold no finding.
- Read in full: both Amodei essays, the White House recommendations (4 pages), S. 2938. Read around each quote: everything else. US bill status files were parsed again (dates, votes, sponsors, cosponsor counts, latest action).
- For the corrections file, the repository lines named in each record were re-read.
- Every record now has a `check` object. Comparison cells, bill steps, debate items and card sentences have a short one as well. Corrected records keep the earlier value under `check.previous`. No record was dropped.

## Gate (more than 10% failures in a file)
A "failure" here is a value that was wrong before the checker corrected it. Gaps the researcher had flagged and the checker filled are not failures.

| File | Records | Passed | Uncertain (held) | Wrong before correction | Gate |
|---|---|---|---|---|---|
| a0-corrections.jsonl | 9 | 9 | 0 | 2 of 9 (22%) | **GATE FAILED** (platform-location field only; all 9 facts confirmed) |
| bills.jsonl | 11 | 11 | 0 | 0 | passed |
| compare.jsonl | 10 rows, 45 researched cells | 8 rows | 2 rows | 2 of 45 cells (4%), both in 1 row (10% of rows) | passed |
| debates.jsonl | 6 (42 items) | 6 | 0 | 0 | passed |
| key-texts.jsonl | 7 (40 sentences) | 7 | 0 | 0 | passed |

### What the failed gate means for a0-corrections.jsonl
- The legal facts in all 9 records are confirmed from the Official Journal, the Senate roll call file and the Justice Department release. They are safe to use.
- What failed is the search of our own files. Two records said "no platform record found" when the snapshot has one:
  - p10-a0-007: the Product Liability Directive is already in `api/data/snapshot-2026-11/europe.json` (line 2438). Its dates agree with the Directive. The proposal to add a new record would have made a duplicate; it is withdrawn.
  - p10-a0-009: the snapshot has two Colorado records (`americas.json` lines 2262 and 2316).
- Both are corrected in place. Before any A0 correction is made or skipped, the builder should search the files and the database again for each item (every record says `database_checked: false`). The dates themselves need no second check.

## Corrections made (the source clearly shows the value)
1. compare, S. 2938, "who it covers": Partly → **Yes**. The bill gives the threshold: trained with more than 10 to the power 26 operations (Sec. 3(1)(A)).
2. compare, S. 2938, "who enforces": Yes → **Partly**. The bill sets a fine and puts the programme in the Department of Energy, but names no body that imposes the fine.
3. a0-007 and a0-009: platform locations and proposed action (see above).
4. debates, US preemption: the executive order's date "2025-12" → **11 December 2025, Executive Order 14365** (the researcher had left the day open). The page's heading is "Ensuring a National Policy Framework for Artificial Intelligence".
5. debates, US preemption, Colorado event: the words "pending case" were removed. No court record was opened, and Colorado's official bill page shows that SB 26-189 (signed 14 May 2026) repealed and re-enacted the SB 24-205 provisions after the Justice Department's motion. The event of 24 April 2026 itself is confirmed.
6. key texts, Amodei Part 2, staff moves: the sentence was cut off in the researcher's copy. It is complete in the checker's copy and now reads in full ("dozens" moved, "over 100 more" being moved).
7. compare, United Kingdom row: date "not recorded" → 13 January 2025, the date on the document.
8. bills, S. 2937: the short title "AI LEAD Act" is on the official record, so the caution "confirm before display" is lifted.

## Held (uncertain)
- compare, California SB 53 and New York RAISE Act: no source was read, so nothing could be checked. SB 53's kind "law in force" has no source. Both stay out of the public table.

## Cautions for the builder
- White House recommendations: the document says "MARCH 2026". The day (20) comes from the file name only. Show "March 2026" unless the day is confirmed from a White House page.
- EU AI Act row: the general-purpose AI duties apply since 2 August 2025, but Article 113(b) excepts Article 101, so the fines apply from 2 August 2026.
- White House quote on "open-ended liability": it sits in the section on children. Show it with that context.
- Product Liability Directive: applies to products placed on the market after 9 December 2026, two days after this check. Not "in force since".
- Amodei Part 2: "by January" has no year in the essay; "January 2027" is an inference. All "has been done" lines are the company's own statements.
- The "OpenAI-Hugging Face incident" is in Part 1 (September), not Part 2 as README.md says. It is one company's account of another and is not recorded as fact.
- New Delhi Declaration: the PIB release itself annexes the declaration text and a list of endorsers "as of 5th March 2026". The researcher's note says the text could not be read; it can be read from this official page.
- S. 4784 (Senate defence bill): the status file lists 885 amendments; none mentions chips, semiconductors, export controls or artificial intelligence in its purpose or description. "Chip bills attached to the defence bill" stays unconfirmed.
- 65 comparison cells hold "not researched" (43) or "source not read" (22). They are not findings and must not be shown as "Not addressed".
- Anthropic: every record that uses the two essays was re-opened in full (comparison row, both cards, 7 positions). Same rules as for every other source.

## Not checked
- Database records (the research did not inspect them either).
- Whether the court granted the Justice Department's motion, and the state of the case.
- Sources the researchers could not open (leginfo.legislature.ca.gov, nysenate.gov, congress.gov pages; the official status files were used instead).

## Files
- Rewritten in place with `check` objects: a0-corrections.jsonl, bills.jsonl, compare.jsonl, debates.jsonl, key-texts.jsonl (43 records, same order, none dropped).
- README.md was not changed.
