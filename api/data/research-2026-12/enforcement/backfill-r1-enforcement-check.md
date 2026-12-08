# Check: Track B1 Enforcement backfill, round 1

Checked on 8 Dec 2026 by an independent checker. File: `backfill-r1-enforcement.jsonl` (298 lines; 174 filled values, 124 missing-value lines).

## Gate: PASSED (not held)

8 of 174 filled values failed (4.6 %), which is below the 5 % hold threshold. The 8 failed lines must not be imported as they stand: use the corrected value or quote, or the missing-value code.

| Result | Count |
|---|---|
| pass | 159 |
| fail | 8 |
| verified_via_proxy | 7 |
| **filled values checked** | **174 (100 %, no sampling)** |
| missing-value lines (not in scope; left `pending`) | 124 |

## Method

- I re-fetched all 94 source URLs independently today (all returned HTTP 200), extracted the text myself (PDFs with pdftotext) and did not use the researcher's cache.
- The Publications Office Cellar URL serves RDF by default. I re-fetched it with `Accept: application/xhtml+xml` to get the judgment text.
- All 174 quotes were found on the re-fetched pages after whitespace and typographic normalisation.
- I read every value against its quote and the surrounding text. For list values (legal_frameworks), I searched the page for each item that the quote does not cover.
- Each filled line now carries `check_result`, `check_c8` (agree / corrected / unconfirmed), `checked_on` and `quote_on_page`, plus `check_reason`, `suggested_*` and `check_note` where needed.
- The researcher's original file is kept at `/tmp/claude-0/-home-user-aipolicy-ai/f7e7793b-d6d6-5cd2-b4c4-a4a8f9e3c5f6/scratchpad/chk/backfill-r1-enforcement.pre-check.jsonl`.

## Failures (8)

| Record | Field | Problem | Fix given |
|---|---|---|---|
| EN-2CCD9AFF (Mata v. Avianca sanctions) | opened_on | 2022-02-02 is the date of the underlying suit against Avianca, not the date of the proceeding against the lawyers | 2023-05-04 (Order to Show Cause), with quote |
| EN-7D9C3B9A (Ola, Amsterdam CoA) | sanction_type | The quote shows only the appeal context | Replacement quote ("beveelt Ola om ...") |
| EN-C19C244A (Cadillac Fairview) | opened_on | The quote has no date | Replacement quote ("each initiated investigations ... In December 2018") |
| EN-6E9278B1 (Finland YVTltk) | legal_frameworks | The tribunal expressly did not apply the Act on Equality between Women and Men | Drop that item |
| EN-479B78F5 (Mobley v. Workday) | legal_frameworks | The source does not support Title VII or the ADA | Keep the ADEA only |
| EN-5F541939 (Clearview MDL) | opened_on | The year 2020 is not stated (suits filed "after" a January 2020 report) | not stated / not_stated |
| EN-B4AA46BF (AEPD Mercadona) | appeal_status | not_applicable is contradicted: the resolution says judicial review is open | none_known |
| EN-B4AA46BF (AEPD Mercadona) | decided_on | 2021-07 is the payment month, not the date of the resolution | not stated / not_found |

## Decisions on the classes the researcher left open

- **Year-only opened_on values taken from docket numbers (12): accepted as a class.** The year is part of the official case number in each system (German Az., US civil action numbers, Spanish recurso, Dutch HA RK, Indiana cause number, Brazilian CNJ number, San Francisco CGC). Each keeps its `basis` key.
- Rytr (2024) and Everalbum (2021-01): accepted as the first formal public step (proposed FTC complaint and consent agreement), not the start of the investigation. Notes have been added. Cadillac Fairview failed on its quote only (see above).
- **Statute-only legal_frameworks values (13): accepted.** They match what each source cites ("as the decision cites it"), and every one says that no article is cited.
- **Weak decided_on values:** EN-824B91EB passes, because the page is dated 24 Nov 2025 and the record is coded settled, so the settlement filing date stands. EN-9A0B509C is verified via proxy (news report of the same day). EN-B4AA46BF fails (see above).
- **Proxy lines (7): verified_via_proxy.** These are CJEU C-203/22 from the Cellar copy (4 lines), Rytr from govinfo.gov (1) and Trivago from RNZ/ABC (2). All 7 were re-fetched and their quotes confirmed.

## Notes for import (not failures)

- **sanction_type coding is inconsistent** for outcomes with only recommendations or commitments: 'other' is used for EN-4548ED22, EN-2DD97D29, EN-B0FA33A3 and EN-0FE66EE7, and 'none' for EN-C19C244A. EN-3FA2D998 (an annulment) is coded 'order'. Harmonise before import.
- **Incomplete but correct lists:**
  - EN-2CCD9AFF: the order also cites 28 U.S.C. § 1927 and the court's inherent power.
  - EN-B4AA46BF: the resolution also lists GDPR Art. 25(1).
  - EN-814D7E0C: the EDPB list may continue.
- **Missing-value lines (124)** were not part of this check. Their `check_result` remains `pending`.
