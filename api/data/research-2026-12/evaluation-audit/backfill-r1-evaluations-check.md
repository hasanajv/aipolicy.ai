# Check: backfill-r1-evaluations.jsonl (Track B1, Evaluation & Audit)

Checked 8 Dec 2026 by an independent checker. **Gate: PASSED** (1 fail out of 101 filled values = 1.0%, below the 5% hold threshold). The batch is not held.

## Scope and method

- All 101 filled values were checked (100%, no sampling). The 137 missing-value lines (C4 reason codes) were out of scope for this step and keep their existing `check_result` (116 `pending`, 21 `verified_via_proxy` for the three Amsterdam reports).
- The checker re-fetched every source itself (45 URLs, 8 Dec 2026). It did not reuse the researcher's text files. The go.gov.sg short links were followed to their PDFs on file.go.gov.sg. PDFs were converted with pdftotext and HTML was stripped to text.
- Every quote was matched against the fetched text, and each `[…]` segment was matched separately. 100 matched exactly after whitespace and quote-mark normalisation. 1 matched apart from a line-break hyphen artefact.
- Each value was then read against its quote and the surrounding text. Portal dates were checked in the Open Government Portal API JSON at resource level. The 2026 sandbox year was checked by confirming that each case study's link sits under the 2026 heading.
- Only `check_result` and the new `check_by`, `check_date`, `check_method`, `check_note` and `check_fail_reason` fields were written. No value, quote or other field was changed (verified by diff). Nothing was written to the preview DB.

## Counts (filled values)

| Result | Count |
|---|---|
| pass | 97 |
| verified_via_proxy | 3 |
| fail | 1 |
| **total** | **101** |

By field: outcome_stated 24, findings_text 17, developer_name 15 (3 proxy), published_on 15, methodology_text 11, results_text 11, version_tested 4, independence 2, tested_to 2 (1 fail).

## Fail

- **EV-4BD6B309 tested_to = 2025-02.** The source says the exercise was "conducted in the period leading up to February 2025". That sets an upper bound, not the month testing ended. The codebook says a date takes the precision its source gives and is never completed. Suggested fix: leave tested_to empty with `not_stated` and quote the phrase in a note.

## Proxy (3)

- EV-2899555E, EV-E2B74E55, EV-31A3A859 developer_name ("Gemeente Amsterdam, Computer Vision Team"). open.amsterdam still returns HTTP 403 (bot challenge). The quote is verbatim on the official Algorithm Register entry algoritmes.overheid.nl/nl/algoritme/35672180, which links all three reports under the same system.

## Points confirmed on request of the researcher

- EV-8F5BC8CF independence = commissioned: pass. "GAC conducted a peer review at IRCC's request", and IRCC built and uses the system. The codebook definition does not require payment.
- EV-FDC8042D independence = joint_with_developer: pass. OpenAI co-designed the exercise and gave access.
- 11 sandbox `published_on = 2026`: pass. Each case study's link is listed under the 2026 Case Study Compendium heading.
- 3 portal "created" dates (EV-FB753274, EV-8F5BC8CF, EV-23115CC0) and 1 date_published (EV-F6B1E2D8): pass. Each matches the resource-level metadata for the cited PDF.

## Notes (pass, but worth a fix or a decision)

- EV-0445D882 findings_text: the PDF reads "Decision-Making"; the value and quote have "Decision- Making". Remove the space on import.
- EV-FB753274 version_tested: both segments are verbatim but are quoted in reverse document order. Reorder them.
- Weak fit between value and field, though each is verbatim and supported: EV-A843FB0F results_text (states the precision of the results, not the results), EV-FB753274 findings_text (an observation inside a recommendation), EV-3889A6CE findings_text (a finding heading only).

## Files

- Checked file (rewritten): `api/data/research-2026-12/evaluation-audit/backfill-r1-evaluations.jsonl` (238 lines)
- Checker working files: `/tmp/claude-0/-home-user-aipolicy-ai/f7e7793b-d6d6-5cd2-b4c4-a4a8f9e3c5f6/scratchpad/b1check` (urls.txt, fetchlog.txt, raw/, txt/, match.tsv, the original copy before the check, bin/)
