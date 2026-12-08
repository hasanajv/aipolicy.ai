# Policy Pipeline Observatory, Europe slice (deep-thin): independent check, 8 Dec 2026

**Gate: PASSED.** 0 of 81 records failed (0%; the limit is 5%). The batch is not held. 2 records are held individually because their AI scope is uncertain.

**File checked:** `deep-thin-pipeline-europe.jsonl` (81 records, `obs-2026-12-b3-tpe-001` to `-081`). The file was rewritten in place and no record was dropped. Each record now has `check_result` and a `check` object (`checked_by`: "independent check (Fable)"). The unchecked file is kept at `<scratchpad>/chk-tpe/backup-before-check.jsonl`.

## Method

- **Sources:** every source of every record was opened again on 8 Dec 2026. That is 109 distinct URLs, plus 7 that the checker added. All answered HTTP 200 (100%, no sampling).
  - The 5 Swiss OData URLs and one Bundesrat page needed a second fetch. The first attempt failed for shell-quoting and connection-reset reasons, not because of the source.
- **Quotes:** a script matched every quote against the page as fetched again. That covers each `sources[].quote`, each `quotes.*` value and `source_quote`. All were present, including the quotes the checker added.
- **Fields:** the fields were then read against the structured data:
  - GOV.UK content API: document type, dates, organisations, change history.
  - Have Your Say data: publication and adoption dates, references, feedback counts.
  - Folketing open data: Sag, Sagstrin and the status lists.
  - Riksdag dokumentstatus: activities, decision date, filing dates and planned dates.
  - Tweede Kamer: Zaak and Besluit, with ZaakActor for the submitting minister.
  - Oireachtas, Storting and Eduskunta APIs. For the Storting, the vote list came from the voteringer API.
  - Bundesrat procedure pages.
  - RIS (Austria), Senate legislative files (France), European Parliament open data, the Swiss Parliament web service (timestamps converted), Riigikogu, gov.pl and La Moncloa.
- **"No bill yet" claims:** the claims that Sweden has no government bill on the AI Regulation or on Ds 2025:32 were tested with a Riksdag search for government bills from October 2025 on. None was found.
- **Archive:** a sample of 8 archive URLs was confirmed with the availability API; all 8 timestamps match. All 105 archive URLs are well formed. Every "not saved" entry has an `archive_note`.
- **Lint:** `research-lint.mts` gives 0 errors and 149 C6 warnings (no snapshot exists). That is 144 from the researcher plus 5 for sources the checker added.

## Counts

| Result | Records |
|---|---|
| Passed | 79 (12 of them with a correction) |
| Held (`hold`) | 2 (scope uncertain) |
| Failed | 0 |
| Verified via proxy | 0 (every source is the official publisher or its open-data service) |
| Private individuals | 0 (members of parliament are not named in titles, summaries or quotes) |

**Passed records by jurisdiction (15):** EU 31, GB 15, SE 6, NL 5, CH 5, DE 4, DK 3, NO 2, FR 2, and 1 each for IE, AT, FI, PL, ES and EE.

**By tracker:** bills 38, consultations 35, deadlines 3, strategies 2, implementing acts 1. About 28 distinct publishers.

**Against the bar (≥50 records, ≥10 sources, ≥5 jurisdictions):** this slice alone passes after checking.

## Held: scope uncertain (2)

The facts in both records are correct. The owner can release them if the codebook counts these technologies as applications of AI. This follows the same rule as the US check.

- **tpe-002, UK consultation on facial recognition in law enforcement.** Neither the GOV.UK record nor the consultation document names AI. The consultation document (accessible HTML, opened by the checker) speaks only of "face matching algorithms".
- **tpe-069, French Senate bill n° 221 on algorithmic video processing in public transport.** The bill text was opened by the checker and added as a source. It speaks only of "traitements algorithmiques automatisés".

## Corrections made (14, including the 2 held records)

