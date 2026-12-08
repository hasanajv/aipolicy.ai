# Owner decision 19: panel progress

Panel under decision 17: judge A (first pass, sources re-opened into fetchA), judge B (second, separate pass, sources re-fetched), judge C on ties. Both judges ran in one Claude Opus 5.5 session as clearly separated passes (no sub-agent tool was available to this helper).

- [x] Judge A: set 1 (60 security incidents, 30 un-stamped observatory items), set 2 (16 where-to-turn routes), set 4 (uncertain-scope: 10 models, 24 evaluations, 59 observatory developments, 5 other records), set 5 (2 enforcement records) - 206 verdicts
- [x] Judge A: set 3 (4 matrix laws: release-dec19.json; 10 duties: state-duties/release-dec19; Texas SB 1964 rejected: no Law & Standards record)
- [x] Judge B: all 221 items (sources re-fetched into fetchB, ATLAS release re-downloaded, law texts re-fetched)
- [x] Judge C: no ties (A and B agree on all 221)
- [x] dec19-final.jsonl (221 lines)
- [x] Apply (scripts/dec19-apply-2026-12-08.mts; report dec19-apply-report.json), 8 Dec 2026:
  - observatory records: 133 published (basis owner_decision, "not yet reviewed by a person"), 73 rejected (kept, never deleted); every hold settled
  - after the panel, the publication checklist (a blocking system rule) refused 16 records in a test run on a copy of the database: 14 ATLAS incidents have no official primary source (only the ATLAS knowledge base, press or security-vendor blogs) and end rejected with that reason; SF-727ADDAE gets its stated date (2025-08, "Applicable from August 2025"); AM-CDA296BD's Ofqual statement is marked as establishing the mechanism (both then published). Listed in the script (AFTER_CHECKLIST)
  - December 2026 update: monthly update #1, opened for the six gated databases and cancelled before any step (no collection); approval recorded per database by the account "Claude (AI model): December 2026 monthly approval delegated by the owner (decision 19)" (inactive, cannot sign in) with the note "approved by Claude under owner decision 19 (owner: approvals by the owner start with the January 2027 update)"; then the 69 items the panel decided to publish adopted into it and published
  - Law Provision Matrix: 4 laws, 124 cells published (first_release_ai_checked); first releases closed
  - state duties: 10 duties and 10 delivery records published (owner_decision_batch); Texas SB 1964 (RIP-R2-022) rejected
- [x] Preview data refresh (8 Dec 2026, 18:57 UTC): make.mjs, capture-explorer.mjs, capture-extra.mjs on a copy of the preview database taken after the apply, under build.lock, into publish3/data-src
- [x] Decision-14 bar (scripts/section-bar.mts): no section verdict changed; two O3 parts now pass because of these publications: Security incidents (36 records / 4 sources without them, 75 / 6 with) and Risk register (34 / 4 → 44 / 6); Risk assessments stays below (12 records)

Resume: verdict files are append-only; a judge skips ids already in its file.
