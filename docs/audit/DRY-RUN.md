# Dry run of the audit protocol — 5 records (8 Dec 2026)

Done by Claude (not independent: this tests the protocol and the package, it is not an audit and is not published as one).
Five of the 50 sampled records, one from each of five datasets, chosen to cover different source types (official press
release, regulator decision plus press, official legal text, voluntary-commitment document, secondary law-firm guide).
Sources were downloaded and searched for each field value; times are the elapsed clock time per record, including
fetching, searching and reading the matches.

| # | Record | Dataset | Sources opened | Score | Notes | Time |
|---|---|---|---|---|---|---|
| 20 | [EN-A5D4FFE5](https://aipolicy.ai/enforcement/record/?id=EN-A5D4FFE5) RealPage case: settlement with LivCor | enforcement | oag.ca.gov press release of 18 Jun 2026 (200); oag.ca.gov release on the court ruling (200) | **pass** | All 12 checked fields supported: USD 7 million, nine attorneys general, "subject to court approval", date 18 Jun 2026, settlement payment, no finding. Court (M.D. North Carolina) is stated only in the second source. No respondent position in either source; the field is empty, which is correct. | ~3 min |
| 39 | [IM-06A8EC](https://aipolicy.ai/registry/incident-map/case/?id=IM-06A8EC) Dutch Tax Administration fined over FSV | incident-map | autoriteitpersoonsgegevens.nl decision page (200, but renders only with JavaScript: 312 characters of text); nos.nl report (200) | **pass** (with a C1 note) | Fine of EUR 3.7 million, 12 Apr 2022, 270,000 people incl. 2,000 minors, use from 2013 to March 2020, "highest fine so far": all in the NOS report. The primary (regulator) page could not be read without a browser, so the primary source was not checked in this run. No archived copy recorded. `ai_involved` = "Not clear from the sources": the auditor should confirm under C4 that the Incident Map's inclusion rule admits it. | ~3 min |
| 41 | [8bffa752…](https://aipolicy.ai/intelligence-hub/record/?id=8bffa752-1664-4938-bb32-0b254c7a6718) Executive Order 14319 | law-and-standards | whitehouse.gov text (200); archived copy recorded | **pass** | Number, date 23 Jul 2025, the two "Unbiased AI Principles", the procurement duty and the OMB guidance within 120 days are all in the text. The summary is marked machine-drafted (`analysis_origin = ai`) and is accurate. | ~1 min |
| 13 | [CT-8AB0F5E1](https://aipolicy.ai/observatories/frontier-ai-commitments/commitments/record/?id=CT-8AB0F5E1) Anthropic, White House voluntary commitments (4) | commitments-tracker | commitments PDF (200); 21 Jul 2023 fact sheet (200) | **pass** (with a package note) | The promise quote is verbatim in the PDF (with the ellipsis marked). The PDF names no company and has no date; Anthropic and 21 Jul 2023 are supported by the fact sheet, which the public export does not list (only `sources_count` = 2): found in the research file and now added to `other_source_urls`. `date_assessed` is set although `status` is "Not yet assessed": a question for the auditor (the field may mean "date the status was last set"). | ~2 min |
| 30 | [GOV-LEG-01:HU:2026](https://aipolicy.ai/governance-implementation/indicator/?id=GOV-LEG-01) AI-specific binding law in force — Hungary | governance-implementation | cms.law AI Regulation Scanner (200) | **minor fix** | "Yes" is supported: the guide names Act LXXV of 2025 and Government Decree 344/2025 implementing the EU AI Act. But the only source is a law firm's guide; no official text (Hungarian legal gazette) is cited for the law or its entry into force, and the linked Law & Standards record has `in_force_on` = "2025" and "Secondary sources only". Fix: cite the official text and its entry-into-force date. | ~2 min |

Result: 4 pass, 1 minor fix, 0 major errors (5 records; not an estimate of anything).

## Time per record

- Measured here: 1–3 minutes per record, about 11 minutes for 5. This is with scripted downloads and text search of each
  field value, on records whose sources were all online and mostly short.
- A human expert reading sources in a browser, often in another language, and writing notes, will need much longer.
  Estimate for the brief: **15–25 minutes per record** on average (some court judgments or long PDFs take 45+), so
  **about 13–20 hours for 50 records**, plus 2–3 hours for reading the methodology pages and writing the report.

## What the dry run changed in the package

1. `other_source_urls` column added: the public exports carry only the first source; the further sources (with their
   quotes) are recovered from the research files. Records that say they rest on more sources than are listed should be
   queried by the auditor.
2. Quotes kept as fields of a record (`promise_quote`, `legal_basis_text`, `evidence_text`) are now counted as recorded
   quotes (41 of 50 sampled records have at least one recorded quote).
3. Protocol §7: a browser is needed (JavaScript-only official pages); archived copies should be saved for every cited
   source of the 50 records before the audit starts (17 of 50 have one now).

## Private individuals

No private individual is named in the five records. Names that appear are public officials acting in office (a state
attorney general in the source text) and organisations. Across the 50 sampled titles, no private individual's name was
seen; the auditor checks this for every record (C7).
