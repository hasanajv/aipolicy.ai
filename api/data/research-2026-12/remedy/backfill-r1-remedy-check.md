# Check: backfill-r1-remedy (Track B1, Accountability and Remedy)

Checked 8 Dec 2026 by an independent checker. **Gate result: PASSED (not held).** 3 of 270 filled values failed (1.1%; the hold threshold is 5%). The 3 failed lines must be fixed or dropped before import.

## Counts

| | Values |
|---|---:|
| Filled values in the file | 270 |
| pass | 267 |
| fail | 3 |
| verified_via_proxy | 0 |
| Lines with no value (`not_stated`) | 84 (left `pending`: not in scope of this check) |

## Failed values

| Line | Record | Field | Reason |
|---:|---|---|---|
| 274 | AM-B9C57083 (Nationale ombudsman) | remedy_types `finding_published` | The quote ("we will send you a letter or report containing our decision") does not say anything is published. The page does say "When we make such a letter or report public, we ensure that your identity cannot be traced." Use that as the quote, or drop the code. |
| 305 | AM-4C4B3B49 (Autoriteit Persoonsgegevens) | use_text | The page `autoriteitpersoonsgegevens.nl/documenten/rapportage-klachten-2025` now serves a bot-check (CAPTCHA), so the quote could not be re-confirmed. The official PDF of the same report has the figure in other words ("De AP ontving ruim 13.500 klachten en tips over mogelijke schendingen van de AVG."). Re-quote from the PDF. |
| 310 | AM-4C4B3B49 | use_source | Same page, same reason. Point use_source at the PDF, which carries use_count, unit and period. |

The CAPTCHA was not bypassed. verified_via_proxy was not used because the quote itself is not in any other official copy.

## How each value was checked (100%, no sampling)

- All 38 source URLs were fetched again on 8 Dec 2026, separately from the researcher's copies. HTML was converted to text and PDFs with pdftotext (layout and raw). The three EU texts were fetched as XHTML from publications.europa.eu, the address cited in the records. 37 of 38 answered with the document; one (AP rapportage page) returned a CAPTCHA.
- Every quote was searched for in the fresh text of its own `source_url`, with whitespace and typographic quotes normalised: 268 of 270 were found. The 2 that were not found are lines 305 and 310.
- Every value was then read against its quote. For text fields the value equals the quote. Dates, codes, statuses, counts, units, periods, jurisdiction and provision labels were checked by hand against the quote and the surrounding text, including:
  - AI Act: Art. 113 ("It shall apply from 2 August 2026") for Arts 50(1), 85 and 86. In Regulation (EU) 2026/1744, Art. 113 third paragraph (c)(i) gives 2 December 2027 for Annex III systems, which covers Art. 26(11). The only Art. 50 change is a transition for Art. 50(2), which leaves Art. 50(1) unaffected.
  - California: section 7200(b) is in Article 11 (§§ 7200 to 7222), so the 2027-01-01 compliance date covers §§ 7221 and 7222.
  - DADM: the "Date modified: 2025-06-24" footer is on the fresh page.
  - Singapore: the "PART 4 REPORTS" heading and the commencement note are on the fresh pages.
- No overwrite: I read a fresh copy of the preview DB (`phase1-pg-after`, copied before reading). None of the 28 records has an existing value in any field this file fills. `date_key` is either empty or already 2026-12-08. Event lines are not acc_mechanisms columns.

## Researcher's open decisions: checker's view

1. `date_key` = last verified (2026-12-08): pass. `docs/ACCOUNTABILITY-REMEDY.md` §1 says "main date (= last verified)", and the sources were re-opened on this date.
2. California formal_status `in_force`: pass. The OAL notice states "effective on January 1, 2026". The coding basis differs from AI Act Art. 26(11), which was coded by its application date (`adopted_not_yet_applicable`), so the reviewer should pick one rule for both.
3. Costs for AP, Garante and CNIL quoted from GDPR Art. 57(3): pass. This is an official source for the governing instrument, and the note says the institution page is silent.
4. Field names and translations: no issue found.

## Notes (pass, but worth knowing)

- AP: use_text (13,500 complaints and tips) and use_count (5,077 national complaints) count different things. Align them when lines 305 and 310 are fixed.
- Quebec event.adopted = "2021" is the year of the amending statute (S.Q. 2021, c. 25), not a full adoption date.
- PHSO eligibility_text is a scope sentence from the landing page, not an eligibility rule. The flags already note the October 2026 name change.
- Art. 86 is coded `in_force` from the general date. It depends on Annex III deployer decisions, whose obligations apply from 2 December 2027 (the researcher's caveat flag).

## Not covered by this check

- The 84 `not_stated` lines were not re-checked. They stay `pending`.
- The 18 flags in `backfill-r1-remedy-flags.jsonl` were not reviewed.
- Archive URLs were not opened, because web.archive.org is unreachable.
- `research-lint.mts` was not run, because it does not read this format.

## Files

- `backfill-r1-remedy.jsonl`: rewritten with `check_result`, `check_reason` and `checked` on every line. The original is kept at `$S/b1check/backfill-r1-remedy.before-check.jsonl`.
- `backfill-r1-remedy-check.verdicts.jsonl`: one verdict per line.
- Fresh fetches and scripts: `$S/b1check/` (fetch/, bin/qcheck.py, bin/apply.py).
