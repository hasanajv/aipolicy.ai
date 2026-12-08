# AI & Society Observatory, research round 2: independent check, 8 Dec 2026

**Gate: PASSED** (0 of 68 records failed = 0%; limit 5%).

File checked: `deep-r2-obs-society.jsonl` (68 records, r2s-001 to r2s-068). Checker: independent check (Fable), who did not write the records.
Every record was re-opened (100%, no sampling; "not_sampled" is not used). Every record now carries a `check` object. No record was dropped.

| Result | Count | What happens |
|---|---|---|
| passed | 66 | may be published under decision Q, labelled "not yet reviewed by a person" (9 of them with a corrected field, below) |
| uncertain (held) | 2 | imported unpublished into the review list; each has a `held_reason` |
| failed | 0 | - |

## What was checked
- All 68 source addresses were fetched again on 8 Dec 2026: 67 returned HTTP 200 at once; Destatis returned 403 first and 200 on a second request with ordinary browser headers. Pew 24, ONS 14, GOV.UK 10, Gallup 8, ILO 5, Eurostat 3, US Census Bureau 2, Destatis 1, ABS 1.
- Quotes: 343 of 361 stored quotes were matched by script against the page text, ignoring only spacing and typographic quote marks. The other 18 are not page sentences and were checked by hand: the Census spreadsheet (read cell by cell), two Eurostat API responses (decoded, every value compared) and the Destatis press release (all five German quotes found after the second request).
- Fields not covered by a quote (other answer shares, sample sizes, fieldwork dates, wave numbers, method, breakdowns) were looked up in the page text one by one.
- Dates: against each page's own date line or publication metadata (Pew and Gallup metadata, ONS "Release date" or "Cite this page", GOV.UK first-published, ILO "Publication details", Eurostat API "updated", Census dates sheet, ABS "Released"). 67 of 68 confirmed; one corrected (r2s-037).
- Sources: all primary for their own data. Official bodies: ONS, UK departments, Census Bureau, Eurostat, ILO, Destatis, ABS. Pew (24) and Gallup (8) are survey bodies, not statistics offices; they are labelled "reported by a third party". No news, tracker or search-snippet source.
- Scope: read against docs/OBSERVATORIES.md section 4.5 and this dataset's trackers (official indicators, public opinion, evidence).
- Duplicates: addresses and titles compared with `batch-1.jsonl`, `existing-urls.txt`, every other file in research-2026-12 and `publish3/data-src`. No duplicate record. Related but different publications are named in the check notes (r2s-011, 014, 025, 048, 051).
- Private individuals: none named. Staff authors and researchers named on source pages (Census, ILO, HMRC/Ipsos, Pew) are not repeated. No allegation is recorded.
- Translation: r2s-067 (German) read against the original; faithful and marked "translation: aipolicy".

## Held (2), with reasons
| Record | Reason |
|---|---|
| r2s-036 ONS AI thematic account | not in scope (not clearly): a method article about a planned statistic, with no value or finding; re-check when the ONS publishes estimates (after Quarter 1 2027) |
| r2s-060 Gallup, 27% worry technology could make their job obsolete | not in scope (not clearly): the question is about technology in general, not AI |

## Corrected fields (9 records; each change is described in the record's check notes)
| Record | Change | Shown by |
|---|---|---|
| r2s-031 | fieldwork: "17-30 Mar 2025 (wave 129)" (was "wave number not read") | the bulletin's wave sentence, added as a quote |
| r2s-033 | address: `.../latest` replaced by the dated `.../3december2026` | the page's own canonical address; dated page opened |
| r2s-037 | event_date 2026-10-13 changed to 2026-08-24; block changed | "released 24 August 2026" in "Cite this page"; 13 Oct 2026 is a revision |
| r2s-043 | fieldwork 29 Feb-7 Mar 2024, sample 1,189, random probability sample (were "not stated") | the page's methodology section |
| r2s-044 | fieldwork 19 Mar-7 Jun 2024, sample 801 employers (were "not stated") | the page's methodology section |
| r2s-046 | fieldwork 10-19 Apr 2026 (was "not stated") | the executive summary |
| r2s-048 | kind: "government research (publication)" (was "official statistic (publication)") | GOV.UK files it as "Research and analysis" |
| r2s-062 | fieldwork 6-20 May 2026, sample 22,573 (were "not found") | the survey-methods table |
| r2s-068 | address: `.../latest-release` replaced by the dated `.../2024-25`; comparison year confirmed as 2021-22 | the ABS 2021-22 release shows AI at 1% |

## Things a person should know before using these records
- r2s-043 and r2s-044 were published in January 2026 but surveyed in early 2024. They are correct, but must always be shown with their fieldwork dates.
- r2s-049 cites a spreadsheet that the Census Bureau replaces every two weeks at the same address. The values were right on 8 Dec 2026; a reader opening the file later will see newer columns added.
- r2s-010 counts come from an industry database (Data Center Map), analysed by Pew; r2s-041 figures are the IMF's and OECD's, cited by the UK government; r2s-037 is a DESNZ figure reported by the ONS. Each record says so.
- Business AI-use rates from different sources (ONS, UK adoption survey, UK employer survey, Census, Destatis, ABS) use different bases and questions and must not be put on one line.
- Batch 1 record obs-2026-12-b1-038 (AI sector study 2025) carries the same "official statistic" kind label that was corrected here for r2s-048; it was not changed by this check.
- Licence lines for Eurostat, ILO, Destatis and ABS say the terms were "not re-read this round"; they are the bodies' general terms and were not verified by this check.

## Files
- Checked and rewritten in place: `deep-r2-obs-society.jsonl` (68 lines, all with `check`).
- This note: `deep-r2-obs-society-check.md`.
- Nothing else was changed (no code, no database, no progress file).
