# Public opinion on AI (deep-thin B2): independent check, 8 Dec 2026

**Gate: PASSED.** 0 of 805 records failed (0%; the limit is 5%), so the batch is not held. 2 records are held as duplicates.

**File checked:** `deep-thin-society-opinion.jsonl` (`obs-2026-12-b3-tso-001` to `-805`). The file was rewritten in place and no record was dropped. Each record now has `check_result` and a `check` object (`checked_by`: "independent check (Fable)"). The unchecked file is kept at `<scratchpad>/chk-tso/backup-before-check.jsonl`.

## Counts

| Result | Records |
|---|---|
| pass | 793 |
| verified_via_proxy | 10 (586-595, OECD Trust Survey) |
| hold | 2 (633, 707: duplicates) |
| fail | 0 |

By source: Ipsos 2026 206, Pew 196 (2 held), KPMG/Melbourne 190, Special EB 572 38, Special EB 554 17, DSIT PES 20, Reuters Institute 26, Gallup 45, Economist/YouGov 14, ICO 29, OECD 10 (proxy), Ipsos 2025 14.

## Method (100%, no sampling)
- **Sources:** all 27 distinct source URLs were fetched again by the checker. They were not taken from the researcher's saved pages.
  - 26 URLs opened.
  - doi.org (OECD) returned 403. oecd.org also returned 403 to the checker.
- **Quotes:** a script matched all 5,680 quotes against the page or PDF text (`sources[].quote`, `quotes.*`, `source_quote`; NFKC, whitespace ignored). Every quote was found. The only gaps were the 10 OECD quotes on the blocked doi.org URL, and all of these were found in the proxy copy.
- **Values and fields:** checked against the structure of each table, not only by substring match.
  - Ipsos 2026 (206): each chart page was parsed again. Question, column header ("Agree / Disagree", "Likely / Not likely", "Comfortable / Not comfortable"), base, country row, value and `result_other` all match. Each country name maps to the stated ISO code.
  - KPMG (190): Figures 13, 23, 24 and 25 were parsed again. In Figure 13 the value is the % Trust column. In Figure 25 it is the last (% Agree) column. All values match.
  - Pew (196): appendix toplines Q54 to Q58d were parsed. Each quoted row (all columns) sits in the stated question block, and the value is the stated column. "West Bank / East Jerusalem" is coded PS.
  - Ipsos 2025 (14): the Global Country Average row sits on the page of the stated item, and the column order (Trust, Agree, Very likely, Better first) matches.
  - Economist/YouGov (14): question and row are on the same crosstab page, and the value is the Total column.
  - Text-based sources (EB, DSIT, RISJ, Gallup, ICO, OECD): each named country sits next to its value. Every number in `result_other` appears next to the result sentence.
- **Dates:** field and publication dates were found in the sources:
  - Ipsos "02.06.26"
  - Pew "FOR RELEASE SEPTEMBER 17, 2026"
  - EB572 "Publication 17 June 2026"
  - EB554 release 13 February 2025
  - DSIT 16 July 2026
  - RISJ 29 Oct 2026 and 7 Oct 2025
  - Gallup article dates
  - PDF creation dates for ICO (8 May 2026), OECD (23 June 2026), Ipsos 2025 (5 June 2025) and YouGov Aug (31 Aug 2026)
  - figshare `published_date` 2025-04-29

  All dates are ISO and all codes are ISO 3166 or INT/EU.
- **Scope:** every item is an AI public-opinion measure. EB554 asks about "robots and AI". OECD 595 asks about "new technologies (for example artificial intelligence)" and is kept, with a note. No private individuals are named. No allegations.
- **Duplicates:**
  - Every table of a fresh copy of the preview DB was scanned for all source URLs. `spo_findings` holds only Pew Spring 2025 (75 rows).
  - Every file in research-2026-12 was grepped.
  - Two duplicates were found (below).
  - Related but distinct: obs-2026-12-b1-031 (Pew 37-country headline, "34 of 37"). The 37 country rows here do not repeat it.

## Held (2)
- **633 (Pew, US, 52% more concerned than excited) and 707 (Pew, US, 71% fewer jobs):** the same US values from the same survey (22-28 June 2026, n=3,488) are already held as `obs-2026-12-r2s-007` (DB `OD-1C31E649`, Pew short read of 18 Aug 2026). Quotes and values are correct. `possible_duplicate_of` is set.

## Corrections applied (facts unchanged unless stated)
- **OECD 586-595: `field_start` changed from 2025-05-21 to 2025-09-10.** The records are OECD averages of 33 member countries. The May-June 2025 fieldwork was in Brazil and Peru, which are accession candidates (Annex text and Table A.3). The basis is updated.
- **KPMG 96 records (Figures 23 and 24):** a truncated legend fragment was removed from `question_wording` (e.g. "(% Agree = ‘Somewhat agree’)"). It misread as if only "somewhat agree" were counted. The full definition stays in `answer`.
- **Archives:**
  - DSIT release page (20 records): a snapshot exists (20260812184158) and is now stored.
  - Every other source that said "not saved" was looked up again with `archive.org/wayback/available` and still has no snapshot: figshare API, both op.europa.eu PDFs, ICO PDF, doi.org, the Astrid copy, Ipsos 2025 PDF and the YouGov article. These now carry `archive_url: null` and `archive_missing_reason: no_snapshot`.
  - All stored snapshots match the closest snapshot returned by the lookup.

## Proxy (10)
- OECD Trust Survey 2026 Results: read via the Astrid copy (astrid-online.it). Title, ISBN 978-92-64-57808-1, DOI 10.1787/9eb63fec-en and the producer "OECD Publishing Systems" match the official PDF. Release these once a reviewer opens oecd.org in a browser.

## Notes for the owner
- 593: the source says "37% finding it likely" (human oversight). The answer label "Confident" follows the battery wording.
- The researcher's 5 leads are unchanged: KPMG Norway row (Fig. 25), Ipsos 2026 country rows for better/worse items, two Edelman leads (blocked, need the host allowed) and Gallup workplace analyses.
