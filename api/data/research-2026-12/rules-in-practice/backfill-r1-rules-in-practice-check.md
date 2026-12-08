# Check: backfill-r1-rules-in-practice.jsonl (Track B1, Rules in Practice)

Independent checker, 2026-12-08. Gate result: **PASSED, not held.** 1 of 257 filled values failed (0.4%), and the threshold for holding the batch is 5%.

## Method
- Every filled value was checked: 257 lines, from 113 distinct source URLs. Each source was re-fetched on 2026-12-08. No sampling.
- Each quote was matched against the re-fetched text: HTML text plus the raw HTML or JSON, PDF text, or XLSX cells. 252 quotes matched exactly. The other 5 matched once whitespace, punctuation and markup were ignored.
- Each value was then compared with its quote:
  - Dates: the date was read out of the quote and compared with the value.
  - Instrument names: every part of the name was found on the source page.
  - Coded sectors: compared with the register field quoted.
  - Standards: the standard was confirmed as still named on the register entry.
- Two sources needed a second route to re-open:
  - data.gouv.fr reset curl connections, so lines 083 and 084 were re-opened with WebFetch. Both confirmed.
  - The EUR-Lex proxy URL (publications.europa.eu/resource/celex/32026D2274) returns only RDF metadata. The act text was re-opened from the Office's ENG manifestation (resource/oj/L_202602274.ENG). Lines 387 to 390 were confirmed there.
- Missing-value lines (133): each was checked for the value "not stated" and a valid C4 code. For the 3 sector lines, the absence was re-confirmed ("Veld niet ingevuld"). Other absences were not re-researched, because they are not filled values.
- No field other than the check fields was changed. Added fields: check_result, check_c8 (C8 agree/unconfirmed), check_note, checked_on, checked_by.

## Counts (filled values, 257)
| Result | gov_observations | std_adoptions | sd_delivery | Total |
|---|---|---|---|---|
| pass | 137 | 79 | 8 | 224 |
| verified_via_proxy | 4 | 28 | 0 | 32 |
| fail | 1 | 0 | 0 | 1 |

Missing-value lines: 133, all `pass` on the code check (not_stated 75, not_checked 37, not_applicable 14, not_found 7).

## Failure
- **ripbf-2026-12-b1-137** (gov obs 89, KE, GOV-LEG-03, evidence_quote): the quote is on the page (the foreword of the Kenya AI Strategy PDF on data4sdgs.org). However, it does not state that the strategy was adopted. Fix: find an official adoption statement, or use a missing code.

## For reviewers (passed, but read with the researcher's flags)
- 107 ZM and 133 LY: the OECD.AI entries are inconsistent with themselves.
- 159 CR: the source is sponsored press content.
- 175 NL, 185 CZ and 203 SI rest on a non-official tracker (artificialintelligenceact.eu).
- 171 and 172 TH and 191 CL rest on proxy press or law-firm sources.
- Line 059 to 061 (delivery 22): the status is still no_official_notice_found, although new evidence was found. A reviewer needs to decide.
- Format: the lines carry `missing_reason`. Rule C4 asks for a `missing: {field: code}` object, so the importer may need a mapping.
