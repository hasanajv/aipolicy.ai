# Global Algorithm Register — independent check of deep research round 2 (8 Dec 2026)

**Gate: PASSED.** 0 of 136 records failed (limit: 5%). 2 records had a wrong field (1.5%); both were corrected from the source. 7 records are held as uncertain and must not be published before the owner's review.

Checked by: independent check (Fable), not the researcher. File checked: `deep-r2-algorithm-register.jsonl` (136 records; none dropped). Every record carries a `check` object; no record is "not_sampled".

## What was re-opened (100%, all on 8 Dec 2026)

| Source | Records | How compared |
|---|---|---|
| City of Seattle, AI Usage Report Q3 2026, Appendix A (clerk.seattle.gov) | 65 | PDF downloaded again; every table row extracted and compared cell by cell (name, department, category, status, full description, page) |
| Kentucky LRC Research Report 491, Appendix C (apps.legislature.ky.gov) | 38 | PDF downloaded again; each entry's eight fields compared as one string with the appendix text; all 38 entries of the appendix are carried |
| ABS AI Use Case Register, FOI disclosure log 2026/13 (abs.gov.au) | 18 | PDF and disclosure-log page downloaded again; every cell read by its position under the header |
| Chile, Repositorio de Algoritmos Públicos (algoritmospublicos.cl) | 13 | all 18 pages of the repository's interface (206 entries); every field compared |
| Canada, AIA on the Open Government Portal (open.canada.ca) | 1 | portal record and the English results PDF |
| Basque Country, catalogue of algorithms (opendata.euskadi.eus) | 1 | open-data XLSX, row id 18 |

All six sources are primary. Five are official; the Chilean repository is an academic one (kind `academic_repository`, as its 193 baseline entries). Duplicates: no record id and no (country, body, name) is in the 2026-11 baseline, batch 1 or the publish3 snapshot (9,856 rows); same-named products there (ChatGPT, Grammarly, Canva…) belong to other public bodies. No private individual is named in any record; the names and e-mail addresses in the ABS and Canadian sources are not carried. No money or legal outcome is coded (Chilean funding amounts are in notes, as listed by the source).

## Result

| Result | Records |
|---|---|
| Passed (publish under decision Q, "not yet reviewed by a person") | 129 |
| of which corrected by the checker | 3 (2 field errors, 1 spelling) |
| Uncertain: held for the owner, not published | 7 |
| Failed | 0 |
| Not sampled | 0 |

By source (passed / uncertain): Seattle 59 / 6 · Kentucky 38 / 0 · ABS 17 / 1 · Chile 13 / 0 · Canada 1 / 0 · Basque Country 1 / 0.

**Corrected (3)**
- ABS AI21 "Genesys Cloud PII Redaction": the status cell reads "Live" and both risk cells read "Low". The record had them empty (the page-3 columns were mapped wrongly for this row). Now status in_use, "Operate / Live", risk "Low / Low".
- ABS AI13 "GitHub Copilot": the description cell is not empty but partly redacted. The readable sentence is now carried, with the redactions marked in square brackets.
- Seattle "Powtoon - Text to Speech converter": spacing of the name (and of the record id) fixed.

**Held (7), each with `held_reason`**
- Not in scope, the source says the tool was never used: Seattle "BA CoPilot", "Chat.D-ID" (status "Never used"), "Microsoft M365 Copilot" pilot ("never started").
- Not in scope, cancelled pilots where the source does not show the system was ever built or used, so status "Ended" cannot be confirmed: Seattle "ChatGPT", "UW-MSFT Customer Service Bot", "UW-MSFT Business Assistance Bot".
- Source contradicts itself: ABS AI10 "Analysis of Free Text Fields" (lifecycle "Operate", status "Delivery", text "Not used in any production workflows"). Same rule as the two records held in batch 1.

## Points for the owner's review (not errors)

- The researcher's summary file says "0 held"; after this check 7 are held.
- "decommissioned" (shown as "Ended") is used for Seattle pilots with the decision "Sunset", for the cancelled pilot "ThriveBot" (it was built) and for ABS use cases "Closed" in the Discover stage (AI13, AI14). The sources do not say these were ever in production.
- Seattle: developer_type "external" for the 40 software rows is a reading of a table of purchased products, not a source field. "SHR" and "I&P" were expanded although the report's acronym table lists "SDHR" and "IP" (Jasper.ai, Synthesia.ai, CivCheck); "PKS" is left as printed. Four descriptions are in the present tense while the status says past or future use (Powtoon, Textio, AWS Comprehend Medical, ForceMetrics); the status field is followed. The pilot rows of Microsoft Copilot Chat and Copilot Studio were merged into their software rows.
- Kentucky: an oversight staff inventory from 2024 ("may not represent all AI applications"); "in use" is the state in 2024.
- ABS: impact_assessment "yes" for six rows rests on a date in the "last impact assessment date" column; the assessments are not published. "planned" is a reading of "Discover / Discovery".
- Chile 253 and 266: the public body comes from the description because the institution field is empty; their status dates are from 2023 and 2024. Chile 366: launch date is after its status date.
- Canada: developer left "not stated" although the assessment answers "Your institution" (a configured commercial platform).
- New source rows are still needed in `algo_sources` for Seattle, Kentucky and ABS before import (researcher's note; not checked here).
