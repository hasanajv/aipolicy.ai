# Commitments Tracker, deep research round 2: independent check (8 Dec 2026)

Checker: independent check (Fable). File checked: `deep-r2-commitments.jsonl`, 73 records. Nothing dropped; every record now carries a `check` object. Code, database and progress file not touched.

## Gate result: PASSED

- Re-opened: 73 of 73 records (100%, no sampling; "not_sampled" is not used).
- Failed: 0 (0%). The limit is 5%.
- Records where the check found a defect: 3 of 73 (4%): 2 notes corrected and passed, 1 newly held. Even counted as failures, the batch stays under the limit.

## Counts

| Result | Records |
|---|---|
| Passed | 70 |
| Uncertain (held for the owner, not to be published) | 3 |
| Failed | 0 |
| Not sampled | 0 |

Held records:
- `cmt-2026-12-r2-036` Meta `META-update-pub` ("partly kept"), reason "uncertain": the Version 2.1 change log lists changes; reasons are only in the preface, and one change is not in the change log. Flagged by the researcher.
- `cmt-2026-12-r2-037` xAI `XAI-draft-3months`, reason "uncertain": the draft states no date (only the file name reads 2025.02.20); wording is "We plan to". Flagged by the researcher.
- `cmt-2026-12-r2-055` Inflection `INF-6-paper` (new, held by the checker), reason "not in scope": "Our next milestone is the publication of ..." has no promise wording and no date.

Other held categories: none. No "not kept", no "withdrawn", no money, no legal outcome, no named private individual (officers appear by role only), nothing disputed, no allegation.

## Merge, do not add twice (14 passed or held records)

- `r2-001` to `r2-011` (Technology Innovation Institute, Seoul): same promises as `cmt-2026-12-b1-188` to `-198`, now with the kind of organisation. Import one of each pair. `r2-001` also matches the existing platform record `SC-685D673C`.
- `r2-029` (Microsoft, "kept") is a status update of `cmt-2026-12-b2-115`; `r2-035` (Meta, "kept") of `cmt-2026-12-b2-066`; `r2-036` (Meta, held) of `cmt-2026-12-b2-082`.
- No other duplicate found against `batch-1.jsonl`, `batch-2.jsonl` (495 lines, compared by organisation and promise wording) or the platform data in `publish3/data-src` (no hit for these organisations' frameworks). The 16 Microsoft 2023 records are Microsoft's own 14 commitments in its own words; they are related to, not duplicates of, the eight White House items already held for Microsoft.

## How it was checked

- All 17 source addresses were opened again on 8 Dec 2026; all returned the document (HTTP 200): GOV.UK commitments page, the institute's "About us" page, the Elysee statement, xAI (3 files), Microsoft (2 frameworks, the 2023 PDF, the 2023 blog post, the transparency report page), Meta (Version 2 and Version 2.1), NAVER, NVIDIA, Magic, Inflection. All are the issuer's own official pages or files.
- Every quote in every record (promise wording, source quotes, evidence quotes, date and organisation quotes) was matched by script against the freshly downloaded text. Exceptions, all confirmed by eye: Seoul item II (footnote marker inside the sentence); Meta Version 2.1 (invisible spacing characters at line ends); the first pages of the Microsoft 2023 PDF (the text layer loses letter pairs such as "ft" and "ti"; matched with those letters ignored, and the same words are intact later in the file); one field of `r2-037` that is a remark, not a quote.
- By eye, for all 73: the promise sentence in its surrounding text, the summary against the sentence, topic, organisation and kind of organisation, instrument name and date as stated in the document, due and check-by dates and their basis, status and evidence, and the notes' claims about earlier versions (Microsoft Version 1 and Meta Version 2 were re-opened for this).
- Scope: each record is a public statement by a company or a government body of what it will or will not do about AI safety. One record did not clearly meet this (`r2-055`, held). `r2-015` (xAI) is a present-tense release rule ("are a precondition for release"); passed, with the point written in its check note for the owner.
- Statuses: 70 "not yet assessed", 2 "kept" (`r2-029`, `r2-035`: a later dated version by the company itself; "kept" says only that an update was published), 1 "partly kept" (held).

## Corrections made

1. `cmt-2026-12-r2-026` (Microsoft `MS26-fmf`): the note said the sentence was "Not found in Version 1 in these words". Version 1 has the same sentence. Note corrected; no other field changed.
2. `cmt-2026-12-r2-034` (Meta `META21-update-confirm`): the note said the sentence "may also be in Version 2 (not compared)". Version 2 has it word for word. Note corrected; no other field changed.
3. `cmt-2026-12-r2-055`: `held_reason` set to "not in scope: ..." (see above). No other field changed.

## Remarks for the import and the owner

- "Government" for the Technology Innovation Institute is the closest approved value; the record says it is a government research institute, not a ministry.
- Instrument dates that are not a publication day: Microsoft 2026 ("February 2026", month only), NVIDIA ("Applicable from August 2025"), xAI draft (file name only, held).
- `country` values (US, KR, AE) are the researcher's reading of where each organisation is based; they are not quoted from the documents.
- Magic's page now says "This policy is outdated. We're working on an update."; the seven Magic records are promises as made on 2 July 2024, status "not yet assessed".
- `r2-035` keeps `check_by_date` 2027-04-07 from Version 2 although the promise is met for this cycle; the next cycle (our count: 2 October 2027) is in its note.
