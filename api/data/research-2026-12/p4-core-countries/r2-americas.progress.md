# Progress: core-countries round 2, AMERICAS (BR, CA, MX, CL, CO, AR, PE; US out of scope)

Started 8 Dec 2026. Definition: docs/coverage/CORE-COUNTRIES.md section 3 (C1-C7). Record shapes and id style as round 1
(P4-LAW-XX-nnn, P4-ENF-XX-nnn); round-2 ids continue after round 1 numbers.

Files (appended record by record): r2-americas-law-standards.jsonl, r2-americas-enforcement.jsonl,
r2-americas-coverage.jsonl (one line per country per element C1-C7). Quotes are checked by script against the saved page
text (helper scripts and saved pages kept in the session scratchpad, not committed).

Resume rule: read the three .jsonl files; countries with 7 coverage lines are done; continue with the next country in
the order BR, CA, MX, CL, CO, AR, PE.

## Log (append-only)
- 8 Dec: setup; dedup index built from all of api/data/research-2026-12 and the preview data (595 Americas lines).
