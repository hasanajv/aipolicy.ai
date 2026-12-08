# Procurement judge B — progress
- Started 8 Dec 2026. Output: procurement-judge-B.jsonl (one line per item, appended as decided).
- Done: re-opened all 615 sources through official APIs (TED Search API, Find a Tender OCDS, Contracts Finder, USAspending, SAM.gov, AusTender OCDS); cache in /dev/shm/procB (temporary).
- Next: quote verification, duplicate check, then decisions category by category.
- Quote check: every item's purpose and AI quotes were found in the re-opened official notice data (SAM.gov re-fetched without the JSON Accept header; 12 UK quotes are title+description joins, each part found).
- Done (50): all special categories (18 no-award, 5 notice words missing, 3 possible duplicates, 4 buyer not stated/confirmed, 10 private-individual records with names to redact, 10 not-in-scope/private buyers).
- Next: 231 "AI not shown to be the thing bought" (preview DB), then 334 deep-r2 "uncertain". Review list: python3 -I $S/procB/show.py ains|unc 0 40 (skips ids already in the output).
