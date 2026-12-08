# AI Law & Standards Database: independent check of research round 2, 8 Dec 2026

GATE PASSED: 0 of 83 records failed (0%; the limit is 5%).

File checked: `deep-r2-law-standards.jsonl` (83 records). Checked by: independent check (Fable), who did not write the batch. Every record's source was opened again (100%, no sampling; "not_sampled" is not used). Each record now carries a `check` object. No record was dropped.

## Counts

| Result | Records | Which |
|---|---|---|
| passed | 81 | records 2 to 13 and 15 to 83 (file order, counting from 1) |
| uncertain (held, not for publication) | 2 | record 1 (European draft AI standards, new numbers) and record 14 (NIST agent standards initiative) |
| failed | 0 | |
| not_sampled | 0 | |

Held after the check: 2. For publication with the "not yet reviewed by a person" label: 81.

## How each group was checked

- **ISO and ISO/IEC standards (65 records).** ISO's own Open Data file was downloaded again and each record matched by ISO record id: reference, title, committee, stage code, publication date, edition and scope. All 65 agree. Status follows the stage code (below 60.60 = draft; 60.60 and 90.xx = published; 95.99 = withdrawn). Limits: www.iso.org refused the session (HTTP 403), so the standard pages behind `official_url` and ISO's stage-code table could not be opened; the paid texts were not read (title and status only).
- **ETSI (6 records).** Committee page and four press releases opened again; version, "Published", titles, dates and quoted passages confirmed.
- **NIST (7 records).** Six NIST pages opened again (one by two independent fetches). Three publication covers on nvlpubs.nist.gov were opened to settle numbers and dates the researcher had left open.
- **Laws (4 records).** Poland: Journal of Laws PDF and the Sejm register entry. Italy: Normattiva. Colorado and Idaho: the legislatures' own bill pages. Dates, numbers and quoted passages confirmed.
- **Quotes.** Every quote in records 1 to 18 was found word for word in the fetched source text (automatic match, then read in context).
- **Duplicates.** Compared with the 285 existing records (`existing.tsv`), the published snapshot (`publish3/data-src/records.json`, 309 records), `batch-1.jsonl` and within the file. No duplicate. One overlap: record 1 (see below).
- **People.** No record names a private individual. Sources name a committee chair, report authors and a head of state; none is in the records.
- **Allegations and money.** None. The only money rule is the Polish conversion rule for fines (confirmed in Article 104(4)).

## Held (2)

1. **Record 1, European AI standards under development (EN 18228, EN 18229-1 to -8, EN 18285).** Facts confirmed. It overlaps the existing published record "Harmonised standards for the AI Act (CEN-CENELEC JTC 21), incl. prEN 18286" (id 6be7665f). A person should decide: update that record, or keep a separate record for the drafts. The source is the JTC 21 secretariat's website, which says its content is not the opinion of the EU or of CEN-CENELEC; the stage of each draft is not on the page.
2. **Record 14, NIST agent standards initiative.** Facts match the page, but it is a programme web page with no law, guideline or standard behind it. Held with reason "not in scope".

## Fields corrected (source shows the right value; each is noted in the record's check)

| Record | Correction |
|---|---|
| 1 | `applicable_on` held the end date of the standardisation request, not a date of application: set to "not stated". |
| 8 | Summary said the NIST wording follows Executive Order 14434. The page does not cite the order: reworded. |
| 10 | Number settled from the draft's cover: NIST AI 800-2 (initial public draft), January 2026. `reference_number` and `published_on` set; `applicable_on` (a comment deadline) set to "not stated". |
| 12 | Number settled from the covers: NIST AI 100-5 (July 2024), revised edition NIST AI 100-5e2025 (April 2025). |
| 13 | NIST lists five proposed use cases, not four: scope and summary corrected. |
| 8 to 14 | `kind` changed from "legal" to "policy": these are voluntary NIST documents (same class as the existing NIST AI RMF record). |
| 26, 27 | Summary now says "draft amendment", not "Draft International Standard" (they are Amendment 1 to ISO/IEC 22989 and 23053). |
| 41, 52, 82 | ISO-only deliverables (ISO/TC 210, ISO/TC 22/SC 32, ISO/TC 199): "ISO and IEC" changed to "ISO" in jurisdiction and summary. |
| 51, 64, 83 | Scope was cut off mid-sentence: completed from the ISO file. |

## Notes for the publication step

- All ISO records: `official_url` could not be opened from this session (HTTP 403). The link check should test these 65 links from another network before publication.
- Seven published ISO documents have a successor project listed in the ISO file (noted in each check); the editions recorded are still current.
- Records 2 to 7 (ETSI) and 8, 9, 13 (NIST): the documents themselves were not read; the records state title, status and what the official page says, no more.
- A backup of the file as it was before this check: `/tmp/claude-0/-home-user-aipolicy-ai/f7e7793b-d6d6-5cd2-b4c4-a4a8f9e3c5f6/scratchpad/lawchk-backup-deep-r2-law-standards.jsonl`.
