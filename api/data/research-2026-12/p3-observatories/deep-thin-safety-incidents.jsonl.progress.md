# deep-thin-safety-incidents: progress (B2 deep research, 8 Dec 2026)
Output: deep-thin-safety-incidents.jsonl (records, record_dataset ai-security-incidents, ids obs-2026-12-b3-tsi-NNN), deep-thin-safety-incidents-leads.jsonl.
Re-check lines carry "recheck_of": <SI-... id of the held DB record> and "recheck_decision" (publish | keep_held | reject).
Every quote is checked by script against the saved page text before the line is written (tools in /dev/shm/sec-inc/tools, pages in /dev/shm/sec-inc/pages).
ATLAS case text read from the official release data (raw.githubusercontent.com/mitre-atlas/atlas-data dist/v6/ATLAS-2026.11.yaml); atlas.mitre.org study pages are a script app (HTTP 404 to a plain request).
## Done
- tsi-001..054: all 54 held records re-checked (29 ATLAS: 23 publish with primary sources opened, 6 keep_held; 2 GTIG publish; 23 OpenAI publish, 1 as alleged). Archive lookups throttled (archive.org 429); archpass.py fills them.
- tsi-055..064: government advisories (FBI IC3 PSAs and FLASH x8, Taiwan ACS, CERT-UA).
- tsi-065..076: CISA KEV AI-software CVEs (LiteLLM x4, Langflow x6, MLflow, Ray) via cisagov/kev-data + NVD API.
- leads: n8n KEV, WaterPlum, NK IT workers alert, QTFY, two guidance docs.
## Next
1. Re-check 29 held ATLAS cases (primary references opened), 23 held OpenAI case pages, 2 held GTIG reports.
2. New: CISA KEV (cisagov/kev-data on GitHub, official mirror; cisa.gov 403) AI-software CVEs exploited in the wild; NVD prompt-injection CVEs; developer threat reports 2025-2026; CERT/government notices.
