# Check: backfill-r1-algorithm-register (Track B1, Global Algorithm Register)

Checked 8 Dec 2026 by an independent checker. **Gate result: PASSED (not held).** 0 of 2,145 values failed (0.0%; the hold threshold is 5%).

## Counts

| | Values |
|---|---:|
| Filled values in the file | 2,145 |
| pass | 2,145 |
| fail | 0 |
| verified_via_proxy | 0 |
| Lines with no value (`not_stated`, `not_checked`, `not_applicable`, `not_found`) | 5,954 (left `pending`: not in scope of this check) |

Pass by group: Netherlands `first_published` 1,687; GOV.UK `first_published` 160; Catalonia `source_updated` 35; Basque Country 18; data.gouv.fr (La Rochelle 6, Nantes 2) 8; Toronto 3; Helsinki `start_date` 1; California `end_date` 1; impact-assessment fields 232 (OMB inventory 78, Canada AIA 117, other PIAs, DPIAs and AIIAs 37).

## How each value was checked (100%, no sampling)

- Every one of the 224 source URLs was fetched again on 8 Dec 2026, independently of the researcher's copies. Four sources reset on the first try (2 open.canada.ca PDFs, 2 data.gouv.fr API pages) and answered on retry, so no value rests only on the first read. No proxy source was needed.
- Netherlands (1,687): the fresh bulk download (`algoritmes.overheid.nl/api/downloads/site-data/json`) was parsed. For each line, the `lars` in the quote matches the record's `source_record_id`, the entry's `first_publication_dt` equals the quote, and the value is its date.
- OMB 2025 inventory (78): the fresh CSV was parsed. Each line was matched to its row by agency and id (the 6 SSA rows have no id in the CSV, so they were matched by agency and use case name, which is unique). Quote and value are verbatim in that row's `hi_potential_impacts`. For `risks_text` the value is the whole field.
- Catalonia (35): the portal API (`resource/2auv-ctwd.json`, system field `:updated_at`) was read again. The row number matches the record and the timestamp equals the quote.
- All other values: the quote was found on the fresh page or document text (HTML, PDF text, docx text), every part of the value was found verbatim in it, and for dates the date in the quote equals the value. Each record's source URL matches the record's `entry_url` (183 register pages), or the record is linked to the source through its register row or bulk file (1,730).
- No overwrite: a fresh copy of the preview DB (`phase1-pg-after`, read from a copy) has no value in `start_date`, `end_date` or `source_updated` for any of the 66 records filled in those fields. `first_published` and the impact-assessment text fields are not DB columns, so there is nothing to overwrite there.

## Notes (pass, but worth knowing)

1. Catalonia: all 35 rows carry the same `:updated_at` (2026-07-08T08:15:31Z). This is a refresh time for the whole portal, not evidence that each entry changed. Use it with care as "source updated".
2. Basque Country (18) and data.gouv.fr (8) give a date for the whole dataset or file, not for each entry, as the researcher's `basis` says.
3. Canada AIA, 3 conclusions (arbf-...-00752, 00760, 00764): the numbers match exactly, but the document says "Raw Score" where the value says "Raw Impact Score". A label nit.
4. arbf-...-00733: the value correctly leaves out a page footer ("Page 17 of 32") that splits the quoted paragraph in the PDF.
5. Montferland (3 values): the scanned PDF has an OCR text layer, and the quotes were found in it.
6. DfE DPIA `document_url` (arbf-...-00626): the fresh GOV.UK guidance page links this exact PDF as "data protection impact assessment (DPIA)". The PDF answers HTTP 200.

## Not covered by this check
- The 5,954 lines without a value (missing-value codes) were not re-checked. They stay `pending`.
- The 14 flags in `backfill-r1-algorithm-register-flags.jsonl` were not reviewed.
- `research-lint.mts` was not run.

## Files
- Rewritten: `backfill-r1-algorithm-register.jsonl` (each filled line now has `check_result`, `check_note`, `checked_on` and `checked_by`; nothing else changed)
- One verdict per value: `backfill-r1-algorithm-register-check.verdicts.jsonl`
- Untouched originals and the check scripts: scratchpad `b1algo-check/`
