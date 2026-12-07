# Commitments, batch 1: independent check (7 Dec 2026)

Checker: independent check (Fable). File checked: `batch-1.jsonl`, 348 records. Nothing dropped; each record now carries a `check` object.

## Gate result: PASSED

- Checked sample: 348 of 348 records (100%, more than the required 100% of sensitive records plus 20% of the rest).
- Failed: 0 (0%). The limit is 10%.

## Counts

| Result | Records |
|---|---|
| Passed | 344 |
| Uncertain (held for the owner, not to be published) | 4 |
| Failed | 0 |
| Held in total | 4 |

Held records (all Seoul framework promise "F", all already flagged by the researcher):
- `cmt-2026-12-b1-122` Meta: status "kept" rests on Meta's announcement of 3 February 2025; the framework file still returns HTTP 500.
- `cmt-2026-12-b1-133` Microsoft: the framework says only "February 2025", no day.
- `cmt-2026-12-b1-067` Cohere: no date in the document; the month is only in the file name.
- `cmt-2026-12-b1-034` NVIDIA: only "Applicable from August 2025".

Other held categories: none. No record has "not kept", money, a legal outcome or a named private individual. Nothing is disputed.

## How it was checked

- All 20 source addresses were opened again on 7 Dec 2026 (all returned the document). Every quote in every record (source quotes, evidence quotes, promise wording, scope, duration, signatory sentence) was matched against the downloaded text by script, then the signatory lists, dates and all 13 "kept" evidence passages were read by eye.
- Seoul (220): all 20 organisations are on the GOV.UK list; the first 16 from 21 May 2024, four added on 7 February 2025 (the page's own change note). Promise wording F, U, B and I to VIII matches. Due date 10 February 2025 confirmed from the Élysée statement.
- US (128): the seven July 2023 companies, eight September 2023 companies and Apple (26 July 2024) are named in the three White House fact sheets. Each promise quote matches the text the company's wave signed.
- "Kept" (13): 7 Seoul framework records (dated framework public on or before 10 February 2025, on the organisation's own site) and 6 Frontier Model Forum members (the forum's own membership page). All confirmed. One of the 7 (Meta) is held as above.
- Anthropic: all 19 records re-checked.
- The 20 existing platform ids in `possible_duplicate_of` all exist in the platform data.

## Corrections made

None. No field had to be changed.

## Points for the import (not failures)

1. **September 2023 signatories (64 records):** `instrument.url` and `instrument.date` point to the July 2023 text, but these companies agreed to the September 2023 text ("Voluntary AI Commitments", slightly different scope wording). The September PDF is in `sources`. Decide at import whether the instrument link should be the September one.
2. **The promise quote for US commitments** joins two passages with "[…]"; each part matches the source on its own.
3. **Seoul promise II:** the page has a footnote marker after "thresholds"; the quote leaves it out.
4. **Seoul promise B summary** says the eight practices mirror the 2023 US commitments. That is our comparison, not wording on the page.
5. **Names differ between instruments** as the sources write them ("NVIDIA" / "Nvidia", "Inflection AI" / "Inflection", "Stability"). Map them to one organisation at import.
6. **"Kept" for US commitment 2** covers only joining a forum, as seen on the read date; the joining date and the information-sharing part are not assessed.
7. **OpenAI:** the evidence document (18 December 2023) predates the commitment. **Magic:** the page now says the policy is outdated. **Amazon:** the page was updated on 17 September 2026 and the 2025 text was not compared.
8. Merge the 20 Seoul "F" records with the existing SC- records; the 15 existing US records still need to be matched.
