# Accuracy recheck before publication: report (1 Dec 2026)

Checker: Claude Fable 5.2, as aipolicy's pre-publication accuracy checker. Data: a private copy of `pg-integrated`
(migrations to 364), opened read-only by one process; the copy was deleted at the end. Nothing was changed in the
repository or in any database. All results are data files for the normal correction path.

## What was done and what was not

- **Done.** Every item of `docs/ACCURACY-RECHECK-LIST.md` was measured on the integrated data. For the 255 published
  records without a main date and the 68 records with "not stated / not determined" fields, the record's own sources
  were fetched from their public addresses (292 addresses; robots.txt respected) and read. Every quotation in
  `corrections.json` was found word for word in the fetched text by program before the correction was written.
- **Not done.** No date was looked for outside the sources cited on a record (no web search). 143 institutions without
  an establishment date were measured, not researched (item 7). 33 addresses could not be read by a program (24 × HTTP
  403, 4 × 404, 3 × robots.txt, 2 × HTTP 202); the records that depend on them are in `needs-person.json`.
- **Rule followed.** Never guess. A date is given with the precision the source gives and with its basis. Where the
  source gives no value, the record goes to `verified-not-stated.json` (the truthful public wording is "not stated by
  the source"), not to a correction.

## Result in one table

| Item of the list | Measured before | Corrected | of which high confidence | Needs a person | Checked: source does not state it |
|---|---|---|---|---|---|
| 1 Enforcement, no main date | 53 of 75 | 40 | 25 | 13 | 0 |
| 1 Impact Assessments, no main date | 151 of 192 | 13 | 7 | 14 | 124 |
| 1 Evaluations, no main date | 11 of 14 | 5 | 3 | 5 | 1 |
| 1 Standards, no main date | 40 of 40 | 1 | 1 | 0 | 39 |
| 2 Update frequency "weekly" | 0 of 3 still weekly | already fixed in the data | | | |
| 3 "Data as of" | code bug confirmed | fix described | | | |
| 4 EN-147DFD07 | 1 record | 1 | 1 | 0 | |
| 5 Accountability: formal status | 28 "not stated" | 13 | 11 | 7 | 8 |
| 5 Accountability: sector scope | 28 "not stated" | 0 | | 4 | 24 |
| 5 Accountability: use | 28 "not stated" | 0 | | 0 | 28 |
| 5 Standards: adoption status | 40 "not determined" | 5 | 0 | 5 | 30 |
| 6 Knowledge Engine: last verified, Incident Map | 183 | cause found; 183 can be filled | | | |
| 6 Knowledge Engine: source address, Law & Standards | 240 | 24 can be filled from linked evidence | | 125 | 91 secondary only |
| 7 Undated impact assessments | 151 | see item 1 | | | |
| 7 Institutions without establishment date | 143 of 143 | 0 | | 143 | |

Counts are records. `corrections.json` holds 82 rows for 80 records (50 high, 32 medium), `needs-person.json` 48 rows,
`verified-not-stated.json` 254 rows for 192 records.

**Effect on the main dates if all corrections are applied:** Enforcement 22 → 62 of 75 dated (47 if only high
confidence); Impact Assessments 41 → 54 of 192 (48); Evaluations 3 → 8 of 14 (6); Standards 0 → 1 of 40.

## Item 1. Missing main dates

### Enforcement: 53 of 75 without a date → 40 corrected, 13 left

The records had source dates but no decision or opening date in their own fields. For each record the establishing
source was read and the date taken from it.

- **25 high.** The source itself states the date: the judgment's date line, the date printed on a report of findings,
  a court's own sentence ("Plaintiffs filed their original class action complaint on November 14, 2023."), the filing
  stamp of the order, or the official decisions page. 6 of them are opening dates.
- **15 medium.** 14 are the date of an announcement (basis `official_announcement`): the page says "we have fined /
  reprimanded / settled" and gives only its own date. For these the decision itself may be dated a day or more
  earlier; they are truthful only with the basis shown (code-fixes §5). One (EN-CED10B49) needs a person to confirm
  which of two orders the record means.
- **Partial dates kept partial:** EN-6E9278B1 is "2018" (the official publication redacts day and month: "Date of
  issue: xx 2018"); EN-D6CDD721 is "2024-08" ("In August 2024, the City Attorney filed a lawsuit…").
- **One changed fact:** EN-4D0283E0. The Upper Tribunal's decision date is **6 October 2025** ("Decision date: 6 October
  2025" on the official page); the record's source list carries 8 October 2025, the date of the regulator's news item.
- **13 left** (`needs-person.json`): 5 where the site refuses or forbids an automated reader (Clearinghouse copies ×2,
  ACCC, AEPD, Ofcom); 4 pending cases whose cited document does not say when the complaint was filed; 2 where the
  source is not a decision (Everalbum: a consent agreement "accepted, subject to final approval"; RealPage: a
  *proposed* settlement); 1 composite record with several openings (Tesla recall and investigations); and 1 where the
  source itself is wrong (EN-9B4AFD71: the court file says the Raine suit was filed "on August 26, 2026", impossible
  for a 2025 case number and an order of February 2026. Not corrected by guess).
- Side finding for the reviewer: EN-5F541939 reads "complaint or lawsuit filed", while its source is an appeal opinion
  on the approval of a class settlement.

### Impact Assessments: 151 of 192 without a date → 13 corrected, 14 left, 124 have no date in their source

- **97 records rest on an inventory row that says "assessment completed: Yes" and nothing more** (69 US federal
  inventory, 28 Connecticut inventory). Both inventories were downloaded and every row was found: all 97 say "Yes";
  neither inventory has a field for the date of the assessment, and no document is linked. These dates do not exist in
  the source. (For Connecticut, the first inventory in which "Yes" appears, 1 Dec 2024 or 1 Dec 2025, is recorded as an
  upper bound, not as a date.)
- **27 further records** link a page that is not the assessment (the organisation's privacy policy, the regulator's
  general page about DPIAs, a ministry's template) or nothing. No date is stated.
- **13 corrected.** 10 from the assessment document itself (approval date, signature date, adoption date, cover date),
  1 from the register entry's own sentence ("completed on 12/3/2024"), 2 from the upload month in the document's address
  where the document carries no date. Two Federal Reserve assessments are "2024-11" (two signatures on different days).
  For the 10 document dates the platform's checklist accepts an assessment date only together with "completed": the
  companion fields are in the file and the rule is raised in code-fixes §6.
- **14 left:** 8 Amsterdam records (open.amsterdam.nl refuses automated readers), 2 SEC documents (HTTP 403), 1 Dutch
  ministry document (robots.txt), 1 where the linked document is the organisation's general assessment, not this
  system's, and **2 broken links**: IA-8E62E386 and IA-E390BDD7 say "document published" at Federal Trade Commission
  addresses that return HTTP 404.

For trends: 124 of 151 undated assessments cannot be dated from their sources. A trend by assessment year is not
possible for them. The register entry's own date exists for all (stored as "status as of") and is listed with its basis
(`registry_entry`); a trend on it would have to be labelled "year of the register entry".

### Evaluations: 11 of 14 without a date → 5 corrected, 5 left, 1 has none

- 3 high: the Open Government Portal's own publication date of the peer-review file. 2 medium: the dataset's "Date
  Published" where the file was added the same or the next day.
- 5 left: 3 Canadian files added to the portal years after their dataset's publication date (which date is the
  publication of the review is not stated; both candidates are given) and 2 Amsterdam reports (HTTP 403).
- 1 verified: the Axon study carries no date.
- **The partial date "2018-07" (EV-F6B1E2D8) is correct and must stay a month**: the source says "an evaluation by the
  National Research Council Canada (NRC) in July 2018". It is in the wrong field, though: it is the time of the
  evaluation, not of publication (correction: move to the test period; the main date does not change).

### Standards: 40 of 40 without a date → 1 corrected, 39 have none

The field asks for "the date the source gives for the reference, adoption or use". All 40 passages were found in their
sources; one gives such a date (ST-013274BB: "automated testing against WCAG 2.2 AA on 15 October 2026 found no
failures"). The other 39 give none. The only date available is the register entry's own (39 of 40), which has another
basis. The tracker's page should say "date not stated by the source" (code-fixes §8).

## Item 2. Update frequency

On the integrated data all three databases already read `monthly` in the catalogue and in what `/v1/datasets` serves
(migration 345 is applied). Open: Governance Implementation still reads "irregular" on this copy because migration 365
is not applied there. Details and the three stale code comments: code-fixes §2.

## Item 3. "Data as of"

Confirmed. The dashboard prints `generated_at` (the request time) under the label "Data as of", and the same date goes
into the suggested citation. Cause and fix with file and line: code-fixes §1. The correct value on this data is
25 November 2026 (latest change to a published record: 2026-11-25 18:48 UTC).

## Item 4. EN-147DFD07

Exact correction in `corrections.json`: `about “"Party affinity" (Parteiaffinität) scores”` becomes
`about “‘Party affinity’ (Parteiaffinität) scores”`. The cause is the sentence template; fix in code-fixes §3. No other
published record has the pattern. The record's date (24 June 2026) and case number were confirmed on the court's page.

## Item 5. "Not stated" and "not determined" fields

### Accountability (28 records, three fields)

- **Formal status of the legal basis.** 13 corrected to "In force (as stated)": 7 GDPR provisions ("It shall apply
  from 25 May 2018."), 3 provisions of Canada's Directive ("This directive takes effect on April 1, 2019…"), China's
  Provisions ("本规定自2022年3月1日起施行。"), and 2 CCPA regulation records (medium: "Effective Date: January 1, 2026", a
  package date). **7 left:** the 4 EU AI Act provisions (the 2024 text says "It shall apply from 2 August 2026", but
  the Law & Standards Database holds Regulation (EU) 2026/1744 amending the Act, in force 27 July 2026: the status
  today must be read from the consolidated text), Quebec section 12.1 (2 records: in the current consolidated text,
  start date not on the page) and Singapore (partial commencement; the record names no provision). 8 institution
  records have no legal basis recorded, so no status can be stated.
- **Sector scope.** No source states a scope in sector terms. 4 records state a scope that a person could code (Canada's
  Directive, China's Provisions, two ombudsmen); passages and suggestions are in `needs-person.json`. For the 11 EU
  provisions "not stated" is truthful under the present list of codes; a code "applies across sectors" is proposed.
- **Use.** None of the cited sources gives a number of uses for a period. Correct as it stands for all 28.

### Standards (40 records, adoption status)

The definition of "no claim recorded yet" is "a person has not yet recorded what the source states". All 40 passages
were read: 5 state a use or a declaration by the body (medium, a reading for a person or the delegated lead to accept:
4 "use stated by the body", 1 "conformity declared by the body"); 5 are borderline and go to a person with the
passage; 30 only name the standard. For those 30 no code fits; a code "named only" is proposed (code-fixes §8).

## Item 6. Knowledge Engine record layer

- **183 Incident Map records without last-verified: real absence.** The field is fed by the monthly link check and by a
  person's review; neither has run on this data. Every case has the dates its sources were read (17 to 26 Nov 2026).
  Run the incident step of the monthly cycle once, or map the retrieval date with the label "sources last read".
- **211 Law & Standards records without last-verified (102 records, 109 institutions): mapping.** They have the time of
  their verification run; the view reads another column that is filled only for "verified" outcomes.
- **240 without a source address (106 records, 134 institutions): mostly real absence.** All have evidence addresses.
  24 (11 + 13) have official evidence and can be filled by a mapping change; 91 have secondary evidence only; 125 have
  evidence without a grade and need a person or a grading pass. Lists: `ke-fill-candidates.json`; view changes:
  code-fixes §4.

## Item 7. Records without a year

- Impact assessments: see item 1. 124 of 151 have no date in their source.
- Institutions: 143 of 143 published institutions have no establishment date, and no stored evidence row speaks of an
  establishment. This was not researched in this check (it needs each institution's founding act or official "about"
  page). Left as a growth item with the reason; nothing guessed.
- Also measured: 40 of 285 published Law & Standards records have no milestone date at all; 4,989 of 9,821 Algorithm
  Register entries have no start date.

## Sample check: 40 random published records, end to end

Random by fixed seed across the public databases (Incident Map 6, Law & Standards 6 records and 2 institutions,
Algorithm Register 6, Impact Assessments 5, Enforcement 5, Accountability 3, Governance 3, Evaluations 2, Standards 2).
Per record: title, date, jurisdiction, whether the source address resolves, and whether the quoted words are in the
source. Full table: `sample-check.json`.

| Checked | Correct | Wrong | No such value | Could not be read |
|---|---|---|---|---|
| Title matches the source | 37 | 0 | | 3 |
| Date is in the source | 16 | 0 | 21 | 3 |
| Jurisdiction | 37 | 0 | | 3 |
| Source address resolves | 38 | 0 | | 2 |
| Stored quotation, word for word | 9 | 1 | 29 | 1 |

- **Precision:** no wrong title, date or jurisdiction in the 37 records that could be read. 9 of 10 stored quotations
  are word for word. **35 of 36 fully checkable records have no error.**
- **The one error:** ST-1CCD9B77. The stored quotation begins with a label ("Bias testing (Q11): ") that the source does
  not contain; the sentence after it is exact. The same label is on ST-E179A3EA. Both corrections are in the file.
- **Could not be read:** one Chilean bill (three official addresses refuse automated readers), one Vietnamese source
  (robots.txt), and two Algorithm Register entries from the JRC dataset whose row is inside a download not opened here.
- **Limits of this check.** Titles were checked by finding the names, case numbers and key terms of the title in the
  source and by reading; English titles of non-English sources were not translated back word by word. Jurisdiction was
  checked against the authority and the source. For five records whose source is a file on github.com, the row was
  confirmed in the official raw copy of the file; the page address itself could not be opened from this environment
  (its network rule, not the site).
- **Observations, not errors:** 29 of the 40 records store no quotation (among them all 5 impact assessments, both
  evaluations, the 3 governance values and the 6 Algorithm Register entries). Two governance values rest on a
  non-official source (a third-party tracker; a strategy document hosted on a non-government site).

## Other findings for the lead

1. Two published records link dead documents (HTTP 404) while saying "document published": IA-8E62E386, IA-E390BDD7.
2. One source on AM-EDD3810E returns HTTP 404.
3. EUR-Lex and Publications Office addresses fail for a program that sends no `Accept` header: a link check may mark
   11 good sources dead (code-fixes §9).
4. Date basis and precision have no columns in four databases; 25 date corrections depend on showing the basis
   (code-fixes §5).

## Files

| File | Content |
|---|---|
| `corrections.json` | 82 corrections: record, field, old, new, quotation, source address, date basis and precision, confidence, note, companion fields |
| `needs-person.json` | 48 rows: reason, candidate value where one exists, evidence passage, state of each source address |
| `verified-not-stated.json` | 254 rows: the source was read and does not state the value |
| `ke-fill-candidates.json` | Knowledge Engine: per record, what can be filled from linked evidence |
| `sample-check.json` | the 40 sampled records with the verdict per check |
| `code-fixes.md` | causes and fixes with file and line |

How to apply: the scaffold corrections are shaped for `applyCheckCorrections(db, def, id, { fields, sources }, by,
note, { allowPublished: true })` (`api/src/modules/observatory/store.ts` line 639), which writes the change log and the
record version. Suggested order: the 50 high-confidence rows first; the 32 medium rows after the lead has read their
notes.
