# Incident Map backfill r1: progress

- 2026-12-08: an earlier run's 195 lines (140 records; place, developer, outcome) were found in the scratchpad (bf-im/out.jsonl), not yet in this file. Copied here unchanged, with archive URLs added where the Wayback availability lookup had returned one (45 lines).
- Next: last 2 records of the first pass (IM-3CA095 place/developer, IM-644A43 place); then region, city and investigation_date for all 190 published records, newest first; archive lookups for the rest of the source URLs.
- Done (this run): IM-3CA095 and IM-644A43 marked not_found (sources dead or blocked), 1 flag. region/city/investigation_date for the 34 newest records (to IM-F128BB, 2025-08-06).
- Method: helper scripts in scratchpad bf-im (view.py shows records newest first with source snippets; add2.py appends one line per decision after checking the quote is in the fetched source text). Next: continue from record index 34 (view.py 34 ...).
- Through index 100 (IM-0CD8B4, 2023-12-07) done for region/city/investigation_date. Next: view.py 100 ...
- All 190 published records now covered for region/city/investigation_date (oldest: IM-BAB40F, 2016). 2 flags (IM-3CA095 dead UNOS source; IM-6BB50B dead vu.nl source, both archived).
- Conventions used: country-wide or online harms get region/city not_applicable; a court seat is not taken as the incident city; a year read from a docket/case/register number carries a basis note "(aipolicy)"; relative dates ("last year", "filed Thursday") are not computed; media/NGO research with no official proceeding gets investigation_date not_applicable.
- Remaining: Wayback availability lookups for source URLs added in this run (scratchpad bf-im/arch2.py writes arch.json; merge archive_url into lines that lack it). All lines are check_result pending (4 verified_via_proxy) and need a second-person check before import.
- 2026-12-08 CHECK STEP (independent checker): every one of the 253 filled values was re-checked against a freshly fetched source.
  - Results: 245 pass, 6 fail, 2 verified_via_proxy. Gate: passed, not held (2.4% fail).
  - Check results are written into this file. Counts are in backfill-r1-incidents-check.md.
  - Next: fix or blank the 6 failing lines before import (IM-567D74 developer, IM-F732D2 developer, IM-76A672 developer, IM-16A03C outcome, IM-2C5FCF city, IM-AB1BAE investigation_date).
  - Missing-value lines were not judged and are still pending.
- 2026-12-08 IMPORT STEP: line ids added (imbf-2026-12-b1-001..768, file order unchanged); research lint 0 errors (450 warnings: C4 missing-value reasons, C6 no archive, C8 proxy on missing lines). Imported into the preview DB under its lock with api/scripts/backfill-import.mts (new IM- target, modules/research-data/backfill-incidents.ts): 246 values on 139 cases (244 pass, 2 verified_via_proxy), 139 new record versions, 0 conflicts, nothing overwritten; 1 held for an editor (imbf-2026-12-b1-027, IM-1F661B place: the value says "not listed in the source"). The 6 failed lines and the 515 missing-value lines were not imported. Report: backfill-r1-incidents-import.json.
