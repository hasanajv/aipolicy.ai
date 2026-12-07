# Commitments, batch 2: independent check (7 Dec 2026)

Checker: independent check (Fable). File checked: `batch-2.jsonl`, 147 records. Nothing dropped; each record now carries a `check` object.

## Gate result: PASSED

- Checked sample: 147 of 147 records (100%; the method asks for 100% of sensitive records plus 20% of the rest; all 41 Anthropic records were re-checked as required).
- Failed: 0 (0%). The limit is 10%.
- Records where the check found a defect: 3 of 147 (2%): 1 corrected and passed, 2 newly marked uncertain. Even counted as failures, the batch stays under the limit.

## Counts

| Result | Records |
|---|---|
| Passed | 140 |
| Uncertain (held for the owner, not to be published) | 7 |
| Failed | 0 |
| Held in total | 7 |

Held records (reason "uncertain"):
- `cmt-2026-12-b2-015` Anthropic `RSP-2-b` ("partly kept"): publication is visible; internal sharing rests on Anthropic's own statement. Flagged by the researcher.
- `cmt-2026-12-b2-108` Meta `META-v1-stop` ("withdrawn"): the quote is version 2's change-log line, not the first version's own wording; the first version was not read. Flagged by the researcher.
- `cmt-2026-12-b2-131` Seoul `SD-9` and `cmt-2026-12-b2-140` Bletchley `BD-next` ("kept"): "we look forward to" the next summit; the meetings were held, with fewer or different names. Flagged by the researcher.
- `cmt-2026-12-b2-136` Seoul `SSI-3` ("kept"): network launched with nine of the eleven participants. Flagged by the researcher.
- `cmt-2026-12-b2-105` Paris `PARIS-6` (new, flagged by the checker): the sentence is "We look forward to next AI milestones ... to follow up on our commitments"; same weak wording as the two held summit records.
- `cmt-2026-12-b2-106` Paris `PARIS-3-jobs` (new, flagged by the checker): the sentence begins "We recognize the need to enhance our shared knowledge ..."; the quote drops those words, and the batch's own rule left "recognise" sentences out.

Other held categories: none. No record has "not kept", money, a legal outcome or a named private individual. Nothing is disputed.

## How it was checked

- All 16 source addresses were opened again on 7 Dec 2026; all returned the document (12 instrument texts and pages, plus Amazon's publication page, Anthropic's policy and roadmap pages, OpenAI's announcement page and the NIST fact sheet). All are the issuer's own official pages or files.
- Every quote in every record (promise wording, source quotes, evidence quotes, date and organisation quotes) was matched by script against the downloaded text. All matched; two OpenAI quotes match only when a footnote or page number inside the PDF sentence is ignored.
- By eye: the promise wording was read in its surrounding text for all 41 Anthropic records and for every record whose quote is a sentence fragment; all instrument dates and versions; all signatory lists (Paris 65, Seoul ministers 28, Seoul leaders 11, Bletchley 29, all found on the pages); all 18 records with a status other than "not yet assessed" or with evidence attached.
- Statuses: 8 "kept" (5 Anthropic, confirmed on Anthropic's own pages as ongoing promises kept on the read date; 3 summit records, held), 1 "partly kept" (held), 1 "withdrawn" (held), 4 "not yet due" (check-by dates are our own counts from a stated interval; the basis is written in each record), 133 "not yet assessed".

## Corrections made

1. `cmt-2026-12-b2-107` (`PARIS-3-pii`): `signatories` held all 65 Paris names although the promise is by the ten founding members in note [3] of the statement. It now holds those ten (the note prints "Swiss"; recorded as Switzerland), and `quotes.organisation` quotes the note.
2. `cmt-2026-12-b2-105` and `cmt-2026-12-b2-106`: `held_reason` set to "uncertain" (see above). No other field changed.

## Points for the import (not failures)

1. **"Kept" for the five Anthropic records** rests on Anthropic's own pages and means "kept on 7 Dec 2026" for an ongoing promise. The Risk Reports themselves were not opened. The disclosure line applies.
2. **OpenAI `PF-6-review`:** our check-by date (15 Apr 2026) has passed with no evidence either way; status "not yet assessed". Search OpenAI's site for a review or a newer version in the next round.
3. **Check-by dates counted by us** (Amazon, Anthropic, Meta x2, OpenAI) and **due dates read by us** (Seoul `SMS-W3` 10 Feb 2025 from the Elysee text; Bletchley `BD-next` 31 Dec 2024 from "in 2024") are not dates printed in the instrument; each record says so.
4. **Meta `META-v1-stop`:** the instrument link points to version 2 (the first version returns HTTP 500). Quote the first version's own wording before this record is published.
5. **Weak wording kept as promises:** Paris `PARIS-4` ("reaffirmed their commitment to initiate"), Bletchley `BD-agenda-1` and `BD-agenda-2` (agenda items), Seoul `SSI-2.2`, `SSI-2.3` ("affirm our intention", "express our shared intent"). Passed because the text states an intent or commitment; the owner may want one rule for these.
6. **Fragment quotes (Anthropic):** several promise quotes are parts of a sentence because of the PDF text layer. The full sentences support the summaries; consider replacing the fragments with full sentences typed from the PDF at import.
7. **Microsoft instrument date** is "2025-02" (month only, as the document states). **Evidence `document_date` 2026-12-02** on `RSP-4.8-b` is the page's latest entry date.
8. **Organisation type** for the summit records is "government" with a note; the groups include the European Union and the African Union Commission.
9. Duplicate pre-check against existing platform records was not part of this check.
