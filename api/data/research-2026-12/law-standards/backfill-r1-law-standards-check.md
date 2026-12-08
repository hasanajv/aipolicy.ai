# Check: Track B1 backfill, Law & Standards (backfill-r1-law-standards.jsonl)

Independent checker, 8 December 2026. **Gate result: HELD.** 22.6% of filled values failed, against a 5% limit. Under owner decision 17, every record that is not published goes to the judge panel. Nothing was written to the preview DB.

## Scope
- 488 lines in the file. **296 lines carry a quote**, and all 296 were checked: no sampling. This covers every filled value, plus the not-stated lines that quote a rule.
- 192 lines carry no quote. They hold only a missing-value code (not_stated / not_applicable / not_checked), so they are not filled values and were not re-checked. Their check_result stays `pending`, with a check_note saying why.
- Every source was fetched again today into the checker's own folder (`scratchpad/b1check/dl`). The researcher's stored texts were not used.

## Results (296 quoted lines)
| Result | Lines |
|---|---|
| pass | 139 |
| verified_via_proxy | 90 |
| fail | 67 (22.6%) |

| Field | pass | proxy | fail |
|---|---|---|---|
| main_obligations | 26 | 17 | 24 |
| penalties | 27 | 13 | 10 |
| risk_classification | 8 | 6 | 9 |
| implementation_tracker | 49 | 38 | 22 |
| applicable_on | 18 | 13 | 0 |
| in_force_on | 11 | 3 | 2 |

A pass or proxy result has two conditions. The quote must be found verbatim on the source fetched today, after normalising whitespace, typographic quotes and statute line numbers. The quote, or text in the same source that the checker quotes in `check_quote`, must also support the value. Where a line names one quote for several dated steps (`quote_scope`), each step was re-checked at the articles given. Twenty such steps were confirmed, and their supporting text is in `check_quote`: Colorado, SB 53, CCPA regulations, SB 942, AI Act Art. 111/113, Taiwan and Japan.

Proxy (90 lines). The official page refused automated access, so the text was read from an official mirror. Each of these lines carries the required note in `check_note`:
- California: the Legislature's official bulk file pubinfo_2025.zip (BILL_VERSION_TBL / LAW_SECTION_TBL), read by range requests.
- EU: Publications Office Cellar, because EUR-Lex returned an empty HTTP 202.
- The 21 lines the researcher had marked as proxy kept that status after their quotes were re-found.

## Fail reasons (67)
- **33: source_not_reopenable_today.** The official source could not be opened today and no proxy was found.
  - www.law.go.kr: 16 lines (Korea AI Basic Act and its Decree). The page body loads by script, and direct requests were reset.
  - www.ilga.gov: 7 lines (Illinois SB 315). The TLS certificate could not be verified.
  - www.normattiva.it: 6 lines (Italy Law 132/2025). The text loads by script, and Gazzetta Ufficiale article pages were empty.
  - legistar.council.nyc.gov: 4 lines (NYC LL 144). TLS handshake failure.
  - 12 of these lines also have the one-quote-for-all-steps problem: 110, 112, 113, 167–169, 175–177, 263–265.
- **27: quote_supports_part_of_value.**
  - 25 are composite matrix values: several duties or classes, with one quote supporting one component. Lines 125, 145, 147, 150, 158, 186, 191, 193, 201, 249, 254, 289, 325, 355, 368, 370, 385, 387, 402, 404, 407, 409, 424, 426.
  - 272: Angola accessory sanctions not found.
  - 353: Singapore individual-level offence not found in the speech.
  - 452: "withdrawn / never adopted" is not in the source.
- **2: quote_does_not_support_value.**
  - **007, NY S.9051B in_force_on 2027-01-26.** In the Governor's release, "The law will take effect 90 days after signing" belongs to the baby-monitor law, not to S.9051B.
  - **388.** No source supports Utah Chapter 77 taking effect on 2025-05-07.
- **2: quote_insufficient.**
  - 197, Finland 1377/2025 penalties: the quote names no board, authority or amount.
  - 421, Brazil LGPD Art. 20: the quote is cut off before the right it is meant to show.
- **1: value_not_supported_for_enacted_act.** 121, Germany KI-MIG penalties: the quote describes the government draft, not the enacted Act.
- **1: value_not_supported.** 257, SB 53 CalCompute row: "upon appropriation" is not a date, and status "upcoming" cannot be computed from it.
- **1: value_inconsistent_with_quote.** 386, Utah penalties: the value calls $2,500 "the highest figure", but the quote is $5,000.

The researcher asked for a closer re-read of three penalty lines. All three failed: Germany KI-MIG (121), Finland 1377/2025 (197) and Brazil LGPD Art. 20 (421). The NY RAISE first-report quote that was marked quote_refound:false (205) was found on today's text, so it passes.

## What changed in the file
- No value, quote or source was changed.
- Each checked line gained:
  - `check_result`
  - `check_result_researcher` (the earlier status)
  - `check_reason` (on a fail)
  - `check_note` and `check_quote` where needed
  - `checked_on` and `checker`
- The original file is kept unchanged at `scratchpad/b1check/orig/`. The working files are in the same folder: `verdicts.jsonl`, `match.json`, `issues.txt` and `scripts/`.

## To clear the hold
1. Re-open the four blocked hosts by another route, then re-run the matcher. This would settle 33 lines.
2. Split the composite matrix values so that each component has its own quote.
3. Fix lines 007, 121, 197, 257, 386, 388 and 421.
