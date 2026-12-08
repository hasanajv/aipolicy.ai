# Global Algorithm Register — deep research round 2 (8 Dec 2026)

**What this round is.** (A) The 25 ingested registers that batch 1 had not re-read since the baseline (data as of 17 Nov 2026), compared by each source's own record ids. (B) First ingestion of public inventories not yet in the dataset. Every record was read from the source itself (its file, interface, page or PDF). Search results were used as leads only.

**Result: 136 candidate records** in `deep-r2-algorithm-register.jsonl` (0 held), 17 leads in `deep-r2-algorithm-register-leads.jsonl`. 0 duplicates of the 9,821 baseline ids or of batch 1. No private person is named in any record.

## A. Block 2026-Q4 for the 25 remaining ingested sources

| Source | How read | Result |
|---|---|---|
| us-federal-ai-inventory-2025 and -cots | raw files, branch "main" compared with the baseline commit | identical files (same checksum): 0 new |
| cl-goblab-algoritmos-publicos (Chile) | the repository's own interface, all 18 pages | 206 entries now, 193 at baseline: **13 new**, 0 gone |
| ca-aia-open-government (Canada) | CKAN search | 42 results: **1 new assessment** (PrairiesCan/PacifiCan AI Assessment Tool, Impact Level 2, created 19 Nov 2026); 2 results are not assessments |
| es-pv-catalogo-algoritmos (Basque Country) | open-data XLSX | 18 systems now, 17 at baseline: **1 new** (id 18) |
| ca-qc-portrait-ia (Québec) | CKAN record + CSV | file re-issued 24 Nov 2026; same 432 ids: 0 new, 0 gone (field changes left to the monthly refresh) |
| ca-on-ai-use-cases (Ontario) | CKAN record | last changed 9 June 2026: 0 new |
| ch-bund-ki-projekte (Switzerland) | CSV | same file, 116 projects: 0 new |
| uy-agesic-casos-ia (Uruguay) | 4 listing pages | 35 cases, same ids: 0 new |
| us-md-ai-inventory (Maryland) | page tables | 132 rows, same keys: 0 new |
| us-vt-ai-inventory (Vermont) | page links | newest report still the 2026 annual report (January 2026): 0 new |
| us-ca-high-risk-ads (California) | reports page | newest still the Program Year 2025 report (June 2026): 0 new |
| nz-moj-algorithm-charter | page | 3 algorithms, unchanged |
| fr-paris, fr-nantes-metropole, fr-idf-region | portal metadata | last changed 2024-01, 2022-10, 2024-04: 0 new |
| fr-la-rochelle-ville, fr-la-rochelle-cda | CSV files on the agglomeration's portal | 6 and 4 rows, unchanged |
| au-nsw-ombudsman-adm-compendium | PDF address | same 2024 document (a one-off report) |
| br-cnj-pesquisa-ia-2024 | publications page | no newer survey wave linked (panel not re-opened) |
| eu-jrc-pstw | collection page, file addresses 2026-10/11/12 | no newer edition found; the JRC catalogue record refused the request (**not confirmed**) |
| fr-odap-inventaire, fr-antibes | data.gouv.fr | **not re-read**: host did not answer |
| ee-kratid-kasutuslood, us-wa-ads-inventory | page | **not re-read**: HTTP 403 |

So block 2026-Q4 is now checked for 32 of the 36 ingested sources (11 in batch 1, 21 here); 4 could not be reached (ODAP, Antibes, Estonia, Washington State) and 1 is not confirmed (EU JRC).

## B. First ingestion of new sources (all published rows, newest edition)

| New source id | Source | Records | Notes |
|---|---|---|---|
| us-seattle-ai-usage-report | City of Seattle, AI Usage Report Q3 2026 (1 Oct 2026), Appendix A | 65 (40 software, 25 pilots) | 2 pilot rows left out as duplicates of software rows. Earlier editions (Q1, Q2 2026) not ingested (same tables, older state) |
| us-ky-lrc-ai-report | Kentucky Legislative Research Commission, Research Report 491 (adopted 10 Oct 2024), Appendix C | 38 | kind oversight_compendium; a preliminary staff inventory, one entry per system and agency. Block 2024 |
| au-abs-ai-use-case-register-foi | Australian Bureau of Statistics, AI Use Case Register released under FOI (disclosure log 2026/13, published 1 Oct 2026) | 18 | 23 rows in the register: 4 with redacted names and 1 placeholder not carried |

Both new US sources and the ABS source need a row in `algo_sources` before import (us-ky-lrc-ai-report is already listed as "not ingested").

## Counts by source

Seattle 65 · Kentucky 38 · ABS 18 · Chile 13 · Canada AIA 1 · Basque Country 1 = 136.

## Coding choices for the checker

- Chile: kind academic_repository (as the 193 baseline entries); name and objective translated ("translation: aipolicy"), description kept in Spanish. Entries 253 and 266 list no institution: public body taken from the description text (quote given). Entry 366 has a launch date after its status date.
- Seattle: status mapped from the report's own words (Currently in use → in_use; Not used yet but will be soon → planned; Used in the past → decommissioned; Never used, Under Review, Paused, Not started, empty → not_stated; Building → in_development; Executing → pilot; Cancelled or sunset → decommissioned). developer_type "external" for the software table (purchased products) is a reading, not a source field.
- Kentucky: status in_use rests on the appendix's opening sentence ("AI systems that they currently use"); technology from the report's "AI Classification".
- ABS: coded fields matched against the register's own value list because a watermark crosses the table; page 3 has no header row, so its columns were mapped by position (the last-impact-assessment date is third from the right, as on page 2). "Closed" → decommissioned, "Discovery" → planned.
- Policy area, function and role in decisions are "not_coded" everywhere (platform rules).

## Complete back to

- Ingested sources: unchanged — **complete back to each source's own start, as of 17 Nov 2026**; now **current to 8 Dec 2026** for 32 of 36 sources.
- New sources: Seattle complete for its newest edition (1 Oct 2026); Kentucky complete (single 2024 report); ABS complete for the single released version.

## Next round

1. Re-try the four unreachable sources (ODAP, Antibes, Estonia, Washington State) and the EU JRC record; MaKI and the CNJ panel with a browser.
2. Dates in the next 60 days: Seattle Q4 report (due 31 Dec 2026); Canada AI Register version 2 (due end of 2026); a 2026 US federal inventory cycle (early 2027).
3. More first ingestions: Australian agencies' FOI-released AI use case registers and the DTA list of transparency statements (unit to decide); Texas automated decision systems inventory; Kentucky COT annual inventory if posted; US state and city inventories still marked "found, not ingested".
4. Older blocks only with a rule against double counting: Seattle Q1/Q2 2026, New York City earlier years, US federal 2024, Brazil CNJ earlier waves.

## Sources that could not be reached (also in ../BLOCKED.md)

www.digital.gov.au and www.dta.gov.au (no response) · www.data.gouv.fr and static.data.gouv.fr (no response) · data.jrc.ec.europa.eu (request rejected) · www.kratid.ee, watech.wa.gov, dir.texas.gov, www.sanjoseca.gov, www.genai.ca.gov (HTTP 403) · github.com and api.github.com (HTTP 403; raw files were reachable) · maki.beki.bund.de (entries need a browser).
