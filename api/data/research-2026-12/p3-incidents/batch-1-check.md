# AI Incident Map, batch 1: independent check (7 Dec 2026)

**Gate: PASSED.** 0 of 8 checked records failed (0%; the gate holds the batch above 10%).

Checker: independent check (Fable), not the researcher. File checked: `batch-1.jsonl` (8 records, none dropped, every record now has a `check` object).

## Counts
| | Records |
|---|---|
| In the batch | 8 |
| Must be re-opened (money, legal outcome, named person, "not kept") | 3 (Fargo arrest; states v. OpenAI; Jacksonville Beach arrest) |
| 20% sample of the other 5 (every 5th by record order) | 1 (Waymo Santa Monica) |
| Actually re-opened | 8 of 8 (the batch is small, so all were read) |
| Passed | 7 (2 of them with corrections) |
| Uncertain (held, never published) | 1 (Fargo arrest) |
| Failed | 0 |
| Not sampled | 0 |
| Held after the check | 8 of 8 (the researcher's dataset-wide hold stays; 4 carry a further reason) |

All 17 source links in the batch opened today (HTTP 200) and were read directly, including the two NTSB pages and the four press and ACLU pages the researcher had only read through a summarising tool. Two sources were added (below).

## Per record
1. **Waymo school buses (RQ26006)**: passed, no change. All figures and dates match NHTSA and NTSB.
2. **comma.ai (PE26007)**: passed, no change.
3. **Avride (PE26003, AQ26003, recall 26E059)**: passed, no change. NHTSA's timestamp for the recall is 20 Aug 2026 00:07 UTC (evening of 19 Aug in US Eastern time); record left on the official date.
4. **Fargo facial recognition arrest**: **uncertain, held.** Everything matches the two press reports, but the sum sought (USD 10 million), the federal filing and the dismissal are confirmed by press only; the complaint could not be opened. Corrected: title of the second source. `held_reason` extended.
5. **States v. OpenAI**: passed with a correction. The record said eight states sued. The official pages opened state suits by six (Idaho, Nebraska, West Virginia, Arizona, Arkansas, Montana); for Iowa and Kansas they only say the attorneys general joined the press conference. Title, case name, summary, place and timeline now say only that. West Virginia's own announcement added as a source. Idaho complaint: court, two counts, USD 5,000 per violation sought: confirmed. Stays held (unproven, OpenAI's position missing).
6. **Tesla FSD (EA26002)**: passed, no change.
7. **Waymo Santa Monica (PE26001)**: passed. 17 mph, age 9, "did not require medical transport", 28 Jan 2026 confirmed word for word on the NTSB page; the missing supporting quotes were added. Stays held (a child, not named).
8. **Jacksonville Beach facial recognition arrest**: passed with corrections. The complaint itself was found and opened (case 2:26-cv-1936, US District Court, Middle District of Florida, filed 10 June 2026) and added as a source. From it: arrest 26 Aug 2024, held overnight (not "over 80 days"), charges dropped 24 Oct 2024, exact defendants, and the "93% match" is an officer's description of the result, not the system's own output. Case name set to court and number, without the plaintiff's name. Stays held (private individual; unproven).

## Held categories
- No held category was missed: every record already carried a `held_reason`. Added: "checker marked uncertain" on record 4.
- No private individual is named in any record (the press, the ACLU and both complaints name people; none was copied). Record 8's case name deliberately omits the plaintiff's name.
- No "not kept" status, no decided money or legal outcome: sums appear only as "sought".

## For the next round
- Fargo: get the complaint from the US District Court for North Dakota (case number unknown), then re-check.
- OpenAI suits: confirm Iowa and Kansas from their own pages (ag.ks.gov blocked; nothing found on the Iowa newsroom page); add OpenAI's position.
- Jacksonville Beach: evidence grade left at C; with the court filing now in, the owner may want it raised.
- Records 1, 2, 3, 6, 7 say "No public statement found" for the company's position; the companies' own pages were not searched by the checker.

Copy of the file before the check: scratchpad `p3inc-check/batch-1.before.jsonl` (temporary).
