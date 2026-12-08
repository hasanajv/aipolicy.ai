# AI Remedy Database, thin sections (Europe): independent check (8 Dec 2026)

**Gate: PASSED.** 30 records checked (100%, no sampling): 26 pass, 3 verified_via_proxy, 1 fail, 0 hold. Failure rate 3.3% (1 of 30; limit 5%), so the batch is not held.

Checked by: independent check (Fable). File checked and rewritten in place: `deep-thin-remedy-europe.jsonl` (30 records, none dropped). Every record now carries `check_result` and a `check` object (status, result, date, gate, notes; `corrected_fields` where changed). The file as it stood before the check is kept in the checker's scratchpad (`check-thin-remedy-eu/deep-thin-remedy-europe.before-check.jsonl`).

## Counts
| Result | Records |
|---|---|
| pass | 26 (one with a correction: te-015) |
| verified_via_proxy | 3 (te-010, te-024, te-025) |
| fail | 1 (te-005, duplicate) |
| hold | 0 |

By kind: 24 routes (20 pass, 3 verified_via_proxy, 1 fail) and 6 outcomes (te-003, te-004, te-006, te-007, te-015, te-016: 6 pass).

## What was done
- All 53 distinct source addresses (76 source entries) were fetched again by the checker on 8 Dec 2026, independently of the writer's saved copies, and turned into text. All 793 quote passages (source quotes, field texts, extra quotes) were found word for word (whitespace and Unicode normalised). The pgdlisboa.pt page is ISO-8859-1 and needs that decoding.
- For every record the surrounding text was read: article or section number, dates, amounts, counts, and that title and summary say no more than the source. Numbers confirmed include the dashboard of 13 November 2026 (69,746; 68,820; 44,161; 118,902; 9,914; 6,194), the court penalties (EUR 4,000 and EUR 3,000 a day), the SyRI costs (EUR 3,250.51) and the time limits.
- Duplicates: checked against a fresh copy of the preview database (`acc_mechanisms`, 72 records, deleted afterwards), existing.tsv, batch-1, deep-r2-remedy and deep-thin-remedy-world. One duplicate found (te-005). The AI Office tool (te-001) and the Bundesnetzagentur point (te-028) also appear in the Where to Turn dataset as authority entries (wtt-2026-12-r2-01 and -02); that is a different dataset with a different record type, so not counted as duplicates. Outcome records te-006, te-007, te-016, te-004 and te-015 link to related Enforcement and Incident Map records, as the deep-r2 round did.
- Scope: all records are routes to an explanation, review, challenge, complaint or compensation, or documented outcomes of one, for automated or AI decisions. The eight Dutch recovery-scheme records state the link (the AP's 2021 finding on the automated risk-selection system using nationality, quoted from the AP's own page) and say the scheme is not limited to people selected by that system.
- Private individuals: none named (parties are anonymised by the courts; the Ofqual chair appears only in the source title as an office holder). Allegations: none presented as fact.

## Failed (1)
- **te-005** (CH, FADP Articles 21 and 25(2)(f)): duplicate of AM-D7F5F334, already in the database from deep-r2-remedy.jsonl (key ch-fadp-art21-automated-individual-decision): same Act, same Article 21, same legal-basis quote from the same Fedlex text. Quotes are correct. The only addition, Article 25(2)(f) (information on whether an automated individual decision was taken and its logic, free, in general within 30 days), belongs in AM-D7F5F334 as a backfill value.

## Verified via proxy (3)
Each source now carries `official_url`, `proxy_name` and `access: verified_via_proxy`, and the record carries the reader note "Official source could not be opened automatically; checked via <proxy>. Readers can verify it at <official URL>."
- **te-010** (PT, Lei 27/2021 art. 9): read on pgdlisboa.pt (Lisbon Public Prosecution Service). Official: https://data.dre.pt/eli/lei/27/2021/05/17/p/dre (the checker opened it; it redirects to diariodarepublica.pt/dr/detalhe/lei/27-2021-163442504, script-rendered).
- **te-024** (FR, Loi Informatique et Libertés art. 47): read on cnil.fr. Official: https://www.legifrance.gouv.fr/loda/id/LEGISCTA000037817521 (the link the CNIL page itself gives for the official text; Legifrance answers 403).
- **te-025** (FR, CRPA L. 311-3-1, R. 311-3-1-1/2): read in the codes.droit.org edition of 23 November 2026 (Legifrance open data). Official: https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000033205535 (the PDF's own link for L. 311-3-1 points to this article id).

## Correction made (1)
- **te-015** (GB, Ofqual 2020): summary said GCSE, AS and A level results had been awarded "through a standardisation model" and that the announcement came "four days after A level results". The statement says GCSE results were still due "later this week", speaks of "a system for awarding calculated grades", and says results were awarded "last week". Summary rewritten to the statement's words (`check.corrected_fields: summary`).

## For the reviewer (not errors)
- Formal status is left "not checked" or "not stated" for the DE, FR, IE and several NL records and for KI-MIG, as the writer recorded; no verdict depends on it.
- te-003: remedy type "explanation_given" describes what the ruling makes due, not an explanation given in the case (the notes say so). te-004: kind "human_review" by keyword rule.
- te-008: the sector code "employment" rests on Article 3 of Ley 15/2022, not on Article 23; whether the Independent Authority operates was not read.
- te-012: registration until 1 September 2027 rests on a bill sent to the House in October 2026; adoption not checked.
- 13 of 30 records are older law or outcomes (2016 to 2023) kept because the slice asks for these routes.
- Swiss quotes (te-005) are from the non-binding English translation.

## Archive and lint
- archive.org/wayback/available answered 429 (rate limit) to every retry by the checker; the 22 addresses without a snapshot keep the writer's archive note. web.archive.org itself is unreachable here.
- research-lint after the check: 0 errors, 30 warnings (C6_archive only).