- **tpe-002:** `outcome_published_on` changed from 2026-11-26 to 2026-11-04. The government response was added on 4 November; 26 November is the date of the Welsh version.
- **tpe-005:** `outcome_published_on` changed from 2026-08-19 to 2026-06-15. The first government response was added on 15 June; 19 August is the date of the Welsh translations.
- **tpe-015 (UK Public Authority Algorithmic and Automated Decision-Making Systems Bill):** AI scope settled from the bill text (HL Bill 27, Bills API publication 56170). The text refers systems to the AI Safety Institute and has a schedule of AI principles. Source and `quotes.scope_text` added.
- **tpe-019:** the status "final guidelines published" had no source. The AI Act Service Desk resources page was added as a source (entry dated 22/10/2026, with an archive snapshot). `outcome_published_on` is now 2026-10-22.
- **tpe-043 (DK L 3, AI-loven):** updated to the state of 8 Dec 2026. The second reading took place and the bill was referred back to committee: case status 33 "2. beh./Henvist til udvalg", and the stage status reads "Behandlet/Henvist til udvalg". `event_date` is now 2026-12-08; status, title and a quote were updated. The third reading is on the agenda for 10 Dec 2026.
- **tpe-064 (AT automated decisions bill):** AI scope settled from the explanatory notes (RIS Materialien 0002), which name KI systems and Regulation (EU) 2024/1689. Source, quotes and translation added, and the note that said "not located" was corrected.
- **tpe-068 (FR bill n° 609, algorithmic video protection):** AI scope settled from the bill text: "traitements comprenant un système d’intelligence artificielle". Source with an archive snapshot, quote and translation added.
- **tpe-069:** the bill text was added as a source to test scope. The record is held (see above).
- **tpe-081 (EE 653 SE):** the government as initiator ("Vabariigi Valitsus") was not in the list source. The draft detail record was added as a source.
- **tpe-014 and tpe-016 (UK superintelligence bill; AI (Regulation) Bill [HL]):** `also_in` added. The same bills are Law & Standards records in the preview DB (86f83a57…, 1de3314c…).
- **tpe-034:** `also_in` added. The AI Act record in Law & Standards has a tracker row for 2027-08-02 (national sandboxes).
- **tpe-033 and tpe-066:** notes added saying that the act numbers come from the linked law records, not from this record's own sources. Those numbers are Regulation (EU) 2026/1744 and the Polish Act of 3 July 2026.

## Duplicates

Each record was compared with three things:

- Every other `.jsonl` under `research-2026-12/`, including the deep-r2 files and the leads files.
- `publish3/data-src`.
- A fresh export of the preview DB: obs_records 3,780, obs_sources 5,020, and intel_records and evidence for the 15 jurisdictions. The DB was copied under the importer lock to /dev/shm, read only, and the copy was deleted afterwards. The DB was not written.

Results:

- **No duplicates within the file.** No record repeats an existing observatory-developments row.
- **Same instrument, different record type (8):** tpe-014, 016, 033, 035, 036, 052, 061, 065 and 066, plus tpe-034 after correction. The researcher found 4 of these (052, 061, 065, 066); the checker found 014, 016 and 034.
  - These records give the dated pipeline step (stage, consultation or upcoming date), while the law record holds the instrument. They pass as developments with `also_in` set, as was done for the GUARD Act in the US check.
- **tpe-002** is also cited in Rules in Practice (`p3-rules-in-practice/batch-1`), as a different record type. It is held anyway.
- **tpe-014, 016 and 062** fulfil leads in `deep-r2-obs-pipeline-leads.jsonl` and `p3-law-standards/leads.jsonl`. These leads can be closed.

## Remarks for the importer and owner

- **Deepfakes:** tpe-055, 057 and 077 concern deepfakes. They are counted as applied to AI under AI Act Article 3(60), and this is stated in each `check.notes`.
- **tpe-038 and tpe-039** carry `opens_on: "not stated"`, a string, together with `missing.opens_on`. The importer should map it to null.
- **tpe-058:** the "written consultation on 12 October" is the input date that the committee set.
- **Coverage:** the gaps the researcher reported still apply. No records were found for IT, PT, BE, CZ, SK, HU, HR, SI, LV, LT, LU, GR, CY, MT, BG, RO, IS and LI, and the Bundestag and Sejm stages were not read.
