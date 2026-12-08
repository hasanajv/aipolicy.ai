# Progress: core-countries round 2, region Africa / Middle East / Europe (non-EU)

Countries in order: ZA, NG, KE, EG, SA, AE, TR, CH, NO. Definition C1-C7: docs/coverage/CORE-COUNTRIES.md section 3.
Files: r2-emea-law-standards.jsonl, r2-emea-enforcement.jsonl, r2-emea-coverage.jsonl (one line per country per element).
Quotes are checked by script (scratchpad r2emea/bin/qcheck.py) against the page text saved when the source was opened.

Resume rule: read the three .jsonl files; a country with all seven coverage lines is done; continue with the next country.

## Log (append-only)
- 8 Dec 2026: round started; dedup index built from research-2026-12 and the preview data (core.json, explorer.json, extra.json).
- ZA done: law ZA-001 (POPIA), ZA-002 (FSCA/PA/SARB AI discussion paper), ZA-003 (SAHPRA AI/ML devices); enforcement ZA-001 (MDPMI remedial actions incl. OpenAI); coverage C1-C7. Blocked: www.saflii.org (403), www.dcdt.gov.za (TLS, already listed).
